import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  updateProfile as firebaseUpdateProfile,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
} from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../config/firebase';
import { UniversalStorage } from '../utils/storage';
import { deleteAllUserCloudData, saveUserAccountProfile } from '../utils/cloudSync';
import { DEFAULT_USER_PROFILE } from '../utils/seedData';

const GUEST_MODE_KEY = '@cardiovitals_pro_guest_mode_v1';

interface AuthContextType {
  user: User | null;
  displayName: string | null;
  isGuest: boolean;
  authLoading: boolean;
  authError: string | null;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<boolean>;
  signUp: (email: string, password: string, displayName: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  deleteAccount: (
    password?: string,
    caregiverShareCode?: string | null
  ) => Promise<{ ok: boolean; requiresReauth?: boolean; error?: string }>;
  resetPassword: (email: string) => Promise<boolean>;
  continueAsGuest: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function mapFirebaseError(error: any): string {
  const code = error?.code || '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection or continue offline.';
    default:
      return error?.message || 'Authentication failed. Please try again.';
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;

    async function initAuth() {
      try {
        const savedGuest = await UniversalStorage.getItem(GUEST_MODE_KEY);
        if (savedGuest === 'true') {
          setIsGuest(true);
        }

        if (!isFirebaseConfigured || !auth) {
          setAuthLoading(false);
          return;
        }

        unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
          setUser(firebaseUser);
          if (firebaseUser) {
            setIsGuest(false);
            if (firebaseUser.displayName) {
              setDisplayName(firebaseUser.displayName);
            }
          } else {
            setDisplayName(null);
          }
          setAuthLoading(false);
        });
      } catch {
        setAuthLoading(false);
      }
    }

    initAuth();
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string): Promise<boolean> => {
    setAuthError(null);
    if (!isFirebaseConfigured || !auth) {
      setAuthError('Firebase is not configured yet. Add your Firebase keys to .env to enable cloud login.');
      return false;
    }
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      await UniversalStorage.removeItem(GUEST_MODE_KEY);
      setIsGuest(false);
      return true;
    } catch (e: any) {
      setAuthError(mapFirebaseError(e));
      return false;
    }
  };

  const signUp = async (email: string, password: string, displayName: string): Promise<boolean> => {
    setAuthError(null);
    if (!isFirebaseConfigured || !auth) {
      setAuthError('Firebase is not configured yet. Add your Firebase keys to .env to enable cloud accounts.');
      return false;
    }
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const trimmedName = displayName.trim();
      if (trimmedName) {
        await firebaseUpdateProfile(cred.user, { displayName: trimmedName });
        setDisplayName(trimmedName);
      }
      // Create the user's profile document in Firestore immediately on sign-up
      try {
        await saveUserAccountProfile(
          cred.user.uid,
          cred.user.email || email.trim(),
          {
            ...DEFAULT_USER_PROFILE,
            name: trimmedName || DEFAULT_USER_PROFILE.name,
          },
          true
        );
      } catch (profileErr) {
        console.warn('Initial user profile write warning:', profileErr);
      }
      await UniversalStorage.removeItem(GUEST_MODE_KEY);
      setIsGuest(false);
      return true;
    } catch (e: any) {
      setAuthError(mapFirebaseError(e));
      return false;
    }
  };

  const signOut = async (): Promise<void> => {
    setAuthError(null);
    if (auth) {
      try {
        await firebaseSignOut(auth);
      } catch {
        // ignore
      }
    }
    await UniversalStorage.removeItem(GUEST_MODE_KEY);
    await UniversalStorage.removeItem('@cardiovitals_pro_user_data_v2');
    setUser(null);
    setDisplayName(null);
    setIsGuest(false);
  };

  const deleteAccount = async (
    password?: string,
    caregiverShareCode?: string | null
  ): Promise<{ ok: boolean; requiresReauth?: boolean; error?: string }> => {
    setAuthError(null);
    if (!isFirebaseConfigured || !auth || !auth.currentUser) {
      return { ok: false, error: 'No signed-in account found.' };
    }

    const currentUser = auth.currentUser;
    try {
      // Re-authenticate if password was supplied
      if (password && currentUser.email) {
        const cred = EmailAuthProvider.credential(currentUser.email, password);
        await reauthenticateWithCredential(currentUser, cred);
      }

      // 1. Delete all Firestore cloud records + caregiver share snapshot while still authenticated
      await deleteAllUserCloudData(currentUser.uid, caregiverShareCode);

      // 2. Permanently delete Firebase Authentication account
      await deleteUser(currentUser);

      // 3. Clear local device storage & reset auth state
      await UniversalStorage.clear();
      setUser(null);
      setIsGuest(false);
      return { ok: true };
    } catch (e: any) {
      if (e?.code === 'auth/requires-recent-login') {
        return {
          ok: false,
          requiresReauth: true,
          error: 'For your security, please enter your password to confirm account deletion.',
        };
      }
      const msg = mapFirebaseError(e);
      setAuthError(msg);
      return { ok: false, error: msg };
    }
  };

  const resetPassword = async (email: string): Promise<boolean> => {
    setAuthError(null);
    if (!isFirebaseConfigured || !auth) {
      setAuthError('Firebase is not configured yet. Add your Firebase keys to .env.');
      return false;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return true;
    } catch (e: any) {
      setAuthError(mapFirebaseError(e));
      return false;
    }
  };

  const continueAsGuest = async (): Promise<void> => {
    setAuthError(null);
    await UniversalStorage.setItem(GUEST_MODE_KEY, 'true');
    setIsGuest(true);
  };

  const clearError = () => setAuthError(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        displayName,
        isGuest,
        authLoading,
        authError,
        isConfigured: isFirebaseConfigured,
        signIn,
        signUp,
        signOut,
        deleteAccount,
        resetPassword,
        continueAsGuest,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
};
