// Web (Expo Web): Firebase popup, same flow as the web app.
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { firebaseAuth } from './firebase';

export class GoogleSignInCancelled extends Error {}

/** Returns a Firebase ID token for POST /auth/google. */
export async function googleIdToken(): Promise<string> {
  const auth = firebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await signInWithPopup(auth, provider);
    const token = await result.user.getIdToken();
    await signOut(auth).catch(() => undefined);
    return token;
  } catch (e: any) {
    if (e?.code === 'auth/popup-closed-by-user' || e?.code === 'auth/cancelled-popup-request') {
      throw new GoogleSignInCancelled('cancelled');
    }
    throw e;
  }
}

export const googleSignInAvailable = true;
