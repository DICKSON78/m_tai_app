import Constants from 'expo-constants';

const API_URL = process.env.EXPO_PUBLIC_API_URL || Constants.expoConfig?.extra?.apiUrl || 'https://www.mtai.co.tz';

/** Resolve any storage path or URL the API returns into an absolute URI. */
export function resolveAssetUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  if (/^(https?:|data:|file:|blob:)/i.test(path)) return path;
  const clean = path.replace(/^\/+/, '').replace(/^storage\//, '');
  return `${API_URL}/storage/${clean}`;
}

/** Product image: gallery first, then the main image, then the raw path. */
export function productImageUri(p?: {
  images?: { url?: string | null; image_path?: string | null }[] | null;
  image_url?: string | null;
  image?: string | null;
} | null): string | undefined {
  if (!p) return undefined;
  const first = p.images?.find((i) => i?.url || i?.image_path);
  return resolveAssetUrl(first?.url ?? first?.image_path ?? p.image_url ?? p.image);
}
