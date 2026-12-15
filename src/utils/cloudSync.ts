import { doc, getDoc, setDoc, deleteDoc, onSnapshot, Unsubscribe } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../config/firebase';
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
  CaregiverShareSnapshot,
} from '../types';

export interface CloudHealthPayload {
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
  caregiverShareCode?: string | null;
  updatedAt: number; // epoch ms
}

export interface UserAccountDoc {
  uid: string;
  email: string;
  name: string;
  age: number;
  gender: UserProfile['gender'];
  heightCm: number;
  targetWeightKg: number;
  targetSteps: number;
  targetWaterMl: number;
  targetSystolic: number;
  targetDiastolic: number;
  units: UserProfile['units'];
  profileUpdatedAt?: number;
  createdAt?: string;
  updatedAt: string;
}

function getUserDocRef(uid: string) {
  if (!db) return null;
  return doc(db, 'users', uid);
}

function getUserHealthDocRef(uid: string) {
  if (!db) return null;
  return doc(db, 'users', uid, 'health', 'state');
}

export async function saveUserAccountProfile(
  uid: string,
  email: string,
  profile: UserProfile,
  isNewUser = false
): Promise<void> {
  if (!isFirebaseConfigured || !db || !uid) return;
  const ref = getUserDocRef(uid);
  if (!ref) return;

  const nowIso = new Date().toISOString();
  const payload: UserAccountDoc = {
    uid,
    email,
    name: profile.name,
    age: profile.age,
    gender: profile.gender,
    heightCm: profile.heightCm,
    targetWeightKg: profile.targetWeightKg,
    targetSteps: profile.targetSteps,
    targetWaterMl: profile.targetWaterMl,
    targetSystolic: profile.targetSystolic,
    targetDiastolic: profile.targetDiastolic,
    units: profile.units,
    profileUpdatedAt: profile.profileUpdatedAt || Date.now(),
    updatedAt: nowIso,
    ...(isNewUser ? { createdAt: nowIso } : {}),
  };

  const clean = JSON.parse(JSON.stringify(payload));
  await setDoc(ref, clean, { merge: true });
}

export async function fetchUserAccountProfile(uid: string): Promise<Partial<UserAccountDoc> | null> {
  if (!isFirebaseConfigured || !db || !uid) return null;
  const ref = getUserDocRef(uid);
  if (!ref) return null;
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return snap.data() as Partial<UserAccountDoc>;
}

/**
 * Merges two arrays of timestamped records by unique `id`, keeping newest first.
 */
function mergeById<T extends { id: string; timestamp?: string }>(local: T[], remote: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of remote || []) map.set(item.id, item);
  for (const item of local || []) map.set(item.id, item);
  return Array.from(map.values()).sort((a, b) => {
    const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
    const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
    return tb - ta;
  });
}

/**
 * Merges daily water records by `date` (YYYY-MM-DD), unioning entries by id and preserving the higher totalMl.
 */
