import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import api from '../../api/client';
import { postMultipart } from '../../api/upload';
import BottomSheet from '../BottomSheet';
import Button from '../Button';
import BarcodeScanner from './BarcodeScanner';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';
import { downloadApiFile } from '../../utils/downloadPdf';

type Icon = keyof typeof MaterialIcons.glyphMap;
export type AddMethod = 'form' | 'scan' | 'stock' | 'bulk' | 'import';

const METHODS: { key: AddMethod; icon: Icon; title: string; hint: string }[] = [
  { key: 'form', icon: 'add-box', title: 'Add product', hint: 'Fill in one product' },
  { key: 'scan', icon: 'qr-code-scanner', title: 'Scan barcode', hint: 'Scan to find it, or create it with the code' },
  { key: 'stock', icon: 'move-to-inbox', title: 'Add stock', hint: 'Scan a product you have, then add quantity' },
  { key: 'bulk', icon: 'playlist-add', title: 'Bulk add', hint: 'Many products in one go' },
  { key: 'import', icon: 'upload-file', title: 'Import Excel / CSV', hint: 'Upload a product list file' },
];

/** The "+" menu: every way of adding products, as in the POS. */
export function AddMethodsSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (m: AddMethod) => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Add products" subtitle="Choose how you want to add" testID="add-methods">
      <ScrollView contentContainerStyle={styles.methods}>
        {METHODS.map((m) => (
          <TouchableOpacity
            key={m.key}
            style={styles.method}
            activeOpacity={0.85}
            onPress={() => onPick(m.key)}
            testID={`add-method-${m.key}`}
          >
            <View style={styles.methodIcon}>
              <MaterialIcons name={m.icon} size={22} color={COLORS.primaryDark} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.methodTitle}>{m.title}</Text>
              <Text style={styles.methodHint}>{m.hint}</Text>
            </View>
            <MaterialIcons name="chevron-right" size={22} color={COLORS.gray[400]} />
          </TouchableOpacity>
        ))}
      </ScrollView>
    </BottomSheet>
  );
}

interface BulkRow {
  key: number;
  name: string;
  selling_price: string;
  quantity: string;
  barcode: string;
}

interface Result {
  created: number;
  skipped: { row: number; name?: string; reason: string }[];
}

let rowKeys = 0;
const blankRow = (): BulkRow => ({ key: ++rowKeys, name: '', selling_price: '', quantity: '', barcode: '' });

/** Bulk add: rows of name / price / quantity / barcode, saved together. */
export function BulkAddSheet({
  visible,
  businessId,
  onClose,
  onDone,
}: {
  visible: boolean;
  businessId: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [rows, setRows] = useState<BulkRow[]>([blankRow(), blankRow(), blankRow()]);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanFor, setScanFor] = useState<number | null>(null);

  useEffect(() => {
    if (visible) {
      setRows([blankRow(), blankRow(), blankRow()]);
      setResult(null);
      setError(null);
    }
  }, [visible]);

  const update = (key: number, field: keyof BulkRow, value: string) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [field]: value } : r)));

  const filled = rows.filter((r) => r.name.trim() || r.selling_price.trim());

  const save = async () => {
    if (!businessId || filled.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.post<Result>(`/owner/businesses/${businessId}/products/bulk`, {
        items: filled.map((r) => ({
          name: r.name.trim(),
          selling_price: r.selling_price.trim(),
          quantity: r.quantity.trim() || 0,
          barcode: r.barcode.trim() || undefined,
        })),
      });
      setResult(res.data);
      onDone();
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Could not save the products. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Bulk add"
      subtitle={result ? 'Done' : `${filled.length} product${filled.length === 1 ? '' : 's'} ready`}
      testID="bulk-add"
      footer={
        result ? (
          <Button title="Done" size="md" onPress={onClose} style={{ flex: 1 }} />
        ) : (
          <>
            <Button
              title="Add row"
              variant="outline"
              size="md"
              onPress={() => setRows((rs) => [...rs, blankRow()])}
              style={{ flex: 1 }}
              testID="bulk-add-row"
            />
            <Button
              title={`Save ${filled.length || ''}`.trim()}
              size="md"
              loading={saving}
              disabled={filled.length === 0}
              onPress={save}
              style={{ flex: 1 }}
              testID="bulk-save"
            />
          </>
        )
      }
    >
      {result ? (
        <ResultView result={result} />
      ) : (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.help}>Name and selling price are required. Leave a row empty to skip it.</Text>
          {rows.map((r, i) => (
            <View key={r.key} style={styles.rowCard}>
              <View style={styles.rowHead}>
                <Text style={styles.rowNo}>#{i + 1}</Text>
                {rows.length > 1 ? (
                  <TouchableOpacity onPress={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} hitSlop={8}>
                    <MaterialIcons name="delete-outline" size={20} color={COLORS.gray[400]} />
                  </TouchableOpacity>
                ) : null}
              </View>
              <TextInput
                value={r.name}
                onChangeText={(v) => update(r.key, 'name', v)}
                placeholder="Product name"
                placeholderTextColor={COLORS.gray[400]}
                style={styles.input}
                testID={`bulk-name-${i}`}
              />
              <View style={styles.inline}>
                <TextInput
                  value={r.selling_price}
                  onChangeText={(v) => update(r.key, 'selling_price', v)}
                  placeholder="Price (TZS)"
                  placeholderTextColor={COLORS.gray[400]}
                  keyboardType="numeric"
                  style={[styles.input, { flex: 1.2 }]}
                  testID={`bulk-price-${i}`}
                />
                <TextInput
                  value={r.quantity}
                  onChangeText={(v) => update(r.key, 'quantity', v)}
                  placeholder="Qty"
                  placeholderTextColor={COLORS.gray[400]}
                  keyboardType="numeric"
                  style={[styles.input, { flex: 0.8 }]}
                  testID={`bulk-qty-${i}`}
                />
              </View>
              <View style={styles.inline}>
                <TextInput
                  value={r.barcode}
                  onChangeText={(v) => update(r.key, 'barcode', v)}
                  placeholder="Barcode (optional)"
                  placeholderTextColor={COLORS.gray[400]}
                  style={[styles.input, { flex: 1 }]}
                />
                <TouchableOpacity style={styles.scanBtn} onPress={() => setScanFor(r.key)} accessibilityLabel="Scan barcode">
                  <MaterialIcons name="qr-code-scanner" size={20} color={COLORS.primaryDark} />
                </TouchableOpacity>
              </View>
            </View>
          ))}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </ScrollView>
      )}
      <BarcodeScanner
        visible={scanFor !== null}
        onClose={() => setScanFor(null)}
        onScanned={(code) => {
          if (scanFor !== null) update(scanFor, 'barcode', code);
          setScanFor(null);
        }}
      />
    </BottomSheet>
  );
}

