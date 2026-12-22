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

/** How big the customer's load is — the same keys and meaning as the API. */
export const LOAD_SIZES: { key: string; label: string; hint: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { key: 'small', label: 'Small', hint: 'A bag or small box · up to 20 kg', icon: 'shopping-bag' },
  { key: 'medium', label: 'Medium', hint: 'A few boxes or sacks · up to 100 kg', icon: 'inventory-2' },
  { key: 'large', label: 'Large', hint: 'Furniture, appliances · up to 1 tonne', icon: 'chair' },
  { key: 'bulk', label: 'Bulk', hint: 'Very heavy goods · over 1 tonne', icon: 'local-shipping' },
];

export const loadSizeLabel = (k?: string | null) => LOAD_SIZES.find((l) => l.key === k) ?? null;
