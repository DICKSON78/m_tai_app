import { appAlert } from '../../src/utils/dialog';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../src/api/client';
import { Order } from '../../src/api/types';
import Avatar from '../../src/components/Avatar';
import Badge from '../../src/components/Badge';
import Button from '../../src/components/Button';
import OrderClaimCard from '../../src/components/OrderClaimCard';
import Card from '../../src/components/Card';
import EmptyState from '../../src/components/EmptyState';
import Header from '../../src/components/Header';
import LoadingScreen from '../../src/components/LoadingScreen';
import PriceTag from '../../src/components/PriceTag';
import { COLORS, FONTS, SPACING } from '../../src/constants/theme';
import { saveReceiptPdf, PdfReceipt } from '../../src/utils/pdf';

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
  const isProcessing = order?.status?.toLowerCase() === 'processing';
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
    [order, updating]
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

  if (loading) return <LoadingScreen />;

  if (!order) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="Order Detail" onBack={() => router.back()} />
        <EmptyState
          title="Could not load order"
          subtitle={error ?? 'Please try again.'}
          actionTitle="Retry"
          onAction={fetchOrder}
          style={styles.emptyContainer}
        />
      </SafeAreaView>
    );
  }

  const customerName = order.customer?.name ?? 'Walk-in Customer';

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header
          title="Order Detail"
          subtitle={`#${order.order_number}`}
          onBack={() => router.back()}
        />

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <Card style={styles.summaryCard}>
            <View style={styles.summaryHeaderRow}>
              <View>
                <Text style={styles.orderNumber}>#{order.order_number}</Text>
                <Text style={styles.orderDate}>{formatDate(order.created_at)}</Text>
              </View>
              <Badge label={statusMeta.label} color={statusMeta.color} size="md" />
            </View>
            <View style={styles.stockSummaryRow}>
              <Text style={styles.stockSummaryLabel}>Stock feedback</Text>
              <Badge label={stockMeta.label} color={stockMeta.color} size="sm" />
            </View>
          </Card>

          <OrderClaimCard order={order as any} rolePrefix="owner" onChanged={fetchOrder} />

          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Customer</Text>
            <View style={styles.customerRow}>
              <Avatar uri={order.customer?.avatar} name={customerName} size={44} />
              <View style={styles.customerInfo}>
                <Text style={styles.customerName} numberOfLines={1}>{customerName}</Text>
                {order.customer?.phone ? (
                  <Text style={styles.customerPhone}>{order.customer.phone}</Text>
                ) : null}
                {order.customer?.email ? (
                  <Text style={styles.customerEmail} numberOfLines={1}>{order.customer.email}</Text>
                ) : null}
              </View>
            </View>
          </Card>

          <Card style={styles.card}>
            <View style={styles.itemsHeaderRow}>
              <Text style={styles.cardTitle}>Items</Text>
              <Text style={styles.itemsCount}>{items.length} {items.length === 1 ? 'item' : 'items'}</Text>
            </View>

            {items.map((item) => {
              const itemStock = STOCK_STATUS_META[item.availability_status || 'pending'] || STOCK_STATUS_META.pending;
              return (
                <View key={String(item.id)}>
                  <View style={styles.itemRow}>
                    <View style={styles.itemThumb}>
                      <Text style={styles.itemThumbText}>{getItemName(item).charAt(0).toUpperCase()}</Text>
                    </View>
                    <View style={styles.itemInfo}>
                      <Text style={styles.itemName} numberOfLines={1}>{getItemName(item)}</Text>
                      <Text style={styles.itemQty}>TZS {Math.round(item.price).toLocaleString('en-US')} x {item.quantity}</Text>
                    </View>
                    <Text style={styles.itemTotal}>
                      TZS {Math.round(item.total ?? item.price * item.quantity).toLocaleString('en-US')}
                    </Text>
                  </View>
                  <View style={styles.itemFeedbackRow}>
                    <Badge label={itemStock.label} color={itemStock.color} size="sm" />
                    {item.confirmed_quantity !== null && item.confirmed_quantity !== undefined ? (
                      <Text style={styles.itemFeedbackText}>
                        Confirmed {item.confirmed_quantity} / {item.quantity}
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })}

            <View style={styles.divider} />
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Subtotal</Text>
              <Text style={styles.totalValue}>TZS {Math.round(computedSubtotal).toLocaleString('en-US')}</Text>
            </View>
            {taxAmount > 0 ? (
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Tax</Text>
                <Text style={styles.totalValue}>TZS {Math.round(taxAmount).toLocaleString('en-US')}</Text>
              </View>
            ) : null}
            <View style={styles.totalRow}>
              <Text style={styles.grandTotalLabel}>Total</Text>
              <PriceTag price={order.total} size="md" />
            </View>
          </Card>

          {canConfirmStock ? (
            <Card style={styles.card}>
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
                          style={[
                            styles.availabilityChip,
                            row.availability === option.value && styles.availabilityChipActive,
                          ]}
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
            </Card>
          ) : null}

          {order.notes ? (
            <Card style={styles.card}>
              <Text style={styles.cardTitle}>Notes</Text>
              <Text style={styles.notes}>{order.notes}</Text>
            </Card>
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          {order ? (
            <Button
              title="Share Receipt PDF"
              size="lg"
              variant="outline"
              onPress={async () => {
                try {
                  const rcRes = await api.get(`/orders/${order.id}/receipt`);
                  const rcBody = rcRes.data as { receipt?: PdfReceipt } | null;
                  if (rcBody?.receipt) {
                    await saveReceiptPdf(rcBody.receipt);
                  } else {
                    appAlert('Receipt', 'Receipt data is unavailable for PDF generation.');
                  }
                } catch {
                  appAlert('Receipt', 'Could not generate the receipt PDF.');
                }
              }}
            />
          ) : null}
          {isPending ? (
            <Button
              title="Mark Processing"
              size="lg"
              onPress={() => updateStatus('processing')}
              loading={updating}
            />
          ) : null}
          {isPending || isProcessing ? (
            <Button
              title="Mark Completed"
              size="lg"
              variant={isPending ? 'secondary' : 'primary'}
              onPress={() => updateStatus('completed')}
              loading={updating}
              disabled={updating}
            />
          ) : null}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  safe: { flex: 1 },
  scrollContent: { padding: SPACING.md, paddingBottom: SPACING.xxl * 3, gap: SPACING.md },
  emptyContainer: { flex: 1, justifyContent: 'center' },
  summaryCard: { gap: SPACING.sm },
  summaryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  orderNumber: { fontSize: FONTS.size.xl, fontFamily: FONTS.bold, color: COLORS.text },
  orderDate: { fontSize: FONTS.size.sm, color: COLORS.textLight, marginTop: 2 },
  stockSummaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  stockSummaryLabel: { fontSize: FONTS.size.sm, color: COLORS.textLight },
  card: { gap: SPACING.sm + 2 },
  cardTitle: { fontSize: FONTS.size.lg, fontFamily: FONTS.bold, color: COLORS.text },
  customerRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm + 2 },
  customerInfo: { flex: 1 },
  customerName: { fontSize: FONTS.size.md, fontFamily: FONTS.semibold, color: COLORS.text },
  customerPhone: { fontSize: FONTS.size.sm, color: COLORS.textLight, marginTop: 2 },
  customerEmail: { fontSize: FONTS.size.sm, color: COLORS.textLight },
  itemsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  itemsCount: { fontSize: FONTS.size.sm, color: COLORS.textLight },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm + 2 },
  itemThumb: {
    width: 40, height: 40, borderRadius: 10,
    backgroundColor: COLORS.teal[50], justifyContent: 'center', alignItems: 'center',
  },
  itemThumbText: { fontSize: FONTS.size.md, fontFamily: FONTS.bold, color: COLORS.primaryDark },
  itemInfo: { flex: 1, gap: 2 },
  itemName: { fontSize: FONTS.size.md, fontFamily: FONTS.semibold, color: COLORS.text },
  itemQty: { fontSize: FONTS.size.sm, color: COLORS.textLight },
  itemTotal: { fontSize: FONTS.size.md, fontFamily: FONTS.semibold, color: COLORS.text },
  itemFeedbackRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, marginTop: 6, paddingLeft: 52 },
  itemFeedbackText: { fontSize: FONTS.size.xs, color: COLORS.textLight },
  stockHelpText: { fontSize: FONTS.size.sm, color: COLORS.textLight, lineHeight: 19 },
  stockRow: { gap: SPACING.xs + 2, paddingVertical: SPACING.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.gray[200] },
  stockItemName: { fontSize: FONTS.size.md, fontFamily: FONTS.semibold, color: COLORS.text },
  availabilityOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  availabilityChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.gray[100],
  },
  availabilityChipActive: { backgroundColor: COLORS.primary },
  availabilityChipText: { fontSize: FONTS.size.xs, color: COLORS.textLight },
  availabilityChipTextActive: { color: COLORS.white, fontFamily: FONTS.semibold },
  confirmedQtyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  confirmedQtyLabel: { fontSize: FONTS.size.sm, color: COLORS.textLight },
  confirmedQtyInput: {
    minWidth: 70,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.gray[300],
    borderRadius: 8,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    color: COLORS.text,
    backgroundColor: COLORS.white,
  },
  divider: {
    height: StyleSheet.hairlineWidth, backgroundColor: COLORS.gray[200], marginTop: SPACING.xs,
  },
  totalRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: SPACING.xs,
  },
  totalLabel: { fontSize: FONTS.size.md, color: COLORS.textLight },
  totalValue: { fontSize: FONTS.size.md, fontFamily: FONTS.semibold, color: COLORS.text },
  grandTotalLabel: { fontSize: FONTS.size.md, fontFamily: FONTS.bold, color: COLORS.text },
  notes: { fontSize: FONTS.size.md, color: COLORS.textLight, lineHeight: 22 },
  footer: {
    paddingHorizontal: SPACING.md, paddingBottom: SPACING.md, paddingTop: SPACING.sm,
    backgroundColor: COLORS.white,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.gray[200],
    gap: SPACING.sm,
  },
});