function mergeWaterByDate(local: WaterDayRecord[], remote: WaterDayRecord[]): WaterDayRecord[] {
  const map = new Map<string, WaterDayRecord>();
  for (const item of remote || []) map.set(item.date, item);
  for (const item of local || []) {
    const existing = map.get(item.date);
    if (!existing) {
      map.set(item.date, item);
    } else {
      const entryMap = new Map<string, WaterDayRecord['entries'][number]>();
      for (const e of existing.entries || []) entryMap.set(e.id, e);
      for (const e of item.entries || []) entryMap.set(e.id, e);
      const entries = Array.from(entryMap.values());
      const entriesSum = entries.reduce((sum, e) => sum + e.amountMl, 0);
      map.set(item.date, {
        ...existing,
        ...item,
        entries,
        totalMl: Math.max(existing.totalMl || 0, item.totalMl || 0, entriesSum),
        goalMl: existing.goalMl || item.goalMl,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => (a.date < b.date ? 1 : -1));
}

/**
 * Merges daily step records by `date` (YYYY-MM-DD), preserving the higher step count.
 */
function mergeStepsByDate(local: StepDayRecord[], remote: StepDayRecord[]): StepDayRecord[] {
  const map = new Map<string, StepDayRecord>();
  for (const item of remote || []) map.set(item.date, item);
  for (const item of local || []) {
    const existing = map.get(item.date);
    if (!existing || (item.steps || 0) > (existing.steps || 0)) {
      map.set(item.date, item);
    }
  }
  return Array.from(map.values()).sort((a, b) => (a.date < b.date ? 1 : -1));
}

/**
 * Merges habits/challenges by `id`, unioning completedDates so check-ins from any device are preserved.
 */
function mergeChallenges(local: HealthChallenge[], remote: HealthChallenge[]): HealthChallenge[] {
  if (!remote || remote.length === 0) return local;
  const map = new Map<string, HealthChallenge>();
  for (const ch of remote) map.set(ch.id, ch);
  for (const ch of local || []) {
    const existing = map.get(ch.id);
    if (!existing) {
      map.set(ch.id, ch);
    } else {
      const dates = Array.from(new Set([...(existing.completedDates || []), ...(ch.completedDates || [])])).sort();
      map.set(ch.id, {
        ...existing,
        completedDates: dates,
        currentStreak: Math.max(existing.currentStreak || 0, ch.currentStreak || 0),
        active: existing.active || ch.active,
      });
    }
  }
  return Array.from(map.values());
}

/**
 * Merges reminders by `id`, preserving remote settings for predefined alarms and keeping custom alarms from both devices.
 */
function mergeReminders(local: ReminderItem[], remote: ReminderItem[]): ReminderItem[] {
  if (!remote || remote.length === 0) return local;
  const map = new Map<string, ReminderItem>();
  for (const r of local || []) map.set(r.id, r);
  for (const r of remote) map.set(r.id, r);
  return Array.from(map.values());
}

/**
 * Merges article bookmark flags by `id`.
 */
function mergeArticles(local: InsightArticle[], remote: InsightArticle[]): InsightArticle[] {
  if (!remote || remote.length === 0) return local;
  const localMap = new Map<string, InsightArticle>();
  for (const a of local || []) localMap.set(a.id, a);
  return remote.map((r) => ({
    ...r,
    isBookmarked: Boolean(r.isBookmarked || localMap.get(r.id)?.isBookmarked),
  }));
}

export function isPlaceholderName(name?: string | null): boolean {
  const trimmed = (name || '').trim();
  return !trimmed || trimmed === 'Guest User' || trimmed === 'Alex Morgan';
}

export function resolvePreferredName(
  ...candidates: Array<string | null | undefined>
): string {
  for (const c of candidates) {
    if (!isPlaceholderName(c)) {
      return (c as string).trim();
    }
  }
  return 'Guest User';
}

export function mergeHealthPayloads(
  local: CloudHealthPayload,
  remote: Partial<CloudHealthPayload>
): CloudHealthPayload {
  const localProfileTs = local.userProfile?.profileUpdatedAt || 0;
  const remoteProfileTs = remote.userProfile?.profileUpdatedAt || 0;
  const localWinsProfile = localProfileTs > remoteProfileTs;

  const mergedProfile: UserProfile = remote.userProfile
    ? localWinsProfile
      ? {
          ...remote.userProfile,
          ...local.userProfile,
          name: resolvePreferredName(local.userProfile?.name, remote.userProfile?.name),
          profileUpdatedAt: localProfileTs,
        }
      : {
          ...local.userProfile,
          ...remote.userProfile,
          name: resolvePreferredName(remote.userProfile?.name, local.userProfile?.name),
          profileUpdatedAt: Math.max(localProfileTs, remoteProfileTs),
        }
    : local.userProfile;

  return {
    bpRecords: mergeById(local.bpRecords, remote.bpRecords || []),
    hrRecords: mergeById(local.hrRecords, remote.hrRecords || []),
    bsRecords: mergeById(local.bsRecords, remote.bsRecords || []),
    weightRecords: mergeById(local.weightRecords, remote.weightRecords || []),
    cholesterolRecords: mergeById(local.cholesterolRecords, remote.cholesterolRecords || []),
    waterRecords: mergeWaterByDate(local.waterRecords, remote.waterRecords || []),
    stepRecords: mergeStepsByDate(local.stepRecords, remote.stepRecords || []),
    challenges: mergeChallenges(local.challenges, remote.challenges || []),
    reminders: mergeReminders(local.reminders, remote.reminders || []),
    medications: mergeById(local.medications || [], remote.medications || []),
    articles: mergeArticles(local.articles, remote.articles || []),
    userProfile: mergedProfile,
    caregiverShareCode: remote.caregiverShareCode ?? local.caregiverShareCode ?? null,
    updatedAt: Math.max(local.updatedAt || 0, remote.updatedAt || 0, Date.now()),
  };
}

export async function fetchCloudHealthData(uid: string): Promise<Partial<CloudHealthPayload> | null> {
  if (!isFirebaseConfigured || !db) return null;
  const ref = getUserHealthDocRef(uid);
  if (!ref) return null;
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return snap.data() as Partial<CloudHealthPayload>;
}

export async function pushCloudHealthData(uid: string, payload: CloudHealthPayload): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const ref = getUserHealthDocRef(uid);
  if (!ref) return;
  // Firestore rejects undefined values inside nested objects; strip them cleanly
  const cleanPayload = JSON.parse(JSON.stringify(payload));
  await setDoc(ref, cleanPayload, { merge: true });
}

export function subscribeToCloudHealthData(
  uid: string,
  onRemoteUpdate: (data: Partial<CloudHealthPayload>) => void,
  onError: (err: Error) => void
): Unsubscribe | null {
  if (!isFirebaseConfigured || !db) return null;
  const ref = getUserHealthDocRef(uid);
  if (!ref) return null;

  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        onRemoteUpdate(snap.data() as Partial<CloudHealthPayload>);
      }
    },
    (err) => {
      onError(err);
    }
  );
}

