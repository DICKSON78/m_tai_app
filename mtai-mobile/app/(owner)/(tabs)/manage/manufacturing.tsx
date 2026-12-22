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
import CrudSheet, { AddFab, type FieldDef, type Option, type Values } from '../../../../src/components/crud/CrudSheet';
import { productOptions, safe } from '../../../../src/api/manageOptions';
import { appAlert } from '../../../../src/utils/dialog';

const BOM_STATUSES: Option[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
];
const WO_STATUSES: Option[] = [
  { value: 'planned', label: 'Planned' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];
const money = (v: unknown) => (v == null || v === '' ? '' : String(Math.round(Number(v) * 100) / 100));

interface BOMItem {
  id: number;
  product_name: string;
  quantity_per_build: number;
  estimated_cost: number;
  status: string;
  code?: string;
  raw?: any;
}

interface WorkOrder {
  id: number;
  product_name: string;
  quantity: number;
  status: string;
  created_at?: string;
  number?: string;
  completed?: number;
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

function normalizeBOM(raw: any): BOMItem | null {
  if (!raw || typeof raw !== 'object') return null;
  return {
    id: Number(raw.id ?? 0),
    product_name: String(raw.name ?? raw.product_name ?? 'Unnamed'),
    quantity_per_build: Number(raw.quantity_per_build ?? raw.quantity ?? 0),
    estimated_cost: Number(raw.estimated_cost ?? raw.cost ?? 0),
    status: String(raw.status ?? 'draft'),
    code: raw.code ?? undefined,
    raw,
  };
}

function normalizeWorkOrder(raw: any): WorkOrder | null {
  if (!raw || typeof raw !== 'object') return null;
  return {
    id: Number(raw.id ?? 0),
    product_name: String(raw.product_name ?? raw.name ?? 'Unnamed'),
    quantity: Number(raw.quantity_planned ?? raw.quantity ?? 0),
    status: String(raw.status ?? 'pending'),
    created_at: raw.created_at ?? undefined,
    number: raw.order_number ?? raw.wo_number ?? undefined,
    completed: Number(raw.quantity_completed ?? 0),
    raw,
  };
}

function getWOStatus(status: string): { label: string; bg: string; text: string } {
  switch (status.toLowerCase()) {
    case 'in_progress':
      return { label: 'In Progress', bg: 'rgba(91, 141, 239, 0.14)', text: COLORS.info };
    case 'completed':
      return { label: 'Completed', bg: COLORS.green[100], text: COLORS.green[700] };
    case 'cancelled':
      return { label: 'Cancelled', bg: COLORS.red[100], text: COLORS.red[700] };
    case 'planned':
      return { label: 'Planned', bg: COLORS.teal[50], text: COLORS.primaryDark };
    case 'on_hold':
      return { label: 'On Hold', bg: COLORS.gray[100], text: COLORS.gray[700] };
    case 'draft':
      return { label: 'Draft', bg: COLORS.gray[100], text: COLORS.gray[700] };
    case 'pending':
    default:
      return { label: 'Pending', bg: 'rgba(245, 158, 11, 0.14)', text: '#92400E' };
  }
}

function formatTZS(amount: number): string {
  return `TZS ${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export default function ManufacturingScreen() {
  const fabScroll = useFabScroll();
  const [boms, setBoms] = useState<BOMItem[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const [sheet, setSheet] = useState<{ kind: 'bom' | 'wo'; record?: any } | null>(null);
  const [productOpts, setProductOpts] = useState<Option[]>([]);

  useEffect(() => {
    if (sheet) void safe(productOptions).then(setProductOpts);
  }, [sheet]);

  const openBom = useCallback(async (bom: BOMItem) => {
    try {
      const res = await api.get(`/owner/manufacturing/boms/${bom.id}`);
      setSheet({ kind: 'bom', record: res.data?.data ?? res.data });
    } catch (err: any) {
      appAlert('Could not open', err?.response?.data?.message || 'Please try again.');
    }
  }, []);

  const fetchData = useCallback(async () => {
    requestSeqRef.current += 1;
    const requestId = requestSeqRef.current;

    const [bomsRes, woRes] = await Promise.allSettled([
      api.get('/owner/manufacturing/boms'),
      api.get('/owner/manufacturing/work-orders'),
    ]);

    if (requestId !== requestSeqRef.current) return;

    if (bomsRes.status === 'fulfilled') {
      setBoms(extractArray(bomsRes.value.data).map(normalizeBOM).filter(Boolean) as BOMItem[]);
    } else {
      setError(
        (bomsRes.reason as any)?.response?.data?.message || 'Failed to load the bill of materials.'
      );
    }
    if (woRes.status === 'fulfilled') {
      setWorkOrders(
        extractArray(woRes.value.data).map(normalizeWorkOrder).filter(Boolean) as WorkOrder[]
      );
    } else {
      setError(
        (woRes.reason as any)?.response?.data?.message || 'Failed to load work orders.'
      );
    }
    if (bomsRes.status === 'rejected' && woRes.status === 'rejected') {
      setError((bomsRes.reason as any)?.response?.data?.message || 'Failed to load manufacturing data.');
    }

    setInitialLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, [fetchData]);

  const renderBOM = ({ item }: { item: BOMItem }) => (
    <TouchableOpacity activeOpacity={0.85} testID="mfg-bom" onPress={() => openBom(item)}>
      <Card style={styles.card}>
        <View style={styles.cardRow}>
          <View style={styles.cardInfo}>
            <Text style={styles.cardTitle} numberOfLines={1}>{item.product_name}</Text>
            <Text style={styles.cardMeta}>
              {[item.code, `Qty per build: ${item.quantity_per_build}`, item.raw?.product?.name].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Badge label={formatTZS(item.estimated_cost)} color={COLORS.primaryLight} textColor={COLORS.primaryDark} size="sm" />
        </View>
      </Card>
    </TouchableOpacity>
  );

  const renderWorkOrder = ({ item }: { item: WorkOrder }) => {
    const st = getWOStatus(item.status);
    return (
      <TouchableOpacity activeOpacity={0.85} testID="mfg-wo" onPress={() => setSheet({ kind: 'wo', record: item.raw })} style={styles.woWrap}>
        <Card style={styles.card}>
          <View style={styles.cardRow}>
            <View style={styles.cardInfo}>
              <Text style={styles.cardTitle} numberOfLines={1}>{item.product_name}</Text>
              <Text style={styles.cardMeta}>
                {[item.number, `Qty: ${item.completed ? `${item.completed}/` : ''}${item.quantity}`].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Badge label={st.label} color={st.bg} textColor={st.text} size="sm" />
          </View>
        </Card>
      </TouchableOpacity>
    );
  };

  const bomOpts: Option[] = boms.map((b) => ({ value: b.id, label: b.product_name, hint: b.code }));

  const sheetConfig = (() => {
    if (!sheet) return null;
    const r = sheet.record;
    if (sheet.kind === 'bom') {
      const fields: FieldDef[] = [
        { key: 'name', label: 'BOM name', type: 'text', required: true, icon: 'list-alt' },
        { key: 'product_id', label: 'Finished product', type: 'picker', options: productOpts, required: true, icon: 'inventory-2', only: 'create' },
        { key: 'quantity_per_build', label: 'Quantity per build', type: 'number', icon: 'tag', only: 'create' },
        { key: 'estimated_cost', label: 'Estimated cost (TZS)', type: 'number', icon: 'payments' },
        { key: 'status', label: 'Status', type: 'select', options: BOM_STATUSES, only: 'edit' },
        {
          key: 'items',
          label: 'Materials',
          type: 'lines',
          addLabel: 'Add material',
          columns: [
            { key: 'product_id', label: 'Material', type: 'picker', options: productOpts },
            { key: 'quantity', label: 'Qty', type: 'number' },
            { key: 'unit_cost', label: 'Unit cost', type: 'number' },
          ],
        },
        { key: 'description', label: 'Description', type: 'multiline' },
      ];
      return {
        title: r ? r.name : 'New bill of materials',
        subtitle: r ? [r.code, r.product?.name].filter(Boolean).join(' · ') : 'Recipe for a finished product',
        icon: 'list-alt' as const,
        fields,
        initial: r
          ? {
              ...r,
              estimated_cost: money(r.estimated_cost),
              items: (r.items ?? []).map((i: any) => ({ product_id: i.product_id, quantity: money(i.quantity), unit_cost: money(i.unit_cost) })),
            }
          : { quantity_per_build: '1' },
        submit: (v: Values) => {
          const items = (v.items ?? []).filter((i: Values) => i.product_id);
          const body = { ...v, items };
          return r ? api.put(`/owner/manufacturing/boms/${r.id}`, body) : api.post('/owner/manufacturing/boms', body);
        },
        remove: r ? () => api.delete(`/owner/manufacturing/boms/${r.id}`) : undefined,
      };
    }
    const fields: FieldDef[] = [
      { key: 'product_name', label: 'Product to make', type: 'text', required: true, icon: 'precision-manufacturing', only: 'create' },
      { key: 'bill_of_material_id', label: 'Bill of materials', type: 'picker', options: bomOpts, icon: 'list-alt', only: 'create' },
      { key: 'quantity_planned', label: 'Quantity planned', type: 'number', required: true, icon: 'tag', only: 'create' },
      { key: 'estimated_cost', label: 'Estimated cost (TZS)', type: 'number', icon: 'payments', only: 'create' },
      { key: 'planned_start', label: 'Planned start', type: 'date', only: 'create' },
      { key: 'planned_end', label: 'Planned end', type: 'date', only: 'create' },
      { key: 'status', label: 'Status', type: 'select', options: WO_STATUSES, only: 'edit' },
      { key: 'quantity_completed', label: 'Quantity completed', type: 'number', icon: 'done-all', only: 'edit' },
      { key: 'quantity_scrapped', label: 'Quantity scrapped', type: 'number', icon: 'delete-sweep', only: 'edit' },
      { key: 'actual_cost', label: 'Actual cost (TZS)', type: 'number', icon: 'payments', only: 'edit' },
      { key: 'notes', label: 'Notes', type: 'multiline' },
    ];
    return {
      title: r ? r.product_name : 'New work order',
      subtitle: r
        ? [r.order_number, `Planned ${Number(r.quantity_planned ?? 0)}`].filter(Boolean).join(' · ')
        : 'Schedule a production run',
      icon: 'precision-manufacturing' as const,
      fields,
      initial: r
        ? { ...r, actual_cost: money(r.actual_cost) }
        : { planned_start: new Date().toISOString().slice(0, 10) },
      submit: (v: Values) =>
        r ? api.put(`/owner/manufacturing/work-orders/${r.id}`, v) : api.post('/owner/manufacturing/work-orders', v),
      remove: r ? () => api.delete(`/owner/manufacturing/work-orders/${r.id}`) : undefined,
    };
  })();

  if (initialLoading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="Manufacturing" onBack={() => router.back()} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title="Manufacturing" subtitle={`${boms.length} BOM${boms.length === 1 ? '' : 's'} · ${workOrders.length} work order${workOrders.length === 1 ? '' : 's'}`} onBack={() => router.back()} />
      <FlatList
        {...fabScroll}
        data={workOrders}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderWorkOrder}
        ListHeaderComponent={
          <View style={styles.sectionWrap}>
            {error ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Bill of Materials</Text>
              <TouchableOpacity testID="mfg-add-bom" onPress={() => setSheet({ kind: 'bom' })} style={styles.addChip}>
                <MaterialIcons name="add" size={16} color={COLORS.primaryDark} />
                <Text style={styles.addChipText}>Add</Text>
              </TouchableOpacity>
            </View>
            {boms.length === 0 ? (
              <Text style={styles.hint}>No BOMs yet. A BOM lists the materials that make one finished product.</Text>
            ) : (
              boms.map((bom) => <React.Fragment key={String(bom.id)}>{renderBOM({ item: bom })}</React.Fragment>)
            )}
            <View style={[styles.sectionHead, { marginTop: SPACING.lg }]}>
              <Text style={styles.sectionTitle}>Work Orders</Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          !error ? (
            <EmptyState
              icon={<MaterialIcons name="factory" size={32} color={COLORS.gray[400]} />}
              title="No work orders"
              subtitle="Tap “New work order” to plan a production run."
              style={styles.empty}
            />
          ) : null
        }
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={COLORS.primary} colors={[COLORS.primary]} />}
      />
      <AddFab testID="mfg-add" label="New work order" onPress={() => setSheet({ kind: 'wo' })} />
      {sheetConfig ? (
        <CrudSheet
          visible
          title={sheetConfig.title}
          subtitle={sheetConfig.subtitle}
          icon={sheetConfig.icon}
          fields={sheetConfig.fields}
          initial={sheetConfig.initial}
          isEdit={!!sheet?.record}
          deleteLabel={sheet?.kind === 'bom' ? 'Delete BOM' : 'Delete work order'}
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: SPACING.md },
  loadingText: { fontSize: FONTS.size.sm, color: COLORS.textLight },
  listContent: { paddingBottom: 190, flexGrow: 1 },
  woWrap: { paddingHorizontal: SPACING.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.xs },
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
  errorBanner: { backgroundColor: COLORS.red[100], borderRadius: RADIUS.md, paddingVertical: SPACING.sm, paddingHorizontal: SPACING.md, marginBottom: SPACING.sm },
  errorText: { color: COLORS.red[700], fontSize: FONTS.size.sm },
  empty: { flex: 1, justifyContent: 'center' },
});
