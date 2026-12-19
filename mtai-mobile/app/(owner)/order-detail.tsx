import { appAlert } from '../../src/utils/dialog';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Linking,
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
import { MaterialIcons } from '@expo/vector-icons';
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
  const biz = (order as { business?: Record<string, any> }).business ?? {};
  const shop = {
    name: String(biz.business_name || biz.name || 'M-TAI shop'),
    address: [biz.street, biz.ward, biz.district, biz.region].filter(Boolean).join(', '),
    code: biz.business_code as string | undefined,
  };
  const paymentStatus = String((order as { payment_status?: string }).payment_status || 'unpaid');
  const paymentLabel = paymentStatus.charAt(0).toUpperCase() + paymentStatus.slice(1).replace(/_/g, ' ');
  const stockShort = ({ pending: 'Awaiting', available: 'Available', partially_available: 'Partial', out_of_stock: 'Out' } as Record<string, string>)[order.stock_status || 'pending'] ?? 'Awaiting';

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header
          title="Order Detail"
          subtitle={`#${order.order_number}`}
          onBack={() => router.back()}
        />

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* The order laid out as an invoice sheet */}
          <View style={styles.paper} testID="order-invoice">
            <View style={[styles.paperBand, { backgroundColor: statusMeta.color }]} />
            <View style={styles.invHead}>
              <View style={styles.invBrand}>
                <Image source={require('../../assets/mtai-logo.png')} style={styles.invLogo} resizeMode="contain" />
                <Text style={styles.invShop} numberOfLines={1}>{shop.name}</Text>
                {shop.address ? <Text style={styles.invShopMeta} numberOfLines={2}>{shop.address}</Text> : null}
                {shop.code ? <Text style={styles.invShopMeta}>Shop code: {shop.code}</Text> : null}
              </View>
              <View style={styles.invTitleCol}>
                <Text style={styles.invTitle}>INVOICE</Text>
                <Text style={styles.invNo}>{order.order_number}</Text>
                <View style={[styles.invBadge, { borderColor: statusMeta.color, backgroundColor: `${statusMeta.color}14` }]}>
                  <Text style={[styles.invBadgeText, { color: statusMeta.color }]}>{statusMeta.label.toUpperCase()}</Text>
                </View>
              </View>
            </View>

            <View style={styles.invMetaRow}>
              {[
                { k: 'Issue date', v: formatDate(order.created_at), c: '#3B82F6' },
                { k: 'Payment', v: paymentLabel, c: paymentStatus === 'paid' ? '#00B894' : '#F59E0B' },
                { k: 'Stock', v: stockShort, c: stockMeta.color },
              ].map((m) => (
                <View key={m.k} style={styles.invMeta}>
                  <Text style={styles.invMetaK}>{m.k}</Text>
                  <Text style={[styles.invMetaV, { color: m.c }]} numberOfLines={1}>{m.v}</Text>
                </View>
              ))}
            </View>

            <View style={styles.invRule} />

            <View style={styles.billRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.lb}>BILL TO</Text>
                <Text style={styles.billName} numberOfLines={1}>{customerName}</Text>
                {order.customer?.email ? <Text style={styles.billMeta} numberOfLines={1}>{order.customer.email}</Text> : null}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.lb}>CONTACT</Text>
                {order.customer?.phone ? (
                  <TouchableOpacity style={styles.phoneChip} onPress={() => Linking.openURL(`tel:${order.customer?.phone}`)}>
                    <MaterialIcons name="call" size={13} color="#3B82F6" />
                    <Text style={styles.phoneText}>{order.customer.phone}</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.billMeta}>—</Text>
                )}
              </View>
            </View>

            <View style={styles.table}>
              <View style={styles.thRow}>
                <Text style={[styles.th, { flex: 1 }]}>DESCRIPTION</Text>
                <Text style={[styles.th, styles.thQty]}>QTY</Text>
                <Text style={[styles.th, styles.thAmt]}>TOTAL</Text>
              </View>
              {items.map((item, idx) => {
                const itemStock = STOCK_STATUS_META[item.availability_status || 'pending'] || STOCK_STATUS_META.pending;
                return (
                  <View key={String(item.id)} style={[styles.tdRow, idx % 2 === 1 && styles.tdRowAlt]}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.tdName}>{getItemName(item)}</Text>
                      <Text style={styles.tdSub}>TZS {Math.round(item.price).toLocaleString('en-US')} each</Text>
                      <View style={styles.tdStock}>
                        <View style={[styles.stockDot, { backgroundColor: itemStock.color }]} />
                        <Text style={[styles.tdStockText, { color: itemStock.color }]}>
                          {itemStock.label}
                          {item.confirmed_quantity !== null && item.confirmed_quantity !== undefined
                            ? ` · ${item.confirmed_quantity}/${item.quantity}`
                            : ''}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.td, styles.thQty]}>{item.quantity}</Text>
                    <Text style={[styles.td, styles.thAmt, styles.tdAmt]}>
                      {Math.round(item.total ?? item.price * item.quantity).toLocaleString('en-US')}
                    </Text>
                  </View>
                );
              })}
            </View>

            <View style={styles.ledger}>
              <View style={styles.ledRow}>
                <Text style={styles.ledK}>Subtotal</Text>
                <Text style={styles.ledV}>{Math.round(computedSubtotal).toLocaleString('en-US')}</Text>
              </View>
              {Number(order.discount) > 0 ? (
                <View style={styles.ledRow}>
                  <Text style={styles.ledK}>Discount</Text>
                  <Text style={[styles.ledV, { color: '#EC4899' }]}>-{Math.round(Number(order.discount)).toLocaleString('en-US')}</Text>
                </View>
              ) : null}
              {taxAmount > 0 ? (
                <View style={styles.ledRow}>
                  <Text style={styles.ledK}>Tax</Text>
                  <Text style={styles.ledV}>{Math.round(taxAmount).toLocaleString('en-US')}</Text>
                </View>
              ) : null}
              <View style={styles.ledTotRow}>
                <Text style={styles.ledTotK}>TOTAL (TZS)</Text>
                <View style={styles.ledTotBox}>
                  <Text style={styles.ledTotV}>{Math.round(Number(order.total) || 0).toLocaleString('en-US')}</Text>
                </View>
              </View>
            </View>

            {order.notes ? (
              <View style={styles.invNote}>
                <MaterialIcons name="sticky-note-2" size={15} color="#D97706" />
                <Text style={styles.invNoteText}>{order.notes}</Text>
              </View>
            ) : null}

            <View style={styles.invFoot}>
              <Text style={styles.invFootText}>{shop.name} · Powered by M-TAI</Text>
            </View>
          </View>

          <OrderClaimCard order={order as any} rolePrefix="owner" onChanged={fetchOrder} />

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
  paper: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.gray[200],
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
  },
  paperBand: { height: 6 },
  invHead: { flexDirection: 'row', justifyContent: 'space-between', gap: SPACING.md, paddingHorizontal: SPACING.md + 2, paddingTop: SPACING.md + 2 },
  invBrand: { flex: 1, minWidth: 0 },
  invLogo: { width: 46, height: 56 },
  invShop: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.text, marginTop: 6 },
  invShopMeta: { fontFamily: FONTS.regular, fontSize: 10.5, color: COLORS.gray[500], lineHeight: 15 },
  invTitleCol: { alignItems: 'flex-end' },
  invTitle: { fontFamily: FONTS.bold, fontSize: 24, letterSpacing: 1.5, color: COLORS.text },
  invNo: { fontFamily: FONTS.semibold, fontSize: 11, color: COLORS.gray[600], marginTop: 2 },
  invBadge: { marginTop: 8, borderWidth: 1.2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
  invBadgeText: { fontFamily: FONTS.bold, fontSize: 10, letterSpacing: 0.6 },
  invMetaRow: { flexDirection: 'row', gap: 8, paddingHorizontal: SPACING.md + 2, marginTop: SPACING.md },
  invMeta: { flex: 1, minWidth: 0, backgroundColor: COLORS.gray[50], borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10 },
  invMetaK: { fontFamily: FONTS.medium, fontSize: 9.5, letterSpacing: 0.6, color: COLORS.gray[500], textTransform: 'uppercase' },
  invMetaV: { fontFamily: FONTS.bold, fontSize: 12, marginTop: 1 },
  invRule: { height: 1, backgroundColor: COLORS.gray[200], marginHorizontal: SPACING.md + 2, marginVertical: SPACING.md },
  billRow: { flexDirection: 'row', gap: SPACING.md, paddingHorizontal: SPACING.md + 2 },
  lb: { fontFamily: FONTS.semibold, fontSize: 9.5, letterSpacing: 1, color: COLORS.gray[500], marginBottom: 2 },
  billName: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.text },
  billMeta: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.gray[500] },
  phoneChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#EFF6FF', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  phoneText: { fontFamily: FONTS.semibold, fontSize: 12, color: '#2563EB' },
  table: { marginHorizontal: SPACING.md + 2, marginTop: SPACING.md, borderWidth: 1, borderColor: COLORS.gray[200], borderRadius: 12, overflow: 'hidden' },
  thRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0F172A', paddingHorizontal: 12, paddingVertical: 9 },
  th: { fontFamily: FONTS.semibold, fontSize: 9.5, letterSpacing: 0.8, color: '#FFFFFF' },
  thQty: { width: 40, textAlign: 'center' },
  thAmt: { width: 82, textAlign: 'right' },
  tdRow: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: COLORS.gray[100] },
  tdRowAlt: { backgroundColor: '#F8FAFC' },
  tdName: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.text },
  tdSub: { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.gray[500] },
  tdStock: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  tdStockText: { fontFamily: FONTS.medium, fontSize: 10 },
  td: { fontFamily: FONTS.medium, fontSize: 13, color: COLORS.text },
  tdAmt: { fontFamily: FONTS.bold },
  ledger: { alignSelf: 'flex-end', width: '62%', marginRight: SPACING.md + 2, marginTop: SPACING.md },
  ledRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: COLORS.gray[200], borderStyle: 'dotted' },
  ledK: { fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.gray[600] },
  ledV: { fontFamily: FONTS.semibold, fontSize: 12.5, color: COLORS.text },
  ledTotRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  ledTotK: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.text },
  ledTotBox: { borderTopWidth: 1.5, borderBottomWidth: 4, borderColor: COLORS.text, borderStyle: 'solid', paddingVertical: 3 },
  ledTotV: { fontFamily: FONTS.bold, fontSize: 17, color: COLORS.text },
  invNote: { flexDirection: 'row', gap: 8, marginHorizontal: SPACING.md + 2, marginTop: SPACING.md, padding: 10, borderRadius: 12, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A' },
  invNoteText: { flex: 1, fontFamily: FONTS.regular, fontSize: 12, color: '#92400E', lineHeight: 17 },
  invFoot: { marginTop: SPACING.md, borderTopWidth: 1, borderTopColor: COLORS.gray[100], paddingVertical: 10, alignItems: 'center' },
  invFootText: { fontFamily: FONTS.regular, fontSize: 10.5, color: COLORS.gray[400] },
  hero: { borderRadius: 24, overflow: 'hidden', padding: SPACING.lg, marginBottom: SPACING.md },
  heroRing: { position: 'absolute', width: 180, height: 180, borderRadius: 999, borderWidth: 22, borderColor: 'rgba(255,255,255,0.08)' },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroCodeChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', flexShrink: 1 },
  heroCode: { fontFamily: FONTS.semibold, fontSize: 12, color: '#FFFFFF' },
  heroStatus: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#FFFFFF' },
  heroDot: { width: 7, height: 7, borderRadius: 4 },
  heroStatusText: { fontFamily: FONTS.bold, fontSize: 12 },
  heroLabel: { fontFamily: FONTS.medium, fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: SPACING.lg },
  heroTotal: { fontFamily: FONTS.bold, fontSize: 32, color: '#FFFFFF' },
  heroDateRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  heroDate: { fontFamily: FONTS.regular, fontSize: 12, color: 'rgba(255,255,255,0.85)' },
  factsRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md },
  fact: { flex: 1, minWidth: 0, backgroundColor: '#FFFFFF', borderRadius: 18, padding: SPACING.sm + 4, borderWidth: 1, borderColor: COLORS.gray[100] },
  factIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  factValue: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.text, marginTop: 8 },
  factLabel: { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.gray[500] },
  block: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: SPACING.md, marginBottom: SPACING.md, borderWidth: 1, borderColor: COLORS.gray[100] },
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: SPACING.sm + 2 },
  blockIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  blockTitle: { flex: 1, fontFamily: FONTS.bold, fontSize: 16, color: COLORS.text },
  countPill: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 8, backgroundColor: '#F5F3FF', alignItems: 'center', justifyContent: 'center' },
  countPillText: { fontFamily: FONTS.bold, fontSize: 12, color: '#8B5CF6' },
  custAvatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  custInitials: { fontFamily: FONTS.bold, fontSize: 15 },
  callBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#3B82F6', alignItems: 'center', justifyContent: 'center' },
  itemDivider: { borderTopWidth: 1, borderTopColor: COLORS.gray[100] },
  itemMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  qtyPill: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: COLORS.gray[100] },
  qtyPillText: { fontFamily: FONTS.bold, fontSize: 11, color: COLORS.text },
  itemUnit: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.gray[500] },
  stockChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  stockDot: { width: 6, height: 6, borderRadius: 3 },
  stockChipText: { fontFamily: FONTS.semibold, fontSize: 10 },
  totalsBox: { marginTop: SPACING.sm, backgroundColor: COLORS.gray[50], borderRadius: 16, padding: SPACING.md, gap: 6 },
  grandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: COLORS.gray[200], borderStyle: 'dashed', paddingTop: SPACING.sm, marginTop: 2 },
  grandTotalValue: { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.text },
  notesBlock: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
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
  itemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm + 2, paddingVertical: SPACING.sm + 2 },
  itemThumb: {
    width: 44, height: 44, borderRadius: 14,
    backgroundColor: COLORS.teal[50], justifyContent: 'center', alignItems: 'center',
  },
  itemThumbText: { fontSize: FONTS.size.md, fontFamily: FONTS.bold, color: COLORS.primaryDark },
  itemInfo: { flex: 1, gap: 2 },
  itemName: { fontSize: FONTS.size.md, fontFamily: FONTS.semibold, color: COLORS.text },
  itemQty: { fontSize: FONTS.size.sm, color: COLORS.textLight },
  itemTotal: { fontSize: FONTS.size.md, fontFamily: FONTS.bold, color: COLORS.text, marginTop: 2 },
  itemFeedbackRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: SPACING.xs, marginTop: 6 },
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