// --- Caregiver / Family Live Sharing ---

export async function publishCaregiverSnapshot(snapshot: CaregiverShareSnapshot): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not configured.');
  }
  const ref = doc(db, 'caregiver_shares', snapshot.code.toUpperCase());
  const clean = JSON.parse(JSON.stringify(snapshot));
  await setDoc(ref, clean, { merge: true });
}

export async function revokeCaregiverSnapshot(code: string): Promise<void> {
  if (!isFirebaseConfigured || !db || !code) return;
  const ref = doc(db, 'caregiver_shares', code.toUpperCase());
  await deleteDoc(ref);
}

export async function fetchCaregiverSnapshot(code: string): Promise<CaregiverShareSnapshot | null> {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not configured.');
  }
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const ref = doc(db, 'caregiver_shares', normalized);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return snap.data() as CaregiverShareSnapshot;
}

/**
 * Permanently deletes all cloud health records and any active caregiver share
 * owned by the authenticated user from Cloud Firestore.
 */
export async function deleteAllUserCloudData(
  uid: string,
  knownShareCode?: string | null
): Promise<void> {
  if (!isFirebaseConfigured || !db || !uid) return;

  const healthRef = getUserHealthDocRef(uid);
  let shareCode = knownShareCode || null;

  if (healthRef) {
    try {
      const snap = await getDoc(healthRef);
      if (snap.exists()) {
        const data = snap.data() as Partial<CloudHealthPayload>;
        if (!shareCode && data.caregiverShareCode) {
          shareCode = data.caregiverShareCode;
        }
      }
    } catch {
      // Proceed with deletion even if read fails
    }

    if (shareCode) {
      try {
        await deleteDoc(doc(db, 'caregiver_shares', shareCode.toUpperCase()));
      } catch {
        // Ignore if already deleted
      }
    }

    await deleteDoc(healthRef);
  }

  // Also permanently delete the parent user profile document (`users/{uid}`)
  const userRef = getUserDocRef(uid);
  if (userRef) {
    try {
      await deleteDoc(userRef);
    } catch {
      // Ignore if already deleted
    }
  }
}
