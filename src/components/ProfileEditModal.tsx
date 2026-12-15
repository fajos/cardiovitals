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
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Edit Health Profile</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <Ionicons name="close" size={20} color="#64748b" />
            </TouchableOpacity>
          </View>

          {/* Segmented Tabs */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tabBtn, section === 'personal' && styles.tabBtnActive]}
              onPress={() => setSection('personal')}
            >
              <Text style={[styles.tabText, section === 'personal' && styles.tabTextActive]}>
                Personal Info
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, section === 'targets' && styles.tabBtnActive]}
              onPress={() => setSection('targets')}
            >
              <Text style={[styles.tabText, section === 'targets' && styles.tabTextActive]}>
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
                <Text style={styles.label}>Full Name</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="Enter your name"
                  placeholderTextColor="#94a3b8"
                />

                <View style={styles.row}>
                  <View style={styles.half}>
                    <Text style={styles.label}>Age (Years)</Text>
                    <TextInput
                      style={styles.input}
                      value={age}
                      onChangeText={setAge}
                      keyboardType="number-pad"
                      placeholder="45"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={styles.half}>
                    <Text style={styles.label}>Height (cm)</Text>
                    <TextInput
                      style={styles.input}
                      value={heightCm}
                      onChangeText={setHeightCm}
                      keyboardType="decimal-pad"
                      placeholder="175"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                </View>

                <Text style={styles.label}>Biological Sex</Text>
                <View style={styles.segmentRow}>
                  {(['male', 'female', 'other'] as const).map((g) => (
                    <TouchableOpacity
                      key={g}
                      style={[styles.segBtn, gender === g && styles.segBtnActive]}
                      onPress={() => setGender(g)}
                    >
                      <Text style={[styles.segText, gender === g && styles.segTextActive]}>
                        {g === 'male' ? 'Male' : g === 'female' ? 'Female' : 'Other'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Target Weight (kg)</Text>
                <TextInput
                  style={styles.input}
                  value={targetWeightKg}
                  onChangeText={setTargetWeightKg}
                  keyboardType="decimal-pad"
                  placeholder="75"
                  placeholderTextColor="#94a3b8"
                />
              </>
            ) : (
              <>
                <View style={styles.row}>
                  <View style={styles.half}>
                    <Text style={styles.label}>Target Systolic (mmHg)</Text>
                    <TextInput
                      style={styles.input}
                      value={targetSystolic}
                      onChangeText={setTargetSystolic}
                      keyboardType="number-pad"
                      placeholder="120"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={styles.half}>
                    <Text style={styles.label}>Target Diastolic (mmHg)</Text>
                    <TextInput
                      style={styles.input}
                      value={targetDiastolic}
                      onChangeText={setTargetDiastolic}
                      keyboardType="number-pad"
                      placeholder="80"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                </View>

                <View style={styles.row}>
                  <View style={styles.half}>
                    <Text style={styles.label}>Daily Steps Goal</Text>
                    <TextInput
                      style={styles.input}
                      value={targetSteps}
                      onChangeText={setTargetSteps}
                      keyboardType="number-pad"
                      placeholder="8000"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={styles.half}>
                    <Text style={styles.label}>Water Goal (ml)</Text>
                    <TextInput
                      style={styles.input}
                      value={targetWaterMl}
                      onChangeText={setTargetWaterMl}
                      keyboardType="number-pad"
                      placeholder="2000"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                </View>

                <View style={styles.unitRow}>
                  <Text style={styles.unitLabel}>Blood Glucose Unit</Text>
                  <View style={styles.unitSwitch}>
                    {(['mg/dL', 'mmol/L'] as const).map((u) => (
                      <TouchableOpacity
                        key={u}
                        style={[styles.unitBtn, glucoseUnit === u && styles.unitBtnActive]}
                        onPress={() => setGlucoseUnit(u)}
                      >
                        <Text style={[styles.unitBtnText, glucoseUnit === u && styles.unitBtnTextActive]}>
                          {u}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <View style={styles.unitRow}>
                  <Text style={styles.unitLabel}>Weight Display Unit</Text>
                  <View style={styles.unitSwitch}>
                    {(['kg', 'lbs'] as const).map((u) => (
                      <TouchableOpacity
                        key={u}
                        style={[styles.unitBtn, weightUnit === u && styles.unitBtnActive]}
                        onPress={() => setWeightUnit(u)}
                      >
                        <Text style={[styles.unitBtnText, weightUnit === u && styles.unitBtnTextActive]}>
                          {u}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </>
            )}
          </ScrollView>

          <View style={styles.footer}>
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
