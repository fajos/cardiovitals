import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useHealth } from '../context/HealthContext';
import { useTheme } from '../context/ThemeContext';

interface ProfileEditModalProps {
  visible: boolean;
  initialSection?: 'personal' | 'targets';
  onClose: () => void;
  onSaved?: () => void;
}

export const ProfileEditModal: React.FC<ProfileEditModalProps> = ({
  visible,
  initialSection = 'personal',
  onClose,
  onSaved,
}) => {
  const { colors, isDark } = useTheme();
  const { userProfile, updateProfile } = useHealth();

  const [section, setSection] = useState<'personal' | 'targets'>(initialSection);
  const [name, setName] = useState(userProfile.name);
  const [age, setAge] = useState(String(userProfile.age));
  const [gender, setGender] = useState<'male' | 'female' | 'other'>(userProfile.gender);
  const [heightCm, setHeightCm] = useState(String(userProfile.heightCm));
  const [targetWeightKg, setTargetWeightKg] = useState(String(userProfile.targetWeightKg));
  const [targetSystolic, setTargetSystolic] = useState(String(userProfile.targetSystolic));
  const [targetDiastolic, setTargetDiastolic] = useState(String(userProfile.targetDiastolic));
  const [targetSteps, setTargetSteps] = useState(String(userProfile.targetSteps));
  const [targetWaterMl, setTargetWaterMl] = useState(String(userProfile.targetWaterMl));
  const [glucoseUnit, setGlucoseUnit] = useState<'mg/dL' | 'mmol/L'>(userProfile.units.glucose);
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lbs'>(userProfile.units.weight);

  useEffect(() => {
    if (visible) {
      setSection(initialSection);
      setName(userProfile.name);
      setAge(String(userProfile.age));
      setGender(userProfile.gender);
      setHeightCm(String(userProfile.heightCm));
      setTargetWeightKg(String(userProfile.targetWeightKg));
      setTargetSystolic(String(userProfile.targetSystolic));
      setTargetDiastolic(String(userProfile.targetDiastolic));
      setTargetSteps(String(userProfile.targetSteps));
      setTargetWaterMl(String(userProfile.targetWaterMl));
      setGlucoseUnit(userProfile.units.glucose);
      setWeightUnit(userProfile.units.weight);
    }
  }, [visible, initialSection, userProfile]);

  const handleSave = () => {
    updateProfile({
      name: name.trim() || 'User',
      age: parseInt(age, 10) || userProfile.age,
      gender,
      heightCm: parseFloat(heightCm) || userProfile.heightCm,
      targetWeightKg: parseFloat(targetWeightKg) || userProfile.targetWeightKg,
      targetSystolic: parseInt(targetSystolic, 10) || 120,
      targetDiastolic: parseInt(targetDiastolic, 10) || 80,
      targetSteps: parseInt(targetSteps, 10) || 8000,
      targetWaterMl: parseInt(targetWaterMl, 10) || 2000,
      units: {
        ...userProfile.units,
        glucose: glucoseUnit,
        weight: weightUnit,
      },
    });
    if (onSaved) onSaved();
    onClose();
  };

  return (
    <Modal visible={visible} transparent={true} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.overlay, { backgroundColor: colors.overlay }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.sheet, { backgroundColor: colors.card }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Edit Health Profile</Text>
            <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: colors.cardAlt }]} activeOpacity={0.7}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Segmented Tabs */}
          <View style={[styles.tabRow, { backgroundColor: colors.pillBg }]}>
            <TouchableOpacity
              style={[styles.tabBtn, section === 'personal' && [styles.tabBtnActive, { backgroundColor: colors.pillActiveBg }]]}
              onPress={() => setSection('personal')}
            >
              <Text style={[styles.tabText, { color: colors.textMuted }, section === 'personal' && { color: colors.text }]}>
                Personal Info
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, section === 'targets' && [styles.tabBtnActive, { backgroundColor: colors.pillActiveBg }]]}
              onPress={() => setSection('targets')}
            >
              <Text style={[styles.tabText, { color: colors.textMuted }, section === 'targets' && { color: colors.text }]}>
                Targets & Units
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {section === 'personal' ? (
              <>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Full Name</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                  value={name}
                  onChangeText={setName}
                  placeholder="Enter your name"
                  placeholderTextColor={colors.textFaint}
                />

                <View style={styles.row}>
                  <View style={styles.half}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>Age (Years)</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                      value={age}
                      onChangeText={setAge}
                      keyboardType="number-pad"
                      placeholder="45"
                      placeholderTextColor={colors.textFaint}
                    />
                  </View>
                  <View style={styles.half}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>Height (cm)</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                      value={heightCm}
                      onChangeText={setHeightCm}
                      keyboardType="decimal-pad"
                      placeholder="175"
                      placeholderTextColor={colors.textFaint}
                    />
                  </View>
                </View>

                <Text style={[styles.label, { color: colors.textSecondary }]}>Biological Sex</Text>
                <View style={styles.segmentRow}>
                  {(['male', 'female', 'other'] as const).map((g) => (
                    <TouchableOpacity
                      key={g}
                      style={[
                        styles.segBtn,
                        { backgroundColor: colors.cardAlt, borderColor: colors.border },
                        gender === g && { backgroundColor: colors.accentSoft, borderColor: colors.accent },
                      ]}
                      onPress={() => setGender(g)}
                    >
                      <Text style={[styles.segText, { color: colors.textMuted }, gender === g && { color: colors.accent }]}>
                        {g === 'male' ? 'Male' : g === 'female' ? 'Female' : 'Other'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.label, { color: colors.textSecondary }]}>Target Weight (kg)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                  value={targetWeightKg}
                  onChangeText={setTargetWeightKg}
                  keyboardType="decimal-pad"
                  placeholder="75"
                  placeholderTextColor={colors.textFaint}
                />
              </>
            ) : (
              <>
                <View style={styles.row}>
                  <View style={styles.half}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>Target Systolic (mmHg)</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                      value={targetSystolic}
                      onChangeText={setTargetSystolic}
                      keyboardType="number-pad"
                      placeholder="120"
                      placeholderTextColor={colors.textFaint}
                    />
                  </View>
                  <View style={styles.half}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>Target Diastolic (mmHg)</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                      value={targetDiastolic}
                      onChangeText={setTargetDiastolic}
                      keyboardType="number-pad"
                      placeholder="80"
                      placeholderTextColor={colors.textFaint}
                    />
                  </View>
                </View>

                <View style={styles.row}>
                  <View style={styles.half}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>Daily Steps Goal</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                      value={targetSteps}
                      onChangeText={setTargetSteps}
                      keyboardType="number-pad"
                      placeholder="8000"
                      placeholderTextColor={colors.textFaint}
                    />
                  </View>
                  <View style={styles.half}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>Water Goal (ml)</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                      value={targetWaterMl}
                      onChangeText={setTargetWaterMl}
                      keyboardType="number-pad"
                      placeholder="2000"
                      placeholderTextColor={colors.textFaint}
                    />
                  </View>
                </View>

                <View style={[styles.unitRow, { borderTopColor: colors.borderSubtle }]}>
                  <Text style={[styles.unitLabel, { color: colors.text }]}>Blood Glucose Unit</Text>
                  <View style={[styles.unitSwitch, { backgroundColor: colors.pillBg }]}>
                    {(['mg/dL', 'mmol/L'] as const).map((u) => (
                      <TouchableOpacity
                        key={u}
                        style={[styles.unitBtn, glucoseUnit === u && [styles.unitBtnActive, { backgroundColor: isDark ? '#f8fafc' : '#0f172a' }]]}
                        onPress={() => setGlucoseUnit(u)}
                      >
                        <Text style={[styles.unitBtnText, { color: colors.textMuted }, glucoseUnit === u && { color: isDark ? '#0f172a' : '#ffffff' }]}>
                          {u}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <View style={[styles.unitRow, { borderTopColor: colors.borderSubtle }]}>
                  <Text style={[styles.unitLabel, { color: colors.text }]}>Weight Display Unit</Text>
                  <View style={[styles.unitSwitch, { backgroundColor: colors.pillBg }]}>
                    {(['kg', 'lbs'] as const).map((u) => (
                      <TouchableOpacity
                        key={u}
                        style={[styles.unitBtn, weightUnit === u && [styles.unitBtnActive, { backgroundColor: isDark ? '#f8fafc' : '#0f172a' }]]}
                        onPress={() => setWeightUnit(u)}
                      >
                        <Text style={[styles.unitBtnText, { color: colors.textMuted }, weightUnit === u && { color: isDark ? '#0f172a' : '#ffffff' }]}>
                          {u}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </>
            )}
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            <TouchableOpacity style={styles.saveBtn} onPress={handleSave} activeOpacity={0.85}>
              <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
              <Text style={styles.saveBtnText}>Save Changes</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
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
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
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
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 2,
    elevation: 1,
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
    paddingTop: 16,
    paddingBottom: 12,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
    marginBottom: 14,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  half: {
    flex: 1,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  segBtnActive: {
    backgroundColor: '#fff1f2',
    borderColor: '#e11d48',
  },
  segText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
  },
  segTextActive: {
    color: '#e11d48',
    fontWeight: '700',
  },
  unitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  unitLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  unitSwitch: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 9,
    padding: 3,
  },
  unitBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 7,
  },
  unitBtnActive: {
    backgroundColor: '#ffffff',
  },
  unitBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  unitBtnTextActive: {
    color: '#0f172a',
    fontWeight: '700',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e11d48',
    paddingVertical: 13,
    borderRadius: 12,
    gap: 8,
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
});
