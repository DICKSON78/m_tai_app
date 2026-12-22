import { getApps, initializeApp, FirebaseApp } from 'firebase/app';
import { Platform } from 'react-native';
import { Auth, inMemoryPersistence, initializeAuth, getAuth } from 'firebase/auth';

/** Same Firebase project as the web app; the backend verifies its ID tokens (/auth/google). */
const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
};

export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

let auth: Auth | null = null;

/** Firebase is only used to turn a Google sign-in into an ID token; the session is M-TAI's own. */
export function firebaseAuth(): Auth {
  if (!firebaseConfigured) throw new Error('Google sign-in is not configured.');
  if (auth) return auth;
  const app: FirebaseApp = getApps()[0] ?? initializeApp(config);
  if (Platform.OS === 'web') {
    // Browser auth includes the popup resolver signInWithPopup needs.
    auth = getAuth(app);
    return auth;
  }
  try {
    auth = initializeAuth(app, { persistence: inMemoryPersistence });
  } catch {
    auth = getAuth(app);
  }
  return auth;
}
