import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../../api/client';
import { personalApiPath } from '../../api/personalMode';
import BottomSheet from '../BottomSheet';
import Avatar from '../Avatar';
import Button from '../Button';
import LiveTrackingCard from '../LiveTrackingCard';
import RequestStatusCard from '../delivery/RequestStatusCard';
import { COLORS, SPACING } from '../../constants/theme';
import {
  Banner,
  DetailBody,
  DetailCard,
  FeedbackStrip,
  InfoRow,
  ItemLine,
  Ledger,
  SheetError,
  SheetLoading,
  StatusHeader,
  StatusPill,
  Stepper,
  kit,
} from '../details/DetailKit';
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
  const [delivery, setDelivery] = useState<{ id: number; status: string } | null>(null);

  const loadDelivery = useCallback(async () => {
    if (!orderId) return setDelivery(null);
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
        <SheetLoading />
      ) : !order ? (
        <SheetError message={error ?? 'Could not load this order.'} onRetry={fetchOrder} />
      ) : (
        <DetailBody>
          {/* Status + progress */}
          <DetailCard>
            <StatusHeader label={status.label} color={status.color} amount={formatTZS(order.total)} />
            {cancelled ? (
              <Banner text={`This order was ${status.label.toLowerCase()}. Contact support if this is a mistake.`} />
            ) : (
              <Stepper steps={STEPS.map((s) => s.short)} current={step} testID="order-stepper" />
            )}
            <FeedbackStrip icon="storefront" label="Store feedback" value={stock.label} color={stock.color} />
          </DetailCard>

          {/* Delivery, like Uber: finding a driver → on the way (live) → rate */}
          {delivery ? (
            <View style={{ gap: SPACING.md }}>
              <RequestStatusCard deliveryId={delivery.id} onChanged={loadDelivery} />
              {['accepted', 'in_transit'].includes(delivery.status) ? <LiveTrackingCard deliveryId={delivery.id} /> : null}
            </View>
          ) : (order as any).delivery_requested && !cancelled ? (
            <DetailCard>
              <Text style={kit.muted}>Delivery requested{(order as any).delivery_fee ? ` · TZS ${Math.round(Number((order as any).delivery_fee)).toLocaleString('en-US')} to the driver` : ''}. We call the nearest driver as soon as the shop confirms your order.</Text>
            </DetailCard>
          ) : null}

          {/* Items */}
          <DetailCard title="Items" right={`${itemCount} item${itemCount === 1 ? '' : 's'}`}>
            {items.length === 0 ? <Text style={kit.muted}>Item details are unavailable.</Text> : null}
            {items.map((item, idx) => {
              const fb = item.availability_status && item.availability_status !== 'pending' ? stockMeta(item.availability_status) : null;
              return (
                <ItemLine
                  key={String(item.id)}
                  first={idx === 0}
                  name={item.name}
                  imageUri={productImageUri(item.product)}
                  sub={`${item.quantity} × ${formatTZS(item.price)}`}
                  amount={formatTZS(item.total)}
                  note={
                    fb
                      ? fb.label +
                        (item.confirmed_quantity != null && item.confirmed_quantity !== item.quantity
                          ? ` · ${item.confirmed_quantity}/${item.quantity}`
                          : '')
                      : null
                  }
                  noteColor={fb?.color}
                />
              );
            })}
            <Ledger
              rows={[
                ['Subtotal', formatTZS(order.subtotal)],
                ['Discount', order.discount > 0 ? `-${formatTZS(order.discount)}` : null],
                ['Tax', order.tax > 0 ? formatTZS(order.tax) : null],
                ['Delivery (pay driver)', order.delivery_fee > 0 ? formatTZS(order.delivery_fee) : null],
              ]}
              total={formatTZS(order.total)}
            />
          </DetailCard>

          {/* Delivery */}
          {order.delivery ? (
            <DetailCard
              title="Delivery"
              right={(() => {
                const d = DELIVERY_STATUS[(order.delivery.status || '').toLowerCase()] ?? {
                  label: order.delivery.status || 'Assigned',
                  color: COLORS.gray[500],
                };
                return <StatusPill label={d.label} color={d.color} dot={false} />;
              })()}
            >
              {order.delivery.transporter ? (
                <View style={styles.courier}>
                  <Avatar name={order.delivery.transporter.name} uri={order.delivery.transporter.avatar} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text style={kit.itemName}>{order.delivery.transporter.name}</Text>
                    <Text style={kit.note}>Your courier{order.delivery.transporter.phone ? ` · ${order.delivery.transporter.phone}` : ''}</Text>
                  </View>
                </View>
              ) : null}
              <InfoRow icon="store" label="Pickup" value={order.delivery.pickup_address} />
              <InfoRow icon="place" label="Drop-off" value={order.delivery.delivery_address || order.delivery_address} />
              {order.delivery.estimated_delivery ? (
                <InfoRow icon="schedule" label="Estimated" value={formatOrderDate(order.delivery.estimated_delivery)} />
              ) : null}
            </DetailCard>
          ) : null}

          {/* Other info */}
          <DetailCard title="Details">
            <InfoRow icon="storefront" label="Shop" value={shopName} />
            <InfoRow icon="tag" label="Order no." value={order.order_number} />
            <InfoRow icon="payments" label="Payment" value={order.payment_label} />
            {!order.delivery && order.delivery_address ? <InfoRow icon="place" label="Address" value={order.delivery_address} /> : null}
            {order.notes ? <InfoRow icon="sticky-note-2" label="Note" value={order.notes} /> : null}
          </DetailCard>
        </DetailBody>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  courier: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
});
