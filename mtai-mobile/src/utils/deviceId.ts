import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'mtai_device_id';
let cached: string | null = null;

/** Stable random id for this install, so the server can remember devices that already passed a login code. */
export async function getDeviceId(): Promise<string> {
  if (cached) return cached;
  let id = await AsyncStorage.getItem(KEY).catch(() => null);
  if (!id) {
    id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    await AsyncStorage.setItem(KEY, id).catch(() => undefined);
  }
  cached = id;
  return id;
}
