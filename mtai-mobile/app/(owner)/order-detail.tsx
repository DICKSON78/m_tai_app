import { appAlert } from '../../src/utils/dialog';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../src/api/client';
import { Order } from '../../src/api/types';
import Avatar from '../../src/components/Avatar';
import Badge from '../../src/components/Badge';
import Button from '../../src/components/Button';
import OrderClaimCard from '../../src/components/OrderClaimCard';
import LiveTrackingCard from '../../src/components/LiveTrackingCard';
import RequestDriverSheet from '../../src/components/delivery/RequestDriverSheet';
import RequestStatusCard from '../../src/components/delivery/RequestStatusCard';
import { tzs } from '../../src/components/delivery/VehicleQuoteList';
import { MaterialIcons } from '@expo/vector-icons';
import BottomSheet from '../../src/components/BottomSheet';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../src/constants/theme';
import { downloadApiPdf } from '../../src/utils/downloadPdf';
import { FIELD_COMPACT } from '../../src/constants/inputStyle';

interface OrderItem {
  id: number;
  product_id?: number;
  quantity: number;
  price: number;
  total?: number;
  name?: string;
  product_name?: string;
  availability_status?: string;
  confirmed_quantity?: number | null;
  product?: { id: number; name: string };
}

type Availability = 'available' | 'partially_available' | 'out_of_stock';

interface StockRow {
  order_item_id: number;
  requested_quantity: number;
  availability: Availability;
  confirmed_quantity: string;
}

interface OrderDetail extends Omit<Order, 'delivery'> {
  items?: OrderItem[];
  subtotal?: number;
  tax?: number;
  tax_amount?: number;
  discount?: number;
  notes?: string;
  payment_method?: string;
  business_id?: number;
  delivery_address?: string | null;
  delivery_requested?: boolean;
  delivery_vehicle_type?: string | null;
  delivery_fee?: number | string | null;
  delivery_latitude?: number | null;
  delivery_longitude?: number | null;
}

interface OrderDelivery {
  id: number;
  status: string;
}

const num = (v: unknown, fallback = 0): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
};

/** The API sends decimals as strings and uses unit_price/total_price and transaction_code. */
function normalizeOrder(raw: OrderDetail): OrderDetail {
  const r = raw as OrderDetail & Record<string, any>;
  const items = (r.items ?? []).map((it) => {
    const i = it as OrderItem & Record<string, any>;
    const price = num(i.unit_price ?? i.price);
    const quantity = num(i.quantity, 1);
    return { ...i, price, quantity, total: num(i.total_price ?? i.total, price * quantity) };
  });
  const customer = r.customer
    ? { ...r.customer, name: r.customer.name || (r.customer as any).full_name || 'Walk-in Customer' }
    : r.customer;
  return {
    ...r,
    order_number: r.order_number || r.transaction_code || String(r.id),
    items,
    customer,
    subtotal: num(r.subtotal, items.reduce((sum, i) => sum + i.total, 0)),
    tax: num(r.tax ?? r.tax_amount),
    discount: num(r.discount),
    total: num(r.total),
  };
}

const STATUS_COLORS: Record<string, string> = {
  pending: COLORS.warning,
  confirmed: COLORS.info,
  accepted: COLORS.info,
  processing: COLORS.info,
  preparing: COLORS.warning,
  shipped: COLORS.primaryDark,
  out_for_delivery: COLORS.primaryDark,
  delivered: COLORS.success,
  completed: COLORS.success,
  cancelled: COLORS.error,
  canceled: COLORS.error,
};

