import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import api from '../api/client';
import { useAuthStore } from '../store/authStore';
import { ensureAlertChannel } from '../utils/notifications';

/** token → user id it was last registered for, so each sign-in re-links the device once. */
let registeredFor: { token: string; userId: number } | null = null;

/**
 * The device's push address. On Android this is the FCM token straight from
 * Firebase (the server sends to FCM itself); elsewhere an Expo push token when
 * the build has an Expo project id.
 */
async function devicePushToken(): Promise<string | null> {
  if (Platform.OS === 'android') {
    try {
      const native = await Notifications.getDevicePushTokenAsync();
      if (typeof native.data === 'string' && native.data) return native.data;
    } catch {
      /* no Firebase in this build: fall back below */
    }
  }
  const projectId =
    (Constants.expoConfig?.extra as any)?.eas?.projectId ?? (Constants as any).easConfig?.projectId;
  if (!projectId) return null;
  try {
    return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch {
    return null;
  }
}

export default function usePushNotifications() {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const [pushToken, setPushToken] = useState<string | null>(registeredFor?.token ?? null);
  const [notification, setNotification] = useState<Notifications.Notification | null>(null);

  const requestPermission = useCallback(async (): Promise<string | null> => {
    if (Platform.OS === 'web' || !Device.isDevice) return null;

    // The channel must exist before Android 13 shows the permission prompt.
    await ensureAlertChannel();

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowSound: true, allowBadge: true },
      });
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return null;

    const token = await devicePushToken();
    if (!token) return null;
    setPushToken(token);

    const currentUser = useAuthStore.getState().user?.id;
    if (currentUser && (registeredFor?.token !== token || registeredFor.userId !== currentUser)) {
      try {
        await api.post('/push/subscribe', {
          token,
          platform: Platform.OS,
          device_name: Device.deviceName || Device.modelName || `${Platform.OS} device`,
        });
        registeredFor = { token, userId: currentUser };
      } catch {
        // Best-effort; retried on next launch or sign-in.
      }
    }
    return token;
  }, []);

  // Ask (and link this device to the account) on launch and after each sign-in.
  useEffect(() => {
    void requestPermission();
  }, [requestPermission, userId]);

  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener(setNotification);
    return () => subscription.remove();
  }, []);

  return { pushToken, notification, requestPermission };
}

/** Unlink this device before signing out, so the next person doesn't get the alerts. */
export async function unlinkPushDevice(): Promise<void> {
  const token = registeredFor?.token;
  registeredFor = null;
  if (!token) return;
  await api.post('/push/unsubscribe', { token }).catch(() => undefined);
}
