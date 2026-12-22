import { Platform } from 'react-native';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useAuthStore } from '../store/authStore';

interface NotificationData {
  type?: string;
  session_id?: number | string;
  side?: 'customer' | 'assistant';
  order_id?: number | string;
  delivery_id?: number | string;
  link?: string;
  status?: string;
  [key: string]: unknown;
}

/**
 * One loud channel for every alert in the app: sound, vibration and a
 * heads-up banner over whatever is on screen. The backend sends pushes to
 * this channel id too, so a push that arrives while the app is closed rings
 * the same way.
 */
export const ALERT_CHANNEL = 'mtai-alerts';

let configured = false;
let channelReady: Promise<void> | null = null;

export function ensureAlertChannel(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  channelReady ??= Notifications.setNotificationChannelAsync(ALERT_CHANNEL, {
    name: 'M-TAI alerts',
    description: 'Orders, deliveries, payments and account alerts',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    vibrationPattern: [0, 300, 200, 300],
    enableVibrate: true,
    enableLights: true,
    lightColor: '#00D4AA',
    showBadge: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  })
    .then(() => undefined)
    .catch(() => {
      channelReady = null;
    });
  return channelReady ?? Promise.resolve();
}

export function configureNotificationHandler() {
  if (configured) return;
  configured = true;

  // Shown as a banner with sound even while the app is open.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      priority: Notifications.AndroidNotificationPriority.MAX,
    }),
  });
  void ensureAlertChannel();
}

export async function scheduleLocalNotification(
  title: string,
  body: string,
  data?: Record<string, unknown>
) {
  await ensureAlertChannel();
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data: data ?? {},
      sound: 'default',
      priority: Notifications.AndroidNotificationPriority.MAX,
      vibrate: [0, 300, 200, 300],
    },
    trigger: Platform.OS === 'android' ? { channelId: ALERT_CHANNEL } : null,
  });
}

/** Route group of the signed-in role, for links that name another group. */
function roleGroup(): string {
  const role = useAuthStore.getState().user?.role;
  switch (role) {
    case 'business_owner':
      return '/(owner)';
    case 'employee':
      return '/(employee)';
    case 'transporter':
      return '/(transporter)';
    case 'admin':
      return '/(admin)';
    default:
      return '/(customer)';
  }
}

export function openNotificationTarget(data: NotificationData | undefined) {
  if (!data) return;

  // A deep link saved with the notification wins: it names the exact screen.
  if (typeof data.link === 'string' && data.link.startsWith('/(')) {
    try {
      router.push(data.link as any);
      return;
    } catch {
      /* fall through to the type-based routes */
    }
  }

  switch (data.type) {
    case 'order_update': {
      if (data.order_id != null) {
        const group = roleGroup();
        router.push({
          pathname: `${group === '/(owner)' ? '/(owner)' : '/(customer)'}/order-detail` as any,
          params: { id: String(data.order_id) },
        });
      }
      break;
    }
    case 'delivery_update': {
      if (data.delivery_id != null) {
        if (useAuthStore.getState().user?.role !== 'transporter') {
          router.push({ pathname: '/(customer)/delivery-detail' as any, params: { id: String(data.delivery_id) } });
          break;
        }
        // New Uber/Bolt style load request opens the Accept/Reject screen.
        const isOffer = data.status === 'offered' || (typeof data.link === 'string' && data.link.includes('delivery-request'));
        router.push({
          pathname: isOffer ? '/(transporter)/delivery-request' : '/(transporter)/delivery-detail',
          params: { id: String(data.delivery_id) },
        });
      }
      break;
    }
    case 'assisted_session': {
      // Du4Me: the account holder approves/confirms; the assistant returns to the workspace.
      const role = useAuthStore.getState().user?.role;
      const group = role === 'business_owner' ? '/(owner)' : role === 'employee' ? '/(employee)' : '/(customer)';
      if (data.side === 'assistant') {
        router.push({ pathname: `${group}/du4me-assist` as any, params: { session: String(data.session_id ?? '') } });
      } else {
        router.push(`${group}/assist-requests` as any);
      }
      break;
    }
    default: {
      const group = roleGroup();
      if (group === '/(owner)' || group === '/(transporter)') router.push(`${group}/notifications` as any);
      break;
    }
  }
}

export function handleNotificationResponse(response: Notifications.NotificationResponse) {
  openNotificationTarget(response.notification.request.content.data as NotificationData | undefined);
}
