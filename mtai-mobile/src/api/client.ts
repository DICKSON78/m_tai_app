import Constants from 'expo-constants';
import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { getToken, clearAuth } from '../utils/storage';
import { usePersonalModeStore } from '../store/personalModeStore';
import i18n from '../i18n';

// EXPO_PUBLIC_API_URL lets local/web testing point at a dev backend without editing app.json.
export const API_URL = process.env.EXPO_PUBLIC_API_URL || Constants.expoConfig?.extra?.apiUrl || 'https://www.mtai.co.tz';

const api = axios.create({
  baseURL: `${API_URL}/api`,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
});

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const token = await getToken();
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // API messages follow the app language (English default, Swahili option).
  if (config.headers) config.headers['X-Locale'] = i18n.language === 'sw' ? 'sw' : 'en';
  return config;
});

type UnauthorizedHandler = (reason?: string, message?: string) => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

/** Lets the app react when the server ends the session (e.g. Guest Device idle timeout). */
export function setUnauthorizedHandler(fn: UnauthorizedHandler | null) {
  unauthorizedHandler = fn;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    if (error.response?.status === 401) {
      await clearAuth();
      usePersonalModeStore.getState().exitPersonalMode();
      const data = error.response.data as { reason?: string; message?: string } | undefined;
      unauthorizedHandler?.(data?.reason, data?.message);
    }
    return Promise.reject(error);
  }
);

export default api;
