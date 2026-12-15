import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { updateProfile as firebaseUpdateProfile } from 'firebase/auth';
import { UniversalStorage } from '../utils/storage';
import { syncAlarmsWithOS } from '../utils/alarmScheduler';
import { useAuth } from './AuthContext';
import { useSubscription } from './SubscriptionContext';
import {
  CloudHealthPayload,
  fetchCloudHealthData,
  fetchUserAccountProfile,
  isPlaceholderName,
  mergeHealthPayloads,
  pushCloudHealthData,
  resolvePreferredName,
  saveUserAccountProfile,
  subscribeToCloudHealthData,
} from '../utils/cloudSync';
import {
  BloodPressureRecord,
  HeartRateRecord,
  BloodSugarRecord,
  WeightRecord,
  CholesterolRecord,
  WaterDayRecord,
  StepDayRecord,
  HealthChallenge,
  ReminderItem,
  InsightArticle,
  UserProfile,
  MedicationItem,
} from '../types';
import {
  DEFAULT_USER_PROFILE,
  PREDEFINED_CHALLENGES,
  PREDEFINED_REMINDERS,
  INSIGHT_ARTICLES,
  generateSeedData,
} from '../utils/seedData';
import {
  classifyBloodPressure,
  classifyBloodSugar,
  calculateBMI,
  classifyCholesterol,
} from '../utils/healthCalculations';

interface HealthContextType {
  bpRecords: BloodPressureRecord[];
  hrRecords: HeartRateRecord[];
  bsRecords: BloodSugarRecord[];
  weightRecords: WeightRecord[];
  cholesterolRecords: CholesterolRecord[];
  waterRecords: WaterDayRecord[];
  stepRecords: StepDayRecord[];
  challenges: HealthChallenge[];
  reminders: ReminderItem[];
  medications: MedicationItem[];
  articles: InsightArticle[];
  userProfile: UserProfile;
  caregiverShareCode: string | null;

  addBPRecord: (data: Omit<BloodPressureRecord, 'id' | 'stage'>) => void;
  deleteBPRecord: (id: string) => void;

  addHRRecord: (data: Omit<HeartRateRecord, 'id'>) => void;
  deleteHRRecord: (id: string) => void;

  addBSRecord: (data: Omit<BloodSugarRecord, 'id' | 'stage'>) => void;
  deleteBSRecord: (id: string) => void;

  addWeightRecord: (weightKg: number, notes?: string) => void;
  deleteWeightRecord: (id: string) => void;

  addCholesterolRecord: (data: Omit<CholesterolRecord, 'id' | 'assessment' | 'nonHdl'>) => void;
  deleteCholesterolRecord: (id: string) => void;

  addWater: (amountMl: number) => void;
  addSteps: (steps: number) => void;

  toggleChallengeDay: (challengeId: string, dateStr: string) => void;
  toggleChallengeActive: (challengeId: string) => void;
  addCustomChallenge: (title: string, description: string, category: HealthChallenge['category']) => void;

  toggleReminder: (id: string) => void;
  addReminder: (reminder: Omit<ReminderItem, 'id'>) => void;
  deleteReminder: (id: string) => void;

  addMedication: (med: Omit<MedicationItem, 'id' | 'takenDates' | 'active'>) => void;
  toggleMedicationTakenToday: (id: string, dateStr?: string) => void;
  deleteMedication: (id: string) => void;
  setCaregiverShareCode: (code: string | null) => void;

  toggleBookmarkArticle: (id: string) => void;
  updateProfile: (profile: Partial<UserProfile>) => void;

  resetToDefaultData: () => void;
  loadDemoSeedData: () => void;
  exportBackupJson: () => Promise<string>;
  importBackupJson: (jsonString: string) => Promise<boolean>;

  syncStatus: 'offline' | 'syncing' | 'synced' | 'error';
  lastSyncedAt: string | null;
  syncNow: () => Promise<void>;
}

const HealthContext = createContext<HealthContextType | undefined>(undefined);
const OLD_STORAGE_KEY = '@cardiovitals_pro_data_v1';
const STORAGE_KEY = '@cardiovitals_pro_user_data_v2';

