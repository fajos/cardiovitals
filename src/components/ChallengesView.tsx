import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useHealth } from '../context/HealthContext';
import { useTheme } from '../context/ThemeContext';
import { HealthChallenge } from '../types';

export const ChallengesView: React.FC = () => {
  const { colors, isDark } = useTheme();
  const {
    challenges,
    bpRecords,
    waterRecords,
    userProfile,
    toggleChallengeDay,
    toggleChallengeActive,
    addCustomChallenge,
  } = useHealth();

  const [activeTab, setActiveTab] = useState<'routine' | 'explore'>('routine');
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'habit' | 'diet' | 'activity' | 'mind'>('all');
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customCat, setCustomCat] = useState<HealthChallenge['category']>('habit');

  const todayStr = new Date().toISOString().split('T')[0];

  // Build the last 7 days for visual weekly check-in dots
  const last7Days = useMemo(() => {
    const days: { dateStr: string; letter: string; isToday: boolean }[] = [];
    const dayLetters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push({
        dateStr: d.toISOString().split('T')[0],
        letter: dayLetters[d.getDay()],
        isToday: i === 0,
      });
    }
    return days;
  }, []);

  // Smart vitals auto-sync hints for today
  const loggedBpToday = useMemo(
    () => bpRecords.some((r) => r.timestamp.startsWith(todayStr)),
    [bpRecords, todayStr]
  );
  const todayWaterMl = useMemo(() => {
    const rec = waterRecords.find((w) => w.date === todayStr);
    return rec ? rec.totalMl : 0;
  }, [waterRecords, todayStr]);

  const getAutoSyncHint = (ch: HealthChallenge): string | null => {
    const lower = ch.title.toLowerCase();
    if (lower.includes('water') && todayWaterMl >= (userProfile.targetWaterMl || 2000)) {
      return `Goal reached (${todayWaterMl} ml logged today)`;
    }
    if ((lower.includes('blood pressure') || lower.includes('bp')) && loggedBpToday) {
      return 'BP reading logged today';
    }
    return null;
  };

  const getIcon = (name: string): any => {
    switch (name) {
      case 'moon':
        return 'moon';
      case 'water':
        return 'water';
      case 'walk':
        return 'walk';
      case 'nutrition':
        return 'nutrition';
      case 'flame':
        return 'flame';
      case 'ban':
        return 'ban';
      case 'wine':
        return 'wine';
      case 'ice-cream':
        return 'ice-cream';
      case 'cafe':
        return 'cafe';
      case 'heart':
        return 'heart';
      case 'happy':
        return 'happy';
      case 'warning':
        return 'warning';
      case 'medkit':
        return 'medkit';
      default:
        return 'sparkles';
    }
  };

  const activeChallenges = challenges.filter((c) => c.active);
  const completedActiveToday = activeChallenges.filter((c) =>
    c.completedDates.includes(todayStr)
  ).length;
  const activePct =
    activeChallenges.length > 0
      ? Math.round((completedActiveToday / activeChallenges.length) * 100)
      : 0;

  const exploreFiltered = challenges.filter(
    (ch) => selectedCategory === 'all' || ch.category === selectedCategory
  );

  const handleCreateCustom = () => {
    if (!customTitle.trim()) return;
    addCustomChallenge(customTitle, customDesc, customCat);
    setCustomTitle('');
    setCustomDesc('');
    setCustomCat('habit');
    setCustomModalOpen(false);
    setActiveTab('routine');
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Daily Progress Hero Banner */}
      <View style={styles.banner}>
        <View style={styles.bannerTop}>
          <View style={styles.bannerLeft}>
            <Text style={styles.bannerTag}>HEART HABIT TRACKER</Text>
            <Text style={styles.bannerTitle}>Daily Cardiovascular Routine</Text>
          </View>
          <TouchableOpacity
            style={styles.customBtn}
            onPress={() => setCustomModalOpen(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="add" size={16} color="#ea580c" />
            <Text style={styles.customBtnText}>Custom</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.progressRow}>
          <Text style={styles.progressLabel}>
            {completedActiveToday} of {activeChallenges.length} active habits done today
          </Text>
          <Text style={styles.progressPct}>{activePct}%</Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${activePct}%` }]} />
        </View>
      </View>

      {/* Top Segmented Switch: My Routine vs Explore Library */}
      <View style={[styles.tabSwitch, { backgroundColor: colors.pillBg }]}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'routine' && [styles.tabBtnActive, { backgroundColor: colors.pillActiveBg }]]}
          onPress={() => setActiveTab('routine')}
        >
          <Text style={[styles.tabBtnText, { color: colors.textMuted }, activeTab === 'routine' && { color: colors.text }]}>
            My Routine ({activeChallenges.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'explore' && [styles.tabBtnActive, { backgroundColor: colors.pillActiveBg }]]}
          onPress={() => setActiveTab('explore')}
        >
          <Text style={[styles.tabBtnText, { color: colors.textMuted }, activeTab === 'explore' && { color: colors.text }]}>
            Explore Library ({challenges.length})
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'routine' ? (
        activeChallenges.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.emptyIcon, { backgroundColor: isDark ? '#431407' : '#fff7ed' }]}>
              <Ionicons name="sparkles-outline" size={32} color="#ea580c" />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>Build Your Focused Routine</Text>
            <Text style={[styles.emptySub, { color: colors.textMuted }]}>
              Pick 3–5 habits from the Explore Library that fit your lifestyle, or create your own custom routine.
            </Text>
            <TouchableOpacity
              style={styles.emptyActionBtn}
              onPress={() => setActiveTab('explore')}
            >
              <Text style={styles.emptyActionText}>Browse 13 Heart Routines</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.listCol}>
            {activeChallenges.map((ch) => {
              const isDoneToday = ch.completedDates.includes(todayStr);
              const syncHint = getAutoSyncHint(ch);

              return (
                <View
                  key={ch.id}
                  style={[
                    styles.routineCard,
                    { backgroundColor: colors.card, borderColor: colors.border },
                    isDoneToday && { backgroundColor: isDark ? '#052e16' : '#f0fdf4', borderColor: isDark ? '#166534' : '#bbf7d0' },
                  ]}
                >
                  <View style={styles.cardTopRow}>
                    <View
                      style={[
                        styles.iconBox,
                        { backgroundColor: colors.accentSoft },
                        isDoneToday && { backgroundColor: isDark ? '#064e3b' : '#d1fae5' },
                      ]}
                    >
                      <Ionicons
                        name={getIcon(ch.iconName)}
                        size={19}
                        color={isDoneToday ? '#10b981' : colors.accent}
                      />
                    </View>
                    <View style={styles.cardTextCol}>
                      <Text style={[styles.challengeTitle, { color: colors.text }]} numberOfLines={1}>
                        {ch.title}
                      </Text>
                      <Text style={[styles.challengeDesc, { color: colors.textMuted }]} numberOfLines={2}>
                        {ch.description}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.removeBtn}
                      onPress={() => toggleChallengeActive(ch.id)}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="remove-circle-outline" size={18} color={colors.textFaint} />
                    </TouchableOpacity>
                  </View>

                  {syncHint && (
                    <View style={[styles.syncPill, { backgroundColor: isDark ? '#0c4a6e' : '#e0f2fe' }]}>
                      <Ionicons name="pulse" size={12} color={isDark ? '#38bdf8' : '#0284c7'} />
                      <Text style={[styles.syncPillText, { color: isDark ? '#bae6fd' : '#0369a1' }]}>{syncHint}</Text>
                    </View>
                  )}

                  {/* 7-Day Visual Dot Trail */}
                  <View style={[styles.weekRow, { backgroundColor: colors.cardAlt }]}>
                    {last7Days.map((d) => {
                      const done = ch.completedDates.includes(d.dateStr);
                      return (
                        <View key={d.dateStr} style={styles.dayCol}>
                          <Text style={[styles.dayLetter, { color: colors.textFaint }, d.isToday && { color: colors.text, fontWeight: '900' }]}>
                            {d.letter}
                          </Text>
                          <View
                            style={[
                              styles.dayDot,
                              { backgroundColor: colors.card, borderColor: colors.border },
                              done && styles.dayDotDone,
                              d.isToday && !done && styles.dayDotTodayRing,
                            ]}
                          >
                            {done && <Ionicons name="checkmark" size={11} color="#ffffff" />}
                          </View>
                        </View>
                      );
                    })}
                  </View>

                  {/* Bottom Streak + Check In */}
                  <View style={styles.cardBottomRow}>
                    <View style={styles.streakBox}>
                      <Ionicons name="flame" size={14} color="#f97316" />
                      <Text style={[styles.streakText, { color: colors.textSecondary }]}>{ch.currentStreak} day streak</Text>
                    </View>

                    <TouchableOpacity
                      style={[
                        styles.checkBtn,
                        { backgroundColor: isDark ? '#064e3b' : '#ecfdf5', borderColor: isDark ? '#059669' : '#a7f3d0' },
                        isDoneToday && styles.checkBtnDone,
                      ]}
                      onPress={() => toggleChallengeDay(ch.id, todayStr)}
                      activeOpacity={0.75}
                    >
                      <Ionicons
                        name={isDoneToday ? 'checkmark-circle' : 'checkmark-circle-outline'}
                        size={16}
                        color={isDoneToday ? '#ffffff' : '#10b981'}
                      />
                      <Text style={[styles.checkBtnText, { color: isDark ? '#6ee7b7' : '#059669' }, isDoneToday && styles.checkBtnTextDone]}>
                        {isDoneToday ? 'Completed' : 'Check In'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )
      ) : (
        /* EXPLORE LIBRARY TAB */
        <>
          <View style={styles.categoryRow}>
            {(['all', 'habit', 'diet', 'activity', 'mind'] as const).map((cat) => (
              <TouchableOpacity
                key={cat}
                style={[
                  styles.catPill,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  selectedCategory === cat && { backgroundColor: isDark ? '#f8fafc' : '#0f172a', borderColor: isDark ? '#f8fafc' : '#0f172a' },
                ]}
                onPress={() => setSelectedCategory(cat)}
              >
                <Text
                  style={[
                    styles.catText,
                    { color: colors.textMuted },
                    selectedCategory === cat && { color: isDark ? '#0f172a' : '#ffffff' },
                  ]}
                >
                  {cat === 'all' ? 'All' : cat.charAt(0).toUpperCase() + cat.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.listCol}>
            {exploreFiltered.map((ch) => (
              <View key={ch.id} style={[styles.exploreCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={[styles.iconBox, { backgroundColor: colors.accentSoft }]}>
                  <Ionicons name={getIcon(ch.iconName)} size={19} color={colors.accent} />
                </View>
                <View style={styles.cardTextCol}>
                  <Text style={[styles.challengeTitle, { color: colors.text }]} numberOfLines={1}>
                    {ch.title}
                  </Text>
                  <Text style={[styles.challengeDesc, { color: colors.textMuted }]} numberOfLines={2}>
                    {ch.description}
                  </Text>
                </View>
                <TouchableOpacity
                  style={[
                    styles.joinBtn,
                    ch.active && { backgroundColor: isDark ? '#064e3b' : '#ecfdf5', borderColor: isDark ? '#059669' : '#a7f3d0', borderWidth: 1 },
                  ]}
                  onPress={() => toggleChallengeActive(ch.id)}
                  activeOpacity={0.75}
                >
                  <Ionicons
                    name={ch.active ? 'checkmark' : 'add'}
                    size={15}
                    color={ch.active ? '#10b981' : '#ffffff'}
                  />
                  <Text style={[styles.joinBtnText, ch.active && { color: isDark ? '#6ee7b7' : '#059669' }]}>
                    {ch.active ? 'Added' : 'Join'}
                  </Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        </>
      )}

      {/* Custom Habit Modal */}
      <Modal
        visible={customModalOpen}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setCustomModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Create Custom Heart Habit</Text>
              <TouchableOpacity onPress={() => setCustomModalOpen(false)}>
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Habit Title</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
              placeholder="e.g. Evening 20-min walk, No salty snacks"
              placeholderTextColor={colors.textFaint}
              value={customTitle}
              onChangeText={setCustomTitle}
            />

            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Goal / Why (Optional)</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
              placeholder="e.g. Keeps evening blood pressure steady"
              placeholderTextColor={colors.textFaint}
              value={customDesc}
              onChangeText={setCustomDesc}
            />

            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Category</Text>
            <View style={styles.categoryRow}>
              {(['habit', 'diet', 'activity', 'mind'] as const).map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[
                    styles.catPill,
                    { backgroundColor: colors.cardAlt, borderColor: colors.border },
                    customCat === cat && { backgroundColor: isDark ? '#f8fafc' : '#0f172a', borderColor: isDark ? '#f8fafc' : '#0f172a' },
                  ]}
                  onPress={() => setCustomCat(cat)}
                >
                  <Text
                    style={[
                      styles.catText,
                      { color: colors.textMuted },
                      customCat === cat && { color: isDark ? '#0f172a' : '#ffffff' },
                    ]}
                  >
                    {cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              style={styles.createBtn}
              onPress={handleCreateCustom}
              activeOpacity={0.85}
            >
              <Text style={styles.createBtnText}>Add to My Routine</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
    gap: 14,
  },
  banner: {
    backgroundColor: '#ea580c',
    borderRadius: 22,
    padding: 18,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  bannerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  bannerLeft: {
    flex: 1,
    minWidth: 0,
  },
  bannerTag: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#fed7aa',
    letterSpacing: 0.6,
  },
  bannerTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#ffffff',
    marginTop: 2,
  },
  customBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 3,
    flexShrink: 0,
  },
  customBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#ea580c',
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.92)',
  },
  progressPct: {
    fontSize: 13,
    fontWeight: '900',
    color: '#ffffff',
  },
  progressTrack: {
    height: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 4,
  },
  tabSwitch: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderRadius: 12,
    padding: 3,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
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
  tabBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#64748b',
  },
  tabBtnTextActive: {
    color: '#0f172a',
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  catPill: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  catPillActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  catText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  catTextActive: {
    color: '#ffffff',
  },
  listCol: {
    gap: 10,
  },
  routineCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  routineCardDone: {
    borderColor: '#a7f3d0',
    backgroundColor: '#f0fdf4',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#fff1f2',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconBoxDone: {
    backgroundColor: '#dcfce7',
  },
  cardTextCol: {
    flex: 1,
    minWidth: 0,
  },
  challengeTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  challengeDesc: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 2,
    lineHeight: 16,
  },
  removeBtn: {
    padding: 4,
    flexShrink: 0,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 5,
  },
  syncPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#0369a1',
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  dayCol: {
    alignItems: 'center',
    gap: 4,
  },
  dayLetter: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94a3b8',
  },
  dayLetterToday: {
    color: '#0f172a',
    fontWeight: '900',
  },
  dayDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDotDone: {
    backgroundColor: '#10b981',
  },
  dayDotTodayRing: {
    borderWidth: 2,
    borderColor: '#ea580c',
    backgroundColor: '#ffffff',
  },
  cardBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  streakBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  streakText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748b',
  },
  checkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    gap: 5,
  },
  checkBtnDone: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  checkBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#059669',
  },
  checkBtnTextDone: {
    color: '#ffffff',
  },
  exploreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  joinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    gap: 3,
    flexShrink: 0,
  },
  joinBtnActive: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  joinBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#ffffff',
  },
  joinBtnTextActive: {
    color: '#059669',
  },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#fff7ed',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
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
    marginBottom: 16,
  },
  emptyActionBtn: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  emptyActionText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 32,
    gap: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    marginTop: 4,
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
  },
  createBtn: {
    backgroundColor: '#ea580c',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
  },
  createBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
});