/** Import a CSV / Excel product list (template available). */
export function ImportSheet({
  visible,
  businessId,
  onClose,
  onDone,
}: {
  visible: boolean;
  businessId: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setResult(null);
      setError(null);
    }
  }, [visible]);

  const template = async () => {
    if (!businessId) return;
    try {
      await downloadApiFile(`/owner/businesses/${businessId}/products/import-template`, {}, 'products-template.csv', 'text/csv');
    } catch {
      setError('Could not download the template.');
    }
  };

  const pick = async () => {
    if (!businessId) return;
    const res = await DocumentPicker.getDocumentAsync({
      type: [
        'text/csv',
        'text/comma-separated-values',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      if (Platform.OS === 'web' && (a as any).file) form.append('file', (a as any).file, a.name);
      else form.append('file', { uri: a.uri, name: a.name, type: a.mimeType ?? 'text/csv' } as unknown as Blob);
      const r = await postMultipart<Result>(`/owner/businesses/${businessId}/products/import`, form);
      setResult(r.data);
      onDone();
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Could not read the file. Use the template.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Import products"
      subtitle="Excel (.xlsx, .xls) or CSV"
      testID="import-sheet"
      footer={
        result ? (
          <Button title="Done" size="md" onPress={onClose} style={{ flex: 1 }} />
        ) : (
          <>
            <Button title="Template" variant="outline" size="md" onPress={template} style={{ flex: 1 }} testID="import-template" />
            <Button
              title="Choose file"
              size="md"
              loading={busy}
              onPress={pick}
              style={{ flex: 1 }}
              icon={busy ? undefined : <MaterialIcons name="upload-file" size={18} color={COLORS.white} />}
              testID="import-choose"
            />
          </>
        )
      }
    >
      {result ? (
        <ResultView result={result} />
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>How it works</Text>
            <Text style={styles.help}>
              The first row names the columns. <Text style={styles.bold}>name</Text> and{' '}
              <Text style={styles.bold}>selling_price</Text> are required; you may add buying_price, quantity, unit, sku,
              barcode and category. New categories are created for you.
            </Text>
            <View style={styles.sample}>
              <Text style={styles.sampleText}>name, selling_price, quantity, barcode</Text>
              <Text style={styles.sampleText}>Mchele 5kg, 15000, 20, 6201234567890</Text>
            </View>
            <Text style={styles.help}>
              Products with an SKU or barcode you already have are skipped, so importing the same file twice is safe.
            </Text>
          </View>
          {busy ? (
            <View style={styles.busy}>
              <ActivityIndicator color={COLORS.primary} />
              <Text style={styles.help}>Importing…</Text>
            </View>
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </ScrollView>
      )}
    </BottomSheet>
  );
}

/** Add stock to one product (after scanning it). */
export function StockSheet({
  product,
  onClose,
  onSaved,
}: {
  product: { id: number; name: string; quantity: number; unit?: string } | null;
  onClose: () => void;
  onSaved: (newQty: number) => void;
}) {
  const [qty, setQty] = useState('1');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (product) {
      setQty('1');
      setError(null);
    }
  }, [product]);

  const n = Math.max(0, Math.floor(Number(qty) || 0));
  const save = async () => {
    if (!product || n <= 0) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.post<{ quantity: number }>(`/owner/products/${product.id}/stock`, { quantity: n, action: 'add' });
      onSaved(Number(res.data?.quantity ?? product.quantity + n));
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Could not add stock.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      visible={!!product}
      onClose={onClose}
      title="Add stock"
      subtitle={product?.name}
      testID="stock-sheet"
      footer={
        <Button
          title={`Add ${n} ${product?.unit || ''}`.trim()}
          size="md"
          loading={saving}
          disabled={n <= 0}
          onPress={save}
          style={{ flex: 1 }}
          testID="stock-save"
        />
      }
    >
      <View style={styles.body}>
        <View style={styles.card}>
          <View style={styles.stockRow}>
            <Text style={styles.help}>In stock now</Text>
            <Text style={styles.stockNow}>
              {product?.quantity ?? 0} {product?.unit || ''}
            </Text>
          </View>
          <View style={styles.stepper}>
            <TouchableOpacity style={styles.stepBtn} onPress={() => setQty(String(Math.max(1, n - 1)))}>
              <MaterialIcons name="remove" size={22} color={COLORS.primaryDark} />
            </TouchableOpacity>
            <TextInput
              value={qty}
              onChangeText={setQty}
              keyboardType="numeric"
              style={styles.stepInput}
              selectTextOnFocus
              testID="stock-qty"
            />
            <TouchableOpacity style={styles.stepBtn} onPress={() => setQty(String(n + 1))}>
              <MaterialIcons name="add" size={22} color={COLORS.primaryDark} />
            </TouchableOpacity>
          </View>
          <Text style={[styles.help, { textAlign: 'center' }]}>
            New total: {(product?.quantity ?? 0) + n} {product?.unit || ''}
          </Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </BottomSheet>
  );
}

function ResultView({ result }: { result: Result }) {
  return (
    <ScrollView contentContainerStyle={styles.body} testID="add-result">
      <View style={[styles.card, styles.resultCard]}>
        <MaterialIcons name="check-circle" size={36} color={COLORS.success} />
        <Text style={styles.resultBig}>
          {result.created} product{result.created === 1 ? '' : 's'} added
        </Text>
        {result.skipped.length ? (
          <Text style={styles.help}>{result.skipped.length} skipped. See why below.</Text>
        ) : null}
      </View>
      {result.skipped.map((s) => (
        <View key={`${s.row}-${s.reason}`} style={styles.skip}>
          <Text style={styles.skipRow}>Row {s.row}</Text>
          <View style={{ flex: 1 }}>
            {s.name ? <Text style={styles.skipName}>{s.name}</Text> : null}
            <Text style={styles.skipReason}>{s.reason}</Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  methods: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.lg, gap: SPACING.sm },
  method: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    ...SHADOWS.sm,
  },
  methodIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodTitle: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  methodHint: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs + 1, color: COLORS.gray[500], marginTop: 1 },
  body: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.lg, gap: SPACING.sm + 2 },
  help: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.gray[600], lineHeight: 19 },
  bold: { fontFamily: FONTS.semibold, color: COLORS.text },
  rowCard: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: SPACING.sm + 4, gap: 8, ...SHADOWS.sm },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowNo: { fontFamily: FONTS.semibold, fontSize: FONTS.size.xs, color: COLORS.gray[500] },
  inline: { flexDirection: 'row', gap: 8 },
  input: {
    backgroundColor: COLORS.gray[50],
    borderWidth: 1,
    borderColor: COLORS.gray[200],
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    fontFamily: FONTS.regular,
    fontSize: FONTS.size.md,
    color: COLORS.text,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  scanBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.error, textAlign: 'center' },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: SPACING.md, gap: SPACING.sm, ...SHADOWS.sm },
  cardTitle: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  sample: { backgroundColor: COLORS.gray[50], borderRadius: 10, padding: 10, gap: 2 },
  sampleText: { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 12, color: COLORS.gray[700] },
  busy: { alignItems: 'center', gap: 8, padding: SPACING.md },
  resultCard: { alignItems: 'center' },
  resultBig: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.text },
  skip: { flexDirection: 'row', gap: SPACING.sm, backgroundColor: COLORS.red[50], borderRadius: 12, padding: 10 },
  skipRow: { fontFamily: FONTS.semibold, fontSize: FONTS.size.xs, color: COLORS.red[700], width: 48 },
  skipName: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.text },
  skipReason: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs + 1, color: COLORS.red[700] },
  stockRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stockNow: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.text },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, alignSelf: 'center', marginVertical: SPACING.sm },
  stepBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepInput: {
    width: 110,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    textAlign: 'center',
    fontFamily: FONTS.bold,
    fontSize: 22,
    color: COLORS.text,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
});