export const HealthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, displayName, isGuest } = useAuth();
  const { isPro } = useSubscription();
  const canSyncToCloud = Boolean(user && !isGuest && isPro);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'offline' | 'syncing' | 'synced' | 'error'>('offline');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const isApplyingRemoteRef = useRef(false);
  const hasCompletedInitialSyncRef = useRef(false);
  const prevUserUidRef = useRef<string | null>(null);
  const lastAppliedUpdatedAtRef = useRef(0);
  const pushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [bpRecords, setBpRecords] = useState<BloodPressureRecord[]>([]);
  const [hrRecords, setHrRecords] = useState<HeartRateRecord[]>([]);
  const [bsRecords, setBsRecords] = useState<BloodSugarRecord[]>([]);
  const [weightRecords, setWeightRecords] = useState<WeightRecord[]>([]);
  const [cholesterolRecords, setCholesterolRecords] = useState<CholesterolRecord[]>([]);
  const [waterRecords, setWaterRecords] = useState<WaterDayRecord[]>([]);
  const [stepRecords, setStepRecords] = useState<StepDayRecord[]>([]);
  const [challenges, setChallenges] = useState<HealthChallenge[]>(
    PREDEFINED_CHALLENGES.map((c) => ({ ...c, currentStreak: 0, completedDates: [] }))
  );
  const [reminders, setReminders] = useState<ReminderItem[]>(PREDEFINED_REMINDERS);
  const [medications, setMedications] = useState<MedicationItem[]>([]);
  const [articles, setArticles] = useState<InsightArticle[]>(INSIGHT_ARTICLES);
  const [userProfile, setUserProfile] = useState<UserProfile>(DEFAULT_USER_PROFILE);
  const [caregiverShareCode, setCaregiverShareCode] = useState<string | null>(null);

  // Load data from Storage (starts afresh with clean user records)
  useEffect(() => {
    async function loadData() {
      try {
        // Clear legacy seed data key
        await UniversalStorage.removeItem(OLD_STORAGE_KEY);

        const saved = await UniversalStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          setBpRecords(parsed.bpRecords || []);
          setHrRecords(parsed.hrRecords || []);
          setBsRecords(parsed.bsRecords || []);
          setWeightRecords(parsed.weightRecords || []);
          setCholesterolRecords(parsed.cholesterolRecords || []);
          setWaterRecords(parsed.waterRecords || []);
          setStepRecords(parsed.stepRecords || []);
          setChallenges(parsed.challenges || PREDEFINED_CHALLENGES.map((c) => ({ ...c, currentStreak: 0, completedDates: [] })));
          setReminders(parsed.reminders || PREDEFINED_REMINDERS);
          setMedications(parsed.medications || []);
          setArticles(parsed.articles || INSIGHT_ARTICLES);
          setUserProfile(parsed.userProfile || DEFAULT_USER_PROFILE);
          setCaregiverShareCode(parsed.caregiverShareCode || null);
        } else {
          // Fresh empty health records
          setBpRecords([]);
          setHrRecords([]);
          setBsRecords([]);
          setWeightRecords([]);
          setCholesterolRecords([]);
          setWaterRecords([]);
          setStepRecords([]);
          setChallenges(PREDEFINED_CHALLENGES.map((c) => ({ ...c, currentStreak: 0, completedDates: [] })));
          setReminders(PREDEFINED_REMINDERS);
          setArticles(INSIGHT_ARTICLES);
          setUserProfile(DEFAULT_USER_PROFILE);
        }
      } catch (e) {
        console.error('Failed to load local health data:', e);
        setBpRecords([]);
        setHrRecords([]);
        setBsRecords([]);
        setWeightRecords([]);
        setCholesterolRecords([]);
        setWaterRecords([]);
        setStepRecords([]);
      } finally {
        setDataLoaded(true);
      }
    }
    loadData();
  }, []);

  // Save data to AsyncStorage
  useEffect(() => {
    if (!dataLoaded) return;
    async function saveData() {
      try {
        const payload = {
          bpRecords,
          hrRecords,
          bsRecords,
          weightRecords,
          cholesterolRecords,
          waterRecords,
          stepRecords,
          challenges,
          reminders,
          medications,
          articles,
          userProfile,
          caregiverShareCode,
        };
        await UniversalStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch (e) {
        console.error('Failed to save health data:', e);
      }
    }
    saveData();
  }, [
    dataLoaded,
    bpRecords,
    hrRecords,
    bsRecords,
    weightRecords,
    cholesterolRecords,
    waterRecords,
    stepRecords,
    challenges,
    reminders,
    medications,
    articles,
    userProfile,
    caregiverShareCode,
  ]);

  // Sync enabled alarms with native iOS / Android local notification scheduler
  useEffect(() => {
    if (!dataLoaded) return;
    syncAlarmsWithOS(reminders);
  }, [dataLoaded, reminders]);

  // Load / sync basic user account profile document (`users/{uid}`) for any signed-in user (never for guests)
  useEffect(() => {
    if (!dataLoaded || !user || isGuest) return;
    let cancelled = false;

    async function loadOrInitAccountProfile() {
      if (!user) return;
      const resolvedAuthName = (displayName || user.displayName || '').trim();
      try {
        const remoteProfile = await fetchUserAccountProfile(user.uid);
        if (cancelled) return;

        if (remoteProfile) {
          const remoteTs =
            remoteProfile.profileUpdatedAt ||
            (remoteProfile.updatedAt ? Date.parse(remoteProfile.updatedAt) : 0) ||
            0;

          setUserProfile((prev) => {
            const localTs = prev.profileUpdatedAt || 0;
            // If local edits are newer than Firestore's `users/{uid}` doc, keep local edits and push them up!
            if (localTs > remoteTs) {
              const kept: UserProfile = {
                ...prev,
                name: resolvePreferredName(prev.name, resolvedAuthName, remoteProfile.name),
              };
              saveUserAccountProfile(user.uid, user.email || '', kept, false).catch(() => {});
              return kept;
            }

            const bestName = resolvePreferredName(
              remoteProfile.name,
              resolvedAuthName,
              prev.name
            );
            const merged: UserProfile = {
              ...prev,
              name: bestName,
              age: remoteProfile.age ?? prev.age,
              gender: remoteProfile.gender ?? prev.gender,
              heightCm: remoteProfile.heightCm ?? prev.heightCm,
              targetWeightKg: remoteProfile.targetWeightKg ?? prev.targetWeightKg,
              targetSteps: remoteProfile.targetSteps ?? prev.targetSteps,
              targetWaterMl: remoteProfile.targetWaterMl ?? prev.targetWaterMl,
              targetSystolic: remoteProfile.targetSystolic ?? prev.targetSystolic,
              targetDiastolic: remoteProfile.targetDiastolic ?? prev.targetDiastolic,
              units: remoteProfile.units ? { ...prev.units, ...remoteProfile.units } : prev.units,
              profileUpdatedAt: Math.max(localTs, remoteTs),
            };
            // Repair stale placeholder name in Firestore if we resolved a real name
            if (isPlaceholderName(remoteProfile.name) && !isPlaceholderName(bestName)) {
              saveUserAccountProfile(user.uid, user.email || '', merged, false).catch(() => {});
            }
            return merged;
          });
        } else {
          // Ensure signed-in user always has a profile document in `users/{uid}`
          setUserProfile((prev) => {
            const nextProfile: UserProfile = {
              ...prev,
              name: resolvePreferredName(prev.name, resolvedAuthName),
            };
            saveUserAccountProfile(user.uid, user.email || '', nextProfile, true).catch(() => {});
            return nextProfile;
          });
        }
      } catch {
        // Fallback: still apply auth displayName locally if offline
        if (resolvedAuthName) {
          setUserProfile((prev) =>
            !prev.name || prev.name === DEFAULT_USER_PROFILE.name || prev.name === 'Alex Morgan'
              ? { ...prev, name: resolvedAuthName }
              : prev
          );
        }
      }
    }

    loadOrInitAccountProfile();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataLoaded, user?.uid, displayName, isGuest]);

  const buildCurrentPayload = useCallback((): CloudHealthPayload => ({
    bpRecords,
    hrRecords,
    bsRecords,
    weightRecords,
    cholesterolRecords,
    waterRecords,
    stepRecords,
    challenges,
    reminders,
    medications,
    bookmarkedArticleIds: articles.filter((a) => a.isBookmarked).map((a) => a.id),
    userProfile,
    caregiverShareCode,
    updatedAt: Date.now(),
  }), [
    bpRecords,
    hrRecords,
    bsRecords,
    weightRecords,
    cholesterolRecords,
    waterRecords,
    stepRecords,
    challenges,
    reminders,
    medications,
    articles,
    userProfile,
    caregiverShareCode,
  ]);

  const applyCloudPayload = useCallback((data: Partial<CloudHealthPayload>) => {
    if (pushTimerRef.current) {
      clearTimeout(pushTimerRef.current);
      pushTimerRef.current = null;
    }
    isApplyingRemoteRef.current = true;
    if (data.bpRecords) setBpRecords(data.bpRecords);
    if (data.hrRecords) setHrRecords(data.hrRecords);
    if (data.bsRecords) setBsRecords(data.bsRecords);
    if (data.weightRecords) setWeightRecords(data.weightRecords);
    if (data.cholesterolRecords) setCholesterolRecords(data.cholesterolRecords);
    if (data.waterRecords) setWaterRecords(data.waterRecords);
    if (data.stepRecords) setStepRecords(data.stepRecords);
    if (data.challenges) setChallenges(data.challenges);
    if (data.reminders) setReminders(data.reminders);
    if (data.medications) setMedications(data.medications);
    if (Array.isArray(data.bookmarkedArticleIds)) {
      const bookmarkedSet = new Set(data.bookmarkedArticleIds);
      setArticles(
        INSIGHT_ARTICLES.map((a) => ({
          ...a,
          isBookmarked: bookmarkedSet.has(a.id),
        }))
      );
    }
    if (data.userProfile) {
      const incomingProfile = data.userProfile;
      setUserProfile((prev) => {
        const localTs = prev.profileUpdatedAt || 0;
        const incomingTs = incomingProfile.profileUpdatedAt || 0;
        // Never allow an older remote profile snapshot to revert newer local profile edits
        if (localTs > incomingTs) {
          return prev;
        }
        return {
          ...prev,
          ...incomingProfile,
          name: resolvePreferredName(
            !isPlaceholderName(incomingProfile.name) ? incomingProfile.name : undefined,
            prev.name,
            displayName,
            user?.displayName
          ),
          profileUpdatedAt: Math.max(localTs, incomingTs),
        };
      });
    }
    if (data.caregiverShareCode !== undefined) setCaregiverShareCode(data.caregiverShareCode);
    if (data.updatedAt) lastAppliedUpdatedAtRef.current = data.updatedAt;
    setTimeout(() => {
      isApplyingRemoteRef.current = false;
    }, 150);
  }, [displayName, user?.displayName]);

  // Wipe all local health data & reset in-memory state when a signed-in user signs out
  useEffect(() => {
    const currentUid = user?.uid ?? null;
    const prevUid = prevUserUidRef.current;
    prevUserUidRef.current = currentUid;

    if (prevUid !== null && currentUid === null) {
      if (pushTimerRef.current) {
        clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
      hasCompletedInitialSyncRef.current = false;
      lastAppliedUpdatedAtRef.current = 0;
      isApplyingRemoteRef.current = true;

      setBpRecords([]);
      setHrRecords([]);
      setBsRecords([]);
      setWeightRecords([]);
      setCholesterolRecords([]);
      setWaterRecords([]);
      setStepRecords([]);
      setChallenges(PREDEFINED_CHALLENGES.map((c) => ({ ...c, currentStreak: 0, completedDates: [] })));
      setReminders(PREDEFINED_REMINDERS);
      setMedications([]);
      setArticles(INSIGHT_ARTICLES);
      setUserProfile(DEFAULT_USER_PROFILE);
      setCaregiverShareCode(null);
      setSyncStatus('offline');
      setLastSyncedAt(null);

      UniversalStorage.removeItem(STORAGE_KEY).catch(() => {});
      syncAlarmsWithOS(PREDEFINED_REMINDERS).catch(() => {});

      setTimeout(() => {
        isApplyingRemoteRef.current = false;
      }, 150);
    }
  }, [user?.uid]);

  // Cloud Firestore initial merge + live subscription ONLY when signed in AND Pro (never for guests or free accounts)
  useEffect(() => {
    if (!dataLoaded) return;
    hasCompletedInitialSyncRef.current = false;

    if (!canSyncToCloud || !user) {
      setSyncStatus('offline');
      return;
    }

    let unsub: (() => void) | null = null;
    let cancelled = false;

    async function initCloudSync() {
      if (!user) return;
      if (pushTimerRef.current) {
        clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
      setSyncStatus('syncing');
      try {
        const remote = await fetchCloudHealthData(user.uid);
        if (cancelled) return;

        const localPayload = buildCurrentPayload();
        // Always prefer a real name over placeholder "Guest User"
        localPayload.userProfile = {
          ...localPayload.userProfile,
          name: resolvePreferredName(localPayload.userProfile.name, displayName, user.displayName),
        };

        const merged = remote ? mergeHealthPayloads(localPayload, remote) : localPayload;
        applyCloudPayload(merged);
        await pushCloudHealthData(user.uid, merged);
        lastAppliedUpdatedAtRef.current = merged.updatedAt;
        hasCompletedInitialSyncRef.current = true;

        if (!cancelled) {
          setSyncStatus('synced');
          setLastSyncedAt(new Date().toISOString());
        }

        unsub = subscribeToCloudHealthData(
          user.uid,
          (incoming) => {
            const incomingTs = incoming.updatedAt || 0;
            if (incomingTs > lastAppliedUpdatedAtRef.current) {
              applyCloudPayload(incoming);
              setLastSyncedAt(new Date().toISOString());
              setSyncStatus('synced');
            }
          },
          () => {
            setSyncStatus('error');
          }
        );
      } catch {
        if (!cancelled) {
          setSyncStatus('error');
        }
      }
    }

    initCloudSync();

    return () => {
      cancelled = true;
      hasCompletedInitialSyncRef.current = false;
      if (unsub) unsub();
    };
    // Intentionally run when user login state, Pro entitlement, or initial local load changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, isGuest, isPro, dataLoaded]);

  // Debounced push to Firestore on any local data change ONLY after initial cloud sync has completed
  useEffect(() => {
    if (
      !dataLoaded ||
      !canSyncToCloud ||
      !user ||
      !hasCompletedInitialSyncRef.current ||
      isApplyingRemoteRef.current
    ) {
      return;
    }

    if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
    setSyncStatus('syncing');

    pushTimerRef.current = setTimeout(async () => {
      if (!hasCompletedInitialSyncRef.current) return;
      try {
        const payload = buildCurrentPayload();
        lastAppliedUpdatedAtRef.current = payload.updatedAt;
        await pushCloudHealthData(user.uid, payload);
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
      } catch {
        setSyncStatus('error');
      }
    }, 800);

    return () => {
      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
    };
  }, [
    dataLoaded,
    canSyncToCloud,
    user,
    bpRecords,
    hrRecords,
    bsRecords,
    weightRecords,
    cholesterolRecords,
    waterRecords,
    stepRecords,
    challenges,
    reminders,
    medications,
    articles,
    userProfile,
    caregiverShareCode,
    buildCurrentPayload,
  ]);

  const syncNow = async (): Promise<void> => {
    if (!canSyncToCloud || !user) return;
    setSyncStatus('syncing');
    try {
      const remote = await fetchCloudHealthData(user.uid);
      const localPayload = buildCurrentPayload();
      const merged = remote ? mergeHealthPayloads(localPayload, remote) : localPayload;
      applyCloudPayload(merged);
      await pushCloudHealthData(user.uid, merged);
      lastAppliedUpdatedAtRef.current = merged.updatedAt;
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
    } catch {
      setSyncStatus('error');
    }
  };

  const addBPRecord = (data: Omit<BloodPressureRecord, 'id' | 'stage'>) => {
    const stageInfo = classifyBloodPressure(data.systolic, data.diastolic);
    const newRecord: BloodPressureRecord = {
      ...data,
      id: `bp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      stage: stageInfo.stage,
    };
    setBpRecords((prev) => [newRecord, ...prev]);
  };

  const deleteBPRecord = (id: string) => {
    setBpRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const addHRRecord = (data: Omit<HeartRateRecord, 'id'>) => {
    const newRecord: HeartRateRecord = {
      ...data,
      id: `hr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    };
    setHrRecords((prev) => [newRecord, ...prev]);
  };

  const deleteHRRecord = (id: string) => {
    setHrRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const addBSRecord = (data: Omit<BloodSugarRecord, 'id' | 'stage'>) => {
    const stageInfo = classifyBloodSugar(data.value, data.timing, data.unit);
    const newRecord: BloodSugarRecord = {
      ...data,
      id: `bs_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      stage: stageInfo.stage,
    };
    setBsRecords((prev) => [newRecord, ...prev]);
  };

  const deleteBSRecord = (id: string) => {
    setBsRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const addWeightRecord = (weightKg: number, notes?: string) => {
    const bmiInfo = calculateBMI(weightKg, userProfile.heightCm);
    const newRecord: WeightRecord = {
      id: `w_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
      weightKg,
      heightCm: userProfile.heightCm,
      bmi: bmiInfo.bmi,
      category: bmiInfo.category,
      notes,
    };
    setWeightRecords((prev) => [newRecord, ...prev]);
  };

  const deleteWeightRecord = (id: string) => {
    setWeightRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const addCholesterolRecord = (data: Omit<CholesterolRecord, 'id' | 'assessment' | 'nonHdl'>) => {
    const nonHdl = Math.max(0, data.tc - data.hdl);
    const classification = classifyCholesterol(data.tc, data.hdl, data.ldl, data.tg);
    const newRecord: CholesterolRecord = {
      ...data,
      id: `chol_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      nonHdl,
      assessment: classification.assessment,
    };
    setCholesterolRecords((prev) => [newRecord, ...prev]);
  };

  const deleteCholesterolRecord = (id: string) => {
    setCholesterolRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const addWater = (amountMl: number) => {
    const today = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    setWaterRecords((prev) => {
      const existing = prev.find((w) => w.date === today);
      if (existing) {
        return prev.map((w) =>
          w.date === today
            ? {
                ...w,
                totalMl: w.totalMl + amountMl,
                entries: [...w.entries, { id: `entry_${Date.now()}`, time: nowTime, amountMl }],
              }
            : w
        );
      } else {
        return [
          {
            date: today,
            totalMl: amountMl,
            goalMl: userProfile.targetWaterMl,
            entries: [{ id: `entry_${Date.now()}`, time: nowTime, amountMl }],
          },
          ...prev,
        ];
      }
    });
  };

  const addSteps = (steps: number) => {
    const today = new Date().toISOString().split('T')[0];
    setStepRecords((prev) => {
      const existing = prev.find((s) => s.date === today);
      if (existing) {
        const newTotal = existing.steps + steps;
        return prev.map((s) =>
          s.date === today
            ? {
                ...s,
                steps: newTotal,
                distanceKm: Number((newTotal * 0.00078).toFixed(2)),
                caloriesKcal: Math.round(newTotal * 0.042),
                activeMinutes: Math.round(newTotal / 105),
              }
            : s
        );
      } else {
        return [
          {
            date: today,
            steps,
            goalSteps: userProfile.targetSteps,
            distanceKm: Number((steps * 0.00078).toFixed(2)),
            caloriesKcal: Math.round(steps * 0.042),
            activeMinutes: Math.round(steps / 105),
          },
          ...prev,
        ];
      }
    });
  };

  const toggleChallengeDay = (challengeId: string, dateStr: string) => {
    setChallenges((prev) =>
      prev.map((ch) => {
        if (ch.id !== challengeId) return ch;
        const exists = ch.completedDates.includes(dateStr);
        const newDates = exists
          ? ch.completedDates.filter((d) => d !== dateStr)
          : [...ch.completedDates, dateStr];
        return {
          ...ch,
          completedDates: newDates,
          currentStreak: newDates.length,
        };
      })
    );
  };

  const toggleChallengeActive = (challengeId: string) => {
    setChallenges((prev) =>
      prev.map((ch) => (ch.id === challengeId ? { ...ch, active: !ch.active } : ch))
    );
  };

  const addCustomChallenge = (
    title: string,
    description: string,
    category: HealthChallenge['category']
  ) => {
    const newChallenge: HealthChallenge = {
      id: `ch_custom_${Date.now()}`,
      iconName: category === 'diet' ? 'nutrition' : category === 'activity' ? 'walk' : category === 'mind' ? 'happy' : 'sparkles',
      title: title.trim(),
      description: description.trim() || 'Personal daily cardiovascular routine.',
      category,
      durationDays: 30,
      currentStreak: 0,
      completedDates: [],
      active: true,
    };
    setChallenges((prev) => [newChallenge, ...prev]);
  };

  const toggleReminder = (id: string) => {
    setReminders((prev) =>
      prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
    );
  };

  const addReminder = (reminder: Omit<ReminderItem, 'id'>) => {
    const newRem: ReminderItem = {
      ...reminder,
      id: `rem_${Date.now()}`,
    };
    setReminders((prev) => [...prev, newRem]);
  };

  const deleteReminder = (id: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const addMedication = (med: Omit<MedicationItem, 'id' | 'takenDates' | 'active'>) => {
    const newMed: MedicationItem = {
      ...med,
      id: `med_${Date.now()}`,
      takenDates: [],
      active: true,
    };
    setMedications((prev) => [newMed, ...prev]);
  };

  const toggleMedicationTakenToday = (id: string, dateStr?: string) => {
    const targetDate = dateStr || new Date().toISOString().split('T')[0];
    setMedications((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const exists = m.takenDates.includes(targetDate);
        return {
          ...m,
          takenDates: exists
            ? m.takenDates.filter((d) => d !== targetDate)
            : [...m.takenDates, targetDate],
        };
      })
    );
  };

  const deleteMedication = (id: string) => {
    setMedications((prev) => prev.filter((m) => m.id !== id));
  };

  const toggleBookmarkArticle = (id: string) => {
    setArticles((prev) =>
      prev.map((a) => (a.id === id ? { ...a, isBookmarked: !a.isBookmarked } : a))
    );
  };

  const updateProfile = (profile: Partial<UserProfile>) => {
    const now = Date.now();
    const updated: UserProfile = {
      ...userProfile,
      ...profile,
      units: profile.units ? { ...userProfile.units, ...profile.units } : userProfile.units,
      profileUpdatedAt: now,
    };
    setUserProfile(updated);

    if (user && !isGuest) {
      saveUserAccountProfile(user.uid, user.email || '', updated, false).catch((err) => {
        console.warn('Profile cloud save warning:', err);
      });
      if (profile.name && !isPlaceholderName(profile.name)) {
        firebaseUpdateProfile(user, { displayName: profile.name.trim() }).catch(() => {});
      }
    }
  };

  const resetToDefaultData = async () => {
    setBpRecords([]);
    setHrRecords([]);
    setBsRecords([]);
    setWeightRecords([]);
    setCholesterolRecords([]);
    setWaterRecords([]);
    setStepRecords([]);
    setChallenges(PREDEFINED_CHALLENGES.map((c) => ({ ...c, currentStreak: 0, completedDates: [] })));
    setReminders(PREDEFINED_REMINDERS);
    setArticles(INSIGHT_ARTICLES);
    setUserProfile((prev) =>
      user && !isGuest
        ? {
            ...DEFAULT_USER_PROFILE,
            name: resolvePreferredName(prev.name, displayName, user.displayName),
          }
        : DEFAULT_USER_PROFILE
    );
    await UniversalStorage.removeItem(STORAGE_KEY);
    await UniversalStorage.removeItem(OLD_STORAGE_KEY);
  };

  const loadDemoSeedData = () => {
    const seed = generateSeedData();
    const today = new Date();
    const fmtDate = (daysAgo: number) => {
      const d = new Date(today);
      d.setDate(d.getDate() - daysAgo);
      return d.toISOString().split('T')[0];
    };

    // Populate realistic 7-day check-ins on the first 4 core habits
    const demoChallenges = PREDEFINED_CHALLENGES.map((c, idx) => {
      if (idx < 4) {
        const dates = idx === 0
          ? [0, 1, 2, 3, 4, 5, 6].map(fmtDate)
          : idx === 1
          ? [0, 1, 2, 4, 5].map(fmtDate)
          : idx === 2
          ? [0, 1, 3, 4, 5].map(fmtDate)
          : [1, 2, 3, 4].map(fmtDate);
        return { ...c, active: true, completedDates: dates, currentStreak: idx === 0 ? 7 : 3 };
      }
      return { ...c, active: false, completedDates: [], currentStreak: 0 };
    });

    const demoMedications: MedicationItem[] = [
      {
        id: 'med_demo_1',
        name: 'Amlodipine',
        dosage: '5 mg',
        scheduleTime: '08:00',
        frequency: 'daily',
        takenDates: [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 14].map(fmtDate),
        active: true,
        notes: 'Take in the morning with water',
      },
      {
        id: 'med_demo_2',
        name: 'Lisinopril',
        dosage: '10 mg',
        scheduleTime: '20:00',
        frequency: 'daily',
        takenDates: [0, 1, 2, 4, 5, 6, 8, 10, 12].map(fmtDate),
        active: true,
        notes: 'Evening dose',
      },
    ];

    setBpRecords(seed.bpRecords);
    setHrRecords(seed.hrRecords);
    setBsRecords(seed.bsRecords);
    setWeightRecords(seed.weightRecords);
    setCholesterolRecords(seed.cholesterolRecords);
    setWaterRecords(seed.waterRecords);
    setStepRecords(seed.stepRecords);
    setChallenges(demoChallenges);
    setReminders(PREDEFINED_REMINDERS);
    setMedications(demoMedications);
    setArticles(INSIGHT_ARTICLES);
    setUserProfile({
      ...DEFAULT_USER_PROFILE,
      name: 'David Adeyemi',
      age: 42,
      heightCm: 178,
      targetWeightKg: 74,
      targetWaterMl: 2200,
    });
  };

  const exportBackupJson = async (): Promise<string> => {
    const data = {
      bpRecords,
      hrRecords,
      bsRecords,
      weightRecords,
      cholesterolRecords,
      waterRecords,
      stepRecords,
      challenges,
      reminders,
      medications,
      bookmarkedArticleIds: articles.filter((a) => a.isBookmarked).map((a) => a.id),
      userProfile,
      exportedAt: new Date().toISOString(),
    };
    return JSON.stringify(data, null, 2);
  };

  const importBackupJson = async (jsonString: string): Promise<boolean> => {
    try {
      const parsed = JSON.parse(jsonString);
      if (!parsed || typeof parsed !== 'object') return false;
      const hasKnownFields =
        Array.isArray(parsed.bpRecords) ||
        Array.isArray(parsed.hrRecords) ||
        Array.isArray(parsed.bsRecords) ||
        Array.isArray(parsed.weightRecords) ||
        Array.isArray(parsed.cholesterolRecords) ||
        Boolean(parsed.userProfile);
      if (!hasKnownFields) return false;

      if (Array.isArray(parsed.bpRecords)) setBpRecords(parsed.bpRecords);
      if (Array.isArray(parsed.hrRecords)) setHrRecords(parsed.hrRecords);
      if (Array.isArray(parsed.bsRecords)) setBsRecords(parsed.bsRecords);
      if (Array.isArray(parsed.weightRecords)) setWeightRecords(parsed.weightRecords);
      if (Array.isArray(parsed.cholesterolRecords)) setCholesterolRecords(parsed.cholesterolRecords);
      if (Array.isArray(parsed.waterRecords)) setWaterRecords(parsed.waterRecords);
      if (Array.isArray(parsed.stepRecords)) setStepRecords(parsed.stepRecords);
      if (Array.isArray(parsed.challenges)) setChallenges(parsed.challenges);
      if (Array.isArray(parsed.reminders)) setReminders(parsed.reminders);
      if (Array.isArray(parsed.medications)) setMedications(parsed.medications);
      if (Array.isArray(parsed.bookmarkedArticleIds)) {
        const bookmarkedSet = new Set(parsed.bookmarkedArticleIds);
        setArticles(
          INSIGHT_ARTICLES.map((a) => ({
            ...a,
            isBookmarked: bookmarkedSet.has(a.id),
          }))
        );
      } else if (Array.isArray(parsed.articles)) {
        setArticles(parsed.articles);
      }
      if (parsed.userProfile) {
        setUserProfile({
          ...DEFAULT_USER_PROFILE,
          ...parsed.userProfile,
          profileUpdatedAt: Date.now(),
        });
      }
      return true;
    } catch (e) {
      console.error('Invalid backup JSON:', e);
      return false;
    }
  };

  return (
    <HealthContext.Provider
      value={{
        bpRecords,
        hrRecords,
        bsRecords,
        weightRecords,
        cholesterolRecords,
        waterRecords,
        stepRecords,
        challenges,
        reminders,
        medications,
        articles,
        userProfile,
        caregiverShareCode,
        addBPRecord,
        deleteBPRecord,
        addHRRecord,
        deleteHRRecord,
        addBSRecord,
        deleteBSRecord,
        addWeightRecord,
        deleteWeightRecord,
        addCholesterolRecord,
        deleteCholesterolRecord,
        addWater,
        addSteps,
        toggleChallengeDay,
        toggleChallengeActive,
        addCustomChallenge,
        toggleReminder,
        addReminder,
        deleteReminder,
        addMedication,
        toggleMedicationTakenToday,
        deleteMedication,
        setCaregiverShareCode,
        toggleBookmarkArticle,
        updateProfile,
        resetToDefaultData,
        loadDemoSeedData,
        exportBackupJson,
        importBackupJson,
        syncStatus,
        lastSyncedAt,
        syncNow,
      }}
    >
      {children}
    </HealthContext.Provider>
  );
};

export const useHealth = () => {
  const context = useContext(HealthContext);
  if (!context) {
    throw new Error('useHealth must be used within a HealthProvider');
  }
  return context;
};
