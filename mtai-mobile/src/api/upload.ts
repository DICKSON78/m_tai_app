import { Platform } from 'react-native';
import type { ImagePickerAsset } from 'expo-image-picker';
import api from './client';

/** Append a picked image so it uploads both from Expo Web and from devices. */
export async function appendAsset(form: FormData, field: string, asset: ImagePickerAsset, index: number): Promise<void> {
  const name = asset.fileName ?? `evidence-${index + 1}.jpg`;
  const type = asset.mimeType ?? 'image/jpeg';

  if (Platform.OS === 'web') {
    const file = (asset as ImagePickerAsset & { file?: File }).file;
    if (file) {
      form.append(field, file, file.name || name);
      return;
    }
    const blob = await (await fetch(asset.uri)).blob();
    form.append(field, blob, name);
    return;
  }

  // React Native's FormData accepts { uri, name, type } objects.
  form.append(field, { uri: asset.uri, name, type } as unknown as Blob);
}

/** POST multipart without the client's JSON content-type default. */
export function postMultipart<T = unknown>(path: string, form: FormData) {
  return api.post<T>(path, form, {
    headers: Platform.OS === 'web' ? { 'Content-Type': undefined as unknown as string } : { 'Content-Type': 'multipart/form-data' },
    transformRequest: (data) => data,
  });
}
