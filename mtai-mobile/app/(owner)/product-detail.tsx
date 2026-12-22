import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../src/api/client';
import BottomSheet from '../../src/components/BottomSheet';
import Button from '../../src/components/Button';
import {
  DetailBody,
  DetailCard,
  FeedbackStrip,
  InfoRow,
  ItemLine,
  SheetError,
  SheetIcon,
  SheetLoading,
  StatGrid,
  StatusHeader,
  kit,
} from '../../src/components/details/DetailKit';
import { COLORS, FONTS, SPACING } from '../../src/constants/theme';
import { showMessage } from '../../src/utils/dialog';
import { productImageUri } from '../../src/utils/image';

const n = (v: unknown) => Number(v ?? 0) || 0;
const tzs = (v: unknown) => `TZS ${Math.round(n(v)).toLocaleString('en-US')}`;

function stockMeta(qty: number, threshold: number) {
  if (qty <= 0) return { label: 'Out of stock', color: COLORS.error };
  if (qty <= threshold) return { label: 'Low stock', color: COLORS.warning };
  return { label: 'In stock', color: COLORS.success };
}

const MOVE: Record<string, { label: string; sign: string; color: string }> = {
  in: { label: 'Stock in', sign: '+', color: COLORS.success },
  purchase: { label: 'Purchase', sign: '+', color: COLORS.success },
  return: { label: 'Return', sign: '+', color: COLORS.success },
  adjustment: { label: 'Adjustment', sign: '±', color: COLORS.info },
  out: { label: 'Stock out', sign: '−', color: COLORS.error },
  sale: { label: 'Sale', sign: '−', color: COLORS.primaryDark },
  damage: { label: 'Damaged', sign: '−', color: COLORS.error },
  transfer: { label: 'Transfer', sign: '±', color: COLORS.info },
};

