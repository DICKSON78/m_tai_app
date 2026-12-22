// Web (Expo Web): Google OAuth popup → Google ID token, handed back by the backend's
// /auth/google/callback page. Same flow as the web app; no Firebase involved.
import { API_URL } from '../api/client';

export class GoogleSignInCancelled extends Error {}

const CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

export const googleSignInAvailable = Boolean(CLIENT_ID);

export type GoogleCredential = { idToken: string; nonce?: string };

const random = () => {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

export function googleIdToken(): Promise<GoogleCredential> {
  return new Promise((resolve, reject) => {
    if (!CLIENT_ID) {
      reject(new Error('Google sign-in is not configured.'));
      return;
    }
    const callbackOrigin = new URL(API_URL).origin;
    const state = random();
    const nonce = random();
    const params = new URLSearchParams({
      client_id: CLIENT_ID,
      redirect_uri: `${callbackOrigin}/auth/google/callback`,
      response_type: 'id_token',
      scope: 'openid email profile',
      prompt: 'select_account',
      state,
      nonce,
    });
    const popup = window.open(`https://accounts.google.com/o/oauth2/v2/auth?${params}`, 'mtai-google-signin', 'width=500,height=640');
    if (!popup) {
      reject(new Error('The sign-in window was blocked. Allow pop-ups and try again.'));
      return;
    }
    let done = false;
    let timer: ReturnType<typeof setInterval>;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      window.removeEventListener('message', onMessage);
      clearInterval(timer);
      fn();
    };
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== callbackOrigin) return;
      const data = event.data || {};
      if (data.type !== 'mtai-google-signin' || data.state !== state) return;
      finish(() => {
        if (data.id_token) resolve({ idToken: data.id_token, nonce });
        else if (data.error === 'access_denied') reject(new GoogleSignInCancelled('cancelled'));
        else reject(new Error('Google sign-in failed. Please try again.'));
      });
    };
    window.addEventListener('message', onMessage);
    timer = setInterval(() => {
      if (popup.closed) setTimeout(() => finish(() => reject(new GoogleSignInCancelled('cancelled'))), 800);
    }, 500);
  });
}
