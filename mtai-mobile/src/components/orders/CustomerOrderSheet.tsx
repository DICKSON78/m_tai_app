import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../../api/client';
import { personalApiPath } from '../../api/personalMode';
import BottomSheet from '../BottomSheet';
import Avatar from '../Avatar';
import Button from '../Button';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';
import { appAlert } from '../../utils/dialog';
import { downloadApiPdf } from '../../utils/downloadPdf';
import { productImageUri } from '../../utils/image';
import {
  CANCELLED_STATUSES,
  STEPS,
  formatOrderDate,
  formatTZS,
  normalizeOrder,
  orderStatusMeta,
  stepIndex,
  stockMeta,
  type SheetOrder,
} from './orderMeta';

const DELIVERY_STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: 'Pending pickup', color: COLORS.warning },
  accepted: { label: 'Accepted', color: '#5B8DEF' },
  assigned: { label: 'Accepted', color: '#5B8DEF' },
  in_transit: { label: 'In transit', color: '#8B5CF6' },
  picked_up: { label: 'In transit', color: '#8B5CF6' },
  out_for_delivery: { label: 'Out for delivery', color: '#8B5CF6' },
  delivered: { label: 'Delivered', color: COLORS.success },
  failed: { label: 'Delivery failed', color: COLORS.error },
};

interface Props {
  orderId: string | number | null;
  onClose: () => void;
  /** Called after the order changed (e.g. cancelled) so the list can refresh. */
  onChanged?: () => void;
}

