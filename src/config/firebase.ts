import { Platform } from 'react-native';
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || '',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId &&
    !firebaseConfig.apiKey.includes('your_api_key')
);

let app: FirebaseApp | null = null;
let authInstance: FirebaseAuth.Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

  if (Platform.OS === 'web') {
    authInstance = FirebaseAuth.getAuth(app);
  } else {
    try {
      const getRNPersistence = (FirebaseAuth as any).getReactNativePersistence;
      if (typeof getRNPersistence === 'function') {
        authInstance = FirebaseAuth.initializeAuth(app, {
          persistence: getRNPersistence(AsyncStorage),
        });
      } else {
        authInstance = FirebaseAuth.getAuth(app);
      }
    } catch {
      // Already initialized (e.g. Fast Refresh)
      authInstance = FirebaseAuth.getAuth(app);
    }
  }

  dbInstance = getFirestore(app);
}

export const firebaseApp = app;
export const auth = authInstance;
export const db = dbInstance;
