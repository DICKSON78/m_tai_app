/** Customer delivery details as a bottom sheet, in the order-details design. */
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../../api/client';
import { personalApiPath } from '../../api/personalMode';
import type { Delivery } from '../../api/types';
import Avatar from '../Avatar';
import BottomSheet from '../BottomSheet';
import Button from '../Button';
import ReceiverDeliveryPanel from '../ReceiverDeliveryPanel';
import { COLORS, SPACING } from '../../constants/theme';
import {
  Banner,
  DetailBody,
  DetailCard,
  InfoRow,
  ItemLine,
  Ledger,
  SheetError,
  SheetIcon,
  SheetLoading,
  StatusHeader,
  Stepper,
  kit,
} from '../details/DetailKit';

const FLOW = ['pending', 'accepted', 'in_transit', 'delivered'];
const STEP_LABELS = ['Pending', 'Accepted', 'In transit', 'Delivered'];
const META: Record<string, { label: string; color: string }> = {
  pending: { label: 'Pending', color: COLORS.warning },
  accepted: { label: 'Accepted', color: '#8B5CF6' },
  in_transit: { label: 'In transit', color: '#5B8DEF' },
  delivered: { label: 'Delivered', color: COLORS.success },
  cancelled: { label: 'Cancelled', color: COLORS.red[500] },
  failed: { label: 'Failed', color: COLORS.red[500] },
};

function normStatus(s?: string | null): string {
  const k = (s || '').toLowerCase();
  if (k === 'assigned') return 'accepted';
  if (k === 'picked_up' || k === 'picked up' || k === 'out_for_delivery') return 'in_transit';
  return k;
}

function when(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

const tzs = (v: unknown) => `TZS ${Math.round(Number(v ?? 0) || 0).toLocaleString('en-US')}`;

export default function CustomerDeliverySheet({ deliveryId, onClose, onChanged }: { deliveryId: number | null; onClose: () => void; onChanged?: () => void }) {
  const [d, setD] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!deliveryId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(personalApiPath(`/customer/deliveries/${deliveryId}`));
      const body = res.data as any;
      setD(body && typeof body === 'object' && body.data && !Array.isArray(body.data) ? body.data : body);
    } catch (err: any) {
      setD(null);
      setError(err?.response?.data?.message || 'Could not load this delivery.');
    } finally {
      setLoading(false);
    }
  }, [deliveryId]);

  useEffect(() => {
    if (deliveryId) void load();
    else setD(null);
  }, [deliveryId, load]);

  const status = normStatus(d?.status);
  const meta = META[status] ?? { label: status ? status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, ' ') : 'Delivery', color: COLORS.gray[400] };
  const step = FLOW.indexOf(status);
  const order = d?.order;
  const t = d?.transporter;
  const tName = t ? t.full_name ?? t.name ?? 'Transporter' : null;
  const hasCoords = d?.latitude != null && d?.longitude != null;
  const items: any[] = Array.isArray(order?.items) ? order.items : [];

  const changed = () => {
    void load();
    onChanged?.();
  };

  return (
    <BottomSheet
      visible={deliveryId !== null}
      onClose={onClose}
      title={order?.order_number ? `#${order.order_number}` : d ? `Delivery #${d.id}` : 'Delivery'}
      subtitle={d ? [meta.label, when(order?.created_at)].filter(Boolean).join(' · ') : undefined}
      leading={tName ? <Avatar name={tName} uri={t?.avatar} size={42} /> : <SheetIcon icon="local-shipping" />}
      testID="delivery-sheet"
      footer={
        d && hasCoords ? (
          <Button
            title="Directions"
            variant="outline"
            size="md"
            style={{ flex: 1 }}
            icon={<MaterialIcons name="directions" size={18} color={COLORS.primaryDark} />}
            onPress={() =>
              Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${d.latitude},${d.longitude}&travelmode=driving`).catch(() => {})
            }
            testID="delivery-directions"
          />
        ) : t?.phone ? (
          <Button
            title={`Call ${tName}`}
            variant="outline"
            size="md"
            style={{ flex: 1 }}
            icon={<MaterialIcons name="call" size={18} color={COLORS.primaryDark} />}
            onPress={() => Linking.openURL(`tel:${t.phone}`).catch(() => {})}
          />
        ) : null
      }
    >
      {loading ? (
        <SheetLoading />
      ) : !d ? (
        <SheetError message={error ?? 'This delivery could not be found.'} onRetry={load} />
      ) : (
        <DetailBody testID="delivery-detail">
          <DetailCard>
            <StatusHeader label={meta.label} color={meta.color} amount={order?.total != null ? tzs(order.total) : undefined} />
            {['cancelled', 'failed'].includes(status) ? (
              <Banner text={`This delivery was ${meta.label.toLowerCase()}. Contact support if this is a mistake.`} />
            ) : step >= 0 ? (
              <Stepper steps={STEP_LABELS} current={status === 'delivered' ? FLOW.length : step} testID="delivery-stepper" />
            ) : null}
            {d.estimated_delivery ? <InfoRow icon="schedule" label="Estimated" value={when(d.estimated_delivery)} /> : null}
          </DetailCard>

          {/* Receiver actions: confirm, report a problem… */}
          <ReceiverDeliveryPanel delivery={d as Delivery} onChanged={changed} />

          {t ? (
            <DetailCard title="Courier">
              <View style={styles.courier}>
                <Avatar name={tName ?? ''} uri={t.avatar} size={38} />
                <View style={{ flex: 1 }}>
                  <Text style={kit.itemName}>{tName}</Text>
                  <Text style={kit.note}>{[t.vehicle_type, t.plate_number ?? t.vehicle_plate].filter(Boolean).join(' · ') || 'Your courier'}</Text>
                </View>
              </View>
              <InfoRow icon="call" label="Phone" value={t.phone} />
            </DetailCard>
          ) : null}

          <DetailCard title="Route">
            <InfoRow icon="store" label="Pickup" value={d.pickup_location ?? d.pickup_address ?? '—'} />
            <InfoRow icon="place" label="Drop-off" value={d.destination ?? d.delivery_address ?? '—'} />
            {d.item_description ? <InfoRow icon="inventory-2" label="Cargo" value={d.item_description} /> : null}
          </DetailCard>

          {order ? (
            <DetailCard title="Items" right={items.length ? `${items.length} item${items.length === 1 ? '' : 's'}` : undefined}>
              {items.map((it, idx) => (
                <ItemLine
                  key={String(it.id ?? idx)}
                  first={idx === 0}
                  name={it.name || it.product_name || `Item #${it.id}`}
                  sub={`${it.quantity} × ${tzs(it.price)}`}
                  amount={tzs(Number(it.price) * Number(it.quantity))}
                />
              ))}
              <Ledger rows={[['Placed', when(order.created_at)]]} total={tzs(order.total)} />
            </DetailCard>
          ) : null}
        </DetailBody>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  courier: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
});
