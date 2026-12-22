import type { MaterialIcons } from '@expo/vector-icons';

/** Vehicle types shared by driver sign-up, fares and delivery requests (same keys as the API). */
export const VEHICLE_ICONS: Record<string, keyof typeof MaterialIcons.glyphMap> = {
  motorcycle: 'two-wheeler',
  tuktuk: 'electric-rickshaw',
  car: 'directions-car',
  pickup: 'airport-shuttle',
  truck: 'local-shipping',
  bicycle: 'directions-bike',
};

export const VEHICLE_HINTS: Record<string, string> = {
  motorcycle: 'Small parcels',
  tuktuk: 'Light loads',
  car: 'Boxes and bags',
  pickup: 'Medium cargo',
  truck: 'Heavy cargo',
  bicycle: 'Short trips',
};

export const vehicleIcon = (t?: string | null) => (t && VEHICLE_ICONS[t]) || 'local-shipping';
