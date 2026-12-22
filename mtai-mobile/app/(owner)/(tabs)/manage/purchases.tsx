import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFabScroll } from '../../../../src/components/fab/fabStore';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  ScrollView,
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
import PriceTag from '../../../../src/components/PriceTag';
import SearchBar from '../../../../src/components/SearchBar';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../../../src/constants/theme';
import Gradient from '../../../../src/components/transport/Gradient';
import SegmentTabs from '../../../../src/components/SegmentTabs';
import CrudSheet, { AddFab, type ExtraAction, type FieldDef, type Option, type Values } from '../../../../src/components/crud/CrudSheet';
import { productOptions, safe } from '../../../../src/api/manageOptions';
import { appAlert } from '../../../../src/utils/dialog';

const PAYMENT_TERMS: Option[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'net_7', label: 'Net 7' },
  { value: 'net_15', label: 'Net 15' },
  { value: 'net_30', label: 'Net 30' },
  { value: 'net_60', label: 'Net 60' },
];
const num = (v: unknown) => (v == null || v === '' ? '' : String(Math.round(Number(v) * 100) / 100));

const SEARCH_DEBOUNCE_MS = 300;

interface Supplier {
  id: number;
  name: string;
  raw?: any;
}

interface PurchaseOrder {
  id: number;
  order_number?: string;
  status: string;
  total: number;
  created_at: string;
  supplier?: Supplier;
  items_count?: number;
  raw?: any;
}

type StatusFilter = 'all' | 'draft' | 'ordered' | 'received' | 'cancelled';

/** Which API statuses each filter tab covers. */
const FILTER_STATUSES: Record<Exclude<StatusFilter, 'all'>, string[]> = {
  draft: ['draft'],
  ordered: ['sent', 'confirmed', 'ordered', 'pending'],
  received: ['received', 'partially_received', 'completed'],
  cancelled: ['cancelled', 'canceled'],
};

const FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'ordered', label: 'Ordered' },
  { key: 'received', label: 'Received' },
  { key: 'cancelled', label: 'Cancelled' },
];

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

interface StatusMeta {
  label: string;
  color: string;
}

function getStatusMeta(status: string): StatusMeta {
  const key = (status || '').toLowerCase();
  const color = STATUS_COLORS[key] ?? COLORS.gray[500];
  const label = key
    .split(/[_\s]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
  return { label: label || 'Unknown', color };
}

function extractId(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const obj = body as Record<string, unknown>;
  const data = obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : obj;
  const id = data.id ?? data.business_id ?? data.businessId;
  return id != null ? String(id) : null;
}

function extractArray(body: unknown): unknown[] {
  if (!body) return [];
  if (Array.isArray(body)) return body;
  const obj = body as Record<string, unknown>;
  if (Array.isArray(obj.data)) return obj.data;
  if (obj.data && typeof obj.data === 'object') {
    const inner = obj.data as Record<string, unknown>;
    if (Array.isArray(inner.data)) return inner.data;
  }
  return [];
}

function normalizeSupplier(raw: unknown): Supplier | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const id = s.id ?? s.supplier_id;
  if (id == null) return null;
  return {
    id: Number(id),
    name: String(s.name ?? s.supplier_name ?? 'Unknown supplier'),
    raw: s,
  };
}

