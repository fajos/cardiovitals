import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useHealth } from '../context/HealthContext';
import { useTheme } from '../context/ThemeContext';
import { MedicationItem } from '../types';

interface MedicationCorrelationModalProps {
  visible: boolean;
  onClose: () => void;
}

export const MedicationCorrelationModal: React.FC<MedicationCorrelationModalProps> = ({
  visible,
  onClose,
}) => {
  const { colors, isDark } = useTheme();
  const { medications, bpRecords, addMedication, toggleMedicationTakenToday, deleteMedication } =
    useHealth();

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [scheduleTime, setScheduleTime] = useState('08:00');
  const [frequency, setFrequency] = useState<MedicationItem['frequency']>('daily');

  const todayStr = new Date().toISOString().split('T')[0];

  // Calculate real BP correlation: days where at least one active medication was taken vs days without
  const correlation = useMemo(() => {
    const takenDatesSet = new Set<string>();
    medications.forEach((m) => {
      if (m.active) {
        m.takenDates.forEach((d) => takenDatesSet.add(d));
      }
    });

    const onMedReadings = bpRecords.filter((r) => {
      const d = r.timestamp.split('T')[0];
      return takenDatesSet.has(d) || r.tags?.includes('After Meds');
    });

    const offMedReadings = bpRecords.filter((r) => {
      const d = r.timestamp.split('T')[0];
      return !takenDatesSet.has(d) && !r.tags?.includes('After Meds');
    });

    const avg = (arr: typeof bpRecords) =>
      arr.length > 0
        ? {
            sys: Math.round(arr.reduce((s, r) => s + r.systolic, 0) / arr.length),
            dia: Math.round(arr.reduce((s, r) => s + r.diastolic, 0) / arr.length),
            count: arr.length,
          }
        : null;

    const onMed = avg(onMedReadings);
    const offMed = avg(offMedReadings);
    const deltaSys = onMed && offMed ? onMed.sys - offMed.sys : null;
    const deltaDia = onMed && offMed ? onMed.dia - offMed.dia : null;

    return { onMed, offMed, deltaSys, deltaDia };
  }, [medications, bpRecords]);

  const handleAdd = () => {
    if (!name.trim()) return;
    addMedication({
      name: name.trim(),
      dosage: dosage.trim() || '1 tablet',
      scheduleTime: scheduleTime.trim() || '08:00',
      frequency,
    });
    setName('');
    setDosage('');
    setShowAdd(false);
  };

  const handleDelete = (id: string, medName: string) => {
    Alert.alert('Remove Medication', `Remove ${medName} from your schedule?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => deleteMedication(id) },
    ]);
  };

  return (
    <Modal visible={visible} transparent={true} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.overlay, { backgroundColor: colors.overlay }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={[styles.sheet, { backgroundColor: colors.card }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconCircle, { backgroundColor: colors.accentSoft }]}>
                <Ionicons name="medkit" size={19} color={colors.accent} />
              </View>
              <View>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Medication & BP Correlation</Text>
                <Text style={[styles.headerSub, { color: colors.textMuted }]}>Track adherence and blood pressure response</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: colors.cardAlt }]}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Correlation Summary Card */}
            <View style={[styles.corrCard, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
              <Text style={[styles.corrLabel, { color: colors.textFaint }]}>BLOOD PRESSURE RESPONSE ANALYTICS</Text>
              {correlation.onMed && correlation.offMed ? (
                <>
                  <View style={styles.corrGrid}>
                    <View style={[styles.corrBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                      <Text style={[styles.corrBoxTitle, { color: colors.textMuted }]}>On Medication Days</Text>
                      <Text style={[styles.corrVal, { color: colors.text }]}>
                        {correlation.onMed.sys}/{correlation.onMed.dia}
                      </Text>
                      <Text style={[styles.corrMeta, { color: colors.textFaint }]}>{correlation.onMed.count} reading(s)</Text>
                    </View>
                    <View style={[styles.corrBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                      <Text style={[styles.corrBoxTitle, { color: colors.textMuted }]}>Off / Pre-Med Days</Text>
                      <Text style={[styles.corrVal, { color: colors.text }]}>
                        {correlation.offMed.sys}/{correlation.offMed.dia}
                      </Text>
                      <Text style={[styles.corrMeta, { color: colors.textFaint }]}>{correlation.offMed.count} reading(s)</Text>
                    </View>
                  </View>
                  <View style={[styles.deltaBanner, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Ionicons
                      name={(correlation.deltaSys ?? 0) <= 0 ? 'trending-down' : 'trending-up'}
                      size={16}
                      color={(correlation.deltaSys ?? 0) <= 0 ? '#10b981' : '#f59e0b'}
                    />
                    <Text style={[styles.deltaText, { color: colors.textSecondary }]}>
                      Average difference: {correlation.deltaSys! > 0 ? '+' : ''}
                      {correlation.deltaSys} / {correlation.deltaDia! > 0 ? '+' : ''}
                      {correlation.deltaDia} mmHg on medication days
                    </Text>
                  </View>
                </>
              ) : (
                <Text style={[styles.corrEmpty, { color: colors.textMuted }]}>
                  Add your medications below, mark them taken, and log BP readings to compare your average blood pressure on medication vs. off-medication days.
                </Text>
              )}
            </View>

            {/* Medications Header */}
            <View style={styles.sectionRow}>
              <Text style={[styles.sectionTitle, { color: colors.textFaint }]}>MY MEDICATIONS ({medications.length})</Text>
              <TouchableOpacity
                style={styles.addChip}
                onPress={() => setShowAdd((v) => !v)}
                activeOpacity={0.75}
              >
                <Ionicons name={showAdd ? 'close' : 'add'} size={15} color="#ffffff" />
                <Text style={styles.addChipText}>{showAdd ? 'Cancel' : 'Add Med'}</Text>
              </TouchableOpacity>
            </View>

            {/* Add Form */}
            {showAdd && (
              <View style={[styles.addForm, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                  placeholder="Medication name (e.g. Amlodipine, Lisinopril)"
                  placeholderTextColor={colors.textFaint}
                  value={name}
                  onChangeText={setName}
                />
                <View style={styles.inputRow}>
                  <TextInput
                    style={[styles.input, styles.half, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                    placeholder="Dosage (e.g. 5 mg)"
                    placeholderTextColor={colors.textFaint}
                    value={dosage}
                    onChangeText={setDosage}
                  />
                  <TextInput
                    style={[styles.input, styles.half, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                    placeholder="Time (08:00)"
                    placeholderTextColor={colors.textFaint}
                    value={scheduleTime}
                    onChangeText={setScheduleTime}
                  />
                </View>
                <View style={styles.freqRow}>
                  {(['daily', 'twice_daily', 'as_needed'] as const).map((f) => (
                    <TouchableOpacity
                      key={f}
                      style={[
                        styles.freqBtn,
                        { backgroundColor: colors.card, borderColor: colors.border },
                        frequency === f && { backgroundColor: isDark ? '#f8fafc' : '#0f172a', borderColor: isDark ? '#f8fafc' : '#0f172a' },
                      ]}
                      onPress={() => setFrequency(f)}
                    >
                      <Text style={[styles.freqText, { color: colors.textMuted }, frequency === f && { color: isDark ? '#0f172a' : '#ffffff' }]}>
                        {f === 'daily' ? 'Daily' : f === 'twice_daily' ? '2x Daily' : 'As Needed'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TouchableOpacity style={styles.saveMedBtn} onPress={handleAdd}>
                  <Text style={styles.saveMedBtnText}>Save Medication</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Medication List */}
            {medications.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <Ionicons name="medkit-outline" size={32} color={colors.textFaint} />
                <Text style={[styles.emptyTitle, { color: colors.text }]}>No Medications Added</Text>
                <Text style={[styles.emptySub, { color: colors.textMuted }]}>
                  Tap "Add Med" to track prescriptions like Amlodipine, Losartan, or Lisinopril.
                </Text>
              </View>
            ) : (
              medications.map((med) => {
                const takenToday = med.takenDates.includes(todayStr);
                return (
                  <View key={med.id} style={[styles.medCard, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                    <View style={styles.medLeft}>
                      <Text style={[styles.medName, { color: colors.text }]}>{med.name}</Text>
                      <Text style={[styles.medMeta, { color: colors.textMuted }]}>
                        {med.dosage} · {med.scheduleTime} · {med.takenDates.length} day(s) logged
                      </Text>
                    </View>
                    <View style={styles.medActions}>
                      <TouchableOpacity
                        style={[
                          styles.takeBtn,
                          { backgroundColor: isDark ? '#052e16' : '#ecfdf5', borderColor: isDark ? '#166534' : '#a7f3d0' },
                          takenToday && styles.takeBtnDone,
                        ]}
                        onPress={() => toggleMedicationTakenToday(med.id, todayStr)}
                      >
                        <Ionicons
                          name={takenToday ? 'checkmark-circle' : 'ellipse-outline'}
                          size={15}
                          color={takenToday ? '#ffffff' : '#10b981'}
                        />
                        <Text style={[styles.takeBtnText, { color: isDark ? '#6ee7b7' : '#059669' }, takenToday && styles.takeBtnTextDone]}>
                          {takenToday ? 'Taken' : 'Take'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleDelete(med.id, med.name)}
                        style={styles.trashBtn}
                      >
                        <Ionicons name="trash-outline" size={16} color={colors.textFaint} />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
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
    maxHeight: '90%',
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
    backgroundColor: '#ffe4e6',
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
  body: {
    paddingHorizontal: 20,
  },
  bodyContent: {
    paddingVertical: 16,
    paddingBottom: 34,
    gap: 12,
  },
  corrCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  corrLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  corrGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  corrBox: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  corrBoxTitle: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b',
  },
  corrVal: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0f172a',
    marginTop: 4,
  },
  corrMeta: {
    fontSize: 10,
    color: '#94a3b8',
    marginTop: 2,
  },
  deltaBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    gap: 6,
  },
  deltaText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#065f46',
    flex: 1,
  },
  corrEmpty: {
    fontSize: 12,
    color: '#64748b',
    lineHeight: 18,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  addChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e11d48',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    gap: 4,
  },
  addChipText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  addForm: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0f172a',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  half: {
    flex: 1,
  },
  freqRow: {
    flexDirection: 'row',
    gap: 6,
  },
  freqBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  freqBtnActive: {
    backgroundColor: '#fff1f2',
    borderColor: '#e11d48',
  },
  freqText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
  },
  freqTextActive: {
    color: '#e11d48',
    fontWeight: '700',
  },
  saveMedBtn: {
    backgroundColor: '#e11d48',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveMedBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  emptyCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 8,
  },
  emptySub: {
    fontSize: 11.5,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
  },
  medCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  medLeft: {
    flex: 1,
    minWidth: 0,
  },
  medName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  medMeta: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  medActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  takeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  takeBtnDone: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  takeBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  takeBtnTextDone: {
    color: '#ffffff',
  },
  trashBtn: {
    padding: 4,
  },
});
