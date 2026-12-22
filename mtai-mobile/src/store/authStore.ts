import { create } from 'zustand';
import api from '../api/client';
import { User } from '../api/types';
import { saveToken, saveUser, getToken, getUser, clearAuth, setGuestStorage } from '../utils/storage';
import { useCartStore } from './cartStore';
import { getDeviceId } from '../utils/deviceId';
import { usePersonalModeStore } from './personalModeStore';

/** Server asked for the 6-digit email code before giving a session. */
export interface OtpChallenge {
  challenge: string;
  purpose: 'login' | 'verify';
  email: string;
  expires_in: number;
  resend_in: number;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  /** Req §4: signed in on a shared/borrowed device (memory-only session, 10-min idle sign-out) */
  guestDevice: boolean;
  /** Pending email code (2-step login / new account) — see app/(auth)/verify-otp. */
  pendingOtp: (OtpChallenge & { guestDevice: boolean; home?: string }) | null;
  /** Resolves with a challenge when an email code is needed, otherwise null (signed in). */
  login: (login: string, password: string, opts?: { guestDevice?: boolean }) => Promise<OtpChallenge | null>;
  verifyOtp: (code: string) => Promise<void>;
  resendOtp: () => Promise<number>;
  /** Firebase ID token from Google sign-in → M-TAI session (POST /auth/google) */
  loginWithGoogle: (idToken: string) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    password_confirmation: string;
  }) => Promise<OtpChallenge | null>;
  registerSeller: (payload: Record<string, unknown>) => Promise<OtpChallenge | null>;
  registerTransporter: (payload: {
    name: string;
    email: string;
    phone: string;
    password?: string;
    password_confirmation?: string;
    vehicle_type: string;
    plate_number?: string;
    region?: string;
    google_id_token?: string;
  }) => Promise<OtpChallenge | null>;
  logout: () => Promise<void>;
  restoreSession: () => Promise<void>;
  refreshUser: () => Promise<void>;
  /** Same account, new role (becomes the active one). Shop/vehicle details as the role needs. */
  addRole: (role: RoleKey, payload?: Record<string, unknown>) => Promise<User>;
  /** Use another role this account already holds. */
  switchRole: (role: RoleKey) => Promise<User>;
}

export type RoleKey = 'customer' | 'business_owner' | 'transporter';

async function storeSession(data: any, guestDevice: boolean, set: (s: Partial<AuthState>) => void) {
  const { token, user } = data;
  if (guestDevice) {
    // Nothing about this person is left on the shared device.
    await clearAuth();
  }
  setGuestStorage(guestDevice);
  await saveToken(token);
  await saveUser(user);
  set({ user, token, isAuthenticated: true, guestDevice, pendingOtp: null });
}

/** Either keep the challenge for the code screen, or sign straight in. */
async function sessionOrChallenge(data: any, guestDevice: boolean, set: (s: Partial<AuthState>) => void, home?: string) {
  if (data?.otp_required) {
    const challenge: OtpChallenge = {
      challenge: data.challenge,
      purpose: data.purpose,
      email: data.email,
      expires_in: data.expires_in,
      resend_in: data.resend_in,
    };
    set({ pendingOtp: { ...challenge, guestDevice, home } });
    return challenge;
  }
  await storeSession(data, guestDevice, set);
  return null;
}

const device = async (guest = false) => ({
  device_id: await getDeviceId(),
  device_name: guest ? 'Shared device (M-TAI app)' : 'M-TAI app',
});

export const useAuthStore = create<AuthState>((set, get) => ({
  pendingOtp: null,
  user: null,
  token: null,
  isLoading: true,
  isAuthenticated: false,
  guestDevice: false,

  login: async (login: string, password: string, opts?: { guestDevice?: boolean }) => {
    const guestDevice = !!opts?.guestDevice;
    const res = await api.post('/login', { login, password, guest_device: guestDevice, ...(await device(guestDevice)) });
    return sessionOrChallenge(res.data, guestDevice, set);
  },

  verifyOtp: async (code: string) => {
    const pending = get().pendingOtp;
    if (!pending) throw new Error('Your code has expired. Please sign in again.');
    const res = await api.post('/auth/otp/verify', { challenge: pending.challenge, code });
    await storeSession(res.data, !!res.data.guest_device, set);
  },

  resendOtp: async () => {
    const pending = get().pendingOtp;
    if (!pending) throw new Error('Your code has expired. Please sign in again.');
    const res = await api.post('/auth/otp/resend', { challenge: pending.challenge });
    return Number(res.data?.resend_in ?? 60);
  },

  register: async ({ name, email, phone, password, password_confirmation }) => {
    const res = await api.post('/register/customer', {
      name,
      email,
      phone,
      password,
      password_confirmation,
      ...(await device()),
    });
    return sessionOrChallenge(res.data, false, set, '/');
  },

  registerSeller: async (payload) => {
    const res = await api.post('/register/seller', { ...payload, ...(await device()) });
    return sessionOrChallenge(res.data, false, set, '/');
  },

  registerTransporter: async ({
    name,
    email,
    phone,
    password,
    password_confirmation,
    vehicle_type,
    plate_number,
    region,
    google_id_token,
  }) => {
    const res = await api.post('/register/transporter', {
      name,
      email,
      phone,
      password: password || undefined,
      password_confirmation: password_confirmation || undefined,
      vehicle_type,
      plate_number: plate_number || undefined,
      region: region || undefined,
      google_id_token,
      ...(await device()),
    });
    return sessionOrChallenge(res.data, false, set, '/(transporter)');
  },

  loginWithGoogle: async (idToken: string) => {
    const res = await api.post('/auth/google', { id_token: idToken, ...(await device()) });
    await storeSession(res.data, false, set);
  },

  logout: async () => {
    // Stop this device getting the account's alerts (loaded lazily: the hook imports this store).
    try { await require('../hooks/usePushNotifications').unlinkPushDevice(); } catch {}
    try { await api.post('/logout'); } catch {}
    await clearAuth();
    setGuestStorage(false);
    usePersonalModeStore.getState().exitPersonalMode();
    // Clear cached personal data (cart etc.) so the next person starts clean.
    try { useCartStore.setState({ items: [], businessId: null }); } catch {}
    set({ user: null, token: null, isAuthenticated: false, guestDevice: false, pendingOtp: null });
  },

  restoreSession: async () => {
    try {
      const token = await getToken();
      if (!token) {
        set({ isLoading: false });
        return;
      }
      const res = await api.get('/user');
      const user = res.data;
      await saveUser(user);
      set({ user, token, isAuthenticated: true, isLoading: false });
    } catch {
      await clearAuth();
      usePersonalModeStore.getState().exitPersonalMode();
      set({ isLoading: false });
    }
  },

  addRole: async (role, payload = {}) => {
    const res = await api.post(`/account/roles/${role}`, payload);
    const user = res.data.user as User;
    await saveUser(user);
    usePersonalModeStore.getState().exitPersonalMode();
    set({ user });
    return user;
  },

  switchRole: async (role) => {
    const res = await api.post('/account/switch-role', { role });
    const user = res.data.user as User;
    await saveUser(user);
    usePersonalModeStore.getState().exitPersonalMode();
    set({ user });
    return user;
  },

  refreshUser: async () => {
    try {
      const res = await api.get('/user');
      const user = res.data;
      await saveUser(user);
      set({ user });
    } catch {}
  },
}));
