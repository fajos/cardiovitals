import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Platform,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Polyline } from 'react-native-svg';
import { useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import {
  isNativePpgAvailable,
  startNativePpg,
  stopNativePpg,
  addPpgFrameListener,
  addPpgErrorListener,
} from '../../modules/ppg-sensor/src';
import { PpgSignalProcessor, SignalQuality } from '../utils/ppgSignalProcessor';
import { useHealth } from '../context/HealthContext';
import { useTheme } from '../context/ThemeContext';
import { classifyHeartRate } from '../utils/healthCalculations';

interface PPGHeartRateModalProps {
  onClose: () => void;
  onSaved?: (bpm: number) => void;
}

export const PPGHeartRateModal: React.FC<PPGHeartRateModalProps> = ({ onClose, onSaved }) => {
  const { colors, isDark } = useTheme();
  const { addHRRecord, userProfile } = useHealth();
  const [permission, requestPermission] = useCameraPermissions();

  const [mode, setMode] = useState<'camera_ppg' | 'tap_counter'>('camera_ppg');
  const [sensorActive, setSensorActive] = useState(false);
  const [sensorError, setSensorError] = useState<string | null>(null);
  const [fingerDetected, setFingerDetected] = useState(false);
  const [fingerHint, setFingerHint] = useState(
    'Tap "Start Camera Sensor" then place your fingertip gently over the rear camera lens and flash.'
  );
  const [signalQuality, setSignalQuality] = useState<SignalQuality>('none');
  const [progress, setProgress] = useState(0);
  const [currentBpm, setCurrentBpm] = useState<number | null>(null);
  const [finalBpm, setFinalBpm] = useState<number | null>(null);
  const [wavePoints, setWavePoints] = useState<number[]>([]);
  const [context, setContext] = useState<'resting' | 'morning' | 'walking' | 'workout' | 'general'>('resting');

  // Manual tap pulse state
  const [tapTimes, setTapTimes] = useState<number[]>([]);

  const processorRef = useRef(new PpgSignalProcessor());
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const webStreamRef = useRef<any>(null);
  const webRafRef = useRef<number | null>(null);

  const nativeAvailable = Platform.OS === 'web' || isNativePpgAvailable();

  const triggerBeatAnimation = () => {
    Animated.sequence([
      Animated.timing(pulseAnim, {
        toValue: 1.18,
        duration: 85,
        useNativeDriver: true,
      }),
      Animated.timing(pulseAnim, {
        toValue: 1.0,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start();

    if (Platform.OS !== 'web') {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      } catch {
        // ignore
      }
    }
  };

  const stopAllSensors = async () => {
    setSensorActive(false);

    if (Platform.OS !== 'web') {
      await stopNativePpg();
    } else {
      if (webRafRef.current !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(webRafRef.current);
        webRafRef.current = null;
      }
      if (webStreamRef.current) {
        try {
          webStreamRef.current.getTracks().forEach((t: any) => t.stop());
        } catch {
          // ignore
        }
        webStreamRef.current = null;
      }
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopAllSensors();
    };
  }, []);

  // Subscribe to real native PPG frame events when sensor is active on iOS/Android
  useEffect(() => {
    if (!sensorActive || Platform.OS === 'web') return;

    const frameSub = addPpgFrameListener((frame) => {
      const result = processorRef.current.processFrame(frame);
      setFingerDetected(result.fingerDetected);
      setFingerHint(result.fingerHint);
      setSignalQuality(result.signalQuality);
      setProgress(result.progress);
      setWavePoints(result.waveform);
      if (result.bpm !== null) {
        setCurrentBpm(result.bpm);
      }
      if (result.beatDetected) {
        triggerBeatAnimation();
      }
      if (result.completed && result.finalBpm !== null) {
        setFinalBpm(result.finalBpm);
        stopAllSensors();
        try {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        } catch {
          // ignore
        }
      }
    });

    const errSub = addPpgErrorListener((err) => {
      setSensorError(err.message || 'Camera sensor encountered an error.');
      stopAllSensors();
    });

    return () => {
      frameSub?.remove();
      errSub?.remove();
    };
  }, [sensorActive]);

  const startWebCameraPpg = async () => {
    const nav: any = typeof navigator !== 'undefined' ? navigator : null;
    if (!nav?.mediaDevices?.getUserMedia) {
      setSensorError('Browser camera API is not available on this device.');
      return;
    }

    try {
      const stream = await nav.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: 160, height: 120 },
        audio: false,
      });
      webStreamRef.current = stream;

      // Attempt to enable torch on supported mobile browsers
      const track = stream.getVideoTracks()[0];
      if (track?.applyConstraints) {
        try {
          await track.applyConstraints({ advanced: [{ torch: true }] } as any);
        } catch {
          // Torch not supported on desktop webcams
        }
      }

      const doc: any = typeof document !== 'undefined' ? document : null;
      if (!doc) return;

      const video = doc.createElement('video');
      video.srcObject = stream;
      video.playsInline = true;
      await video.play();

      const canvas = doc.createElement('canvas');
      canvas.width = 80;
      canvas.height = 60;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      setSensorActive(true);
      setSensorError(null);

      const sampleLoop = () => {
        if (!webStreamRef.current) return;
        if (ctx && video.readyState >= 2) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const data = ctx.getImageData(20, 15, 40, 30).data;
          let r = 0;
          let g = 0;
          let b = 0;
          const pixels = data.length / 4;
          for (let i = 0; i < data.length; i += 4) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
          }
          const result = processorRef.current.processFrame({
            red: r / pixels,
            green: g / pixels,
            blue: b / pixels,
            timestamp: Date.now(),
          });
          setFingerDetected(result.fingerDetected);
          setFingerHint(result.fingerHint);
          setSignalQuality(result.signalQuality);
          setProgress(result.progress);
          setWavePoints(result.waveform);
          if (result.bpm !== null) setCurrentBpm(result.bpm);
          if (result.beatDetected) triggerBeatAnimation();
          if (result.completed && result.finalBpm !== null) {
            setFinalBpm(result.finalBpm);
            stopAllSensors();
            return;
          }
        }
        webRafRef.current = requestAnimationFrame(sampleLoop);
      };
      webRafRef.current = requestAnimationFrame(sampleLoop);
    } catch (e: any) {
      setSensorError(e?.message || 'Unable to access camera.');
    }
  };

  const handleStartCameraPpg = async () => {
    setSensorError(null);
    setFinalBpm(null);
    setCurrentBpm(null);
    setProgress(0);
    setWavePoints([]);
    setFingerDetected(false);
    setSignalQuality('none');
    processorRef.current.reset();

    if (Platform.OS === 'web') {
      await startWebCameraPpg();
      return;
    }

    if (!isNativePpgAvailable()) {
      setSensorError(
        'Optical rear-camera PPG sensor is not available on this device. Please switch to Manual Tap Pulse.'
      );
      return;
    }

    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        setSensorError('Camera permission is required to measure your pulse.');
        return;
      }
    }

    try {
      setSensorActive(true);
      await startNativePpg();
      setFingerHint('Flash is ON — place your fingertip gently over the rear camera lens and flash.');
    } catch (e: any) {
      setSensorActive(false);
      setSensorError(e?.message || 'Failed to start rear camera PPG sensor.');
    }
  };

  // Manual tap pulse counter handler (100% real beat-to-beat timing)
  const handleManualTap = () => {
    const now = Date.now();
    // Reset if more than 3 seconds since last tap
    const recent = tapTimes.length > 0 && now - tapTimes[tapTimes.length - 1] > 3000 ? [] : tapTimes;
    const updated = [...recent, now].slice(-10);
    setTapTimes(updated);
    triggerBeatAnimation();

    if (updated.length >= 3) {
      const intervals: number[] = [];
      for (let i = 1; i < updated.length; i++) {
        intervals.push((updated[i] - updated[i - 1]) / 1000);
      }
      // Median interval rejects accidental double-taps
      const sorted = [...intervals].sort((a, b) => a - b);
      const medianInterval = sorted[Math.floor(sorted.length / 2)];
      const bpm = Math.round(60 / medianInterval);
      if (bpm >= 40 && bpm <= 200) {
        setCurrentBpm(bpm);
        if (updated.length >= 8) {
          setFinalBpm(bpm);
        }
      }
    }
  };

  const handleSave = () => {
    if (!finalBpm) return;
    addHRRecord({
      timestamp: new Date().toISOString(),
      bpm: finalBpm,
      context,
      method: mode === 'camera_ppg' ? 'camera_ppg' : 'manual',
      notes:
        mode === 'camera_ppg'
          ? 'Measured via Real Optical Camera PPG Sensor'
          : 'Measured via Manual Radial Pulse Tap Counter',
      wavePoints,
    });
    if (onSaved) onSaved(finalBpm);
    stopAllSensors();
    onClose();
  };

  const handleClose = async () => {
    await stopAllSensors();
    onClose();
  };

  const hrClassification = finalBpm ? classifyHeartRate(finalBpm, userProfile.age, context) : null;

  const chartWidth = 280;
  const chartHeight = 60;
  const polyPoints =
    wavePoints.length > 1
      ? wavePoints
          .map((pt, idx) => {
            const x = (idx / (wavePoints.length - 1)) * chartWidth;
            const min = Math.min(...wavePoints);
            const max = Math.max(...wavePoints);
            const span = max - min;
            const norm = span > 1e-4 ? (pt - min) / span : 0.5;
            const y = chartHeight - norm * (chartHeight - 12) - 6;
            return `${x},${y}`;
          })
          .join(' ')
      : '';

  const qualityBadgeColor =
    signalQuality === 'good'
      ? '#22c55e'
      : signalQuality === 'fair'
      ? '#f59e0b'
      : signalQuality === 'poor'
      ? '#ef4444'
      : '#64748b';

  return (
    <Modal visible={true} transparent={true} animationType="fade">
      <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
          {/* Header */}
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconCircle, { backgroundColor: colors.accentSoft }]}>
                <Ionicons name="pulse" size={18} color={colors.accent} />
              </View>
              <View>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Optical PPG Pulse Sensor</Text>
                <Text style={[styles.headerSub, { color: colors.textMuted }]}>Real-time capillary optical blood flow</Text>
              </View>
            </View>
            <TouchableOpacity onPress={handleClose} style={[styles.closeBtn, { backgroundColor: colors.cardAlt }]}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Mode Switcher */}
          <View style={[styles.modeRow, { backgroundColor: colors.cardAlt, borderBottomColor: colors.border }]}>
            <TouchableOpacity
              style={[
                styles.modeBtn,
                { backgroundColor: colors.card, borderColor: colors.border },
                mode === 'camera_ppg' && { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
              ]}
              onPress={async () => {
                await stopAllSensors();
                setMode('camera_ppg');
                setFinalBpm(null);
                setCurrentBpm(null);
                setProgress(0);
                setWavePoints([]);
                setSensorError(null);
                processorRef.current.reset();
              }}
            >
              <Ionicons name="camera" size={14} color={mode === 'camera_ppg' ? colors.accent : colors.textMuted} />
              <Text style={[styles.modeBtnText, { color: colors.textMuted }, mode === 'camera_ppg' && { color: colors.accent }]}>
                Camera & Flash PPG
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modeBtn,
                { backgroundColor: colors.card, borderColor: colors.border },
                mode === 'tap_counter' && { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
              ]}
              onPress={async () => {
                await stopAllSensors();
                setMode('tap_counter');
                setTapTimes([]);
                setFinalBpm(null);
                setCurrentBpm(null);
                setSensorError(null);
              }}
            >
              <Ionicons name="hand-left" size={14} color={mode === 'tap_counter' ? colors.accent : colors.textMuted} />
              <Text style={[styles.modeBtnText, { color: colors.textMuted }, mode === 'tap_counter' && { color: colors.accent }]}>
                Manual Tap Pulse
              </Text>
            </TouchableOpacity>
          </View>

          {/* Body */}
          <View style={styles.modalBody}>
            {mode === 'camera_ppg' ? (
              <>
                {/* Error Alert if any */}
                {sensorError && (
                  <View style={styles.errorBanner}>
                    <Ionicons name="alert-circle" size={16} color="#dc2626" />
                    <Text style={styles.errorText}>{sensorError}</Text>
                  </View>
                )}

                {/* Visual Sensor Status Indicator */}
                {!finalBpm ? (
                  <View
                    style={[
                      styles.sensorStatusCard,
                      fingerDetected
                        ? styles.sensorStatusLocked
                        : sensorActive
                        ? styles.sensorStatusWaiting
                        : styles.sensorStatusIdle,
                    ]}
                  >
                    <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                      <Ionicons
                        name={fingerDetected ? 'heart' : sensorActive ? 'finger-print' : 'camera'}
                        size={48}
                        color={fingerDetected ? '#ffffff' : '#e11d48'}
                      />
                    </Animated.View>
                    <Text
                      style={[
                        styles.sensorStatusTitle,
                        fingerDetected && styles.sensorStatusTitleActive,
                      ]}
                    >
                      {fingerDetected
                        ? 'FINGER DETECTED · READING PULSE'
                        : sensorActive
                        ? 'PLACE FINGER OVER REAR CAMERA'
                        : 'READY FOR OPTICAL SCAN'}
                    </Text>
                    <Text
                      style={[
                        styles.sensorStatusSub,
                        fingerDetected && styles.sensorStatusSubActive,
                      ]}
                    >
                      {fingerHint}
                    </Text>

                    {!sensorActive && (
                      <TouchableOpacity
                        style={styles.startCameraBtn}
                        onPress={handleStartCameraPpg}
                        activeOpacity={0.85}
                      >
                        <Ionicons name="flashlight" size={16} color="#ffffff" />
                        <Text style={styles.startCameraBtnText}>
                          {nativeAvailable ? 'Start Camera & Flash Sensor' : 'Start Sensor (Dev Build Required)'}
                        </Text>
                      </TouchableOpacity>
                    )}

                    {sensorActive && (
                      <TouchableOpacity
                        style={styles.stopCameraBtn}
                        onPress={stopAllSensors}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.stopCameraBtnText}>Stop Camera</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : (
                  <View style={styles.completedHeartCircle}>
                    <Ionicons name="checkmark-circle" size={54} color="#10b981" />
                  </View>
                )}

                {/* Progress Bar */}
                {sensorActive && (
                  <View style={styles.progressRow}>
                    <View style={styles.progressBarTrack}>
                      <View style={[styles.progressBarFill, { width: `${progress}%` }]} />
                    </View>
                    <Text style={styles.progressPct}>{progress}%</Text>
                  </View>
                )}

                {/* Digits Display */}
                <View style={styles.digitsRow}>
                  <Text style={[styles.digits, { color: colors.text }]}>{finalBpm ?? currentBpm ?? '--'}</Text>
                  <Text style={[styles.digitsUnit, { color: colors.textFaint }]}>BPM</Text>
                </View>

                {/* Real Live Optical PPG Waveform */}
                <View style={styles.waveBox}>
                  <Svg width={chartWidth} height={chartHeight}>
                    {polyPoints.length > 0 && (
                      <Polyline
                        points={polyPoints}
                        fill="none"
                        stroke="#f43f5e"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                  </Svg>
                  <View style={styles.liveBadge}>
                    <View style={[styles.liveDot, { backgroundColor: qualityBadgeColor }]} />
                    <Text style={styles.liveText}>
                      {fingerDetected
                        ? `REAL PPG · ${signalQuality.toUpperCase()}`
                        : sensorActive
                        ? 'NO FINGER ON LENS'
                        : 'SENSOR IDLE'}
                    </Text>
                  </View>
                </View>
              </>
            ) : (
              /* Manual Tap Pulse Mode */
              <View style={styles.tapModeContainer}>
                <Text style={[styles.tapPromptTitle, { color: colors.text }]}>Tap in Rhythm with Your Heartbeat</Text>
                <Text style={[styles.tapPromptSub, { color: colors.textMuted }]}>
                  Feel your pulse on your wrist (radial artery) or neck (carotid). Tap the heart on every beat.
                </Text>

                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleManualTap}
                  style={[styles.tapButton, { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder }]}
                >
                  <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                    <Ionicons name="heart" size={64} color={colors.accent} />
                  </Animated.View>
                  <Text style={[styles.tapButtonText, { color: colors.accent }]}>TAP WITH PULSE</Text>
                </TouchableOpacity>

                <View style={styles.digitsRow}>
                  <Text style={[styles.digits, { color: colors.text }]}>{finalBpm ?? currentBpm ?? '--'}</Text>
                  <Text style={[styles.digitsUnit, { color: colors.textFaint }]}>BPM</Text>
                </View>

                <Text style={[styles.tapHint, { color: colors.textMuted }]}>
                  {tapTimes.length < 3
                    ? `Tap at least 3–8 times (${tapTimes.length}/8)`
                    : `Measured from ${tapTimes.length} real beats`}
                </Text>
              </View>
            )}

            {/* Result Classification Box */}
            {finalBpm && hrClassification && (
              <View style={[styles.resultBox, { backgroundColor: isDark ? '#052e16' : '#ecfdf5', borderColor: isDark ? '#166534' : '#a7f3d0' }]}>
                <View style={styles.resultHeader}>
                  <Ionicons name="checkmark-circle" size={18} color="#10b981" />
                  <Text style={[styles.resultLabel, { color: isDark ? '#86efac' : '#047857' }]}>{hrClassification.label}</Text>
                </View>
                <Text style={[styles.resultSub, { color: isDark ? '#a7f3d0' : '#065f46' }]}>
                  Resting Norm for Age {userProfile.age}: {hrClassification.normalMin}-{hrClassification.normalMax} BPM
                </Text>

                <View style={styles.contextGrid}>
                  {(['resting', 'morning', 'walking', 'workout'] as const).map((ctx) => (
                    <TouchableOpacity
                      key={ctx}
                      style={[styles.ctxBtn, context === ctx && styles.ctxBtnActive]}
                      onPress={() => setContext(ctx)}
                    >
                      <Text style={[styles.ctxBtnText, context === ctx && styles.ctxBtnTextActive]}>
                        {ctx.charAt(0).toUpperCase() + ctx.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}
          </View>

          {/* Footer Actions */}
          <View style={styles.modalFooter}>
            {finalBpm ? (
              <TouchableOpacity style={styles.saveBtn} onPress={handleSave} activeOpacity={0.8}>
                <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                <Text style={styles.saveBtnText}>Save Pulse to Vitals Log</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.cancelBtn} onPress={handleClose} activeOpacity={0.8}>
                <Text style={styles.cancelBtnText}>Close</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: '#ffffff',
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 8,
  },
  modalHeader: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#ffe4e6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  headerSub: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 1,
  },
  closeBtn: {
    padding: 4,
  },
  modeRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    gap: 6,
  },
  modeBtnActive: {
    borderColor: '#e11d48',
    backgroundColor: '#fff1f2',
  },
  modeBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
  },
  modeBtnTextActive: {
    color: '#e11d48',
    fontWeight: '700',
  },
  modalBody: {
    padding: 18,
    alignItems: 'center',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 8,
    width: '100%',
    marginBottom: 10,
  },
  errorText: {
    fontSize: 11,
    color: '#b91c1c',
    flex: 1,
    lineHeight: 15,
  },
  sensorStatusCard: {
    width: '100%',
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    marginBottom: 12,
  },
  sensorStatusIdle: {
    backgroundColor: '#fff1f2',
    borderColor: '#fda4af',
  },
  sensorStatusWaiting: {
    backgroundColor: '#fef3c7',
    borderColor: '#f59e0b',
  },
  sensorStatusLocked: {
    backgroundColor: '#e11d48',
    borderColor: '#9f1239',
  },
  sensorStatusTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#be123c',
    marginTop: 8,
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  sensorStatusTitleActive: {
    color: '#ffffff',
  },
  sensorStatusSub: {
    fontSize: 11,
    color: '#475569',
    marginTop: 4,
    textAlign: 'center',
    lineHeight: 16,
  },
  sensorStatusSubActive: {
    color: '#ffe4e6',
  },
  startCameraBtn: {
    marginTop: 12,
    backgroundColor: '#e11d48',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  startCameraBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  stopCameraBtn: {
    marginTop: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.25)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  stopCameraBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  completedHeartCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    marginBottom: 10,
  },
  progressBarTrack: {
    flex: 1,
    height: 8,
    backgroundColor: '#f1f5f9',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#e11d48',
  },
  progressPct: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    width: 34,
  },
  digitsRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginBottom: 8,
  },
  digits: {
    fontSize: 44,
    fontWeight: '900',
    color: '#0f172a',
  },
  digitsUnit: {
    fontSize: 14,
    fontWeight: '800',
    color: '#e11d48',
  },
  waveBox: {
    width: '100%',
    height: 70,
    backgroundColor: '#0f172a',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    marginTop: 4,
  },
  liveBadge: {
    position: 'absolute',
    top: 6,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  liveText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#cbd5e1',
    letterSpacing: 0.5,
  },
  tapModeContainer: {
    alignItems: 'center',
    width: '100%',
  },
  tapPromptTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'center',
  },
  tapPromptSub: {
    fontSize: 11,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 14,
    lineHeight: 16,
  },
  tapButton: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#fff1f2',
    borderWidth: 2,
    borderColor: '#f43f5e',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  tapButtonText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#e11d48',
    marginTop: 4,
  },
  tapHint: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  resultBox: {
    marginTop: 14,
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  resultLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  resultSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
    marginBottom: 10,
  },
  contextGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  ctxBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  ctxBtnActive: {
    backgroundColor: '#e11d48',
    borderColor: '#e11d48',
  },
  ctxBtnText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
  },
  ctxBtnTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  modalFooter: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  saveBtn: {
    backgroundColor: '#e11d48',
    paddingVertical: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  cancelBtn: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  cancelBtnText: {
    color: '#64748b',
    fontSize: 13,
    fontWeight: '600',
  },
});
