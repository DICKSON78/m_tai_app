import AsyncStorage from '@react-native-async-storage/async-storage';

const TOKEN_KEY = 'mtai_token';
const USER_KEY = 'mtai_user';

/**
 * Req §4 Guest Device: on a shared/borrowed device the session lives in
 * memory only — nothing is written to the device, and it is gone when the
 * app closes or the user signs out.
 */
let guestMode = false;
let memoryToken: string | null = null;
let memoryUser: any | null = null;

export function setGuestStorage(enabled: boolean) {
  guestMode = enabled;
  if (!enabled) {
    memoryToken = null;
    memoryUser = null;
  }
}

export function isGuestStorage(): boolean {
  return guestMode;
}

export async function saveToken(token: string) {
  if (guestMode) {
    memoryToken = token;
    return;
  }
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

export async function getToken(): Promise<string | null> {
  if (guestMode) return memoryToken;
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function removeToken() {
  memoryToken = null;
  memoryUser = null;
  await AsyncStorage.removeItem(TOKEN_KEY);
  await AsyncStorage.removeItem(USER_KEY);
}

export async function saveUser(user: any) {
  if (guestMode) {
    memoryUser = user;
    return;
  }
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
}

export async function getUser(): Promise<any | null> {
  if (guestMode) return memoryUser;
  const raw = await AsyncStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

export async function clearAuth() {
  memoryToken = null;
  memoryUser = null;
  await AsyncStorage.removeItem(TOKEN_KEY);
  await AsyncStorage.removeItem(USER_KEY);
}
