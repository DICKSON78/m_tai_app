/**
 * Purchase order and supplier details, as bottom sheets in the same design as
 * the order-details sheet. Creating and editing stay in CrudSheet forms.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../../api/client';
import Avatar from '../Avatar';
import BottomSheet from '../BottomSheet';
import Button from '../Button';
import { COLORS } from '../../constants/theme';
import { appAlert } from '../../utils/dialog';
import { productImageUri } from '../../utils/image';
import {
  Banner,
  DetailBody,
  DetailCard,
  FeedbackStrip,
  InfoRow,
  ItemLine,
  Ledger,
  SheetError,
  SheetIconButton,
  SheetLoading,
  StatGrid,
  StatusHeader,
  Stepper,
  kit,
} from '../details/DetailKit';

type IconName = keyof typeof MaterialIcons.glyphMap;

const STATUS_COLORS: Record<string, string> = {
  draft: COLORS.gray[400],
  pending: COLORS.warning,
  ordered: COLORS.info,
  confirmed: COLORS.info,
  sent: COLORS.warning,
  partially_received: '#8B5CF6',
  shipped: COLORS.primaryDark,
  received: COLORS.success,
  completed: COLORS.success,
  cancelled: COLORS.error,
  canceled: COLORS.error,
};

/** Label and colour of a purchase-order status (shared with the list). */
export function poStatusMeta(status: string): { label: string; color: string } {
  const key = (status || '').toLowerCase();
  const label = key
    .split(/[_\s]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  return { label: label || 'Unknown', color: STATUS_COLORS[key] ?? COLORS.gray[500] };
}

const PO_STEPS = ['Draft', 'Sent', 'Confirmed', 'Received'];
function poStep(status: string): number {
  switch (status) {
    case 'draft':
      return 0;
    case 'sent':
    case 'pending':
      return 1;
    case 'confirmed':
    case 'ordered':
    case 'shipped':
      return 2;
    case 'partially_received':
      return 3;
    case 'received':
    case 'completed':
      return PO_STEPS.length;
    default:
      return 0;
  }
}

const n = (v: unknown) => Number(v ?? 0) || 0;
export const tzs = (v: unknown) => `TZS ${Math.round(n(v)).toLocaleString('en-US')}`;
const qty = (v: unknown) => String(Math.round(n(v) * 100) / 100);
function fmtDate(v?: string | null): string {
  if (!v) return '';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
const TERMS: Record<string, string> = { cash: 'Cash', net_7: 'Net 7', net_15: 'Net 15', net_30: 'Net 30', net_60: 'Net 60' };

function errMsg(err: any, fallback: string) {
  return err?.response?.data?.message || err?.message || fallback;
}

// ─── Purchase order ──────────────────────────────────────────

export function PurchaseOrderSheet({
  orderId,
  onClose,
  onChanged,
  onEdit,
}: {
  orderId: number | null;
  onClose: () => void;
  /** After an action changed the order, so the list can refresh. */
  onChanged: () => void;
  /** Open the edit form for this order (draft / sent only). */
  onEdit: (record: any) => void;
}) {
  const [po, setPo] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/owner/purchases/orders/${orderId}`);
      setPo(res.data?.data ?? res.data);
    } catch (err: any) {
      setPo(null);
      setError(errMsg(err, 'Could not load this purchase order.'));
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (orderId) void load();
    else setPo(null);
  }, [orderId, load]);

  const run = useCallback(
    async (fn: () => Promise<unknown>, failTitle: string) => {
      if (busy) return;
      setBusy(true);
      try {
        await fn();
        await load();
        onChanged();
      } catch (err: any) {
        appAlert(failTitle, errMsg(err, 'Please try again.'));
      } finally {
        setBusy(false);
      }
    },
    [busy, load, onChanged]
  );

  const status = String(po?.status ?? '').toLowerCase();
  const meta = poStatusMeta(status);
  const items: any[] = po?.items ?? [];
  const pending = items
    .map((i) => ({ i, left: n(i.quantity) - n(i.received_quantity) }))
    .filter((x) => x.left > 0);
  const cancelled = ['cancelled', 'canceled'].includes(status);
  const editable = ['draft', 'sent'].includes(status);
  const canDelete = ['draft', 'cancelled'].includes(status);
  const canCancel = !!po && !['received', 'completed', 'cancelled', 'canceled'].includes(status);
  const orderedUnits = items.reduce((s, i) => s + n(i.quantity), 0);
  const receivedUnits = items.reduce((s, i) => s + n(i.received_quantity), 0);
  const supplierName = po?.supplier?.name ?? 'Supplier';

  const primary: { label: string; icon: IconName; onPress: () => void; testID: string } | null = !po
    ? null
    : status === 'draft'
      ? { label: 'Approve & send', icon: 'send', testID: 'po-approve', onPress: () => run(() => api.post(`/owner/purchases/orders/${po.id}/approve`), 'Could not approve') }
      : status === 'sent'
        ? { label: 'Supplier confirmed', icon: 'verified', testID: 'po-confirm', onPress: () => run(() => api.post(`/owner/purchases/orders/${po.id}/confirm`), 'Could not confirm') }
        : ['confirmed', 'partially_received'].includes(status) && pending.length
          ? {
              label: 'Receive all',
              icon: 'move-to-inbox',
              testID: 'po-receive',
              onPress: () =>
                run(
                  () =>
                    api.post('/owner/purchases/receptions', {
                      purchase_order_id: po.id,
                      reception_date: new Date().toISOString().slice(0, 10),
                      items: pending.map(({ i, left }) => ({
                        purchase_order_item_id: i.id,
                        product_id: i.product_id,
                        received_quantity: left,
                        accepted_quantity: left,
                      })),
                    }),
                  'Could not receive'
                ),
            }
          : null;

  const confirmCancel = () =>
    appAlert('Cancel purchase order?', `${po.po_number ?? 'This order'} will be cancelled. This cannot be undone.`, [
      { text: 'Keep order', style: 'cancel' },
      { text: 'Cancel order', style: 'destructive', onPress: () => run(() => api.post(`/owner/purchases/orders/${po.id}/cancel`), 'Could not cancel') },
    ]);

  const confirmDelete = () =>
    appAlert('Delete purchase order?', `${po.po_number ?? 'This order'} will be removed.`, [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/owner/purchases/orders/${po.id}`);
            onChanged();
            onClose();
          } catch (err: any) {
            appAlert('Could not delete', errMsg(err, 'Please try again.'));
          }
        },
      },
    ]);

  return (
    <BottomSheet
      visible={orderId !== null}
      onClose={onClose}
      title={po?.po_number ?? 'Purchase order'}
      subtitle={po ? `${supplierName} · ${fmtDate(po.order_date ?? po.created_at)}` : undefined}
      leading={<Avatar name={supplierName} size={42} />}
      testID="po-sheet"
      footer={
        po ? (
          <>
            {canDelete ? <SheetIconButton icon="delete-outline" tone="danger" onPress={confirmDelete} testID="po-delete" label="Delete order" /> : null}
            {canCancel && !canDelete ? <SheetIconButton icon="block" tone="danger" onPress={confirmCancel} testID="po-cancel" label="Cancel order" /> : null}
            {editable ? <SheetIconButton icon="edit" onPress={() => onEdit(po)} testID="po-edit" label="Edit order" /> : null}
            {primary ? (
              <Button
                title={primary.label}
                size="md"
                loading={busy}
                onPress={primary.onPress}
                style={{ flex: 1 }}
                icon={<MaterialIcons name={primary.icon} size={18} color={COLORS.white} />}
                testID={primary.testID}
              />
            ) : (
              <Button title="Close" variant="outline" size="md" onPress={onClose} style={{ flex: 1 }} testID="po-close" />
            )}
          </>
        ) : null
      }
    >
      {loading ? (
        <SheetLoading />
      ) : !po ? (
        <SheetError message={error ?? 'Could not load this purchase order.'} onRetry={load} />
      ) : (
        <DetailBody testID="po-detail">
          <DetailCard>
            <StatusHeader label={meta.label} color={meta.color} amount={tzs(po.total)} />
            {cancelled ? (
              <Banner text="This purchase order was cancelled. No stock will arrive from it." />
            ) : (
              <Stepper steps={PO_STEPS} current={poStep(status)} testID="po-stepper" />
            )}
            <FeedbackStrip
              icon="move-to-inbox"
              label="Received"
              value={`${qty(receivedUnits)} of ${qty(orderedUnits)} units`}
              color={receivedUnits >= orderedUnits && orderedUnits > 0 ? COLORS.success : receivedUnits > 0 ? '#8B5CF6' : COLORS.gray[500]}
            />
          </DetailCard>

          <DetailCard title="Items" right={`${items.length} item${items.length === 1 ? '' : 's'}`}>
            {items.length === 0 ? <Text style={kit.muted}>No items on this order.</Text> : null}
            {items.map((it, idx) => {
              const got = n(it.received_quantity);
              const want = n(it.quantity);
              return (
                <ItemLine
                  key={String(it.id ?? idx)}
                  first={idx === 0}
                  name={it.product?.name ?? it.description ?? `Product #${it.product_id}`}
                  imageUri={productImageUri(it.product)}
                  sub={`${qty(want)} × ${tzs(it.unit_price)}`}
                  amount={tzs(it.total ?? it.subtotal ?? want * n(it.unit_price))}
                  note={got > 0 ? `Received ${qty(got)}/${qty(want)}` : null}
                  noteColor={got >= want ? COLORS.success : '#8B5CF6'}
                />
              );
            })}
            <Ledger
              rows={[
                ['Subtotal', tzs(po.subtotal)],
                ['Discount', n(po.discount_amount) > 0 ? `-${tzs(po.discount_amount)}` : null],
                ['Tax', n(po.tax_amount) > 0 ? tzs(po.tax_amount) : null],
                ['Shipping', n(po.shipping_cost) > 0 ? tzs(po.shipping_cost) : null],
                ['Paid', n(po.amount_paid) > 0 ? tzs(po.amount_paid) : null],
              ]}
              total={tzs(po.total)}
            />
          </DetailCard>

          {(po.receptions ?? []).length ? (
            <DetailCard title="Receptions" right={`${po.receptions.length}`}>
              {po.receptions.map((r: any, idx: number) => (
                <InfoRow
                  key={String(r.id ?? idx)}
                  icon="move-to-inbox"
                  label={fmtDate(r.reception_date ?? r.created_at)}
                  value={r.reception_number ?? `${(r.items ?? []).reduce((s: number, x: any) => s + n(x.accepted_quantity ?? x.received_quantity), 0)} units`}
                />
              ))}
            </DetailCard>
          ) : null}

          <DetailCard title="Supplier">
            <InfoRow icon="storefront" label="Name" value={supplierName} />
            <InfoRow icon="person" label="Contact" value={po.supplier?.contact_person} />
            <InfoRow icon="call" label="Phone" value={po.supplier?.phone} />
            <InfoRow icon="mail-outline" label="Email" value={po.supplier?.email} />
          </DetailCard>

          <DetailCard title="Details">
            <InfoRow icon="tag" label="PO no." value={po.po_number} />
            <InfoRow icon="event" label="Ordered" value={fmtDate(po.order_date)} />
            <InfoRow icon="local-shipping" label="Expected" value={fmtDate(po.expected_date)} />
            <InfoRow icon="event-available" label="Received" value={fmtDate(po.received_date)} />
            <InfoRow icon="payments" label="Payment" value={po.payment_status ? poStatusMeta(po.payment_status).label : null} />
            <InfoRow icon="person-outline" label="Created by" value={po.creator?.name} />
            <InfoRow icon="sticky-note-2" label="Note" value={po.notes} />
          </DetailCard>
        </DetailBody>
      )}
    </BottomSheet>
  );
}

