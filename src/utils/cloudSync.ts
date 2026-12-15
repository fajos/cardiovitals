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
 * Merges daily records keyed by `date` (YYYY-MM-DD), keeping the record with higher progress.
 */
function mergeByDate<T extends { date: string }>(local: T[], remote: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of remote || []) map.set(item.date, item);
  for (const item of local || []) map.set(item.date, item);
  return Array.from(map.values()).sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function mergeHealthPayloads(
  local: CloudHealthPayload,
  remote: Partial<CloudHealthPayload>
): CloudHealthPayload {
  return {
    bpRecords: mergeById(local.bpRecords, remote.bpRecords || []),
    hrRecords: mergeById(local.hrRecords, remote.hrRecords || []),
    bsRecords: mergeById(local.bsRecords, remote.bsRecords || []),
    weightRecords: mergeById(local.weightRecords, remote.weightRecords || []),
    cholesterolRecords: mergeById(local.cholesterolRecords, remote.cholesterolRecords || []),
    waterRecords: mergeByDate(local.waterRecords, remote.waterRecords || []),
    stepRecords: mergeByDate(local.stepRecords, remote.stepRecords || []),
    challenges:
      remote.challenges && remote.challenges.length > 0 ? remote.challenges : local.challenges,
    reminders:
      remote.reminders && remote.reminders.length > 0 ? remote.reminders : local.reminders,
    medications: mergeById(local.medications || [], remote.medications || []),
    articles: remote.articles && remote.articles.length > 0 ? remote.articles : local.articles,
    userProfile: remote.userProfile
      ? { ...local.userProfile, ...remote.userProfile }
      : local.userProfile,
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
