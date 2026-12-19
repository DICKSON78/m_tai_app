// Where the sign-in token lives. On a guest (shared/borrowed) device it is kept in
// sessionStorage only, so closing the tab signs the person out (Req §3–4).
const GUEST_FLAG = 'mtai_guest_device';

const isGuest = () => sessionStorage.getItem(GUEST_FLAG) === '1';
const store = () => (isGuest() ? sessionStorage : localStorage);

export function getToken() {
    return sessionStorage.getItem('auth_token') || localStorage.getItem('auth_token');
}

export function getStoredUser() {
    return store().getItem('user');
}

export function saveSession(token, user, { guest = false } = {}) {
    clearSession();
    if (guest) sessionStorage.setItem(GUEST_FLAG, '1');
    const s = guest ? sessionStorage : localStorage;
    s.setItem('auth_token', token);
    s.setItem('user', JSON.stringify(user));
}

export function saveUser(user) {
    store().setItem('user', JSON.stringify(user));
}

export function clearSession() {
    [localStorage, sessionStorage].forEach((s) => {
        s.removeItem('auth_token');
        s.removeItem('user');
    });
    sessionStorage.removeItem(GUEST_FLAG);
}

export { isGuest as isGuestDevice };
