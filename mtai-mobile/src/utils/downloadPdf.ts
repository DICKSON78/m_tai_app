import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import api, { API_URL } from '../api/client';
import { getToken } from './storage';

/**
 * Download a PDF the API generates (path relative to /api, with query) and
 * hand it to the share sheet so it can be saved, printed or sent.
 */
export async function downloadApiPdf(
  path: string,
  params: Record<string, string>,
  filename: string
): Promise<void> {
  if (Platform.OS === 'web') {
    const res = await api.get(path, { params, responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const token = await getToken();
  const query = new URLSearchParams(params).toString();
  const target = `${FileSystem.cacheDirectory}${filename}`;
  const result = await FileSystem.downloadAsync(`${API_URL}/api${path}${query ? `?${query}` : ''}`, target, {
    headers: { Accept: 'application/pdf', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (result.status !== 200) {
    throw new Error(`Download failed (${result.status})`);
  }
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(result.uri, { mimeType: 'application/pdf', dialogTitle: filename, UTI: 'com.adobe.pdf' });
  }
}