function getStatusMeta(status: string): { label: string; color: string } {
  const key = (status || '').toLowerCase();
  const color = STATUS_COLORS[key] ?? COLORS.gray[500];
  const label = key
    .split(/[_\s]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  return { label: label || 'Unknown', color };
}

const STOCK_STATUS_META: Record<string, { label: string; color: string }> = {
  pending: { label: 'Awaiting stock confirmation', color: COLORS.warning },
  available: { label: 'Available', color: COLORS.success },
  partially_available: { label: 'Partially available', color: '#8B5CF6' },
  out_of_stock: { label: 'Out of stock', color: COLORS.error },
};

const AVAILABILITY_OPTIONS: { value: Availability; label: string }[] = [
  { value: 'available', label: 'Available' },
  { value: 'partially_available', label: 'Partial' },
  { value: 'out_of_stock', label: 'Out of stock' },
];

function buildStockRows(items: OrderItem[]): StockRow[] {
  return items.map((item) => {
    const availability: Availability = ['available', 'partially_available', 'out_of_stock'].includes(
      item.availability_status || ''
    )
      ? (item.availability_status as Availability)
      : 'available';
    const confirmed = item.confirmed_quantity !== null && item.confirmed_quantity !== undefined
      ? String(item.confirmed_quantity)
      : String(availability === 'out_of_stock' ? 0 : item.quantity);

    return {
      order_item_id: item.id,
      requested_quantity: item.quantity,
      availability,
      confirmed_quantity: confirmed,
    };
  });
}

function unwrap<T>(payload: unknown): T {
  const body = payload as Record<string, any> | null;
  if (body && typeof body === 'object' && !Array.isArray(body.data) && 'data' in body) {
    return body.data as T;
  }
  return payload as T;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getItemName(item: OrderItem): string {
  return item.product?.name || item.product_name || item.name || `Item #${item.product_id ?? item.id}`;
}

export default function OwnerOrderDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const orderId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [stockRows, setStockRows] = useState<StockRow[]>([]);
  const [confirmingStock, setConfirmingStock] = useState(false);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [delivery, setDelivery] = useState<OrderDelivery | null>(null);
  const [driverSheet, setDriverSheet] = useState(false);

  const loadDelivery = useCallback(async () => {
    if (!orderId) return;
    try {
      const res = await api.get(`/orders/${orderId}/delivery`);
      setDelivery(res.data?.delivery ?? null);
    } catch {
      setDelivery(null);
    }
  }, [orderId]);

  useEffect(() => {
    void loadDelivery();
  }, [loadDelivery]);

  const fetchOrder = useCallback(async () => {
    if (!orderId) {
      setError('Order not found.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/orders/${orderId}`);
      const payload = normalizeOrder(unwrap<OrderDetail>(res.data));
      setOrder(payload);
      setStockRows(buildStockRows(payload.items || []));
    } catch (err: any) {
      setError(
        err?.response?.status === 404
          ? 'This order could not be found.'
          : err?.response?.data?.message ||
              err?.message ||
              'Something went wrong while loading the order.'
      );
      setOrder(null);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  const statusMeta = useMemo(() => getStatusMeta(order?.status || ''), [order?.status]);
  const stockMeta = STOCK_STATUS_META[order?.stock_status || 'pending'] || STOCK_STATUS_META.pending;
  const isPending = order?.status?.toLowerCase() === 'pending';
  const isProcessing = order?.status?.toLowerCase() === 'confirmed';
  const items = useMemo(() => order?.items ?? [], [order]);
  const canConfirmStock = Boolean(order)
    && !['completed', 'cancelled'].includes(order?.status?.toLowerCase() || '')
    && items.length > 0;

  const computedSubtotal = useMemo(() => {
    if (typeof order?.subtotal === 'number') return order.subtotal;
    return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }, [order?.subtotal, items]);

  const taxAmount = order?.tax ?? order?.tax_amount ?? 0;

  const updateStatus = useCallback(
    async (newStatus: string) => {
      if (!order || updating) return;
      setUpdating(true);
      try {
        const res = await api.post(`/owner/orders/${order.id}/status`, { status: newStatus });
        const updated = unwrap<OrderDetail>(res.data);
        setOrder((prev) => (prev ? { ...prev, ...updated, status: updated.status ?? newStatus } : prev));
        if (newStatus === 'confirmed') void loadDelivery();
        appAlert('Status Updated', `Order #${order.order_number} is now ${newStatus}.`);
      } catch (err: any) {
        appAlert(
          'Update Failed',
          err?.response?.data?.message || err?.message || 'Could not update order status.'
        );
      } finally {
        setUpdating(false);
      }
    },
    [order, updating, loadDelivery]
  );

  const updateStockRow = useCallback((orderItemId: number, field: string, value: string) => {
    setStockRows((rows) => rows.map((row) => {
      if (row.order_item_id !== orderItemId) return row;

      if (field === 'availability') {
        const availability = value as Availability;
        return {
          ...row,
          availability,
          confirmed_quantity: availability === 'out_of_stock'
            ? '0'
            : availability === 'available'
              ? String(row.requested_quantity)
              : row.confirmed_quantity === '0' ? '1' : row.confirmed_quantity,
        };
      }

      return { ...row, [field]: value };
    }));
  }, []);

  const confirmStock = useCallback(async () => {
    if (!order || stockRows.length === 0 || confirmingStock) return;
    setConfirmingStock(true);
    try {
      const payload = {
        items: stockRows.map((row) => {
          const entry: { order_item_id: number; availability: Availability; confirmed_quantity?: number } = {
            order_item_id: row.order_item_id,
            availability: row.availability,
          };
          if (row.availability !== 'out_of_stock') {
            entry.confirmed_quantity = Number(row.confirmed_quantity || 0);
          }
          return entry;
        }),
      };
      const res = await api.post(`/owner/orders/${order.id}/stock-confirmation`, payload);
      const body = res.data as { order?: OrderDetail } | OrderDetail;
      const updated = (body as { order?: OrderDetail }).order || unwrap<OrderDetail>(body);
      setOrder((prev) => (prev ? { ...prev, ...updated } : updated));
      setStockRows(buildStockRows(updated.items || []));
      appAlert('Availability Saved', 'Store feedback has been recorded for this order.');
    } catch (err: any) {
      appAlert(
        'Save Failed',
        err?.response?.data?.message || err?.message || 'Could not confirm stock availability.'
      );
    } finally {
      setConfirmingStock(false);
    }
  }, [order, stockRows, confirmingStock]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/(owner)/(tabs)/orders' as never));

  const shareReceipt = async () => {
    if (!order || receiptBusy) return;
    setReceiptBusy(true);
    try {
      await downloadApiPdf(`/orders/${order.id}/receipt/pdf`, {}, `receipt-${order.order_number}.pdf`);
    } catch {
      appAlert('Receipt', 'Could not download the receipt PDF.');
    } finally {
      setReceiptBusy(false);
    }
  };

  if (loading || !order) {
    return (
      <BottomSheet mode="route" onClose={close} title="Order" testID="owner-order-sheet">
        <View style={styles.center}>
          {loading ? (
            <ActivityIndicator color={COLORS.primary} />
          ) : (
            <>
              <MaterialIcons name="error-outline" size={28} color={COLORS.gray[400]} />
              <Text style={styles.muted}>{error ?? 'Could not load this order.'}</Text>
              <Button title="Retry" variant="outline" size="sm" onPress={fetchOrder} />
            </>
          )}
        </View>
      </BottomSheet>
    );
  }

  const customerName = order.customer?.name ?? 'Walk-in Customer';
  const paymentStatus = String((order as { payment_status?: string }).payment_status || 'unpaid');
  const paymentLabel = paymentStatus.charAt(0).toUpperCase() + paymentStatus.slice(1).replace(/_/g, ' ');
  const pieces = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <BottomSheet
      mode="route"
      onClose={close}
      title={order.order_number}
      subtitle={`${customerName} · ${formatDate(order.created_at)}`}
      leading={<Avatar name={customerName} size={42} />}
      testID="owner-order-sheet"
      footer={
        <View style={styles.actions}>
          {isPending || isProcessing ? (
            <View style={styles.actionRow}>
              {isPending ? (
                <Button
                  title="Confirm"
                  size="md"
                  variant="outline"
                  onPress={() => updateStatus('confirmed')}
                  loading={updating}
                  style={{ flex: 1 }}
                />
              ) : null}
              <Button
                title="Complete"
                size="md"
                onPress={() => updateStatus('completed')}
                loading={updating}
                disabled={updating}
                style={{ flex: 1 }}
              />
            </View>
          ) : null}
          <Button
            title="Share Receipt PDF"
            size="md"
            variant={isPending || isProcessing ? 'ghost' : 'outline'}
            loading={receiptBusy}
            onPress={shareReceipt}
            icon={<MaterialIcons name="receipt-long" size={18} color={COLORS.primaryDark} />}
          />
        </View>
      }
    >
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* Status, payment and stock at a glance */}
        <View style={styles.card} testID="order-invoice">
          <View style={styles.rowBetween}>
            <View style={[styles.pill, { backgroundColor: `${statusMeta.color}1A` }]}>
              <View style={[styles.dot, { backgroundColor: statusMeta.color }]} />
              <Text style={[styles.pillText, { color: statusMeta.color }]}>{statusMeta.label}</Text>
            </View>
            <Text style={styles.bigTotal}>TZS {Math.round(Number(order.total) || 0).toLocaleString('en-US')}</Text>
          </View>
          <View style={styles.tiles}>
            {[
              { k: 'Payment', v: paymentLabel, icon: 'payments' as const },
              { k: 'Stock', v: stockMeta.label.replace('Awaiting stock confirmation', 'Awaiting'), icon: 'inventory-2' as const },
              { k: 'Items', v: String(pieces), icon: 'shopping-bag' as const },
            ].map((m) => (
              <View key={m.k} style={styles.tile}>
                <MaterialIcons name={m.icon} size={16} color={COLORS.primaryDark} />
                <Text style={styles.tileK}>{m.k}</Text>
                <Text style={styles.tileV} numberOfLines={1}>{m.v}</Text>
              </View>
            ))}
          </View>
          {order.customer?.phone ? (
            <TouchableOpacity style={styles.callRow} onPress={() => Linking.openURL(`tel:${order.customer?.phone}`)}>
              <MaterialIcons name="call" size={16} color={COLORS.primaryDark} />
              <Text style={styles.callText}>{order.customer.phone}</Text>
              <Text style={styles.callHint}>Call customer</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Delivery: like Uber — request a driver, watch the search, then track. */}
        {delivery ? (
          <>
            <RequestStatusCard deliveryId={delivery.id} onChanged={loadDelivery} />
            {['accepted', 'in_transit'].includes(delivery.status) ? <LiveTrackingCard deliveryId={delivery.id} /> : null}
          </>
        ) : !['completed', 'cancelled'].includes(order.status?.toLowerCase() || '') ? (
          <View style={styles.card} testID="order-delivery-card">
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>Delivery</Text>
              {order.delivery_fee ? <Text style={styles.cardTitle}>{tzs(order.delivery_fee)}</Text> : null}
            </View>
            <Text style={styles.deliveryHint}>
              {order.delivery_requested
                ? `The customer asked for delivery${order.delivery_vehicle_type ? ` by ${order.delivery_vehicle_type}` : ''}. Confirming the order calls the nearest driver, or request one now.`
                : 'Send this order with a driver. The nearest one of the type you choose gets the job.'}
            </Text>
            <Button
              title="Request driver"
              size="md"
              onPress={() => setDriverSheet(true)}
              icon={<MaterialIcons name="local-shipping" size={18} color={COLORS.white} />}
              testID="order-request-driver"
            />
          </View>
        ) : null}

        {/* Items */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Items</Text>
            <Text style={styles.muted}>{pieces} item{pieces === 1 ? '' : 's'}</Text>
          </View>
          {items.map((item, idx) => {
            const itemStock = STOCK_STATUS_META[item.availability_status || 'pending'] || STOCK_STATUS_META.pending;
            return (
              <View key={String(item.id)} style={[styles.item, idx > 0 && styles.itemBorder]}>
                <View style={styles.qtyBox}>
                  <Text style={styles.qtyText}>{item.quantity}×</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.itemName} numberOfLines={2}>{getItemName(item)}</Text>
                  <Text style={styles.itemSub}>TZS {Math.round(item.price).toLocaleString('en-US')} each</Text>
                  <Text style={[styles.itemFb, { color: itemStock.color }]}>
                    {itemStock.label.replace('Awaiting stock confirmation', 'Awaiting confirmation')}
                    {item.confirmed_quantity !== null && item.confirmed_quantity !== undefined
                      ? ` · ${item.confirmed_quantity}/${item.quantity}`
                      : ''}
                  </Text>
                </View>
                <Text style={styles.itemTotal}>
                  {Math.round(item.total ?? item.price * item.quantity).toLocaleString('en-US')}
                </Text>
              </View>
            );
          })}
          <View style={styles.ledger}>
            <View style={styles.rowBetween}>
              <Text style={styles.ledK}>Subtotal</Text>
              <Text style={styles.ledV}>{Math.round(computedSubtotal).toLocaleString('en-US')}</Text>
            </View>
            {Number(order.discount) > 0 ? (
              <View style={styles.rowBetween}>
                <Text style={styles.ledK}>Discount</Text>
                <Text style={styles.ledV}>-{Math.round(Number(order.discount)).toLocaleString('en-US')}</Text>
              </View>
            ) : null}
            {taxAmount > 0 ? (
              <View style={styles.rowBetween}>
                <Text style={styles.ledK}>Tax</Text>
                <Text style={styles.ledV}>{Math.round(taxAmount).toLocaleString('en-US')}</Text>
              </View>
            ) : null}
            <View style={[styles.rowBetween, styles.grand]}>
              <Text style={styles.grandK}>Total (TZS)</Text>
              <Text style={styles.grandV}>{Math.round(Number(order.total) || 0).toLocaleString('en-US')}</Text>
            </View>
          </View>
          {order.notes ? (
            <View style={styles.note}>
              <MaterialIcons name="sticky-note-2" size={15} color={COLORS.gray[600]} />
              <Text style={styles.noteText}>{order.notes}</Text>
            </View>
          ) : null}
        </View>

        <OrderClaimCard order={order as any} rolePrefix="owner" onChanged={fetchOrder} />

        {canConfirmStock ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Confirm Availability</Text>
            <Text style={styles.stockHelpText}>
              Select store feedback for every item. Partial quantities must be less than the requested amount.
            </Text>
            {stockRows.map((row, index) => {
              const item = items[index];
              return (
                <View key={String(row.order_item_id)} style={styles.stockRow}>
                  <Text style={styles.stockItemName} numberOfLines={1}>
                    {item ? getItemName(item) : `Item #${row.order_item_id}`}
                  </Text>
                  <View style={styles.availabilityOptions}>
                    {AVAILABILITY_OPTIONS.map((option) => (
                      <TouchableOpacity
                        key={option.value}
                        style={[styles.availabilityChip, row.availability === option.value && styles.availabilityChipActive]}
                        onPress={() => updateStockRow(row.order_item_id, 'availability', option.value)}
                      >
                        <Text
                          style={[
                            styles.availabilityChipText,
                            row.availability === option.value && styles.availabilityChipTextActive,
                          ]}
                        >
                          {option.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <View style={styles.confirmedQtyRow}>
                    <Text style={styles.confirmedQtyLabel}>Confirmed quantity</Text>
                    <TextInput
                      style={styles.confirmedQtyInput}
                      keyboardType="numeric"
                      value={row.confirmed_quantity}
                      editable={row.availability === 'partially_available'}
                      onChangeText={(value) => updateStockRow(row.order_item_id, 'confirmed_quantity', value)}
                    />
                  </View>
                </View>
              );
            })}
            <Button
              title="Save Availability"
              size="md"
              onPress={confirmStock}
              loading={confirmingStock}
              disabled={confirmingStock}
            />
          </View>
        ) : null}
      </ScrollView>
      <RequestDriverSheet
        visible={driverSheet}
        onClose={() => setDriverSheet(false)}
        order={order}
        onRequested={() => { void loadDelivery(); void fetchOrder(); }}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  center: { padding: SPACING.xl, alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, minHeight: 220 },
  body: { paddingHorizontal: SPACING.md, paddingTop: SPACING.xs, paddingBottom: SPACING.lg, gap: SPACING.md },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg + 4, padding: SPACING.md, gap: SPACING.sm + 2, ...SHADOWS.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  cardTitle: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  deliveryHint: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight, lineHeight: 19 },
  muted: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.gray[500], textAlign: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.xs },
  bigTotal: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.text },
  tiles: { flexDirection: 'row', gap: SPACING.sm },
  tile: { flex: 1, backgroundColor: COLORS.gray[50], borderRadius: 12, padding: 10, gap: 2 },
  tileK: { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.gray[500], marginTop: 2 },
  tileV: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.text },
  callRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primarySurface,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  callText: { flex: 1, fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.text },
  callHint: { fontFamily: FONTS.medium, fontSize: FONTS.size.xs, color: COLORS.primaryDark },
  item: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm + 2, paddingVertical: SPACING.sm },
  itemBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.gray[200] },
  qtyBox: {
    minWidth: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  qtyText: { fontFamily: FONTS.bold, fontSize: FONTS.size.sm, color: COLORS.primaryDark },
  itemName: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm + 1, color: COLORS.text },
  itemSub: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs + 1, color: COLORS.gray[500], marginTop: 1 },
  itemFb: { fontFamily: FONTS.medium, fontSize: FONTS.size.xs, marginTop: 2 },
  itemTotal: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.text },
  ledger: { borderTopWidth: 1, borderTopColor: COLORS.gray[200], borderStyle: 'dashed', paddingTop: SPACING.sm, gap: 6 },
  ledK: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.gray[500] },
  ledV: { fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.text },
  grand: { marginTop: 4, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.gray[200] },
  grandK: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.text },
  grandV: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.primaryDark },
  note: { flexDirection: 'row', gap: 8, backgroundColor: COLORS.gray[50], borderRadius: 12, padding: 10 },
  noteText: { flex: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.gray[700] },
  actions: { flex: 1, gap: SPACING.sm },
  actionRow: { flexDirection: 'row', gap: SPACING.sm },
  stockHelpText: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight, lineHeight: 19 },
  stockRow: { gap: SPACING.xs + 2, paddingVertical: SPACING.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.gray[200] },
  stockItemName: { fontSize: FONTS.size.md, fontFamily: FONTS.semibold, color: COLORS.text },
  availabilityOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  availabilityChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: COLORS.gray[100] },
  availabilityChipActive: { backgroundColor: COLORS.primary },
  availabilityChipText: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.textLight },
  availabilityChipTextActive: { color: COLORS.white, fontFamily: FONTS.semibold },
  confirmedQtyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  confirmedQtyLabel: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight },
  confirmedQtyInput: { ...FIELD_COMPACT, minWidth: 70 },
});
