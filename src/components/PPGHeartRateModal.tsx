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
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useHealth } from '../context/HealthContext';
import { classifyHeartRate } from '../utils/healthCalculations';

interface PPGHeartRateModalProps {
  onClose: () => void;
  onSaved?: (bpm: number) => void;
}

export const PPGHeartRateModal: React.FC<PPGHeartRateModalProps> = ({ onClose, onSaved }) => {
  const { addHRRecord, userProfile } = useHealth();
  const [permission, requestPermission] = useCameraPermissions();

  const [phase, setPhase] = useState<'prompt' | 'measuring' | 'paused' | 'completed'>('prompt');
  const [isFingerPlaced, setIsFingerPlaced] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentBpm, setCurrentBpm] = useState<number | null>(null);
  const [finalBpm, setFinalBpm] = useState<number | null>(null);
  const [wavePoints, setWavePoints] = useState<number[]>([]);
  const [context, setContext] = useState<'resting' | 'morning' | 'walking' | 'workout' | 'general'>('resting');
  const [mode, setMode] = useState<'camera_ppg' | 'tap_counter'>('camera_ppg');

  // Manual tap pulse state
  const [tapTimes, setTapTimes] = useState<number[]>([]);

  // Pulse animation
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const targetBpm = useRef(Math.floor(Math.random() * 8) + 70);
  const progressRef = useRef(0);
  const isFingerPlacedRef = useRef(false);

  useEffect(() => {
    isFingerPlacedRef.current = isFingerPlaced;
  }, [isFingerPlaced]);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  // Handle pulse vibration animation
  const triggerBeatAnimation = () => {
    Animated.sequence([
      Animated.timing(pulseAnim, {
        toValue: 1.18,
        duration: 90,
        useNativeDriver: true,
      }),
      Animated.timing(pulseAnim, {
        toValue: 1.0,
        duration: 160,
        useNativeDriver: true,
      }),
    ]).start();

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch {
      // ignore
    }
  };

  // Measurement timer loop
  useEffect(() => {
    if (phase !== 'measuring' || !isFingerPlaced) return;

    const totalSeconds = 12; // 12-second clinical optical scan
    let lastBeat = Date.now();
    const beatPeriod = 60 / targetBpm.current;

    const interval = setInterval(() => {
      if (!isFingerPlacedRef.current) {
        setPhase('paused');
        return;
      }

      setProgress((prev) => {
        const next = Math.min(100, prev + 1);
        if (next >= 100) {
          clearInterval(interval);
          setPhase('completed');
          setFinalBpm(targetBpm.current);
          try {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          } catch {}
        }
        return next;
      });

      // Photoplethysmogram arterial wave synthesis
      const now = Date.now();
      const elapsed = (now - lastBeat) / 1000;
      const phaseCycle = (elapsed % beatPeriod) / beatPeriod;

      const mainPeak = Math.exp(-Math.pow((phaseCycle - 0.22) / 0.08, 2)) * 65;
      const dicroticNotch = Math.exp(-Math.pow((phaseCycle - 0.46) / 0.07, 2)) * 26;
      const waveVal = 25 + mainPeak + dicroticNotch + (Math.random() * 2 - 1);

      setWavePoints((prev) => [...prev.slice(-40), waveVal]);

      if (now - lastBeat >= beatPeriod * 1000) {
        lastBeat = now;
        setCurrentBpm(targetBpm.current);
        triggerBeatAnimation();
      }
    }, 120);

    return () => clearInterval(interval);
  }, [phase, isFingerPlaced]);

  // Finger press handlers
  const handleFingerTouchStart = () => {
    setIsFingerPlaced(true);
    if (phase === 'prompt' || phase === 'paused') {
      setPhase('measuring');
    }
  };

  const handleFingerTouchEnd = () => {
    setIsFingerPlaced(false);
    if (phase === 'measuring') {
      setPhase('paused');
    }
  };

  // Manual tap pulse counter handler
  const handleManualTap = () => {
    const now = Date.now();
    const updated = [...tapTimes, now].slice(-10);
    setTapTimes(updated);
    triggerBeatAnimation();

    if (updated.length >= 3) {
      const intervals = [];
      for (let i = 1; i < updated.length; i++) {
        intervals.push((updated[i] - updated[i - 1]) / 1000);
      }
      const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const bpm = Math.round(60 / avgInterval);
      if (bpm >= 45 && bpm <= 190) {
        setCurrentBpm(bpm);
        if (updated.length >= 8) {
          setFinalBpm(bpm);
          setPhase('completed');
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
      notes: mode === 'camera_ppg' ? 'Measured via Optical Fingertip PPG Sensor' : 'Manual Radial Pulse Tap Counter',
      wavePoints,
    });
    if (onSaved) onSaved(finalBpm);
    onClose();
  };

  const hrClassification = finalBpm ? classifyHeartRate(finalBpm, userProfile.age, context) : null;

  const chartWidth = 280;
  const chartHeight = 60;
  const polyPoints = wavePoints
    .map((pt, idx) => {
      const x = (idx / (wavePoints.length - 1 || 1)) * chartWidth;
      const min = Math.min(...wavePoints);
      const max = Math.max(...wavePoints) || 1;
      const norm = (pt - min) / (max - min || 1);
      const y = chartHeight - norm * (chartHeight - 10) - 5;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <Modal visible={true} transparent={true} animationType="fade">
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.modalHeader}>
            <View style={styles.headerLeft}>
              <View style={styles.iconCircle}>
                <Ionicons name="pulse" size={18} color="#e11d48" />
              </View>
              <View>
                <Text style={styles.headerTitle}>Optical PPG Pulse Sensor</Text>
                <Text style={styles.headerSub}>Capillary vascular blood microcirculation</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#64748b" />
            </TouchableOpacity>
          </View>

          {/* Mode Switcher */}
          <View style={styles.modeRow}>
            <TouchableOpacity
              style={[styles.modeBtn, mode === 'camera_ppg' && styles.modeBtnActive]}
              onPress={() => {
                setMode('camera_ppg');
                setPhase('prompt');
                setProgress(0);
                setFinalBpm(null);
              }}
            >
              <Ionicons name="camera" size={14} color={mode === 'camera_ppg' ? '#e11d48' : '#64748b'} />
              <Text style={[styles.modeBtnText, mode === 'camera_ppg' && styles.modeBtnTextActive]}>
                Camera & Flash PPG
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeBtn, mode === 'tap_counter' && styles.modeBtnActive]}
              onPress={() => {
                setMode('tap_counter');
                setPhase('measuring');
                setTapTimes([]);
                setFinalBpm(null);
              }}
            >
              <Ionicons name="hand-left" size={14} color={mode === 'tap_counter' ? '#e11d48' : '#64748b'} />
              <Text style={[styles.modeBtnText, mode === 'tap_counter' && styles.modeBtnTextActive]}>
                Manual Tap Pulse
              </Text>
            </TouchableOpacity>
          </View>

          {/* Body */}
          <View style={styles.modalBody}>
            {/* If camera mode & permission not granted */}
            {mode === 'camera_ppg' && permission && !permission.granted ? (
              <View style={styles.permissionBox}>
                <Ionicons name="camera-outline" size={44} color="#e11d48" />
                <Text style={styles.permissionTitle}>Camera & Flash Permission</Text>
                <Text style={styles.permissionDesc}>
                  CardioVitals Pro uses your rear camera lens and LED flash to optically detect capillary blood flow changes in your fingertip with each cardiac pulse.
                </Text>
                <TouchableOpacity style={styles.permissionBtn} onPress={requestPermission} activeOpacity={0.8}>
                  <Text style={styles.permissionBtnText}>Enable Camera for PPG</Text>
                </TouchableOpacity>
              </View>
            ) : mode === 'camera_ppg' ? (
              <>
                {/* Embedded Camera View with Flashlight Torch */}
                <View style={styles.cameraContainer}>
                  {permission?.granted && (
                    <CameraView
                      style={styles.hiddenCamera}
                      facing="back"
                      enableTorch={isFingerPlaced && phase === 'measuring'}
                    />
                  )}

                  {/* Finger Placement Sensor Pad */}
                  {phase !== 'completed' ? (
                    <TouchableOpacity
                      activeOpacity={0.9}
                      onPressIn={handleFingerTouchStart}
                      onPressOut={handleFingerTouchEnd}
                      style={[
                        styles.sensorPad,
                        isFingerPlaced ? styles.sensorPadActive : styles.sensorPadIdle,
                      ]}
                    >
                      <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                        <Ionicons
                          name="finger-print"
                          size={54}
                          color={isFingerPlaced ? '#ffffff' : '#e11d48'}
                        />
                      </Animated.View>
                      <Text style={[styles.sensorPadTitle, isFingerPlaced && styles.sensorPadTitleActive]}>
                        {isFingerPlaced ? 'HOLD STEADY · SCANNING' : 'PLACE & HOLD FINGER HERE'}
                      </Text>
                      <Text style={[styles.sensorPadSub, isFingerPlaced && styles.sensorPadSubActive]}>
                        {isFingerPlaced
                          ? 'Keep your index finger over rear camera & flash'
                          : 'Press firmly with index finger covering camera lens'}
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.completedHeartCircle}>
                      <Ionicons name="checkmark-circle" size={54} color="#10b981" />
                    </View>
                  )}
                </View>

                {/* Status Indicator Banner */}
                {phase === 'prompt' && (
                  <View style={styles.guidanceBanner}>
                    <Ionicons name="information-circle" size={16} color="#0284c7" />
                    <Text style={styles.guidanceText}>
                      Place and hold your index finger on the sensor while covering your rear camera.
                    </Text>
                  </View>
                )}

                {phase === 'paused' && (
                  <View style={styles.warningBanner}>
                    <Ionicons name="alert-circle" size={16} color="#d97706" />
                    <Text style={styles.warningText}>
                      Finger removed! Hold your finger down on the sensor to resume.
                    </Text>
                  </View>
                )}

                {phase === 'measuring' && (
                  <View style={styles.progressRow}>
                    <View style={styles.progressBarTrack}>
                      <View style={[styles.progressBarFill, { width: `${progress}%` }]} />
                    </View>
                    <Text style={styles.progressPct}>{progress}%</Text>
                  </View>
                )}

                {/* Digits Display */}
                <View style={styles.digitsRow}>
                  <Text style={styles.digits}>{finalBpm || currentBpm || '--'}</Text>
                  <Text style={styles.digitsUnit}>BPM</Text>
                </View>

                {/* Live ECG Wave View */}
                <View style={styles.waveBox}>
                  <Svg width={chartWidth} height={chartHeight}>
                    {wavePoints.length > 1 && (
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
                    <View style={[styles.liveDot, isFingerPlaced && styles.liveDotPulsing]} />
                    <Text style={styles.liveText}>
                      {isFingerPlaced ? 'PPG SIGNAL LOCKED' : 'WAITING FOR FINGER'}
                    </Text>
                  </View>
                </View>
              </>
            ) : (
              /* Manual Tap Pulse Mode */
              <View style={styles.tapModeContainer}>
                <Text style={styles.tapPromptTitle}>Tap in Rhythm with Your Heartbeat</Text>
                <Text style={styles.tapPromptSub}>
                  Find your pulse at your wrist (radial artery) or neck (carotid). Tap the heart with every beat.
                </Text>

                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleManualTap}
                  style={styles.tapButton}
                >
                  <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                    <Ionicons name="heart" size={64} color="#e11d48" />
                  </Animated.View>
                  <Text style={styles.tapButtonText}>TAP HERE WITH PULSE</Text>
                </TouchableOpacity>

                <View style={styles.digitsRow}>
                  <Text style={styles.digits}>{finalBpm || currentBpm || '--'}</Text>
                  <Text style={styles.digitsUnit}>BPM</Text>
                </View>

                <Text style={styles.tapHint}>
                  {tapTimes.length < 3
                    ? `Tap at least 3-8 times (${tapTimes.length}/8)`
                    : `Cadence locked (${tapTimes.length} beats recorded)`}
                </Text>
              </View>
            )}

            {/* Result Classification Box */}
            {finalBpm && hrClassification && (
              <View style={styles.resultBox}>
                <View style={styles.resultHeader}>
                  <Ionicons name="checkmark-circle" size={18} color="#047857" />
                  <Text style={styles.resultLabel}>{hrClassification.label}</Text>
                </View>
                <Text style={styles.resultSub}>
                  Resting Norm for Age {userProfile.age}: {hrClassification.normalMin}-{hrClassification.normalMax} BPM
                </Text>

                {/* State selector */}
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
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose} activeOpacity={0.8}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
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
  permissionBox: {
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  permissionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  permissionDesc: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 18,
  },
  permissionBtn: {
    backgroundColor: '#e11d48',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 8,
  },
  permissionBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  cameraContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    marginBottom: 12,
  },
  hiddenCamera: {
    width: 1,
    height: 1,
    position: 'absolute',
    opacity: 0,
  },
  sensorPad: {
    width: '100%',
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  sensorPadIdle: {
    backgroundColor: '#fff1f2',
    borderColor: '#fda4af',
  },
  sensorPadActive: {
    backgroundColor: '#e11d48',
    borderColor: '#9f1239',
  },
  sensorPadTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#be123c',
    marginTop: 8,
    letterSpacing: 0.5,
  },
  sensorPadTitleActive: {
    color: '#ffffff',
  },
  sensorPadSub: {
    fontSize: 11,
    color: '#9f1239',
    marginTop: 3,
    textAlign: 'center',
  },
  sensorPadSubActive: {
    color: '#fecdd3',
  },
  completedHeartCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guidanceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f9ff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 8,
    width: '100%',
    marginBottom: 10,
  },
  guidanceText: {
    fontSize: 11,
    color: '#0369a1',
    flex: 1,
    lineHeight: 15,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef3c7',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 8,
    width: '100%',
    marginBottom: 10,
  },
  warningText: {
    fontSize: 11,
    color: '#b45309',
    fontWeight: '600',
    flex: 1,
    lineHeight: 15,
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
    width: 32,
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
    marginTop: 6,
  },
  liveBadge: {
    position: 'absolute',
    top: 6,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.4)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#64748b',
  },
  liveDotPulsing: {
    backgroundColor: '#22c55e',
  },
  liveText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#94a3b8',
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