// ─── Supplier ────────────────────────────────────────────────

export function SupplierSheet({
  supplierId,
  onClose,
  onChanged,
  onEdit,
  onNewOrder,
  onOpenOrder,
}: {
  supplierId: number | null;
  onClose: () => void;
  onChanged: () => void;
  onEdit: (record: any) => void;
  onNewOrder: (supplierId: number) => void;
  onOpenOrder: (orderId: number) => void;
}) {
  const [sup, setSup] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supplierId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/owner/purchases/suppliers/${supplierId}`);
      setSup(res.data?.data ?? res.data);
    } catch (err: any) {
      setSup(null);
      setError(errMsg(err, 'Could not load this supplier.'));
    } finally {
      setLoading(false);
    }
  }, [supplierId]);

  useEffect(() => {
    if (supplierId) void load();
    else setSup(null);
  }, [supplierId, load]);

  const stats = sup?.stats ?? {};
  const orders: any[] = sup?.purchase_orders ?? [];
  const blocked = !!sup?.is_blocked;
  const active = sup?.is_active !== false && sup?.is_active !== 0;

  const confirmDelete = () =>
    appAlert('Delete supplier?', `${sup.name} will be removed.`, [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/owner/purchases/suppliers/${sup.id}`);
            onChanged();
            onClose();
          } catch (err: any) {
            appAlert('Could not delete', errMsg(err, 'Please try again.'));
          }
        },
      },
    ]);

  return (
    <BottomSheet
      visible={supplierId !== null}
      onClose={onClose}
      title={sup?.name ?? 'Supplier'}
      subtitle={sup ? [sup.code, sup.city].filter(Boolean).join(' · ') : undefined}
      leading={<Avatar name={sup?.name ?? 'S'} size={42} />}
      testID="supplier-sheet"
      footer={
        sup ? (
          <>
            <SheetIconButton icon="delete-outline" tone="danger" onPress={confirmDelete} testID="supplier-delete" label="Delete supplier" />
            <SheetIconButton icon="edit" onPress={() => onEdit(sup)} testID="supplier-edit" label="Edit supplier" />
            <Button
              title="New order"
              size="md"
              onPress={() => onNewOrder(sup.id)}
              style={{ flex: 1 }}
              icon={<MaterialIcons name="add-shopping-cart" size={18} color={COLORS.white} />}
              testID="supplier-new-order"
            />
          </>
        ) : null
      }
    >
      {loading ? (
        <SheetLoading />
      ) : !sup ? (
        <SheetError message={error ?? 'Could not load this supplier.'} onRetry={load} />
      ) : (
        <DetailBody testID="supplier-detail">
          <DetailCard>
            <StatusHeader
              label={blocked ? 'Blocked' : active ? 'Active' : 'Inactive'}
              color={blocked ? COLORS.error : active ? COLORS.success : COLORS.gray[400]}
              amount={tzs(stats.outstanding_balance ?? sup.outstanding_balance)}
            />
            <StatGrid
              stats={[
                { label: 'Orders', value: String(stats.total_orders ?? orders.length) },
                { label: 'Invoices', value: String(stats.total_invoices ?? 0) },
                { label: 'Credit limit', value: n(sup.credit_limit) > 0 ? `${Math.round(n(sup.credit_limit) / 1000)}K` : '—' },
              ]}
            />
            <FeedbackStrip icon="account-balance-wallet" label="Outstanding to pay" value={tzs(stats.outstanding_balance ?? sup.outstanding_balance)} color={n(stats.outstanding_balance ?? sup.outstanding_balance) > 0 ? COLORS.warning : COLORS.success} />
          </DetailCard>

          <DetailCard title="Recent orders" right={orders.length ? `${orders.length}` : undefined}>
            {orders.length === 0 ? <Text style={kit.muted}>No purchase orders yet.</Text> : null}
            {orders.map((o, idx) => {
              const m = poStatusMeta(o.status);
              return (
                <TouchableOpacity key={String(o.id)} activeOpacity={0.8} onPress={() => onOpenOrder(o.id)} testID="supplier-order">
                  <ItemLine first={idx === 0} name={o.po_number ?? `PO #${o.id}`} sub={fmtDate(o.order_date ?? o.created_at)} amount={tzs(o.total)} note={m.label} noteColor={m.color} />
                </TouchableOpacity>
              );
            })}
          </DetailCard>

          <DetailCard title="Contact">
            <InfoRow icon="person" label="Contact" value={sup.contact_person} />
            <InfoRow icon="call" label="Phone" value={sup.phone} />
            <InfoRow icon="mail-outline" label="Email" value={sup.email} />
            <InfoRow icon="location-on" label="Address" value={[sup.address, sup.city].filter(Boolean).join(', ')} />
          </DetailCard>

          <DetailCard title="Details">
            <InfoRow icon="tag" label="Code" value={sup.code} />
            <InfoRow icon="badge" label="TIN" value={sup.tax_number} />
            <InfoRow icon="schedule" label="Terms" value={TERMS[sup.payment_terms] ?? sup.payment_terms} />
            <InfoRow icon="credit-score" label="Credit limit" value={n(sup.credit_limit) > 0 ? tzs(sup.credit_limit) : null} />
            <InfoRow icon="account-balance" label="Bank" value={[sup.bank_name, sup.bank_account_number].filter(Boolean).join(' · ')} />
            <InfoRow icon="sticky-note-2" label="Note" value={sup.notes} />
          </DetailCard>
        </DetailBody>
      )}
    </BottomSheet>
  );
}
