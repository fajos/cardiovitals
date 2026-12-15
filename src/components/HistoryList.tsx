import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useHealth } from '../context/HealthContext';
import { useTheme } from '../context/ThemeContext';
import { BP_STAGES, exportRecordsToCSVNative } from '../utils/healthCalculations';
import { BPStage, BloodPressureRecord } from '../types';

export const HistoryList: React.FC = () => {
  const { colors, isDark } = useTheme();
  const { bpRecords, deleteBPRecord } = useHealth();
  const [filterStage, setFilterStage] = useState<BPStage | 'all'>('all');

  const filtered = bpRecords.filter((r) => {
    if (filterStage !== 'all' && r.stage !== filterStage) return false;
    return true;
  });

  const handleDelete = (id: string) => {
    Alert.alert('Delete Record', 'Are you sure you want to remove this reading?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteBPRecord(id) },
    ]);
  };

  const handleExportCSV = async () => {
    if (bpRecords.length === 0) {
      Alert.alert('No Records', 'There are no blood pressure records to export yet.');
      return;
    }
    try {
      await exportRecordsToCSVNative(bpRecords);
    } catch (e: any) {
      Alert.alert('Export Failed', e.message || 'Unable to generate CSV file.');
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Action Bar */}
      <View style={[styles.topBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View>
          <Text style={[styles.topTitle, { color: colors.text }]}>Measurement Journal</Text>
          <Text style={[styles.topSub, { color: colors.textMuted }]}>
            {bpRecords.length} {bpRecords.length === 1 ? 'Reading' : 'Readings'} Recorded
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.exportBtn, { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder }]}
          onPress={handleExportCSV}
          activeOpacity={0.7}
        >
          <Ionicons name="share-outline" size={16} color={colors.accent} />
          <Text style={[styles.exportBtnText, { color: colors.accent }]}>Share CSV</Text>
        </TouchableOpacity>
      </View>

      {/* Filter Chips */}
      <View style={styles.chipsScroll}>
        <TouchableOpacity
          style={[
            styles.chip,
            { backgroundColor: colors.card, borderColor: colors.border },
            filterStage === 'all' && { backgroundColor: isDark ? '#f8fafc' : '#0f172a', borderColor: isDark ? '#f8fafc' : '#0f172a' },
          ]}
          onPress={() => setFilterStage('all')}
        >
          <Text
            style={[
              styles.chipText,
              { color: colors.textMuted },
              filterStage === 'all' && { color: isDark ? '#0f172a' : '#ffffff' },
            ]}
          >
            All ({bpRecords.length})
          </Text>
        </TouchableOpacity>
        {(['normal', 'elevated', 'stage1', 'stage2', 'crisis', 'hypotension'] as const).map((s) => {
          const count = bpRecords.filter((r) => r.stage === s).length;
          return (
            <TouchableOpacity
              key={s}
              style={[
                styles.chip,
                { backgroundColor: colors.card, borderColor: colors.border },
                filterStage === s && { backgroundColor: isDark ? '#f8fafc' : '#0f172a', borderColor: isDark ? '#f8fafc' : '#0f172a' },
              ]}
              onPress={() => setFilterStage(s)}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: colors.textMuted },
                  filterStage === s && { color: isDark ? '#0f172a' : '#ffffff' },
                ]}
              >
                {BP_STAGES[s].label.split(' ')[0]} ({count})
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Records List or Empty State */}
      {filtered.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.emptyIconCircle, { backgroundColor: colors.cardAlt }]}>
            <Ionicons name="journal-outline" size={36} color={colors.textFaint} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            {bpRecords.length === 0
              ? 'No Blood Pressure Readings'
              : 'No Readings in this Category'}
          </Text>
          <Text style={[styles.emptySub, { color: colors.textMuted }]}>
            {bpRecords.length === 0
              ? 'Tap the "+ Log" button at the top of the screen to add your first systolic & diastolic reading.'
              : 'Try selecting "All" or choosing another stage filter to see your history.'}
          </Text>
        </View>
      ) : (
        <View style={styles.listContent}>
          {filtered.map((item) => {
            const stageInfo = BP_STAGES[item.stage];
            const date = new Date(item.timestamp);

            return (
              <View key={item.id} style={[styles.recordCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.cardLeft}>
                  <View style={[styles.stageStrip, { backgroundColor: stageInfo.color }]} />
                  <View style={styles.recordInfo}>
                    <View style={styles.recordValuesRow}>
                      <Text style={[styles.recordPressure, { color: colors.text }]}>
                        {item.systolic}/{item.diastolic}
                      </Text>
                      <Text style={[styles.recordUnit, { color: colors.textFaint }]}>mmHg</Text>
                      <View style={[styles.pulseTag, { backgroundColor: colors.accentSoft }]}>
                        <Ionicons name="heart" size={12} color={colors.accent} />
                        <Text style={[styles.pulseText, { color: colors.accent }]}>{item.pulse} BPM</Text>
                      </View>
                    </View>

                    <View style={styles.metaRow}>
                      <View style={[styles.stageBadge, { backgroundColor: stageInfo.bgColor }]}>
                        <Text style={[styles.stageBadgeText, { color: stageInfo.textColor }]}>
                          {stageInfo.label}
                        </Text>
                      </View>
                      <Text style={[styles.dateText, { color: colors.textMuted }]}>
                        {date.toLocaleDateString([], { month: 'short', day: 'numeric' })} ·{' '}
                        {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </Text>
                      <Text style={[styles.armText, { color: colors.textFaint }]}>
                        · {item.arm} arm, {item.position}
                      </Text>
                    </View>

                    {item.tags && item.tags.length > 0 && (
                      <View style={styles.tagsRow}>
                        {item.tags.map((tag) => (
                          <View key={tag} style={[styles.tagPill, { backgroundColor: colors.cardAlt }]}>
                            <Text style={[styles.tagText, { color: colors.textSecondary }]}>{tag}</Text>
                          </View>
                        ))}
                      </View>
                    )}

                    {item.notes ? <Text style={[styles.notesText, { color: colors.textMuted }]}>"{item.notes}"</Text> : null}
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => handleDelete(item.id)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="trash-outline" size={16} color={colors.textFaint} />
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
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
  topBar: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  topTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  topSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 6,
  },
  exportBtnText: {
    color: '#e11d48',
    fontSize: 12,
    fontWeight: '700',
  },
  chipsScroll: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  chip: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  chipActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  chipTextActive: {
    color: '#ffffff',
  },
  listContent: {
    gap: 10,
  },
  recordCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 4,
    elevation: 1,
  },
  cardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  stageStrip: {
    width: 4,
    height: 48,
    borderRadius: 2,
  },
  recordInfo: {
    flex: 1,
  },
  recordValuesRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  recordPressure: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
  },
  recordUnit: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: '600',
  },
  pulseTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 8,
    backgroundColor: '#fff1f2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  pulseText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#e11d48',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  stageBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  stageBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  dateText: {
    fontSize: 11,
    color: '#94a3b8',
  },
  armText: {
    fontSize: 10,
    color: '#94a3b8',
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 6,
  },
  tagPill: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  tagText: {
    fontSize: 9,
    color: '#64748b',
    fontWeight: '600',
  },
  notesText: {
    fontSize: 11,
    color: '#475569',
    fontStyle: 'italic',
    marginTop: 4,
  },
  deleteBtn: {
    padding: 8,
  },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 20,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
});
