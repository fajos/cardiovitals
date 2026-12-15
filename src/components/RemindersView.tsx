import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Switch,
  Modal,
  TextInput,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useHealth } from '../context/HealthContext';
import { useTheme } from '../context/ThemeContext';
import { ReminderItem } from '../types';
import {
  getAlarmPermissionStatus,
  requestAlarmPermissions,
  scheduleTestAlarm,
  syncAlarmsWithOS,
} from '../utils/alarmScheduler';

export const RemindersView: React.FC = () => {
  const { colors, isDark } = useTheme();
  const { reminders, toggleReminder, addReminder, deleteReminder } = useHealth();
  const [showAddModal, setShowAddModal] = useState(false);
  const [permStatus, setPermStatus] = useState<'granted' | 'denied' | 'undetermined' | 'web'>('undetermined');
  const [testingAlarm, setTestingAlarm] = useState(false);

  const [type, setType] = useState<ReminderItem['type']>('bp');
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('08:00');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [notes, setNotes] = useState('');

  const daysLabel = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  useEffect(() => {
    getAlarmPermissionStatus().then(setPermStatus);
  }, []);

  const handleEnablePermissions = async () => {
    const granted = await requestAlarmPermissions();
    const next = await getAlarmPermissionStatus();
    setPermStatus(next);
    if (granted) {
      const count = await syncAlarmsWithOS(reminders);
      Alert.alert('Alarms Active', `Notifications enabled! ${count} recurring alarm trigger(s) scheduled.`);
    } else {
      Alert.alert(
        'Permission Required',
        'Please enable notifications for CardioVitals Pro in your phone Settings so alarms can ring.'
      );
    }
  };

  const handleTestAlarm = async () => {
    setTestingAlarm(true);
    try {
      const ok = await scheduleTestAlarm();
      const next = await getAlarmPermissionStatus();
      setPermStatus(next);
      if (ok) {
        Alert.alert('Test Alarm Scheduled', 'A real CardioVitals alarm notification will arrive in 5 seconds.');
      } else {
        Alert.alert(
          'Notifications Unavailable',
          'Allow notification permissions on your device to receive real alarms.'
        );
      }
    } finally {
      setTestingAlarm(false);
    }
  };

  const handleToggle = async (rem: ReminderItem) => {
    if (!rem.enabled && permStatus !== 'granted' && permStatus !== 'web') {
      const granted = await requestAlarmPermissions();
      setPermStatus(granted ? 'granted' : 'denied');
    }
    toggleReminder(rem.id);
  };

  const toggleDay = (day: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  const handleCreate = async () => {
    if (!title.trim()) return;
    if (permStatus !== 'granted' && permStatus !== 'web') {
      const granted = await requestAlarmPermissions();
      setPermStatus(granted ? 'granted' : 'denied');
    }
    addReminder({
      type,
      title: title.trim(),
      time,
      daysOfWeek: daysOfWeek.length > 0 ? daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
      enabled: true,
      notes: notes.trim() || undefined,
    });
    setTitle('');
    setNotes('');
    setShowAddModal(false);
  };

  const getTypeIcon = (t: ReminderItem['type']): any => {
    switch (t) {
      case 'bp':
        return 'pulse';
      case 'medication':
        return 'medkit';
      case 'water':
        return 'water';
      default:
        return 'alarm';
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Header */}
      <View style={[styles.headerBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.headerTextCol}>
          <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>Alarms & Reminders</Text>
          <Text style={[styles.headerSub, { color: colors.textMuted }]} numberOfLines={1}>Real device alerts for BP, pills & water</Text>
        </View>

        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => setShowAddModal(true)}
          activeOpacity={0.8}
        >
          <Ionicons name="add" size={16} color="#ffffff" />
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      {/* Notification Permission & Test Bar */}
      <View style={[styles.statusBanner, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.statusLeft}>
          <Ionicons
            name={permStatus === 'granted' ? 'notifications' : 'notifications-off-outline'}
            size={18}
            color={permStatus === 'granted' ? '#16a34a' : '#d97706'}
          />
          <Text style={[styles.statusText, { color: colors.textSecondary }]}>
            {permStatus === 'granted'
              ? 'Device notifications enabled'
              : permStatus === 'web'
              ? 'Alarms fire on mobile devices'
              : 'Notifications not yet enabled'}
          </Text>
        </View>
        {permStatus === 'granted' ? (
          __DEV__ ? (
            <TouchableOpacity
              style={[styles.testAlarmBtn, { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder }]}
              onPress={handleTestAlarm}
              disabled={testingAlarm}
              activeOpacity={0.75}
            >
              <Text style={[styles.testAlarmBtnText, { color: colors.accent }]}>{testingAlarm ? 'Sending...' : 'Test (5s)'}</Text>
            </TouchableOpacity>
          ) : null
        ) : permStatus !== 'web' ? (
          <TouchableOpacity
            style={styles.enablePermBtn}
            onPress={handleEnablePermissions}
            activeOpacity={0.75}
          >
            <Text style={styles.enablePermBtnText}>Enable</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Reminders List */}
      <View style={styles.remindersList}>
        {reminders.map((rem) => (
          <View
            key={rem.id}
            style={[
              styles.remCard,
              { backgroundColor: colors.card, borderColor: colors.border },
              !rem.enabled && styles.remCardDisabled,
            ]}
          >
            <View style={styles.remLeft}>
              <View style={[styles.iconCircle, { backgroundColor: colors.accentSoft }]}>
                <Ionicons name={getTypeIcon(rem.type)} size={18} color={colors.accent} />
              </View>

              <View style={styles.remDetails}>
                <Text style={[styles.remTime, { color: colors.text }]}>{rem.time}</Text>
                <Text style={[styles.remTitle, { color: colors.textSecondary }]} numberOfLines={2}>
                  {rem.title}
                </Text>
                <Text style={[styles.remRepeat, { color: colors.textMuted }]} numberOfLines={2}>
                  {rem.daysOfWeek.length === 7
                    ? 'Every day'
                    : rem.daysOfWeek.map((d) => daysLabel[d]).join(', ')}
                  {rem.notes ? ` • ${rem.notes}` : ''}
                </Text>
              </View>
            </View>

            <View style={styles.remActions}>
              <Switch
                value={rem.enabled}
                onValueChange={() => handleToggle(rem)}
                trackColor={{ false: isDark ? '#334155' : '#cbd5e1', true: isDark ? '#881337' : '#fecdd3' }}
                thumbColor={rem.enabled ? '#e11d48' : '#94a3b8'}
              />
              <TouchableOpacity
                onPress={() => deleteReminder(rem.id)}
                style={styles.trashBtn}
              >
                <Ionicons name="trash-outline" size={16} color={colors.textFaint} />
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </View>

      {/* Add Modal */}
      {showAddModal && (
        <Modal visible={true} transparent={true} animationType="slide" onRequestClose={() => setShowAddModal(false)}>
          <KeyboardAvoidingView
            style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
              <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>Create Health Alarm</Text>
                <TouchableOpacity onPress={() => setShowAddModal(false)}>
                  <Ionicons name="close" size={20} color={colors.textMuted} />
                </TouchableOpacity>
              </View>

              <View style={styles.modalBody}>
                {/* Type pills */}
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Category:</Text>
                <View style={styles.typeRow}>
                  {(['bp', 'medication', 'water', 'sugar'] as const).map((t) => (
                    <TouchableOpacity
                      key={t}
                      style={[
                        styles.typePill,
                        { backgroundColor: colors.cardAlt, borderColor: colors.border },
                        type === t && { backgroundColor: isDark ? '#f8fafc' : '#0f172a', borderColor: isDark ? '#f8fafc' : '#0f172a' },
                      ]}
                      onPress={() => setType(t)}
                    >
                      <Text
                        style={[
                          styles.typePillText,
                          { color: colors.textMuted },
                          type === t && { color: isDark ? '#0f172a' : '#ffffff' },
                        ]}
                      >
                        {t.toUpperCase()}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Title */}
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Title / Pill Name:</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                  placeholder="e.g. Morning Blood Pressure Log"
                  placeholderTextColor={colors.textFaint}
                  value={title}
                  onChangeText={setTitle}
                />

                {/* Time */}
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Time (HH:MM):</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                  placeholder="08:00"
                  placeholderTextColor={colors.textFaint}
                  value={time}
                  onChangeText={setTime}
                />

                {/* Repeat days */}
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Repeat Days:</Text>
                <View style={styles.daysRow}>
                  {daysLabel.map((d, idx) => {
                    const isSelected = daysOfWeek.includes(idx);
                    return (
                      <TouchableOpacity
                        key={d}
                        style={[
                          styles.dayCircle,
                          { backgroundColor: colors.cardAlt, borderColor: colors.border },
                          isSelected && styles.dayCircleActive,
                        ]}
                        onPress={() => toggleDay(idx)}
                      >
                        <Text style={[styles.dayText, { color: colors.textMuted }, isSelected && styles.dayTextActive]}>
                          {d}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Notes */}
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Notes (Optional):</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                  placeholder="e.g. take with a glass of water"
                  placeholderTextColor={colors.textFaint}
                  value={notes}
                  onChangeText={setNotes}
                />
              </View>

              <View style={[styles.modalFooter, { borderTopColor: colors.border }]}>
                <TouchableOpacity style={styles.saveBtn} onPress={handleCreate}>
                  <Text style={styles.saveBtnText}>Save Alarm</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 110,
    gap: 12,
  },
  headerBar: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#f1f5f9',
    gap: 10,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  headerSub: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 1,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e11d48',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 4,
    flexShrink: 0,
  },
  addBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  statusBanner: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    flexShrink: 1,
  },
  testAlarmBtn: {
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    flexShrink: 0,
  },
  testAlarmBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284c7',
  },
  enablePermBtn: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fcd34d',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    flexShrink: 0,
  },
  enablePermBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#b45309',
  },
  remindersList: {
    gap: 10,
  },
  remCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  remCardDisabled: {
    opacity: 0.6,
  },
  remLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#fff1f2',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  remDetails: {
    flex: 1,
    minWidth: 0,
  },
  remTime: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
  },
  remTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginTop: 1,
  },
  remRepeat: {
    fontSize: 10.5,
    color: '#94a3b8',
    marginTop: 2,
    lineHeight: 14,
  },
  remActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  trashBtn: {
    padding: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  modalHeader: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  modalBody: {
    padding: 20,
    gap: 10,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  typeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  typePill: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    paddingVertical: 7,
    alignItems: 'center',
    borderRadius: 10,
  },
  typePillActive: {
    backgroundColor: '#e11d48',
  },
  typePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
  },
  typePillTextActive: {
    color: '#ffffff',
  },
  textInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12,
    color: '#0f172a',
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleActive: {
    backgroundColor: '#0f172a',
  },
  dayText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b',
  },
  dayTextActive: {
    color: '#ffffff',
  },
  modalFooter: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  saveBtn: {
    backgroundColor: '#e11d48',
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
});
