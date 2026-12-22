// Google sign-in without Firebase: OAuth implicit flow in a popup returns a Google ID token,
// which /auth/google/callback hands back to this window. The backend verifies it (iss, aud, nonce).
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID
    || '539619482591-r20de5oac4717olku4hl6cov8jpqpq6p.apps.googleusercontent.com';

const random = () => {
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

/** Opens the Google account chooser. Resolves { idToken, nonce }; rejects with code 'cancelled' if closed. */
export function googleSignInPopup() {
    return new Promise((resolve, reject) => {
        const state = random();
        const nonce = random();
        const params = new URLSearchParams({
            client_id: CLIENT_ID,
            redirect_uri: `${window.location.origin}/auth/google/callback`,
            response_type: 'id_token',
            scope: 'openid email profile',
            prompt: 'select_account',
            state,
            nonce,
        });
        const w = 500;
        const h = 640;
        const left = window.screenX + Math.max(0, (window.outerWidth - w) / 2);
        const top = window.screenY + Math.max(0, (window.outerHeight - h) / 2);
        const popup = window.open(
            `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
            'mtai-google-signin',
            `width=${w},height=${h},left=${left},top=${top}`,
        );
        if (!popup) {
            reject(new Error('The sign-in window was blocked. Allow pop-ups for this site and try again.'));
            return;
        }

        let done = false;
        let timer;
        const finish = (fn) => {
            if (done) return;
            done = true;
            window.removeEventListener('message', onMessage);
            clearInterval(timer);
            fn();
        };
        const onMessage = (event) => {
            if (event.origin !== window.location.origin) return;
            const data = event.data || {};
            if (data.type !== 'mtai-google-signin' || data.state !== state) return;
            finish(() => {
                if (data.id_token) resolve({ idToken: data.id_token, nonce });
                else if (data.error === 'access_denied') reject(Object.assign(new Error('cancelled'), { code: 'cancelled' }));
                else reject(new Error('Google sign-in failed. Please try again.'));
            });
        };
        window.addEventListener('message', onMessage);
        timer = setInterval(() => {
            // Give a just-posted message time to arrive before treating the close as a cancel.
            if (popup.closed) setTimeout(() => finish(() => reject(Object.assign(new Error('cancelled'), { code: 'cancelled' }))), 800);
        }, 500);
    });
}
