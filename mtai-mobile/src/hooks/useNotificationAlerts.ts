import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import api from '../api/client';
import { useAuthStore } from '../store/authStore';
import { scheduleLocalNotification } from '../utils/notifications';

const POLL_MS = 15000;
const seenKey = (userId: number) => `mtai.notifications.lastAlerted.${userId}`;

interface InboxItem {
  id: number;
  title: string;
  message: string;
  type?: string | null;
  link?: string | null;
}

/** Texts already shown by a push, so the inbox check doesn't ring twice for one event. */
const recentlyShown = new Map<string, number>();
const textKey = (title: string, body: string) => `${title}\u0000${body}`;
function remember(title: string, body: string) {
  const now = Date.now();
  recentlyShown.set(textKey(title, body), now);
  for (const [k, t] of recentlyShown) if (now - t > 10 * 60 * 1000) recentlyShown.delete(k);
}

/**
 * Rings (sound + banner over the screen) for every new in-app notification,
 * for every role, while the app is running. Pushes cover the app being
 * closed; this covers the open app and anything a push missed.
 */
export default function useNotificationAlerts() {
  const userId = useAuthStore((s) => (s.isAuthenticated ? s.user?.id ?? null : null));

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationReceivedListener((n) => {
      remember(n.request.content.title ?? '', n.request.content.body ?? '');
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' || !userId) return;
    let stopped = false;
    let busy = false;
    let lastId: number | null = null;

    const check = async () => {
      if (stopped || busy) return;
      busy = true;
      try {
        if (lastId === null) {
          const saved = await AsyncStorage.getItem(seenKey(userId));
          lastId = saved ? Number(saved) : -1;
        }
        const res = await api.get('/notifications', { params: { read: 0 } });
        const items: InboxItem[] = (res.data?.data ?? res.data ?? []) as InboxItem[];
        if (!Array.isArray(items) || stopped) return;
        const newest = items.reduce((m, n) => Math.max(m, Number(n.id) || 0), 0);

        if (lastId === -1) {
          // First run on this device: start from now, don't replay the backlog.
          lastId = newest;
        } else {
          const fresh = items.filter((n) => Number(n.id) > (lastId as number)).sort((a, b) => a.id - b.id);
          const toRing = fresh.filter((n) => !recentlyShown.has(textKey(n.title, n.message)));
          if (toRing.length > 3) {
            await scheduleLocalNotification('M-TAI', `${toRing.length} new notifications`, { type: 'inbox' });
          } else {
            for (const n of toRing) {
              remember(n.title, n.message);
              await scheduleLocalNotification(n.title, n.message, {
                type: n.type ?? 'inbox',
                link: n.link ?? undefined,
                notification_id: n.id,
              });
            }
          }
          if (newest > (lastId as number)) lastId = newest;
        }
        await AsyncStorage.setItem(seenKey(userId), String(lastId));
      } catch {
        /* offline or signed out: try again on the next tick */
      } finally {
        busy = false;
      }
    };

    void check();
    const timer = setInterval(check, POLL_MS);
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    return () => {
      stopped = true;
      clearInterval(timer);
      appState.remove();
    };
  }, [userId]);
}