function when(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Owner product details: a bottom sheet over Inventory, in the order-details design. */
export default function OwnerProductDetailSheet() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const productId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [p, setP] = useState<any | null>(null);
  const [moves, setMoves] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/(owner)/(tabs)/manage/inventory' as never));

  const load = useCallback(async () => {
    if (!productId) {
      setError('Product not found.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [res, mv] = await Promise.all([
        api.get(`/owner/products/${productId}`),
        api.get(`/owner/products/${productId}/movements`).catch(() => null),
      ]);
      const body = res.data as any;
      setP(body && body.data && !Array.isArray(body.data) ? body.data : body);
      const list = mv?.data?.data ?? mv?.data ?? [];
      setMoves(Array.isArray(list) ? list.slice(0, 6) : []);
    } catch (err: any) {
      setP(null);
      setError(err?.response?.status === 404 ? 'This product could not be found.' : err?.response?.data?.message || 'Failed to load product.');
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleDiscontinued = async (value: boolean) => {
    if (!p) return;
    setSaving(true);
    try {
      await api.put(`/owner/products/${p.id}`, { is_discontinued: value });
      setP({ ...p, is_discontinued: value });
    } catch (e: any) {
      showMessage('Could not update product', e?.response?.data?.message || 'Please try again.', undefined, { tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const qty = n(p?.quantity ?? p?.stock_quantity);
  const threshold = n(p?.low_stock_threshold) || 5;
  const sm = stockMeta(qty, threshold);
  const sell = n(p?.selling_price ?? p?.price);
  const buy = n(p?.buying_price ?? p?.cost_price);
  const margin = sell > 0 && buy > 0 ? Math.round(((sell - buy) / sell) * 100) : null;
  const image = p ? productImageUri(p) : null;

  return (
    <BottomSheet
      mode="route"
      onClose={close}
      title={p?.name ?? 'Product'}
      subtitle={p ? [p.category?.name, p.sku].filter(Boolean).join(' · ') || 'Product' : undefined}
      leading={<SheetIcon icon="inventory-2" />}
      testID="owner-product-sheet"
      footer={p ? <Button title="Close" variant="outline" size="md" onPress={close} style={{ flex: 1 }} testID="product-sheet-close" /> : null}
    >
      {loading ? (
        <SheetLoading />
      ) : !p ? (
        <SheetError message={error ?? 'Please try again.'} onRetry={load} />
      ) : (
        <DetailBody testID="owner-product-detail">
          <DetailCard>
            <StatusHeader label={sm.label} color={sm.color} amount={tzs(sell)} />
            <StatGrid
              stats={[
                { label: 'In stock', value: String(qty), color: sm.color },
                { label: 'Low at', value: String(threshold) },
                { label: 'Margin', value: margin != null ? `${margin}%` : '—', color: margin != null && margin < 0 ? COLORS.error : undefined },
              ]}
            />
            <FeedbackStrip
              icon={p.is_published ? 'visibility' : 'visibility-off'}
              label="Customers"
              value={p.is_discontinued ? 'Hidden (discontinued)' : p.is_published ? 'Listed in your shop' : 'Draft, not listed'}
              color={p.is_discontinued || !p.is_published ? COLORS.gray[500] : COLORS.success}
            />
          </DetailCard>

          <DetailCard title="Product">
            <ItemLine first name={p.name} imageUri={image} sub={p.unit ? `Sold per ${p.unit}` : undefined} amount={tzs(sell)} />
            {p.description ? <Text style={styles.desc}>{p.description}</Text> : null}
          </DetailCard>

          <DetailCard title="Pricing">
            <InfoRow icon="sell" label="Selling" value={tzs(sell)} />
            <InfoRow icon="shopping-cart" label="Buying" value={buy ? tzs(buy) : null} />
            <InfoRow icon="local-shipping" label="Wholesale" value={n(p.wholesale_price) ? tzs(p.wholesale_price) : null} />
            <InfoRow icon="price-change" label="Was" value={n(p.compare_at_price) ? tzs(p.compare_at_price) : null} />
          </DetailCard>

          <DetailCard title="Stock history" right={moves.length ? `last ${moves.length}` : undefined}>
            {moves.length === 0 ? <Text style={kit.muted}>No stock movements yet.</Text> : null}
            {moves.map((m, idx) => {
              const meta = MOVE[String(m.type).toLowerCase()] ?? { label: String(m.type ?? 'Movement'), sign: '', color: COLORS.gray[500] };
              return (
                <ItemLine
                  key={String(m.id ?? idx)}
                  first={idx === 0}
                  name={meta.label}
                  sub={[when(m.created_at), m.moved_by?.name].filter(Boolean).join(' · ')}
                  amount={`${meta.sign}${Math.abs(n(m.quantity))}`}
                  note={m.balance_after != null ? `Balance ${n(m.balance_after)}` : m.notes ?? null}
                  noteColor={meta.color}
                />
              );
            })}
          </DetailCard>

          <DetailCard title="Details">
            <InfoRow icon="qr-code-2" label="SKU" value={p.sku} />
            <InfoRow icon="qr-code-scanner" label="Barcode" value={p.barcode} />
            <InfoRow icon="category" label="Category" value={p.category?.name} />
            <InfoRow icon="place" label="Location" value={p.location} />
            <InfoRow icon="receipt-long" label="Times sold" value={p.order_items_count != null ? String(p.order_items_count) : null} />
            {/* Create Order §8: discontinued is separate from temporary zero stock. */}
            <View style={styles.switchRow}>
              <View style={kit.infoIcon}>
                <MaterialIcons name="block" size={15} color={COLORS.primaryDark} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>Discontinued</Text>
                <Text style={kit.note}>
                  {p.is_discontinued
                    ? 'Hidden from customers.'
                    : qty <= 0
                      ? 'Out of stock: stays listed for 29 days, then hides automatically.'
                      : 'Listed for customers.'}
                </Text>
              </View>
              <Switch
                testID="toggle-discontinued"
                value={!!p.is_discontinued}
                disabled={saving}
                onValueChange={toggleDiscontinued}
                trackColor={{ true: COLORS.primary, false: COLORS.gray[300] }}
              />
            </View>
          </DetailCard>
        </DetailBody>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  desc: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.gray[600], lineHeight: 20 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginTop: 2 },
  switchLabel: { fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.text },
});
