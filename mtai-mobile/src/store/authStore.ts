import { create } from 'zustand';
import api from '../api/client';
import { User } from '../api/types';
import { saveToken, saveUser, getToken, getUser, clearAuth, setGuestStorage } from '../utils/storage';
import { useCartStore } from './cartStore';
import { usePersonalModeStore } from './personalModeStore';

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  /** Req §4: signed in on a shared/borrowed device (memory-only session, 10-min idle sign-out) */
  guestDevice: boolean;
  login: (login: string, password: string, opts?: { guestDevice?: boolean }) => Promise<void>;
  /** Firebase ID token from Google sign-in → M-TAI session (POST /auth/google) */
  loginWithGoogle: (idToken: string, nonce?: string) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    password_confirmation: string;
  }) => Promise<void>;
  registerSeller: (payload: Record<string, unknown>) => Promise<void>;
  registerTransporter: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    password_confirmation: string;
    vehicle_type: string;
    plate_number?: string;
    region?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  restoreSession: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isLoading: true,
  isAuthenticated: false,
  guestDevice: false,

  login: async (login: string, password: string, opts?: { guestDevice?: boolean }) => {
    const guestDevice = !!opts?.guestDevice;
    const res = await api.post('/login', { login, password, guest_device: guestDevice, device_name: guestDevice ? 'Shared device (M-TAI app)' : 'M-TAI app' });
    const { token, user } = res.data;
    if (guestDevice) {
      // Nothing about this person is left on the shared device.
      await clearAuth();
    }
    setGuestStorage(guestDevice);
    await saveToken(token);
    await saveUser(user);
    set({ user, token, isAuthenticated: true, guestDevice });
  },

  register: async ({ name, email, phone, password, password_confirmation }) => {
    const res = await api.post('/register/customer', {
      name,
      email,
      phone,
      password,
      password_confirmation,
    });
    const { token, user } = res.data;
    await saveToken(token);
    await saveUser(user);
    set({ user, token, isAuthenticated: true });
  },

  registerSeller: async (payload) => {
    const res = await api.post('/register/seller', payload);
    const { token, user } = res.data;
    await saveToken(token);
    await saveUser(user);
    set({ user, token, isAuthenticated: true });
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
  }) => {
    const res = await api.post('/register/transporter', {
      name,
      email,
      phone,
      password,
      password_confirmation,
      vehicle_type,
      plate_number: plate_number || undefined,
      region: region || undefined,
    });
    const { token, user } = res.data;
    await saveToken(token);
    await saveUser(user);
    set({ user, token, isAuthenticated: true });
  },

  loginWithGoogle: async (idToken: string, nonce?: string) => {
    const res = await api.post('/auth/google', { id_token: idToken, nonce });
    const { token, user } = res.data;
    await saveToken(token);
    await saveUser(user);
    set({ user, token, isAuthenticated: true });
  },

  logout: async () => {
    try { await api.post('/logout'); } catch {}
    await clearAuth();
    setGuestStorage(false);
    usePersonalModeStore.getState().exitPersonalMode();
    // Clear cached personal data (cart etc.) so the next person starts clean.
    try { useCartStore.setState({ items: [], businessId: null }); } catch {}
    set({ user: null, token: null, isAuthenticated: false, guestDevice: false });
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

  refreshUser: async () => {
    try {
      const res = await api.get('/user');
      const user = res.data;
      await saveUser(user);
      set({ user });
    } catch {}
  },
}));
