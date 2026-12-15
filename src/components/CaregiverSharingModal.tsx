import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
  Share,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useHealth } from '../context/HealthContext';
import { useTheme } from '../context/ThemeContext';
import {
  publishCaregiverSnapshot,
  revokeCaregiverSnapshot,
  fetchCaregiverSnapshot,
} from '../utils/cloudSync';
import { CaregiverShareSnapshot } from '../types';
import { BP_STAGES } from '../utils/healthCalculations';

interface CaregiverSharingModalProps {
  visible: boolean;
  onClose: () => void;
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export const CaregiverSharingModal: React.FC<CaregiverSharingModalProps> = ({
  visible,
  onClose,
}) => {
  const { colors, isDark } = useTheme();
  const { user, isGuest } = useAuth();
  const {
    bpRecords,
    medications,
    userProfile,
    caregiverShareCode,
    setCaregiverShareCode,
  } = useHealth();

  const [tab, setTab] = useState<'share' | 'view'>('share');
  const [busy, setBusy] = useState(false);
  const [lookupCode, setLookupCode] = useState('');
  const [lovedOneData, setLovedOneData] = useState<CaregiverShareSnapshot | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const buildSnapshot = (code: string): CaregiverShareSnapshot => {
    const now = Date.now();
    const last7 = bpRecords.filter(
      (r) => now - new Date(r.timestamp).getTime() <= 7 * 24 * 60 * 60 * 1000
    );
    const todayStr = new Date().toISOString().split('T')[0];

    return {
      code,
      ownerUid: user!.uid,
      ownerName: userProfile.name,
      updatedAt: new Date().toISOString(),
      latestBP: bpRecords[0]
        ? {
            systolic: bpRecords[0].systolic,
            diastolic: bpRecords[0].diastolic,
            pulse: bpRecords[0].pulse,
            stage: bpRecords[0].stage,
            timestamp: bpRecords[0].timestamp,
          }
        : null,
      avg7Day:
        last7.length > 0
          ? {
              systolic: Math.round(last7.reduce((s, r) => s + r.systolic, 0) / last7.length),
              diastolic: Math.round(last7.reduce((s, r) => s + r.diastolic, 0) / last7.length),
              pulse: Math.round(last7.reduce((s, r) => s + r.pulse, 0) / last7.length),
              count: last7.length,
            }
          : null,
      recentLogs: bpRecords.slice(0, 10).map((r) => ({
        systolic: r.systolic,
        diastolic: r.diastolic,
        pulse: r.pulse,
        stage: r.stage,
        timestamp: r.timestamp,
      })),
      activeMedications: medications
        .filter((m) => m.active)
        .map((m) => ({
          name: m.name,
          dosage: m.dosage,
          takenToday: m.takenDates.includes(todayStr),
        })),
    };
  };

  const handlePublishOrRefresh = async () => {
    if (!user || isGuest) {
      Alert.alert(
        'Sign In Required',
        'Caregiver cloud sharing requires a signed-in account. Guest mode never writes to the cloud.'
      );
      return;
    }

    setBusy(true);
    try {
      const code = caregiverShareCode || generateInviteCode();
      const snapshot = buildSnapshot(code);
      await publishCaregiverSnapshot(snapshot);
      setCaregiverShareCode(code);
      Alert.alert(
        'Caregiver Link Active',
        `Your live vitals snapshot is updated.\nShare Code: ${code}`
      );
    } catch (e: any) {
      Alert.alert('Share Failed', e?.message || 'Unable to publish caregiver snapshot.');
    } finally {
      setBusy(false);
    }
  };

  const handleShareCodeText = async () => {
    if (!caregiverShareCode) return;
    await Share.share({
      title: 'CardioVitals Pro Caregiver Code',
      message: `Track my latest blood pressure in CardioVitals Pro using Caregiver Code: ${caregiverShareCode}`,
    });
  };

  const handleRevoke = async () => {
    if (!caregiverShareCode) return;
    Alert.alert(
      'Revoke Caregiver Access',
      'Delete your share code immediately? Family members will no longer be able to view your vitals.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await revokeCaregiverSnapshot(caregiverShareCode);
              setCaregiverShareCode(null);
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  const handleLookup = async () => {
    setLookupError(null);
    if (!user || isGuest) {
      setLookupError('Please sign in to view a family member’s shared vitals.');
      return;
    }
    if (lookupCode.trim().length < 6) {
      setLookupError('Enter the 6-character Caregiver Code.');
      return;
    }
    setBusy(true);
    try {
      const data = await fetchCaregiverSnapshot(lookupCode.trim().toUpperCase());
      if (!data) {
        setLovedOneData(null);
        setLookupError('No active share found for this code. It may have been revoked.');
      } else {
        setLovedOneData(data);
      }
    } catch (e: any) {
      setLookupError(e?.message || 'Failed to fetch caregiver data.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent={true} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.overlay, { backgroundColor: colors.overlay }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={[styles.sheet, { backgroundColor: colors.card }]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconCircle, { backgroundColor: isDark ? '#052e16' : '#dcfce7' }]}>
                <Ionicons name="people" size={19} color="#10b981" />
              </View>
              <View>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Caregiver & Family Sharing</Text>
                <Text style={[styles.headerSub, { color: colors.textMuted }]}>Secure read-only live vitals access</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: colors.cardAlt }]}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={[styles.tabRow, { backgroundColor: colors.pillBg }]}>
            <TouchableOpacity
              style={[styles.tabBtn, tab === 'share' && [styles.tabBtnActive, { backgroundColor: colors.pillActiveBg }]]}
              onPress={() => setTab('share')}
            >
              <Text style={[styles.tabText, { color: colors.textMuted }, tab === 'share' && { color: colors.text }]}>
                Share My Vitals
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, tab === 'view' && [styles.tabBtnActive, { backgroundColor: colors.pillActiveBg }]]}
              onPress={() => setTab('view')}
            >
              <Text style={[styles.tabText, { color: colors.textMuted }, tab === 'view' && { color: colors.text }]}>
                Monitor a Loved One
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {tab === 'share' ? (
              <>
                {!user || isGuest ? (
                  <View style={[styles.noticeBox, { backgroundColor: isDark ? '#451a03' : '#fffbeb', borderColor: isDark ? '#78350f' : '#fde68a' }]}>
                    <Ionicons name="lock-closed-outline" size={22} color="#f59e0b" />
                    <Text style={[styles.noticeText, { color: isDark ? '#fde68a' : '#92400e' }]}>
                      Sign in with a cloud account to generate a private Caregiver Code. Guest mode stays 100% offline.
                    </Text>
                  </View>
                ) : caregiverShareCode ? (
                  <View style={[styles.codeCard, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                    <Text style={[styles.codeLabel, { color: colors.textFaint }]}>ACTIVE CAREGIVER CODE (HOLD TO COPY)</Text>
                    <Text selectable={true} style={[styles.codeDigits, { color: colors.text }]}>
                      {caregiverShareCode}
                    </Text>
                    <Text style={[styles.codeHint, { color: colors.textMuted }]}>
                      Share this 6-character code with a family member or physician so they can view your latest blood pressure & medication adherence.
                    </Text>

                    <View style={styles.codeActions}>
                      <TouchableOpacity
                        style={styles.primaryBtn}
                        onPress={handleShareCodeText}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="share-social" size={16} color="#ffffff" />
                        <Text style={styles.primaryBtnText}>Send Code</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.secondaryBtn, { backgroundColor: isDark ? '#052e16' : '#ecfdf5', borderColor: isDark ? '#166534' : '#a7f3d0' }]}
                        onPress={handlePublishOrRefresh}
                        disabled={busy}
                      >
                        {busy ? (
                          <ActivityIndicator size="small" color="#10b981" />
                        ) : (
                          <>
                            <Ionicons name="refresh" size={16} color="#10b981" />
                            <Text style={[styles.secondaryBtnText, { color: isDark ? '#6ee7b7' : '#059669' }]}>Update Snapshot</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity style={styles.revokeBtn} onPress={handleRevoke} disabled={busy}>
                      <Text style={styles.revokeText}>Revoke Access Immediately</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={[styles.codeCard, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                    <Ionicons name="shield-checkmark" size={38} color="#10b981" />
                    <Text style={[styles.emptyTitle, { color: colors.text }]}>Share Peace of Mind with Family</Text>
                    <Text style={[styles.codeHint, { color: colors.textMuted }]}>
                      Generate a private 6-character code to share a read-only view of your latest readings, 7-day average, and medication check-ins. Revoke anytime.
                    </Text>
                    <TouchableOpacity
                      style={[styles.primaryBtn, { width: '100%', marginTop: 12 }]}
                      onPress={handlePublishOrRefresh}
                      disabled={busy}
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : (
                        <Text style={styles.primaryBtnText}>Generate Caregiver Code</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                )}
              </>
            ) : (
              <>
                <View style={styles.lookupRow}>
                  <TextInput
                    style={[styles.codeInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                    placeholder="Enter 6-char code (e.g. A7K9P2)"
                    placeholderTextColor={colors.textFaint}
                    value={lookupCode}
                    onChangeText={(txt) => {
                      const cleaned = txt.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
                      setLookupCode(cleaned);
                    }}
                    autoCapitalize="characters"
                    autoCorrect={false}
                  />
                  <TouchableOpacity style={styles.lookupBtn} onPress={handleLookup} disabled={busy}>
                    {busy ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Text style={styles.lookupBtnText}>View</Text>
                    )}
                  </TouchableOpacity>
                </View>

                {lookupError && <Text style={styles.errorText}>{lookupError}</Text>}

                {lovedOneData && (
                  <View style={[styles.lovedCard, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                    <View style={styles.lovedHeader}>
                      <Text style={[styles.lovedName, { color: colors.text }]}>{lovedOneData.ownerName}</Text>
                      <Text style={[styles.lovedTime, { color: colors.textFaint }]}>
                        Updated {new Date(lovedOneData.updatedAt).toLocaleString()}
                      </Text>
                    </View>

                    {lovedOneData.latestBP ? (
                      <View style={[styles.lovedBpBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                        <Text style={[styles.lovedBpVal, { color: colors.text }]}>
                          {lovedOneData.latestBP.systolic}/{lovedOneData.latestBP.diastolic}{' '}
                          <Text style={[styles.lovedUnit, { color: colors.textFaint }]}>mmHg</Text>
                        </Text>
                        <Text style={[styles.lovedPulse, { color: colors.textMuted }]}>
                          Pulse: {lovedOneData.latestBP.pulse} BPM ·{' '}
                          {BP_STAGES[lovedOneData.latestBP.stage].label}
                        </Text>
                      </View>
                    ) : (
                      <Text style={[styles.codeHint, { color: colors.textMuted }]}>No blood pressure readings shared yet.</Text>
                    )}

                    {lovedOneData.avg7Day && (
                      <Text style={[styles.lovedAvg, { color: colors.textSecondary }]}>
                        7-Day Average: {lovedOneData.avg7Day.systolic}/{lovedOneData.avg7Day.diastolic} mmHg (
                        {lovedOneData.avg7Day.count} logs)
                      </Text>
                    )}

                    {lovedOneData.activeMedications.length > 0 && (
                      <View style={[styles.medsSummary, { borderTopColor: colors.border }]}>
                        <Text style={[styles.medsHeader, { color: colors.textFaint }]}>TODAY'S MEDICATIONS</Text>
                        {lovedOneData.activeMedications.map((m, idx) => (
                          <View key={idx} style={styles.medItemRow}>
                            <Ionicons
                              name={m.takenToday ? 'checkmark-circle' : 'time-outline'}
                              size={15}
                              color={m.takenToday ? '#10b981' : '#f59e0b'}
                            />
                            <Text style={[styles.medItemText, { color: colors.textSecondary }]}>
                              {m.name} ({m.dosage}) — {m.takenToday ? 'Taken today' : 'Pending'}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  headerSub: {
    fontSize: 11,
    color: '#64748b',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabRow: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginTop: 12,
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 3,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: '#ffffff',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
  },
  tabTextActive: {
    color: '#0f172a',
  },
  body: {
    paddingHorizontal: 20,
  },
  bodyContent: {
    paddingVertical: 16,
    paddingBottom: 34,
  },
  noticeBox: {
    backgroundColor: '#fef3c7',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  noticeText: {
    fontSize: 12,
    color: '#92400e',
    textAlign: 'center',
    lineHeight: 18,
  },
  codeCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  codeLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.6,
  },
  codeDigits: {
    fontSize: 34,
    fontWeight: '900',
    color: '#0f172a',
    letterSpacing: 6,
    marginVertical: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 10,
    marginBottom: 6,
  },
  codeHint: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 18,
  },
  codeActions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 16,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#059669',
    paddingVertical: 12,
    borderRadius: 11,
    gap: 6,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingVertical: 12,
    borderRadius: 11,
    gap: 6,
  },
  secondaryBtnText: {
    color: '#059669',
    fontSize: 13,
    fontWeight: '700',
  },
  revokeBtn: {
    marginTop: 14,
    paddingVertical: 6,
  },
  revokeText: {
    color: '#dc2626',
    fontSize: 12,
    fontWeight: '700',
  },
  lookupRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  codeInput: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 11,
    paddingHorizontal: 14,
    height: 46,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 2,
    color: '#0f172a',
  },
  lookupBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 20,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lookupBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  errorText: {
    color: '#dc2626',
    fontSize: 12,
    marginBottom: 10,
  },
  lovedCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  lovedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lovedName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  lovedTime: {
    fontSize: 10,
    color: '#94a3b8',
  },
  lovedBpBox: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  lovedBpVal: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0f172a',
  },
  lovedUnit: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
  },
  lovedPulse: {
    fontSize: 12,
    color: '#e11d48',
    fontWeight: '700',
    marginTop: 4,
  },
  lovedAvg: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  medsSummary: {
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 10,
    gap: 6,
  },
  medsHeader: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
  },
  medItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  medItemText: {
    fontSize: 12,
    color: '#334155',
  },
});
