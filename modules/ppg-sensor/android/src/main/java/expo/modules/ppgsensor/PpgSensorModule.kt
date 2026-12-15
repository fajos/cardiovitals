package expo.modules.ppgsensor

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.ImageFormat
import android.hardware.camera2.*
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.util.Range
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PpgSensorModule : Module() {
  private var cameraDevice: CameraDevice? = null
  private var captureSession: CameraCaptureSession? = null
  private var imageReader: ImageReader? = null
  private var backgroundThread: HandlerThread? = null
  private var backgroundHandler: Handler? = null
  private var isRunning = false

  override fun definition() = ModuleDefinition {
    Name("PpgSensor")

    Events("onPpgFrame", "onPpgError")

    AsyncFunction("start") { promise: Promise ->
      startCapture(promise)
    }

    AsyncFunction("stop") {
      stopCapture()
    }

    OnDestroy {
      stopCapture()
    }
  }

  @SuppressLint("MissingPermission")
  private fun startCapture(promise: Promise) {
    val context = appContext.reactContext
    if (context == null) {
      promise.reject("NO_CONTEXT", "Android context is not available.", null)
      return
    }

    val hasPermission = ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.CAMERA
    ) == PackageManager.PERMISSION_GRANTED

    if (!hasPermission) {
      promise.reject("CAMERA_PERMISSION_DENIED", "Camera permission is required for optical PPG pulse detection.", null)
      return
    }

    if (isRunning) {
      promise.resolve(true)
      return
    }

    try {
      val manager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
      val cameraId = findBackCameraId(manager)
      if (cameraId == null) {
        promise.reject("NO_CAMERA", "No rear camera found on this device.", null)
        return
      }

      backgroundThread = HandlerThread("PpgSensorThread").also { it.start() }
      backgroundHandler = Handler(backgroundThread!!.looper)

      imageReader = ImageReader.newInstance(320, 240, ImageFormat.YUV_420_888, 2).apply {
        setOnImageAvailableListener({ reader ->
          val image = reader.acquireLatestImage() ?: return@setOnImageAvailableListener
          try {
            processYuvImage(image)
          } finally {
            image.close()
          }
        }, backgroundHandler)
      }

      isRunning = true

      manager.openCamera(cameraId, object : CameraDevice.StateCallback() {
        override fun onOpened(camera: CameraDevice) {
          cameraDevice = camera
          createCaptureSession(camera, promise)
        }

        override fun onDisconnected(camera: CameraDevice) {
          stopCapture()
        }

        override fun onError(camera: CameraDevice, error: Int) {
          stopCapture()
          sendEvent("onPpgError", mapOf("message" to "Camera error code: $error"))
        }
      }, backgroundHandler)
    } catch (e: Exception) {
      stopCapture()
      promise.reject("PPG_START_FAILED", e.message ?: "Failed to start PPG camera.", e)
    }
  }

  private fun findBackCameraId(manager: CameraManager): String? {
    for (id in manager.cameraIdList) {
      val chars = manager.getCameraCharacteristics(id)
      val facing = chars.get(CameraCharacteristics.LENS_FACING)
      if (facing == CameraCharacteristics.LENS_FACING_BACK) {
        return id
      }
    }
    return manager.cameraIdList.firstOrNull()
  }

  private fun createCaptureSession(camera: CameraDevice, promise: Promise) {
    val surface = imageReader?.surface
    if (surface == null) {
      promise.reject("NO_SURFACE", "ImageReader surface not initialized.", null)
      return
    }

    try {
      val requestBuilder = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
        addTarget(surface)
        set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO)
        set(CaptureRequest.FLASH_MODE, CaptureRequest.FLASH_MODE_TORCH)
        set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, Range(30, 30))
      }

      @Suppress("DEPRECATION")
      camera.createCaptureSession(
        listOf(surface),
        object : CameraCaptureSession.StateCallback() {
          override fun onConfigured(session: CameraCaptureSession) {
            if (!isRunning) {
              session.close()
              return
            }
            captureSession = session
            try {
              session.setRepeatingRequest(requestBuilder.build(), null, backgroundHandler)
              promise.resolve(true)
            } catch (e: Exception) {
              promise.reject("PPG_REQUEST_FAILED", e.message ?: "Failed to start repeating capture.", e)
            }
          }

          override fun onConfigureFailed(session: CameraCaptureSession) {
            promise.reject("PPG_SESSION_FAILED", "Camera capture session configuration failed.", null)
          }
        },
        backgroundHandler
      )
    } catch (e: Exception) {
      promise.reject("PPG_SESSION_ERROR", e.message ?: "Error creating capture session.", e)
    }
  }

  private fun processYuvImage(image: android.media.Image) {
    val width = image.width
    val height = image.height
    val planes = image.planes
    if (planes.size < 3) return

    val yPlane = planes[0]
    val uPlane = planes[1]
    val vPlane = planes[2]

    val yBuffer = yPlane.buffer
    val uBuffer = uPlane.buffer
    val vBuffer = vPlane.buffer

    val yRowStride = yPlane.rowStride
    val yPixelStride = yPlane.pixelStride
    val uRowStride = uPlane.rowStride
    val uPixelStride = uPlane.pixelStride
    val vRowStride = vPlane.rowStride
    val vPixelStride = vPlane.pixelStride

    val startX = width / 4
    val endX = (width * 3) / 4
    val startY = height / 4
    val endY = (height * 3) / 4

    var redSum = 0.0
    var greenSum = 0.0
    var blueSum = 0.0
    var count = 0

    var y = startY
    while (y < endY) {
      val uvRow = y / 2
      var x = startX
      while (x < endX) {
        val uvCol = x / 2
        val yIdx = y * yRowStride + x * yPixelStride
        val uIdx = uvRow * uRowStride + uvCol * uPixelStride
        val vIdx = uvRow * vRowStride + uvCol * vPixelStride

        if (yIdx < yBuffer.limit() && uIdx < uBuffer.limit() && vIdx < vBuffer.limit()) {
          val yVal = (yBuffer.get(yIdx).toInt() and 0xFF).toDouble()
          val uVal = (uBuffer.get(uIdx).toInt() and 0xFF).toDouble() - 128.0
          val vVal = (vBuffer.get(vIdx).toInt() and 0xFF).toDouble() - 128.0

          val r = (yVal + 1.402 * vVal).coerceIn(0.0, 255.0)
          val g = (yVal - 0.344136 * uVal - 0.714136 * vVal).coerceIn(0.0, 255.0)
          val b = (yVal + 1.772 * uVal).coerceIn(0.0, 255.0)

          redSum += r
          greenSum += g
          blueSum += b
          count++
        }
        x += 2
      }
      y += 2
    }

    if (count > 0) {
      val invCount = 1.0 / count.toDouble()
      sendEvent(
        "onPpgFrame",
        mapOf(
          "red" to (redSum * invCount),
          "green" to (greenSum * invCount),
          "blue" to (blueSum * invCount),
          "timestamp" to System.currentTimeMillis().toDouble()
        )
      )
    }
  }

  private fun stopCapture() {
    isRunning = false
    try {
      captureSession?.stopRepeating()
      captureSession?.close()
    } catch (_: Exception) {}
    captureSession = null

    try {
      cameraDevice?.close()
    } catch (_: Exception) {}
    cameraDevice = null

    try {
      imageReader?.close()
    } catch (_: Exception) {}
    imageReader = null

    try {
      backgroundThread?.quitSafely()
      backgroundThread?.join(500)
    } catch (_: Exception) {}
    backgroundThread = null
    backgroundHandler = null
  }
}
