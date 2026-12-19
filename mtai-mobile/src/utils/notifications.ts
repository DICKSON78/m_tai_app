import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useAuthStore } from '../store/authStore';

interface NotificationData {
  type?: 'order_update' | 'delivery_update' | 'assisted_session';
  session_id?: number | string;
  side?: 'customer' | 'assistant';
  order_id?: number | string;
  delivery_id?: number | string;
  [key: string]: unknown;
}

let configured = false;

export function configureNotificationHandler() {
  if (configured) return;
  configured = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

export async function scheduleLocalNotification(
  title: string,
  body: string,
  data?: Record<string, unknown>
) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data: data ?? {},
      sound: 'default',
    },
    trigger: null,
  });
}

export function handleNotificationResponse(response: Notifications.NotificationResponse) {
  const data = response.notification.request.content.data as NotificationData | undefined;
  if (!data?.type) return;

  switch (data.type) {
    case 'order_update': {
      if (data.order_id != null) {
        router.push({
          pathname: '/(customer)/order-detail',
          params: { id: String(data.order_id) },
        });
      }
      break;
    }
    case 'delivery_update': {
      if (data.delivery_id != null) {
        // New Uber/Bolt style load request opens the Accept/Reject screen.
        const isOffer = data.status === 'offered' || typeof data.link === 'string' && data.link.includes('delivery-request');
        router.push({
          pathname: isOffer
            ? '/(transporter)/delivery-request'
            : '/(transporter)/delivery-detail',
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
    default:
      break;
  }
}
