import ExpoModulesCore
import AVFoundation
import CoreVideo

private final class PpgCaptureDelegate: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
  var onFrame: ((_ red: Double, _ green: Double, _ blue: Double, _ timestamp: Double) -> Void)?

  func captureOutput(
    _ output: AVCaptureOutput,
    didOutput sampleBuffer: CMSampleBuffer,
    from connection: AVCaptureConnection
  ) {
    guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }

    CVPixelBufferLockBaseAddress(pixelBuffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(pixelBuffer, .readOnly) }

    guard let baseAddress = CVPixelBufferGetBaseAddress(pixelBuffer) else { return }

    let width = CVPixelBufferGetWidth(pixelBuffer)
    let height = CVPixelBufferGetHeight(pixelBuffer)
    let bytesPerRow = CVPixelBufferGetBytesPerRow(pixelBuffer)
    let buffer = baseAddress.assumingMemoryBound(to: UInt8.self)

    // Sample the central 50% region (stride 2) for fast, stable PPG signal extraction
    let startX = width / 4
    let endX = (width * 3) / 4
    let startY = height / 4
    let endY = (height * 3) / 4

    var redSum: Double = 0
    var greenSum: Double = 0
    var blueSum: Double = 0
    var count: Int = 0

    var y = startY
    while y < endY {
      let rowOffset = y * bytesPerRow
      var x = startX
      while x < endX {
        let pixelOffset = rowOffset + x * 4
        // kCVPixelFormatType_32BGRA -> byte 0 = B, byte 1 = G, byte 2 = R, byte 3 = A
        blueSum += Double(buffer[pixelOffset])
        greenSum += Double(buffer[pixelOffset + 1])
        redSum += Double(buffer[pixelOffset + 2])
        count += 1
        x += 2
      }
      y += 2
    }

    guard count > 0 else { return }
    let invCount = 1.0 / Double(count)
    let timestampMs = Date().timeIntervalSince1970 * 1000.0
    onFrame?(redSum * invCount, greenSum * invCount, blueSum * invCount, timestampMs)
  }
}

public class PpgSensorModule: Module {
  private var captureSession: AVCaptureSession?
  private var captureDevice: AVCaptureDevice?
  private var delegate: PpgCaptureDelegate?
  private let sessionQueue = DispatchQueue(label: "com.fajostech.cardiovitals.ppg", qos: .userInteractive)
  private var isRunning = false

  public func definition() -> ModuleDefinition {
    Name("PpgSensor")

    Events("onPpgFrame", "onPpgError")

    AsyncFunction("start") { (promise: Promise) in
      let status = AVCaptureDevice.authorizationStatus(for: .video)
      if status == .denied || status == .restricted {
        promise.reject("CAMERA_PERMISSION_DENIED", "Camera permission is required for optical PPG pulse detection.")
        return
      }

      if status == .notDetermined {
        AVCaptureDevice.requestAccess(for: .video) { granted in
          if granted {
            self.startCapture(promise: promise)
          } else {
            promise.reject("CAMERA_PERMISSION_DENIED", "Camera permission was denied.")
          }
        }
        return
      }

      self.startCapture(promise: promise)
    }

    AsyncFunction("stop") {
      self.stopCapture()
    }

    OnDestroy {
      self.stopCapture()
    }
  }

  private func startCapture(promise: Promise) {
    sessionQueue.async { [weak self] in
      guard let self = self else { return }
      if self.isRunning {
        promise.resolve(true)
        return
      }

      guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back)
        ?? AVCaptureDevice.default(for: .video) else {
        promise.reject("NO_CAMERA", "No rear camera found on this device.")
        return
      }

      do {
        let session = AVCaptureSession()
        session.beginConfiguration()
        session.sessionPreset = .low

        let input = try AVCaptureDeviceInput(device: device)
        guard session.canAddInput(input) else {
          session.commitConfiguration()
          promise.reject("CAMERA_INPUT_ERROR", "Unable to attach rear camera input.")
          return
        }
        session.addInput(input)

        let output = AVCaptureVideoDataOutput()
        output.videoSettings = [
          kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA)
        ]
        output.alwaysDiscardsLateVideoFrames = true

        let captureDelegate = PpgCaptureDelegate()
        captureDelegate.onFrame = { [weak self] red, green, blue, timestamp in
          self?.sendEvent("onPpgFrame", [
            "red": red,
            "green": green,
            "blue": blue,
            "timestamp": timestamp
          ])
        }
        output.setSampleBufferDelegate(captureDelegate, queue: self.sessionQueue)

        guard session.canAddOutput(output) else {
          session.commitConfiguration()
          promise.reject("CAMERA_OUTPUT_ERROR", "Unable to attach video frame output.")
          return
        }
        session.addOutput(output)
        session.commitConfiguration()

        // Configure 30 FPS and torch illumination
        try device.lockForConfiguration()
        let desiredFrameDuration = CMTime(value: 1, timescale: 30)
        if let range = device.activeFormat.videoSupportedFrameRateRanges.first,
           range.maxFrameRate >= 30.0 {
          device.activeVideoMinFrameDuration = desiredFrameDuration
          device.activeVideoMaxFrameDuration = desiredFrameDuration
        }
        if device.hasTorch && device.isTorchModeSupported(.on) {
          try device.setTorchModeOn(level: 0.75)
        }
        device.unlockForConfiguration()

        self.captureDevice = device
        self.captureSession = session
        self.delegate = captureDelegate
        self.isRunning = true

        session.startRunning()
        promise.resolve(true)
      } catch {
        promise.reject("PPG_START_FAILED", error.localizedDescription)
      }
    }
  }

  private func stopCapture() {
    sessionQueue.async { [weak self] in
      guard let self = self else { return }
      self.isRunning = false

      if let device = self.captureDevice, device.hasTorch {
        do {
          try device.lockForConfiguration()
          device.torchMode = .off
          device.unlockForConfiguration()
        } catch {
          // Ignore torch off errors on teardown
        }
      }

      self.captureSession?.stopRunning()
      self.captureSession = nil
      self.captureDevice = nil
      self.delegate = nil
    }
  }
}
