import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFabScroll } from '../../../../src/components/fab/fabStore';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../../../../src/api/client';
import Badge from '../../../../src/components/Badge';
import Card from '../../../../src/components/Card';
import EmptyState from '../../../../src/components/EmptyState';
import Header from '../../../../src/components/Header';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../../../src/constants/theme';
import CrudSheet, { AddFab, type ExtraAction, type FieldDef, type Option, type Values } from '../../../../src/components/crud/CrudSheet';
import { productOptions, safe } from '../../../../src/api/manageOptions';
import BottomSheet from '../../../../src/components/BottomSheet';
import Button from '../../../../src/components/Button';
import { appAlert } from '../../../../src/utils/dialog';
import {
  Banner,
  DetailBody,
  DetailCard,
  InfoRow,
  ItemLine,
  SheetIconButton,
  SheetIcon,
  StatusHeader,
  Stepper,
} from '../../../../src/components/details/DetailKit';

const WH_STATUSES: Option[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];
const num = (v: unknown) => (v == null || v === '' ? '' : String(Math.round(Number(v) * 100) / 100));
const nameOf = (v: any, fallback: string) => (v && typeof v === 'object' ? v.name ?? fallback : v ?? fallback);

interface Warehouse {
  id: number;
  name: string;
  zone_count: number;
  bin_count: number;
  location?: string;
  raw?: any;
}

interface Transfer {
  id: number;
  from_warehouse: string;
  to_warehouse: string;
  quantity: number;
  status: string;
  created_at?: string;
  product?: string;
  reference?: string;
  raw?: any;
}

function extractArray(body: any): any[] {
  if (!body) return [];
  if (Array.isArray(body)) return body;
  if (Array.isArray(body.data)) return body.data;
  if (Array.isArray(body.data?.data)) return body.data.data;
  return [];
}

function extractId(body: any): string | null {
  if (!body || typeof body !== 'object') return null;
  const data = body.data && typeof body.data === 'object' ? body.data : body;
  const id = data.id ?? data.business_id ?? data.businessId;
  return id != null ? String(id) : null;
}

function normalizeWarehouse(raw: any): Warehouse | null {
  if (!raw || typeof raw !== 'object') return null;
  return {
    id: Number(raw.id ?? 0),
    name: String(raw.name ?? 'Unnamed'),
    zone_count: Number(raw.zones_count ?? raw.zone_count ?? 0),
    bin_count: Number(raw.bins_count ?? raw.bin_count ?? 0),
    location: [raw.address, raw.city].filter(Boolean).join(', ') || raw.location || undefined,
    raw,
  };
}

function normalizeTransfer(raw: any): Transfer | null {
  if (!raw || typeof raw !== 'object') return null;
  return {
    id: Number(raw.id ?? 0),
    from_warehouse: String(nameOf(raw.from_warehouse, 'Supplier / outside')),
    to_warehouse: String(nameOf(raw.to_warehouse, 'Outside')),
    quantity: Number(raw.quantity ?? 0),
    status: String(raw.status ?? 'pending'),
    created_at: raw.transfer_date ?? raw.created_at ?? undefined,
    product: raw.product?.name,
    reference: raw.reference_number,
    raw,
  };
}

function getTransferStatus(status: string): { label: string; bg: string; text: string } {
  switch (status.toLowerCase()) {
    case 'received':
    case 'completed':
      return { label: 'Completed', bg: COLORS.green[100], text: COLORS.green[700] };
    case 'in_transit':
      return { label: 'In Transit', bg: 'rgba(91, 141, 239, 0.14)', text: COLORS.info };
    case 'cancelled':
      return { label: 'Cancelled', bg: COLORS.red[100], text: COLORS.red[700] };
    case 'pending':
    default:
      return { label: 'Pending', bg: 'rgba(245, 158, 11, 0.14)', text: '#92400E' };
  }
}

function formatDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toLocaleString('en-US', { month: 'short' })} ${d.getDate()}`;
}

export default function WarehouseScreen() {
  const fabScroll = useFabScroll();
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const [sheet, setSheet] = useState<{ kind: 'warehouse' | 'transfer'; record?: any } | null>(null);
  // A transfer opens in a detail sheet; its form is only for creating / editing.
  const [transfer, setTransfer] = useState<any | null>(null);
  const [transferBusy, setTransferBusy] = useState(false);
  const [productOpts, setProductOpts] = useState<Option[]>([]);

  useEffect(() => {
    if (sheet?.kind === 'transfer') void safe(productOptions).then(setProductOpts);
  }, [sheet]);

  const fetchData = useCallback(async () => {
    requestSeqRef.current += 1;
    const requestId = requestSeqRef.current;

    const [whRes, trRes] = await Promise.allSettled([
      api.get('/owner/warehouses'),
      api.get('/owner/warehouses/transfers/list'),
    ]);

    if (requestId !== requestSeqRef.current) return;

    if (whRes.status === 'fulfilled') {
      setWarehouses(extractArray(whRes.value.data).map(normalizeWarehouse).filter(Boolean) as Warehouse[]);
    } else {
      setError((whRes.reason as any)?.response?.data?.message || 'Failed to load warehouses.');
    }
    if (trRes.status === 'fulfilled') {
      setTransfers(extractArray(trRes.value.data).map(normalizeTransfer).filter(Boolean) as Transfer[]);
    } else {
      setError((trRes.reason as any)?.response?.data?.message || 'Failed to load stock transfers.');
    }
    if (whRes.status === 'rejected' && trRes.status === 'rejected') {
      setError((whRes.reason as any)?.response?.data?.message || 'Failed to load warehouse data.');
    }

    setInitialLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, [fetchData]);

  const renderTransfer = ({ item }: { item: Transfer }) => {
    const st = getTransferStatus(item.status);
    return (
      <TouchableOpacity activeOpacity={0.85} testID="wh-transfer" style={styles.rowWrap} onPress={() => setTransfer(item.raw)}>
        <Card style={styles.card}>
          <View style={styles.cardRow}>
            <View style={styles.cardInfo}>
              <Text style={styles.cardTitle} numberOfLines={1}>
                {item.from_warehouse} → {item.to_warehouse}
              </Text>
              <Text style={styles.cardMeta} numberOfLines={1}>
                {[item.product, `Qty: ${item.quantity}`, item.created_at ? formatDate(item.created_at) : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Badge label={st.label} color={st.bg} textColor={st.text} size="sm" />
          </View>
        </Card>
      </TouchableOpacity>
    );
  };

  const whOpts: Option[] = warehouses.map((w) => ({ value: w.id, label: w.name, hint: w.location }));

  const sheetConfig = (() => {
    if (!sheet) return null;
    const r = sheet.record;
    const after = async (p: Promise<unknown>) => {
      await p;
      setSheet(null);
      fetchData();
    };
    if (sheet.kind === 'warehouse') {
      const fields: FieldDef[] = [
        { key: 'name', label: 'Warehouse name', type: 'text', required: true, icon: 'home-work' },
        { key: 'address', label: 'Address', type: 'text', icon: 'location-on' },
        { key: 'city', label: 'City', type: 'text', icon: 'location-city' },
        { key: 'phone', label: 'Phone', type: 'phone' },
        { key: 'manager_name', label: 'Manager', type: 'text', icon: 'person' },
        { key: 'total_capacity', label: 'Capacity (units)', type: 'number', icon: 'inventory' },
        { key: 'status', label: 'Status', type: 'select', options: WH_STATUSES, only: 'edit' },
      ];
      return {
        title: r ? r.name : 'New warehouse',
        subtitle: r ? r.code : 'A place where you keep stock',
        icon: 'home-work' as const,
        fields,
        initial: r ? { ...r, total_capacity: num(r.total_capacity) } : {},
        readOnly: false,
        submit: (v: Values) => (r ? api.put(`/owner/warehouses/${r.id}`, v) : api.post('/owner/warehouses', v)),
        remove: r ? () => api.delete(`/owner/warehouses/${r.id}`) : undefined,
        extra: [] as ExtraAction[],
      };
    }
    const status = String(r?.status ?? 'pending');
    const pending = !r || status === 'pending';
    const fields: FieldDef[] = pending
      ? [
          { key: 'product_id', label: 'Product', type: 'picker', options: productOpts, required: true, icon: 'inventory-2' },
          { key: 'from_warehouse_id', label: 'From warehouse', type: 'picker', options: whOpts, icon: 'logout', placeholder: 'Outside / supplier' },
          { key: 'to_warehouse_id', label: 'To warehouse', type: 'picker', options: whOpts, icon: 'login', placeholder: 'Outside' },
          { key: 'quantity', label: 'Quantity', type: 'number', required: true, icon: 'tag' },
          { key: 'transfer_date', label: 'Transfer date', type: 'date', required: true },
          { key: 'notes', label: 'Notes', type: 'multiline' },
        ]
      : [];
    const extra: ExtraAction[] = [];
    return {
      title: r ? `${nameOf(r.from_warehouse, 'Outside')} → ${nameOf(r.to_warehouse, 'Outside')}` : 'New stock transfer',
      subtitle: r ? [r.reference_number, r.product?.name, getTransferStatus(status).label].filter(Boolean).join(' · ') : 'Move stock between warehouses',
      icon: 'swap-horiz' as const,
      fields,
      initial: r ?? {},
      readOnly: !pending,
      submit: (v: Values) => {
        const body = { ...v, quantity: v.quantity != null ? Math.round(Number(v.quantity)) : v.quantity };
        return r ? api.put(`/owner/warehouses/transfers/${r.id}`, body) : api.post('/owner/warehouses/transfers', body);
      },
      remove: undefined,
      extra,
    };
  })();

  if (initialLoading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="Warehouse" onBack={() => router.back()} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title="Warehouse" subtitle={`${warehouses.length} warehouse${warehouses.length === 1 ? '' : 's'} · ${transfers.length} transfer${transfers.length === 1 ? '' : 's'}`} onBack={() => router.back()} />
      <FlatList
        {...fabScroll}
        data={transfers}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderTransfer}
        ListHeaderComponent={
          <View style={styles.sectionWrap}>
            {error ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Warehouses</Text>
              <TouchableOpacity testID="wh-add-warehouse" onPress={() => setSheet({ kind: 'warehouse' })} style={styles.addChip}>
                <MaterialIcons name="add" size={16} color={COLORS.primaryDark} />
                <Text style={styles.addChipText}>Add</Text>
              </TouchableOpacity>
            </View>
            {warehouses.length === 0 ? (
              <Text style={styles.hint}>No warehouses yet. Add a store room or depot to track where stock sits.</Text>
            ) : (
              <>
                {warehouses.map((wh) => (
                  <TouchableOpacity key={String(wh.id)} activeOpacity={0.85} testID="wh-warehouse" onPress={() => setSheet({ kind: 'warehouse', record: wh.raw })}>
                  <Card style={styles.card}>
                    <View style={styles.cardRow}>
                      <View style={styles.whIcon}>
                        <MaterialIcons name="home-work" size={22} color={COLORS.primaryDark} />
                      </View>
                      <View style={styles.cardInfo}>
                        <Text style={styles.cardTitle} numberOfLines={1}>{wh.name}</Text>
                        <Text style={styles.cardMeta}>
                          {wh.zone_count} zone{wh.zone_count === 1 ? '' : 's'} · {wh.bin_count} bin{wh.bin_count === 1 ? '' : 's'}
                        </Text>
                        {wh.location ? <Text style={styles.cardMeta}>{wh.location}</Text> : null}
                      </View>
                    </View>
                  </Card>
                  </TouchableOpacity>
                ))}
              </>
            )}

            <Text style={[styles.sectionTitle, { marginTop: SPACING.lg }]}>Recent Transfers</Text>
          </View>
        }
        ListEmptyComponent={
          !error ? (
            <EmptyState
              icon={<MaterialIcons name="swap-horiz" size={32} color={COLORS.gray[400]} />}
              title="No transfers"
              subtitle="Tap “New transfer” to move stock between warehouses."
              style={styles.empty}
            />
          ) : null
        }
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={COLORS.primary} colors={[COLORS.primary]} />}
      />
      <AddFab testID="wh-add" label="New transfer" onPress={() => setSheet({ kind: 'transfer' })} />
      {sheetConfig ? (
        <CrudSheet
          visible
          title={sheetConfig.title}
          subtitle={sheetConfig.subtitle}
          icon={sheetConfig.icon}
          fields={sheetConfig.fields}
          initial={sheetConfig.initial}
          isEdit={!!sheet?.record}
          hideSubmit={sheetConfig.readOnly}
          deleteLabel={sheet?.kind === 'warehouse' ? 'Delete warehouse' : 'Delete transfer'}
          extraActions={sheetConfig.extra}
          onSubmit={async (v) => {
            await sheetConfig.submit(v);
            setSheet(null);
            fetchData();
          }}
          onDelete={
            sheetConfig.remove
              ? async () => {
                  await sheetConfig.remove!();
                  setSheet(null);
                  fetchData();
                }
              : undefined
          }
          onClose={() => setSheet(null)}
        />
      ) : null}
      {(() => {
        const t = transfer;
        const st = String(t?.status ?? 'pending').toLowerCase();
        const meta = getTransferStatus(st);
        const isPending = st === 'pending';
        const step = st === 'pending' ? 0 : st === 'in_transit' ? 1 : 3;
        const act = async (fn: () => Promise<unknown>, fail: string, close = true) => {
          if (transferBusy) return;
          setTransferBusy(true);
          try {
            await fn();
            fetchData();
            if (close) setTransfer(null);
          } catch (err: any) {
            appAlert(fail, err?.response?.data?.message || 'Please try again.');
          } finally {
            setTransferBusy(false);
          }
        };
        return (
          <BottomSheet
            visible={!!t}
            onClose={() => setTransfer(null)}
            title={t ? `${nameOf(t.from_warehouse, 'Outside')} → ${nameOf(t.to_warehouse, 'Outside')}` : 'Transfer'}
            subtitle={t ? [t.reference_number, formatDate(t.transfer_date ?? t.created_at)].filter(Boolean).join(' · ') : undefined}
            leading={<SheetIcon icon="swap-horiz" />}
            testID="transfer-sheet"
            footer={
              t ? (
                <>
                  {st !== 'received' && st !== 'completed' ? (
                    <SheetIconButton
                      icon="delete-outline"
                      tone="danger"
                      label="Delete transfer"
                      testID="transfer-delete"
                      onPress={() =>
                        appAlert('Delete transfer?', 'This transfer record will be removed.', [
                          { text: 'Keep', style: 'cancel' },
                          { text: 'Delete', style: 'destructive', onPress: () => act(() => api.delete(`/owner/warehouses/transfers/${t.id}`), 'Could not delete') },
                        ])
                      }
                    />
                  ) : null}
                  {isPending ? (
                    <SheetIconButton
                      icon="block"
                      tone="danger"
                      label="Cancel transfer"
                      testID="transfer-cancel"
                      onPress={() =>
                        appAlert('Cancel transfer?', 'The stock will not move.', [
                          { text: 'Keep', style: 'cancel' },
                          { text: 'Cancel transfer', style: 'destructive', onPress: () => act(() => api.post(`/owner/warehouses/transfers/${t.id}/cancel`), 'Could not cancel') },
                        ])
                      }
                    />
                  ) : null}
                  {isPending ? (
                    <SheetIconButton
                      icon="edit"
                      label="Edit transfer"
                      testID="transfer-edit"
                      onPress={() => {
                        setTransfer(null);
                        setTimeout(() => setSheet({ kind: 'transfer', record: t }), 280);
                      }}
                    />
                  ) : null}
                  {isPending ? (
                    <Button
                      title="Confirm transfer"
                      size="md"
                      loading={transferBusy}
                      style={{ flex: 1 }}
                      testID="transfer-confirm"
                      icon={<MaterialIcons name="check-circle" size={18} color={COLORS.white} />}
                      onPress={() => act(() => api.post(`/owner/warehouses/transfers/${t.id}/confirm`), 'Could not confirm')}
                    />
                  ) : (
                    <Button title="Close" variant="outline" size="md" style={{ flex: 1 }} onPress={() => setTransfer(null)} />
                  )}
                </>
              ) : null
            }
          >
            {t ? (
              <DetailBody testID="transfer-detail">
                <DetailCard>
                  <StatusHeader label={meta.label} color={meta.text} amount={`${Number(t.quantity ?? 0).toLocaleString('en-US')} units`} />
                  {st === 'cancelled' ? (
                    <Banner text="This transfer was cancelled. No stock moved." />
                  ) : (
                    <Stepper steps={['Pending', 'In transit', 'Received']} current={step} testID="transfer-stepper" />
                  )}
                </DetailCard>
                <DetailCard title="Product">
                  <ItemLine
                    first
                    name={t.product?.name ?? `Product #${t.product_id}`}
                    sub={t.product?.sku ? `SKU ${t.product.sku}` : undefined}
                    amount={`× ${Number(t.quantity ?? 0).toLocaleString('en-US')}`}
                  />
                </DetailCard>
                <DetailCard title="Route">
                  <InfoRow icon="logout" label="From" value={String(nameOf(t.from_warehouse, 'Supplier / outside'))} />
                  <InfoRow icon="login" label="To" value={String(nameOf(t.to_warehouse, 'Outside'))} />
                </DetailCard>
                <DetailCard title="Details">
                  <InfoRow icon="tag" label="Reference" value={t.reference_number} />
                  <InfoRow icon="event" label="Date" value={formatDate(t.transfer_date ?? t.created_at)} />
                  <InfoRow icon="sticky-note-2" label="Note" value={t.notes} />
                </DetailCard>
              </DetailBody>
            ) : null}
          </BottomSheet>
        );
      })()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: SPACING.md },
  loadingText: { fontSize: FONTS.size.sm, color: COLORS.textLight },
  listContent: { paddingBottom: 190, flexGrow: 1 },
  rowWrap: { paddingHorizontal: SPACING.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addChip: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.full, backgroundColor: COLORS.teal[50], marginBottom: SPACING.sm },
  addChipText: { fontSize: FONTS.size.sm, fontFamily: FONTS.semibold, color: COLORS.primaryDark },
  hint: { fontSize: FONTS.size.sm, color: COLORS.textLight, marginBottom: SPACING.sm, fontFamily: FONTS.regular },
  sectionWrap: { paddingHorizontal: SPACING.md, paddingTop: SPACING.md },
  sectionTitle: { fontSize: FONTS.size.lg, fontFamily: FONTS.bold, color: COLORS.text, marginBottom: SPACING.sm + 2 },
  card: { marginBottom: SPACING.sm + 4 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  cardInfo: { flex: 1, gap: SPACING.xs },
  cardTitle: { fontSize: FONTS.size.md, fontFamily: FONTS.bold, color: COLORS.text },
  cardMeta: { fontSize: FONTS.size.sm, color: COLORS.textLight },
  whIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.gray[100], justifyContent: 'center', alignItems: 'center' },
  errorBanner: { backgroundColor: COLORS.red[100], borderRadius: RADIUS.md, paddingVertical: SPACING.sm, paddingHorizontal: SPACING.md, marginBottom: SPACING.sm },
  errorText: { color: COLORS.red[700], fontSize: FONTS.size.sm },
  empty: { flex: 1, justifyContent: 'center' },
});