/** Customer order details as a bottom sheet. */
export default function CustomerOrderSheet({ orderId, onClose, onChanged }: Props) {
  const [order, setOrder] = useState<SheetOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [receiptBusy, setReceiptBusy] = useState(false);

  const fetchOrder = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(personalApiPath(`/orders/${orderId}`));
      const body = res.data as Record<string, any>;
      setOrder(normalizeOrder(body && 'data' in body && !Array.isArray(body.data) ? body.data : body));
    } catch (err: any) {
      setOrder(null);
      setError(
        err?.response?.status === 404
          ? 'This order could not be found.'
          : err?.response?.status === 403
            ? 'This order is not on your account.'
            : err?.response?.data?.message || err?.message || 'Something went wrong while loading the order.'
      );
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (orderId) fetchOrder();
    else setOrder(null);
  }, [orderId, fetchOrder]);

  const status = useMemo(() => orderStatusMeta(order?.status), [order?.status]);
  const step = stepIndex(order?.status);
  const cancelled = CANCELLED_STATUSES.includes((order?.status || '').toLowerCase());
  const canCancel = !!order && !cancelled && step <= 0;
  const stock = stockMeta(order?.stock_status);
  const items = order?.items ?? [];
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  const handleCancel = useCallback(() => {
    if (!order || cancelling) return;
    appAlert('Cancel order?', `This will cancel order ${order.order_number}. This cannot be undone.`, [
      { text: 'Keep Order', style: 'cancel' },
      {
        text: 'Cancel Order',
        style: 'destructive',
        onPress: async () => {
          setCancelling(true);
          try {
            await api.post(personalApiPath(`/customer/orders/${order.id}/cancel`));
            await fetchOrder();
            onChanged?.();
          } catch (err: any) {
            appAlert('Could not cancel order', err?.response?.data?.message || err?.message || 'Please try again.');
          } finally {
            setCancelling(false);
          }
        },
      },
    ]);
  }, [order, cancelling, fetchOrder, onChanged]);

  const handleReceipt = useCallback(async () => {
    if (!order || receiptBusy) return;
    setReceiptBusy(true);
    try {
      await downloadApiPdf(`/orders/${order.id}/receipt/pdf`, {}, `receipt-${order.order_number}.pdf`);
    } catch {
      appAlert('Receipt', 'Could not download the receipt. Check your connection and try again.');
    } finally {
      setReceiptBusy(false);
    }
  }, [order, receiptBusy]);

  const shopName = order?.business?.business_name || order?.business?.name || 'Shop';

  return (
    <BottomSheet
      visible={orderId !== null}
      onClose={onClose}
      title={order ? order.order_number : 'Order'}
      subtitle={order ? `${shopName} · ${formatOrderDate(order.created_at)}` : undefined}
      leading={<Avatar name={shopName} size={42} />}
      testID="order-sheet"
      footer={
        order ? (
          <>
            <Button
              title="Receipt PDF"
              variant="outline"
              size="md"
              loading={receiptBusy}
              onPress={handleReceipt}
              style={{ flex: 1 }}
              icon={<MaterialIcons name="receipt-long" size={18} color={COLORS.primaryDark} />}
              testID="order-sheet-receipt"
            />
            {canCancel ? (
              <Button
                title="Cancel"
                variant="danger"
                size="md"
                loading={cancelling}
                onPress={handleCancel}
                style={{ flex: 1 }}
                testID="order-sheet-cancel"
              />
            ) : null}
          </>
        ) : null
      }
    >
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : !order ? (
        <View style={styles.center}>
          <MaterialIcons name="error-outline" size={28} color={COLORS.gray[400]} />
          <Text style={styles.muted}>{error ?? 'Could not load this order.'}</Text>
          <Button title="Retry" variant="outline" size="sm" onPress={fetchOrder} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {/* Status + progress */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={[styles.pill, { backgroundColor: `${status.color}1A` }]}>
                <View style={[styles.dot, { backgroundColor: status.color }]} />
                <Text style={[styles.pillText, { color: status.color }]}>{status.label}</Text>
              </View>
              <Text style={styles.total}>{formatTZS(order.total)}</Text>
            </View>

            {cancelled ? (
              <View style={styles.cancelBanner}>
                <MaterialIcons name="block" size={16} color={COLORS.red[700]} />
                <Text style={styles.cancelText}>
                  This order was {status.label.toLowerCase()}. Contact support if this is a mistake.
                </Text>
              </View>
            ) : (
              <View style={styles.stepper} testID="order-stepper">
                {STEPS.map((s, i) => {
                  const done = i < step;
                  const active = i === step;
                  return (
                    <View key={s.key} style={styles.step}>
                      <View style={styles.stepTrack}>
                        <View style={[styles.stepLine, i === 0 && styles.hidden, i <= step && styles.stepLineOn]} />
                        <View style={[styles.stepDot, (done || active) && styles.stepDotOn, active && styles.stepDotActive]}>
                          {done ? <MaterialIcons name="check" size={12} color={COLORS.white} /> : null}
                        </View>
                        <View
                          style={[styles.stepLine, i === STEPS.length - 1 && styles.hidden, i < step && styles.stepLineOn]}
                        />
                      </View>
                      <Text style={[styles.stepLabel, (done || active) && styles.stepLabelOn]} numberOfLines={2}>
                        {s.short}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}

            <View style={styles.feedback}>
              <MaterialIcons name="storefront" size={16} color={stock.color} />
              <Text style={styles.feedbackLabel}>Store feedback</Text>
              <Text style={[styles.feedbackValue, { color: stock.color }]}>{stock.label}</Text>
            </View>
          </View>

          {/* Items */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>Items</Text>
              <Text style={styles.muted}>
                {itemCount} item{itemCount === 1 ? '' : 's'}
              </Text>
            </View>
            {items.length === 0 ? <Text style={styles.muted}>Item details are unavailable.</Text> : null}
            {items.map((item, idx) => {
              const uri = productImageUri(item.product);
              const fb = item.availability_status && item.availability_status !== 'pending' ? stockMeta(item.availability_status) : null;
              return (
                <View key={String(item.id)} style={[styles.item, idx > 0 && styles.itemBorder]}>
                  {uri ? (
                    <Image source={{ uri }} style={styles.thumb} />
                  ) : (
                    <View style={[styles.thumb, styles.thumbEmpty]}>
                      <Text style={styles.thumbInitial}>{item.name.charAt(0).toUpperCase()}</Text>
                    </View>
                  )}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.itemName} numberOfLines={2}>
                      {item.name}
                    </Text>
                    <Text style={styles.itemSub}>
                      {item.quantity} × {formatTZS(item.price)}
                    </Text>
                    {fb ? (
                      <Text style={[styles.itemFb, { color: fb.color }]}>
                        {fb.label}
                        {item.confirmed_quantity != null && item.confirmed_quantity !== item.quantity
                          ? ` · ${item.confirmed_quantity}/${item.quantity}`
                          : ''}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={styles.itemTotal}>{formatTZS(item.total)}</Text>
                </View>
              );
            })}

            <View style={styles.ledger}>
              <Row k="Subtotal" v={formatTZS(order.subtotal)} />
              {order.discount > 0 ? <Row k="Discount" v={`-${formatTZS(order.discount)}`} /> : null}
              {order.tax > 0 ? <Row k="Tax" v={formatTZS(order.tax)} /> : null}
              {order.delivery_fee > 0 ? <Row k="Delivery fee" v={formatTZS(order.delivery_fee)} /> : null}
              <View style={[styles.rowBetween, styles.grand]}>
                <Text style={styles.grandK}>Total</Text>
                <Text style={styles.grandV}>{formatTZS(order.total)}</Text>
              </View>
            </View>
          </View>

          {/* Delivery */}
          {order.delivery ? (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Delivery</Text>
                {(() => {
                  const d = DELIVERY_STATUS[(order.delivery.status || '').toLowerCase()] ?? {
                    label: order.delivery.status || 'Assigned',
                    color: COLORS.gray[500],
                  };
                  return (
                    <View style={[styles.pill, { backgroundColor: `${d.color}1A` }]}>
                      <Text style={[styles.pillText, { color: d.color }]}>{d.label}</Text>
                    </View>
                  );
                })()}
              </View>
              {order.delivery.transporter ? (
                <View style={styles.courier}>
                  <Avatar name={order.delivery.transporter.name} uri={order.delivery.transporter.avatar} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{order.delivery.transporter.name}</Text>
                    <Text style={styles.muted}>Your courier{order.delivery.transporter.phone ? ` · ${order.delivery.transporter.phone}` : ''}</Text>
                  </View>
                </View>
              ) : null}
              <Info icon="store" k="Pickup" v={order.delivery.pickup_address} />
              <Info icon="place" k="Drop-off" v={order.delivery.delivery_address || order.delivery_address} />
              {order.delivery.estimated_delivery ? (
                <Info icon="schedule" k="Estimated" v={formatOrderDate(order.delivery.estimated_delivery)} />
              ) : null}
            </View>
          ) : null}

          {/* Other info */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Details</Text>
            <Info icon="storefront" k="Shop" v={shopName} />
            <Info icon="tag" k="Order no." v={order.order_number} />
            <Info icon="payments" k="Payment" v={order.payment_label} />
            {!order.delivery && order.delivery_address ? <Info icon="place" k="Address" v={order.delivery_address} /> : null}
            {order.notes ? <Info icon="sticky-note-2" k="Note" v={order.notes} /> : null}
          </View>
        </ScrollView>
      )}
    </BottomSheet>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.rowBetween}>
      <Text style={styles.ledK}>{k}</Text>
      <Text style={styles.ledV}>{v}</Text>
    </View>
  );
}

function Info({ icon, k, v }: { icon: keyof typeof MaterialIcons.glyphMap; k: string; v?: string | null }) {
  if (!v) return null;
  return (
    <View style={styles.info}>
      <View style={styles.infoIcon}>
        <MaterialIcons name={icon} size={15} color={COLORS.primaryDark} />
      </View>
      <Text style={styles.infoK}>{k}</Text>
      <Text style={styles.infoV} numberOfLines={3}>
        {v}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { padding: SPACING.xl, alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, minHeight: 220 },
  body: { paddingHorizontal: SPACING.md, paddingTop: SPACING.xs, paddingBottom: SPACING.lg, gap: SPACING.md },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg + 4, padding: SPACING.md, gap: SPACING.sm + 2, ...SHADOWS.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  cardTitle: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  muted: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.gray[500], textAlign: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.xs },
  total: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.text },
  cancelBanner: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: COLORS.red[50], borderRadius: 12, padding: 10 },
  cancelText: { flex: 1, fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.red[700] },
  stepper: { flexDirection: 'row', marginTop: 4 },
  step: { flex: 1, alignItems: 'center' },
  stepTrack: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  stepLine: { flex: 1, height: 3, backgroundColor: COLORS.gray[200] },
  stepLineOn: { backgroundColor: COLORS.primary },
  hidden: { opacity: 0 },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.gray[300],
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  stepDotActive: { backgroundColor: COLORS.white, borderWidth: 6 },
  stepLabel: { fontFamily: FONTS.medium, fontSize: 10, color: COLORS.gray[400], marginTop: 6, textAlign: 'center', paddingHorizontal: 2 },
  stepLabelOn: { color: COLORS.text, fontFamily: FONTS.semibold },
  feedback: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.gray[50],
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  feedbackLabel: { flex: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.gray[600] },
  feedbackValue: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm + 2, paddingVertical: SPACING.sm },
  itemBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.gray[200] },
  thumb: { width: 48, height: 48, borderRadius: 12, backgroundColor: COLORS.gray[100] },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primarySurface },
  thumbInitial: { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.primaryDark },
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
  courier: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  info: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm },
  infoIcon: { width: 26, height: 26, borderRadius: 8, backgroundColor: COLORS.primarySurface, alignItems: 'center', justifyContent: 'center' },
  infoK: { width: 76, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.gray[500], paddingTop: 4 },
  infoV: { flex: 1, fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.text, textAlign: 'right', paddingTop: 4 },
});