function normalizePurchaseOrder(raw: unknown): PurchaseOrder | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const id = p.id ?? p.purchase_order_id;
  if (id == null) return null;
  const totalRaw = p.total ?? p.total_amount ?? p.amount ?? 0;
  const total = typeof totalRaw === 'number' ? totalRaw : Number(totalRaw) || 0;
  const supplier = normalizeSupplier(p.supplier) ?? undefined;
  return {
    id: Number(id),
    order_number: p.po_number != null ? String(p.po_number) : p.order_number != null ? String(p.order_number) : undefined,
    status: String(p.status ?? 'draft'),
    total,
    created_at: String(p.created_at ?? p.date ?? ''),
    supplier,
    items_count: typeof p.items_count === 'number' ? p.items_count : undefined,
    raw: p,
  };
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const month = date.toLocaleString('en-US', { month: 'short' });
  const day = date.getDate();
  const year = date.getFullYear();
  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${month} ${day}, ${year} · ${hours}:${minutes} ${ampm}`;
}

function formatTZS(amount: number): string {
  const rounded = Math.round(amount);
  const withSeparators = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `TZS ${withSeparators}`;
}

interface Accent {
  bg: string;
  text: string;
}

const ACCENTS: Record<string, Accent> = {
  suppliers: { bg: 'rgba(91, 141, 239, 0.14)', text: COLORS.info },
  pending: { bg: 'rgba(245, 158, 11, 0.14)', text: COLORS.warning },
  spent: { bg: COLORS.primaryLight, text: COLORS.primaryDark },
};

function initialsOf(name: string): string {
  const parts = name.replace(/[()]/g, ' ').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}

function SummaryCard({
  icon,
  value,
  label,
  accent,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  value: string;
  label: string;
  accent: Accent;
}) {
  return (
    <Card style={styles.summaryCard}>
      <View style={[styles.summaryIcon, { backgroundColor: accent.bg }]}>
        <MaterialIcons name={icon} size={22} color={accent.text} />
      </View>
      <Text
        style={[styles.summaryValue, { color: accent.text }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
        {value}
      </Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </Card>
  );
}

export default function OwnerPurchasesScreen() {
  const fabScroll = useFabScroll();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [filter, setFilter] = useState<StatusFilter>('all');
  const [searchText, setSearchText] = useState('');
  const [query, setQuery] = useState('');

  const requestSeqRef = useRef(0);
  const [sheet, setSheet] = useState<{ kind: 'order' | 'supplier'; record?: any } | null>(null);
  const [productOpts, setProductOpts] = useState<Option[]>([]);

  useEffect(() => {
    if (sheet?.kind === 'order') void safe(productOptions).then(setProductOpts);
  }, [sheet]);

  const openOrder = useCallback(async (po: PurchaseOrder) => {
    try {
      const res = await api.get(`/owner/purchases/orders/${po.id}`);
      setSheet({ kind: 'order', record: res.data?.data ?? res.data });
    } catch (err: any) {
      appAlert('Could not open', err?.response?.data?.message || 'Please try again.');
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchText.trim().toLowerCase()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchText]);

  const fetchData = useCallback(async () => {
    requestSeqRef.current += 1;
    const requestId = requestSeqRef.current;

    const [suppliersRes, ordersRes] = await Promise.allSettled([
      api.get('/owner/purchases/suppliers'),
      api.get('/owner/purchases/orders'),
    ]);

    if (requestId !== requestSeqRef.current) return;

    if (suppliersRes.status === 'fulfilled') {
      const rawSuppliers = extractArray(suppliersRes.value.data);
      const normalizedSuppliers: Supplier[] = [];
      rawSuppliers.forEach((raw) => {
        const s = normalizeSupplier(raw);
        if (s) normalizedSuppliers.push(s);
      });
      setSuppliers(normalizedSuppliers);
    }

    if (ordersRes.status === 'fulfilled') {
      const rawOrders = extractArray(ordersRes.value.data);
      const normalizedOrders: PurchaseOrder[] = [];
      rawOrders.forEach((raw) => {
        const po = normalizePurchaseOrder(raw);
        if (po) normalizedOrders.push(po);
      });
      setOrders(normalizedOrders);
    }

    const failed = [suppliersRes, ordersRes].filter((r) => r.status === 'rejected');
    if (failed.length > 0) {
      const reason = failed[0].reason as { response?: { data?: { message?: string } }; message?: string };
      setError(reason?.response?.data?.message || reason?.message || 'Something went wrong while loading purchases.');
    } else {
      setError(null);
    }

    setInitialLoading(false);
    setRefreshing(false);
  }, []);


  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, [fetchData]);

  const handleRetry = useCallback(() => {
    setInitialLoading(true);
    setError(null);
    fetchData();
  }, [fetchData]);

  const filtered = useMemo(() => {
    let result = orders;

    if (filter !== 'all') {
      result = result.filter((o) => FILTER_STATUSES[filter].includes(o.status.toLowerCase()));
    }

    if (query) {
      result = result.filter((o) => {
        const supplierName = o.supplier?.name ?? '';
        const orderNum = o.order_number ?? '';
        return [supplierName, orderNum, o.status]
          .some((field) => field.toLowerCase().includes(query));
      });
    }

    return result;
  }, [orders, filter, query]);

  const summary = useMemo(() => {
    const pendingCount = orders.filter((o) =>
      ['draft', ...FILTER_STATUSES.ordered].includes(o.status.toLowerCase())
    ).length;
    const totalSpent = orders
      .filter((o) => FILTER_STATUSES.received.includes(o.status.toLowerCase()))
      .reduce((sum, o) => sum + o.total, 0);
    return {
      totalSuppliers: suppliers.length,
      pendingCount,
      totalSpent,
    };
  }, [orders, suppliers]);

  const handleFilterChange = useCallback((key: StatusFilter) => {
    setFilter(key);
  }, []);

  const renderSegmentedControl = useCallback(
    () => (
      <SegmentTabs style={{ marginHorizontal: 0, marginBottom: SPACING.xs }} tabs={FILTERS} value={filter} onChange={handleFilterChange} />
    ),
    [filter, handleFilterChange]
  );

  const renderOrderCard = useCallback(
    ({ item }: { item: PurchaseOrder }) => {
      const meta = getStatusMeta(item.status);
      const supplierName = item.supplier?.name ?? 'Unknown Supplier';

      return (
        <TouchableOpacity style={styles.poCard} activeOpacity={0.85} testID="po-card" onPress={() => openOrder(item)}>
          <View style={styles.poAvatar}>
            <Text style={styles.poInitials}>{initialsOf(supplierName)}</Text>
          </View>
          <View style={styles.poInfo}>
            <Text style={styles.poName} numberOfLines={2}>{supplierName}</Text>
            <Text style={styles.poMeta} numberOfLines={1}>
              {item.order_number ? `#${item.order_number} · ` : ''}{formatDate(item.created_at)}
            </Text>
            {typeof item.items_count === 'number' ? (
              <Text style={styles.poItems}>{item.items_count} {item.items_count === 1 ? 'item' : 'items'}</Text>
            ) : null}
          </View>
          <View style={styles.poRight}>
            <Text style={styles.poAmount} numberOfLines={1}>{formatTZS(item.total)}</Text>
            <View style={[styles.poChip, { backgroundColor: `${meta.color}1A` }]}>
              <View style={[styles.poDot, { backgroundColor: meta.color }]} />
              <Text style={[styles.poChipText, { color: meta.color }]}>{meta.label}</Text>
            </View>
          </View>
        </TouchableOpacity>
      );
    },
    [openOrder]
  );

  const listEmpty = useMemo(() => {
    if (initialLoading || refreshing) return null;
    if (error) {
      return (
        <EmptyState
          title="Failed to load purchases"
          subtitle={error}
          actionTitle="Try Again"
          onAction={handleRetry}
          style={styles.empty}
        />
      );
    }
    if (orders.length === 0) {
      return (
        <EmptyState
          icon={<MaterialIcons name="shopping-cart" size={28} color={COLORS.gray[400]} />}
          title="No purchase orders"
          subtitle="Purchase orders from your suppliers will appear here."
          style={styles.empty}
        />
      );
    }
    return (
      <EmptyState
        icon={<MaterialIcons name="search-off" size={28} color={COLORS.gray[400]} />}
        title="No matches"
        subtitle={`Nothing found for "${searchText.trim()}". Try a different search or filter.`}
        actionTitle="Clear Search"
        onAction={() => setSearchText('')}
        style={styles.empty}
      />
    );
  }, [initialLoading, refreshing, error, orders.length, searchText, handleRetry]);

  const listHeader = useMemo(
    () => (
      <>
        <View style={styles.hero}>
          <Gradient colors={['#00D4AA', '#0E7C66', '#073B35']} angle="diagonal" />
          <View style={[styles.heroRing, { right: -60, top: -80 }]} />
          <Text style={styles.heroLabel}>TOTAL SPENT ON STOCK</Text>
          <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {formatTZS(summary.totalSpent)}
          </Text>
          <Text style={styles.heroSub}>Received purchase orders</Text>
          <View style={styles.heroStats}>
            {[
              { icon: 'storefront' as const, value: String(summary.totalSuppliers), label: 'Suppliers' },
              { icon: 'hourglass-empty' as const, value: String(summary.pendingCount), label: 'Pending' },
              { icon: 'receipt-long' as const, value: String(orders.length), label: 'Orders' },
            ].map((st) => (
              <View key={st.label} style={styles.heroStat}>
                <MaterialIcons name={st.icon} size={15} color="#FFFFFF" />
                <Text style={styles.heroStatValue}>{st.value}</Text>
                <Text style={styles.heroStatLabel}>{st.label}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.supHead}>
          <Text style={styles.supTitle}>Suppliers</Text>
          <TouchableOpacity testID="po-add-supplier" onPress={() => setSheet({ kind: 'supplier' })} style={styles.supAdd}>
            <MaterialIcons name="add" size={16} color={COLORS.primaryDark} />
            <Text style={styles.supAddText}>Add</Text>
          </TouchableOpacity>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.supRow}>
          {suppliers.map((sup) => (
            <TouchableOpacity
              key={sup.id}
              testID="po-supplier"
              style={styles.supPill}
              activeOpacity={0.85}
              onPress={() => setSheet({ kind: 'supplier', record: sup.raw })}
            >
              <View style={styles.supAvatar}>
                <Text style={styles.supInitials}>{initialsOf(sup.name)}</Text>
              </View>
              <View>
                <Text style={styles.supName} numberOfLines={1}>{sup.name}</Text>
                <Text style={styles.supMeta} numberOfLines={1}>{sup.raw?.phone || sup.raw?.city || sup.raw?.code || ''}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.searchWrap}>
          <SearchBar
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Search supplier or order…"
            style={styles.searchBar}
          />
        </View>

        {renderSegmentedControl()}
      </>
    ),
    [summary, searchText, renderSegmentedControl, orders.length, suppliers]
  );

  const supplierOpts: Option[] = suppliers.map((sp) => ({ value: sp.id, label: sp.name, hint: sp.raw?.phone ?? undefined }));

  const sheetConfig = (() => {
    if (!sheet) return null;
    const r = sheet.record;
    if (sheet.kind === 'supplier') {
      const fields: FieldDef[] = [
        { key: 'name', label: 'Supplier name', type: 'text', required: true, icon: 'storefront' },
        { key: 'contact_person', label: 'Contact person', type: 'text', icon: 'person' },
        { key: 'phone', label: 'Phone', type: 'phone' },
        { key: 'email', label: 'Email', type: 'email' },
        { key: 'address', label: 'Address', type: 'text', icon: 'location-on' },
        { key: 'city', label: 'City', type: 'text', icon: 'location-city' },
        { key: 'tax_number', label: 'TIN', type: 'text', icon: 'badge' },
        { key: 'payment_terms', label: 'Payment terms', type: 'select', options: PAYMENT_TERMS },
        { key: 'credit_limit', label: 'Credit limit (TZS)', type: 'number', icon: 'credit-score' },
        { key: 'notes', label: 'Notes', type: 'multiline' },
      ];
      return {
        title: r ? r.name : 'New supplier',
        subtitle: r ? r.code : 'Who you buy stock from',
        icon: 'storefront' as const,
        fields,
        initial: r ? { ...r, credit_limit: num(r.credit_limit) } : { payment_terms: 'cash', country: 'Tanzania' },
        readOnly: false,
        submit: (v: Values) => (r ? api.put(`/owner/purchases/suppliers/${r.id}`, v) : api.post('/owner/purchases/suppliers', v)),
        remove: r ? () => api.delete(`/owner/purchases/suppliers/${r.id}`) : undefined,
        extra: [] as ExtraAction[],
      };
    }
    if (!r) {
      const fields: FieldDef[] = [
        { key: 'supplier_id', label: 'Supplier', type: 'picker', options: supplierOpts, required: true, icon: 'storefront' },
        { key: 'order_date', label: 'Order date', type: 'date', required: true },
        { key: 'expected_date', label: 'Expected delivery', type: 'date' },
        {
          key: 'items',
          label: 'Items',
          type: 'lines',
          addLabel: 'Add item',
          columns: [
            { key: 'product_id', label: 'Product', type: 'picker', options: productOpts },
            { key: 'quantity', label: 'Qty', type: 'number' },
            { key: 'unit_price', label: 'Unit price', type: 'number' },
          ],
        },
        { key: 'shipping_cost', label: 'Shipping cost (TZS)', type: 'number', icon: 'local-shipping' },
        { key: 'discount_amount', label: 'Discount (TZS)', type: 'number', icon: 'percent' },
        { key: 'notes', label: 'Notes', type: 'multiline' },
      ];
      return {
        title: 'New purchase order',
        subtitle: 'Order stock from a supplier',
        icon: 'add-shopping-cart' as const,
        fields,
        initial: {},
        readOnly: false,
        submit: (v: Values) => {
          const items = (v.items ?? []).filter((i: Values) => i.product_id);
          if (!items.length) throw { response: { data: { message: 'Add at least one item.', errors: { items: ['Add at least one item.'] } } } };
          return api.post('/owner/purchases/orders', { ...v, items });
        },
        remove: undefined,
        extra: [] as ExtraAction[],
      };
    }
    const status = String(r.status ?? '').toLowerCase();
    const editable = ['draft', 'sent'].includes(status);
    const after = async (p: Promise<unknown>) => {
      await p;
      setSheet(null);
      fetchData();
    };
    const extra: ExtraAction[] = [];
    if (status === 'draft')
      extra.push({ label: 'Approve & send', icon: 'send', tone: 'primary', onPress: () => after(api.post(`/owner/purchases/orders/${r.id}/approve`)) });
    if (status === 'sent')
      extra.push({ label: 'Supplier confirmed', icon: 'verified', tone: 'primary', onPress: () => after(api.post(`/owner/purchases/orders/${r.id}/confirm`)) });
    if (['confirmed', 'partially_received'].includes(status)) {
      const pending = (r.items ?? [])
        .map((i: any) => ({ i, left: Number(i.quantity) - Number(i.received_quantity ?? 0) }))
        .filter((x: any) => x.left > 0);
      if (pending.length)
        extra.push({
          label: 'Receive all',
          icon: 'move-to-inbox',
          tone: 'primary',
          onPress: () =>
            after(
              api.post('/owner/purchases/receptions', {
                purchase_order_id: r.id,
                reception_date: new Date().toISOString().slice(0, 10),
                items: pending.map(({ i, left }: any) => ({
                  purchase_order_item_id: i.id,
                  product_id: i.product_id,
                  received_quantity: left,
                  accepted_quantity: left,
                })),
              })
            ),
        });
    }
    if (!['received', 'cancelled'].includes(status))
      extra.push({ label: 'Cancel order', icon: 'block', tone: 'danger', onPress: () => after(api.post(`/owner/purchases/orders/${r.id}/cancel`)) });
    const fields: FieldDef[] = editable
      ? [
          { key: 'supplier_id', label: 'Supplier', type: 'picker', options: supplierOpts, icon: 'storefront' },
          { key: 'expected_date', label: 'Expected delivery', type: 'date' },
          { key: 'shipping_cost', label: 'Shipping cost (TZS)', type: 'number', icon: 'local-shipping' },
          { key: 'discount_amount', label: 'Discount (TZS)', type: 'number', icon: 'percent' },
          { key: 'notes', label: 'Notes', type: 'multiline' },
        ]
      : [];
    return {
      title: r.po_number ?? 'Purchase order',
      subtitle: [r.supplier?.name, getStatusMeta(status).label].filter(Boolean).join(' · '),
      icon: 'receipt-long' as const,
      fields,
      initial: { ...r, shipping_cost: num(r.shipping_cost), discount_amount: num(r.discount_amount) },
      readOnly: !editable,
      submit: (v: Values) => api.put(`/owner/purchases/orders/${r.id}`, v),
      remove: ['draft', 'cancelled'].includes(status) ? () => api.delete(`/owner/purchases/orders/${r.id}`) : undefined,
      extra,
    };
  })();

  const poItems: any[] = sheet?.kind === 'order' && sheet.record ? sheet.record.items ?? [] : [];

  if (initialLoading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="Purchases" onBack={() => router.back()} />
        <View style={styles.initialLoading}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.initialLoadingText}>Loading purchases…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header
        title="Purchases"
        subtitle={`${orders.length} order${orders.length === 1 ? '' : 's'} · ${suppliers.length} supplier${suppliers.length === 1 ? '' : 's'}`}
        onBack={() => router.back()}
      />
      <FlatList
        {...fabScroll}
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderOrderCard}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        contentContainerStyle={
          filtered.length === 0 ? styles.listContentEmpty : styles.listContent
        }
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      />
      <AddFab testID="po-add" label="New order" onPress={() => setSheet({ kind: 'order' })} />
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
          deleteLabel={sheet?.kind === 'supplier' ? 'Delete supplier' : 'Delete order'}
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
        >
          {poItems.length ? (
            <View style={styles.tTable}>
              <View style={[styles.tRow, styles.tHead]}>
                <Text style={[styles.tCell, styles.tHeadText, { flex: 2.2 }]}>Item</Text>
                <Text style={[styles.tCell, styles.tHeadText, styles.tNum]}>Qty</Text>
                <Text style={[styles.tCell, styles.tHeadText, styles.tNum, { flex: 1.4 }]}>Total</Text>
              </View>
              {poItems.map((it, i) => (
                <View key={it.id ?? i} style={[styles.tRow, i % 2 === 1 && { backgroundColor: COLORS.gray[50] }]}>
                  <Text style={[styles.tCell, { flex: 2.2 }]} numberOfLines={2}>{it.product?.name ?? it.description ?? `#${it.product_id}`}</Text>
                  <Text style={[styles.tCell, styles.tNum]}>
                    {Number(it.received_quantity) ? `${num(it.received_quantity)}/` : ''}{num(it.quantity)}
                  </Text>
                  <Text style={[styles.tCell, styles.tNum, { flex: 1.4 }]}>{formatTZS(Number(it.total ?? it.subtotal ?? 0))}</Text>
                </View>
              ))}
              <View style={[styles.tRow, styles.tFoot]}>
                <Text style={[styles.tCell, styles.tFootText, { flex: 2.2 }]}>Total</Text>
                <Text style={[styles.tCell, styles.tFootText, styles.tNum, { flex: 2.4 }]}>{formatTZS(Number(sheet?.record?.total ?? 0))}</Text>
              </View>
            </View>
          ) : null}
        </CrudSheet>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  supHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  supTitle: { fontSize: FONTS.size.md, fontFamily: FONTS.bold, color: COLORS.text },
  supAdd: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.full, backgroundColor: COLORS.teal[50] },
  supAddText: { fontSize: FONTS.size.sm, fontFamily: FONTS.semibold, color: COLORS.primaryDark },
  supRow: { gap: SPACING.sm, paddingVertical: SPACING.sm, marginBottom: SPACING.xs },
  supPill: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: COLORS.white, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 12, maxWidth: 230 },
  supAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  supInitials: { fontSize: 12, fontFamily: FONTS.bold, color: COLORS.primaryDark },
  supName: { fontSize: FONTS.size.sm, fontFamily: FONTS.semibold, color: COLORS.text, maxWidth: 170 },
  supMeta: { fontSize: FONTS.size.xs, fontFamily: FONTS.regular, color: COLORS.textLight, maxWidth: 170 },
  tTable: { borderRadius: RADIUS.lg, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.gray[200] },
  tRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.sm, paddingVertical: 10 },
  tHead: { backgroundColor: '#073B35' },
  tHeadText: { color: COLORS.white, fontFamily: FONTS.semibold },
  tCell: { flex: 1, fontSize: FONTS.size.xs, color: COLORS.text, fontFamily: FONTS.regular },
  tNum: { textAlign: 'right' },
  tFoot: { borderTopWidth: 1, borderTopColor: COLORS.gray[200], backgroundColor: COLORS.teal[50] },
  tFootText: { fontFamily: FONTS.bold, color: COLORS.primaryDark },
  hero: { borderRadius: 24, overflow: 'hidden', padding: SPACING.lg, marginBottom: SPACING.md },
  heroRing: { position: 'absolute', width: 200, height: 200, borderRadius: 999, borderWidth: 24, borderColor: 'rgba(255,255,255,0.07)' },
  heroLabel: { fontFamily: FONTS.bold, fontSize: 10.5, letterSpacing: 1.4, color: 'rgba(255,255,255,0.85)' },
  heroValue: { fontFamily: FONTS.bold, fontSize: 30, color: '#FFFFFF', marginTop: 4 },
  heroSub: { fontFamily: FONTS.regular, fontSize: 12, color: 'rgba(255,255,255,0.8)' },
  heroStats: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md },
  heroStat: { flex: 1, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 10, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  heroStatValue: { fontFamily: FONTS.bold, fontSize: 18, color: '#FFFFFF', marginTop: 4 },
  heroStatLabel: { fontFamily: FONTS.regular, fontSize: 11, color: 'rgba(255,255,255,0.85)' },
  poCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.gray[100],
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 1,
  },
  poAvatar: { width: 46, height: 46, borderRadius: 14, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  poInitials: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.primaryDark },
  poInfo: { flex: 1, minWidth: 0 },
  poName: { fontFamily: FONTS.semibold, fontSize: 15, color: COLORS.text },
  poMeta: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.gray[500], marginTop: 2 },
  poItems: { fontFamily: FONTS.medium, fontSize: 11, color: COLORS.gray[400], marginTop: 1 },
  poRight: { alignItems: 'flex-end', gap: 6, maxWidth: '42%' },
  poAmount: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.text },
  poChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  poDot: { width: 6, height: 6, borderRadius: 3 },
  poChipText: { fontFamily: FONTS.semibold, fontSize: 10.5 },
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  initialLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACING.md,
  },
  initialLoadingText: {
    fontSize: FONTS.size.sm,
    color: COLORS.textLight,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
  },
  summaryCard: {
    flexBasis: '30%',
    flexGrow: 1,
  },
  summaryIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  summaryValue: {
    fontSize: FONTS.size.xl - 2,
    fontFamily: FONTS.bold,
    marginTop: SPACING.sm,
  },
  summaryLabel: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.semibold,
    color: COLORS.textLight,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: SPACING.xs,
  },
  searchWrap: {
    marginBottom: SPACING.sm + 2,
  },
  searchBar: {
    flex: 1,
  },
  segmentWrap: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: COLORS.gray[100],
    borderRadius: RADIUS.full,
    padding: 4,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.full,
    alignItems: 'center',
  },
  segmentButtonActive: {
    backgroundColor: COLORS.white,
    ...SHADOWS.sm,
  },
  segmentText: {
    fontSize: FONTS.size.xs + 1,
    fontFamily: FONTS.semibold,
    color: COLORS.textLight,
  },
  segmentTextActive: {
    color: COLORS.primaryDark,
  },
  listContent: {
    padding: SPACING.md,
    gap: SPACING.sm + 2,
    paddingBottom: 190,
  },
  listContentEmpty: {
    flexGrow: 1,
  },
  orderCard: {
    gap: SPACING.sm + 2,
  },
  orderTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
  },
  supplierAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  supplierInitial: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.bold,
    color: COLORS.primaryDark,
  },
  orderInfo: {
    flex: 1,
  },
  supplierName: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  orderNumber: {
    fontSize: FONTS.size.sm,
    color: COLORS.textLight,
    marginTop: 2,
  },
  orderMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.gray[200],
    paddingTop: SPACING.sm + 2,
    gap: SPACING.sm,
  },
  metaDate: {
    fontSize: FONTS.size.xs,
    color: COLORS.gray[400],
    fontFamily: FONTS.medium,
  },
  metaItems: {
    fontSize: FONTS.size.xs,
    color: COLORS.gray[400],
    fontFamily: FONTS.medium,
  },
  orderTotal: {
    marginLeft: 'auto',
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
  },
});
