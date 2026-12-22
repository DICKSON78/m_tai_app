import { router } from 'expo-router';

/** Opens the in-app turn-by-turn screen for a delivery stop. */
export function navigateInApp(
  latitude: number,
  longitude: number,
  opts: { label?: string | null; stage?: 'pickup' | 'destination'; phone?: string | null } = {}
) {
  router.push({
    pathname: '/(transporter)/navigate' as any,
    params: {
      lat: String(latitude),
      lng: String(longitude),
      label: opts.label ?? '',
      stage: opts.stage ?? 'destination',
      ...(opts.phone ? { phone: opts.phone } : {}),
    },
  });
}
