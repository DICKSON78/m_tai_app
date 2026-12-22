// Android: native Google account picker → Google ID token (audience = our web client id),
// sent straight to POST /auth/google. No Firebase involved.
export class GoogleSignInCancelled extends Error {}

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

/** Needs the Web client ID, and an Android OAuth client for this package + signing SHA-1 in the same Google Cloud project. */
export const googleSignInAvailable = Boolean(WEB_CLIENT_ID);

let configured = false;

export type GoogleCredential = { idToken: string; nonce?: string };

export async function googleIdToken(): Promise<GoogleCredential> {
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
    // Sign out of the picker so the next sign-in can choose a different account.
    await GoogleSignin.signOut().catch(() => undefined);
    return { idToken };
  } catch (e: any) {
    if (e instanceof GoogleSignInCancelled) throw e;
    if (isErrorWithCode?.(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS)) {
      throw new GoogleSignInCancelled('cancelled');
    }
    if (isErrorWithCode?.(e) && String(e.code) === '10') {
      throw new Error('Google sign-in is not configured for this app signature yet (DEVELOPER_ERROR).');
    }
    throw e;
  }
}
