// Android: native Google account picker → Firebase credential → Firebase ID token.
import { GoogleAuthProvider, signInWithCredential, signOut } from 'firebase/auth';
import { firebaseAuth } from './firebase';

export class GoogleSignInCancelled extends Error {}

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

/** Needs the Web client ID from Firebase → Authentication → Google, and the APK SHA-1 registered. */
export const googleSignInAvailable = Boolean(WEB_CLIENT_ID);

let configured = false;

export async function googleIdToken(): Promise<string> {
  if (!WEB_CLIENT_ID) {
    throw new Error('Google sign-in is not set up for this app build yet. Please sign in with your email or phone.');
  }
  // Loaded lazily so Expo Go / web bundles without the native module still start.
  const { GoogleSignin, statusCodes, isErrorWithCode } = require('@react-native-google-signin/google-signin');
  if (!configured) {
    GoogleSignin.configure({ webClientId: WEB_CLIENT_ID, offlineAccess: false });
    configured = true;
  }
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (res?.type === 'cancelled') throw new GoogleSignInCancelled('cancelled');
    const idToken = res?.data?.idToken ?? res?.idToken;
    if (!idToken) throw new Error('Google did not return an ID token.');
    const auth = firebaseAuth();
    const cred = await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
    const token = await cred.user.getIdToken();
    await signOut(auth).catch(() => undefined);
    await GoogleSignin.signOut().catch(() => undefined);
    return token;
  } catch (e: any) {
    if (e instanceof GoogleSignInCancelled) throw e;
    if (isErrorWithCode?.(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS)) {
      throw new GoogleSignInCancelled('cancelled');
    }
    throw e;
  }
}
