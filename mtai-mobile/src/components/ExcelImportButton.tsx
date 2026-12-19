import React, { useState } from 'react';
import { ActivityIndicator, Linking, Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { postMultipart } from '../api/upload';
import { API_URL } from '../api/client';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { showMessage } from '../utils/dialog';

export interface ImportedRow {
  row: number;
  status: 'matched' | 'not_listed' | 'ambiguous' | 'unit_not_registered' | 'invalid_quantity';
  input: { product: string; size: string; unit: string; qty: string };
  product?: any;
  unit?: { id: number | null; unit_label: string; price: number };
  quantity?: number;
  message?: string;
}

const STATUS: Record<string, { label: string; color: string }> = {
  matched: { label: 'Matched', color: COLORS.primaryDark },
  not_listed: { label: 'Not listed in this store', color: COLORS.error },
  ambiguous: { label: 'Choose product', color: '#B45309' },
  unit_not_registered: { label: 'Unit not sold here', color: '#B45309' },
  invalid_quantity: { label: 'Check quantity', color: '#B45309' },
};

/** Create Order §3: Upload Excel inside this store → preview → add matched rows (nothing auto-submitted). */
export default function ExcelImportButton({ shopId, onAdd }: { shopId: number | string; onAdd: (rows: ImportedRow[]) => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ rows: ImportedRow[]; summary: { total: number; matched: number }; notice: string } | null>(null);

  const pick = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    setBusy(true);
    try {
      const form = new FormData();
      if (Platform.OS === 'web' && (a as any).file) form.append('file', (a as any).file, a.name);
      else form.append('file', { uri: a.uri, name: a.name, type: a.mimeType ?? 'text/csv' } as unknown as Blob);
      const r = await postMultipart<any>(`/shops/${shopId}/orders/import`, form);
      setResult(r.data);
    } catch (e: any) {
      showMessage('Could not read the file', e?.response?.data?.message || 'Use the template: product, size, unit, qty.', undefined, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <View style={styles.row}>
        <TouchableOpacity onPress={() => Linking.openURL(`${API_URL}/api/public/shops/${shopId}/order-template`)}>
          <Text style={styles.link}>Template</Text>
        </TouchableOpacity>
        <TouchableOpacity testID="excel-upload" style={styles.button} onPress={pick} disabled={busy}>
          {busy ? <ActivityIndicator size="small" color={COLORS.primaryDark} /> : <MaterialIcons name="upload-file" size={16} color={COLORS.primaryDark} />}
          <Text style={styles.buttonText}>Upload Excel</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={!!result} transparent animationType="slide" onRequestClose={() => setResult(null)}>
        <View style={styles.overlay}>
          <View style={styles.sheet} testID="import-preview">
            <Text style={styles.title}>Excel preview · {result?.summary.matched} of {result?.summary.total} matched</Text>
            <Text style={styles.notice}>{result?.notice}</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {result?.rows.map((r) => {
                const st = STATUS[r.status] ?? STATUS.not_listed;
                return (
                  <View key={r.row} style={styles.item}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemName} numberOfLines={1}>{r.product?.name ?? [r.input.product, r.input.size].filter(Boolean).join(' ')}</Text>
                      <Text style={styles.itemMeta}>
                        {r.input.qty || '—'} {r.unit?.unit_label ?? r.input.unit}
                        {r.unit ? ` · TZS ${Math.round(r.unit.price).toLocaleString()}` : ''}
                      </Text>
                    </View>
                    <Text style={[styles.status, { color: st.color }]}>{st.label}</Text>
                  </View>
                );
              })}
            </ScrollView>
            <View style={styles.actions}>
              <TouchableOpacity onPress={() => setResult(null)} style={styles.secondary}><Text style={styles.secondaryText}>Discard</Text></TouchableOpacity>
              <TouchableOpacity
                testID="import-add"
                disabled={!result?.summary.matched}
                onPress={() => { onAdd(result!.rows.filter((r) => r.status === 'matched')); setResult(null); }}
                style={[styles.primary, !result?.summary.matched && { opacity: 0.5 }]}
              >
                <Text style={styles.primaryText}>Add {result?.summary.matched} to order</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  link: { fontSize: 12, color: COLORS.gray[500], fontFamily: FONTS.medium },
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.gray[200], backgroundColor: COLORS.white },
  buttonText: { fontSize: 12, fontFamily: FONTS.semibold, color: COLORS.secondary },
  overlay: { flex: 1, backgroundColor: 'rgba(11,19,43,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.white, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg, padding: SPACING.md, ...SHADOWS.md },
  title: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.secondary },
  notice: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.gray[500], marginTop: 4, marginBottom: SPACING.sm },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.gray[50] },
  itemName: { fontFamily: FONTS.medium, fontSize: 14, color: COLORS.secondary },
  itemMeta: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.gray[500] },
  status: { fontFamily: FONTS.semibold, fontSize: 11, marginLeft: 8 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: SPACING.sm, marginTop: SPACING.md },
  secondary: { paddingHorizontal: 16, paddingVertical: 12 },
  secondaryText: { fontFamily: FONTS.semibold, color: COLORS.gray[600] },
  primary: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.primaryDark, borderRadius: RADIUS.md },
  primaryText: { fontFamily: FONTS.semibold, color: COLORS.white },
});
