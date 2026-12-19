import Gradient from '../../../src/components/transport/Gradient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../../../src/api/client';
import { Order } from '../../../src/api/types';
import AlertModal from '../../../src/components/AlertModal';
import EmptyState from '../../../src/components/EmptyState';
import LoadingScreen from '../../../src/components/LoadingScreen';
import { COLORS, FONTS, RADIUS, SPACING } from '../../../src/constants/theme';
import { useAuthStore } from '../../../src/store/authStore';
import { AUTH_IMAGES } from '../../../src/constants/authImages';
import Svg, { Circle } from 'react-native-svg';

const MAX_RECENT_ORDERS = 8;

const STATUS_COLORS: Record<string, string> = {
  pending: COLORS.warning,
  confirmed: COLORS.info,
  accepted: COLORS.info,
  processing: COLORS.info,
  preparing: COLORS.warning,
  packed: COLORS.info,
  ready: COLORS.info,
  shipped: COLORS.primaryDark,
  out_for_delivery: COLORS.primaryDark,
  en_route: COLORS.primaryDark,
  delivering: COLORS.primaryDark,
  delivered: COLORS.success,
  completed: COLORS.success,
  received: COLORS.success,
  cancelled: COLORS.error,
  canceled: COLORS.error,
  rejected: COLORS.error,
  failed: COLORS.error,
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

const ORDER_FILTERS: { key: string; label: string; statuses: string[] | null }[] = [
  { key: 'all', label: 'All', statuses: null },
  { key: 'pending', label: 'Pending', statuses: ['pending'] },
  {
    key: 'active',
    label: 'Active',
    statuses: ['confirmed', 'accepted', 'processing', 'preparing', 'packed', 'ready', 'shipped', 'out_for_delivery', 'en_route', 'delivering'],
  },
  { key: 'done', label: 'Done', statuses: ['completed', 'delivered', 'received'] },
];

const AVATAR_TINTS = ['#00D4AA', '#3B82F6', '#F59E0B', '#8B5CF6', '#EC4899', '#0EA5E9'];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}

function tintFor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_TINTS[h % AVATAR_TINTS.length];
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object') {
    const response = (error as { response?: { data?: unknown } }).response;
    const data = response?.data;
    if (typeof data === 'string' && data.length > 0) return data;
    const message = (data as { message?: string } | undefined)?.message;
    if (message) return message;
  }
  return fallback;
}

function normalizeObject(payload: unknown): Record<string, unknown> {
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const data = (payload as { data?: unknown }).data;
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      return data as Record<string, unknown>;
    }
    return payload as Record<string, unknown>;
  }
  return {};
}

function pickNumber(source: Record<string, unknown>, keys: string[]): number {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value))) {
      return Number(value);
    }
  }
  return 0;
}

function pickArray<T>(source: Record<string, unknown>, keys: string[]): T[] {
  for (const key of keys) {
    const value = source[key];
    if (Array.isArray(value)) return value as T[];
  }
  return [];
}

function normalizePaginated<T>(payload: unknown): { items: T[] } {
  const body = payload as Record<string, unknown> | null;
  const paginated =
    body && typeof body === 'object' && Array.isArray((body.data as { data?: unknown })?.data)
      ? body.data
      : body;
  const items = (paginated as { data?: unknown })?.data;
  return { items: Array.isArray(items) ? (items as T[]) : [] };
}

function formatTZS(amount: number): string {
  const rounded = Math.round(amount);
  const withSeparators = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `TZS ${withSeparators}`;
}

function formatCount(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function formatMoneyCompact(amount: number): string {
  const abs = Math.abs(amount);
  const trimZeros = (value: number) => value.toFixed(1).replace(/\.0$/, '');
  if (abs >= 1_000_000) return `TZS ${trimZeros(amount / 1_000_000)}M`;
  if (abs >= 10_000) return `TZS ${trimZeros(amount / 1_000)}K`;
  return `TZS ${formatCount(amount)}`;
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

async function fetchFallbackOrders(): Promise<Order[]> {
  try {
    const res = await api.get('/orders', { params: { page: 1 } });
    const result = normalizePaginated<Order>(res.data);
    return result.items.slice(0, MAX_RECENT_ORDERS);
  } catch {
    return [];
  }
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

const THEME_GRADIENT = ['#00D4AA', '#0E7C66', '#073B35'];

const STATUS_ICONS: Record<string, keyof typeof MaterialIcons.glyphMap> = {
  pending: 'schedule',
  completed: 'check-circle',
  delivered: 'check-circle',
  received: 'check-circle',
  cancelled: 'cancel',
  canceled: 'cancel',
  rejected: 'cancel',
  failed: 'cancel',
  shipped: 'local-shipping',
  out_for_delivery: 'local-shipping',
  en_route: 'local-shipping',
  delivering: 'local-shipping',
};

function customerNameOf(order: Order): string {
  const c = order.customer as { name?: string; full_name?: string } | undefined | null;
  return c?.full_name || c?.name || 'Walk-in Customer';
}

function dayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Earlier';
  const today = new Date();
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(today) - start(d)) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'long' }).toUpperCase();
}

function timeOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

interface MonthPoint {
  label: string;
  revenue: number;
  orders: number;
}

/** The API only returns months that had sales; fill the last six so the chart has no gaps. */
function lastSixMonths(
  revenue: { month?: string; revenue?: number | string }[],
  orders: { month?: string; orders?: number | string }[]
): MonthPoint[] {
  const now = new Date();
  const out: MonthPoint[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = d.toLocaleString('en-US', { month: 'short' });
    out.push({
      label,
      revenue: Number(revenue.find((r) => r.month === label)?.revenue) || 0,
      orders: Number(orders.find((r) => r.month === label)?.orders) || 0,
    });
  }
  return out;
}

const BAR_COLORS = ['#3B82F6', '#8B5CF6', '#F59E0B', '#EC4899', '#0EA5E9', '#00D4AA'];

function RevenueBars({ data, hidden }: { data: MonthPoint[]; hidden: boolean }) {
  const max = Math.max(1, ...data.map((d) => d.revenue));
  return (
    <View style={styles.barsWrap}>
      {data.map((d, i) => {
        const h = Math.max(4, (d.revenue / max) * 110);
        const current = i === data.length - 1;
        return (
          <View key={d.label} style={styles.barCol}>
            <Text style={styles.barValue} numberOfLines={1}>
              {hidden ? '•••' : d.revenue > 0 ? formatMoneyCompact(d.revenue).replace('TZS ', '') : '–'}
            </Text>
            <View style={styles.barTrack}>
              <View style={[styles.bar, { height: h, backgroundColor: BAR_COLORS[i % BAR_COLORS.length], opacity: current ? 1 : 0.85 }]} />
            </View>
            <Text style={[styles.barLabel, current && styles.barLabelCurrent]}>{d.label}</Text>
            <Text style={styles.barOrders}>{d.orders} ord</Text>
          </View>
        );
      })}
    </View>
  );
}

function MiniDonut({ parts, center, caption }: { parts: { value: number; color: string }[]; center: string; caption: string }) {
  const size = 92;
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = parts.reduce((sum, p) => sum + Math.max(0, p.value), 0);
  let offset = 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={COLORS.gray[100]} strokeWidth={stroke} fill="none" />
        {total > 0
          ? parts.map((p, i) => {
              const len = (Math.max(0, p.value) / total) * c;
              const el = (
                <Circle
                  key={i}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  stroke={p.color}
                  strokeWidth={stroke}
                  fill="none"
                  strokeDasharray={`${Math.max(0, len - (parts.length > 1 ? 2 : 0))} ${c}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += len;
              return el;
            })
          : null}
      </Svg>
      <Text style={styles.donutCenter}>{center}</Text>
      <Text style={styles.donutCaption}>{caption}</Text>
    </View>
  );
}

function Legend({ items }: { items: { color: string; label: string; value: string }[] }) {
  return (
    <View style={{ gap: 6, marginTop: SPACING.sm }}>
      {items.map((it) => (
        <View key={it.label} style={styles.legendRow}>
          <View style={[styles.legendDot, { backgroundColor: it.color }]} />
          <Text style={styles.legendLabel} numberOfLines={1}>{it.label}</Text>
          <Text style={styles.legendValue}>{it.value}</Text>
        </View>
      ))}
    </View>
  );
}

function QuickAction({ icon, label, onPress, testID }: { icon: keyof typeof MaterialIcons.glyphMap; label: string; onPress: () => void; testID?: string }) {
  return (
    <TouchableOpacity testID={testID} style={styles.quickAction} onPress={onPress} activeOpacity={0.8}>
      <MaterialIcons name={icon} size={16} color="#FFFFFF" />
      <Text style={styles.quickActionText}>{label}</Text>
    </TouchableOpacity>
  );
}

function StatCell({ icon, label, value, tone = COLORS.primaryDark, onPress }: { icon: keyof typeof MaterialIcons.glyphMap; label: string; value: string; tone?: string; onPress?: () => void }) {
  return (
    <TouchableOpacity style={styles.statCell} onPress={onPress} activeOpacity={onPress ? 0.8 : 1} disabled={!onPress}>
      <View style={[styles.statIcon, { backgroundColor: `${tone}14` }]}>
        <MaterialIcons name={icon} size={16} color={tone} />
      </View>
      <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function OwnerDashboardScreen() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const [businessName, setBusinessName] = useState('');
  const [todaySales, setTodaySales] = useState(0);
  const [revenue, setRevenue] = useState(0);
  const [ordersCount, setOrdersCount] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [productsCount, setProductsCount] = useState(0);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [orderFilter, setOrderFilter] = useState('all');
  const [hideAmounts, setHideAmounts] = useState(false);
  const [monthly, setMonthly] = useState<MonthPoint[]>([]);

  const requestSeqRef = useRef(0);

  const loadDashboard = useCallback(async () => {
    requestSeqRef.current += 1;
    const requestId = requestSeqRef.current;
    setLoadError(null);
    try {
      const res = await api.get('/owner/dashboard');
      if (requestId !== requestSeqRef.current) return;
      const data = normalizeObject(res.data);
      setTodaySales(pickNumber(data, ['todaySales', 'today_sales', 'todays_sales', 'sales_today']));
      // The API sends completed-order revenue per month for the last 6 months.
      const monthly = pickArray<{ revenue?: number | string }>(data, ['monthly_revenue', 'monthlyRevenue']);
      const monthlyTotal = monthly.reduce((sum, row) => sum + (Number(row.revenue) || 0), 0);
      setRevenue(pickNumber(data, ['total_revenue', 'totalRevenue', 'revenue']) || monthlyTotal);
      setMonthly(
        lastSixMonths(
          monthly as { month?: string; revenue?: number | string }[],
          pickArray<{ month?: string; orders?: number | string }>(data, ['monthly_orders', 'monthlyOrders'])
        )
      );
      setOrdersCount(pickNumber(data, ['totalOrders', 'orders_count', 'total_orders', 'ordersCount']));
      setPendingCount(pickNumber(data, ['pendingOrders', 'pending_orders']));
      setLowStockCount(pickNumber(data, ['lowStockProducts', 'low_stock_count', 'lowStockCount', 'low_stock']));
      setProductsCount(pickNumber(data, ['totalProducts', 'products_count']));
      const business = data.business as { name?: unknown; business_name?: unknown } | null | undefined;
      const fromObject =
        (business && typeof business.business_name === 'string' && business.business_name) ||
        (business && typeof business.name === 'string' && business.name) ||
        '';
      setBusinessName((data.business_name as string) || (data.businessName as string) || fromObject);
      const recent = pickArray<Order>(data, ['recent_orders', 'recentOrders', 'latest_orders']);
      if (recent.length > 0) {
        setRecentOrders(recent.slice(0, MAX_RECENT_ORDERS));
      } else {
        setRecentOrders(await fetchFallbackOrders());
      }
    } catch (err) {
      if (requestId !== requestSeqRef.current) return;
      setLoadError(extractErrorMessage(err, 'Could not load your dashboard.'));
    } finally {
      if (requestId === requestSeqRef.current) {
        setInitialLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadDashboard();
  }, [loadDashboard]);

  const performLogout = async () => {
    setConfirmLogout(false);
    try {
      await logout();
      router.replace('/(auth)/login');
    } catch {
      // stay on the dashboard
    }
  };

  const userName = user?.name?.trim() || 'Owner';
  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  })();

  const filteredOrders = useMemo(() => {
    const statuses = ORDER_FILTERS.find((f) => f.key === orderFilter)?.statuses;
    if (!statuses) return recentOrders;
    return recentOrders.filter((order) => statuses.includes((order.status || '').toLowerCase()));
  }, [recentOrders, orderFilter]);

  const groupedOrders = useMemo(() => {
    const groups: { title: string; items: Order[] }[] = [];
    // Home shows only the three most recent; "View all" opens the full list.
    for (const order of filteredOrders.slice(0, 3)) {
      const title = dayKey(order.created_at);
      const last = groups[groups.length - 1];
      if (last && last.title === title) last.items.push(order);
      else groups.push({ title, items: [order] });
    }
    return groups;
  }, [filteredOrders]);

  const money = (v: number) => (hideAmounts ? 'TZS •••••' : formatTZS(v));

  if (initialLoading) {
    return <LoadingScreen />;
  }

  return (
    <View style={styles.screen}>
      <View style={styles.heroBg}>
        <Image source={AUTH_IMAGES.stock} style={StyleSheet.absoluteFillObject} resizeMode="cover" blurRadius={5} />
        {/* Light theme-green tint, then a dark fade at the bottom like onboarding */}
        <View style={[StyleSheet.absoluteFillObject, { opacity: 0.38 }]}>
          <Gradient colors={THEME_GRADIENT} angle="diagonal" />
        </View>
        <Gradient
          colors={['rgba(4,30,27,0.35)', 'rgba(4,30,27,0.15)', 'rgba(4,30,27,0.55)', 'rgba(4,30,27,0.95)']}
          stops={[0, 0.3, 0.65, 1]}
        />
        <View style={[styles.ring, styles.ringBig]} />
        <View style={[styles.ring, styles.ringSmall]} />
      </View>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#FFFFFF" colors={[COLORS.primary]} />
          }
        >
          {/* Hero: who + today's money, like a wallet balance */}
          <View style={styles.hero}>
            <View style={styles.topBar}>
              <TouchableOpacity style={styles.who} onPress={() => router.push('/(owner)/(tabs)/profile')} activeOpacity={0.8}>
                <View style={styles.avatar}>
                  <MaterialIcons name="person" size={22} color={COLORS.primaryDark} />
                </View>
                <View style={{ flexShrink: 1 }}>
                  <Text style={styles.greeting} numberOfLines={1}>{greeting}</Text>
                  <View style={styles.nameRow}>
                    <Text style={styles.userName} numberOfLines={1}>{userName}</Text>
                    <MaterialIcons name="chevron-right" size={18} color="rgba(255,255,255,0.8)" />
                  </View>
                </View>
              </TouchableOpacity>
              <View style={styles.topActions}>
                <TouchableOpacity style={styles.glassBtn} onPress={() => router.push('/(owner)/notifications')}>
                  <MaterialIcons name="notifications-none" size={20} color="#FFFFFF" />
                </TouchableOpacity>
                <TouchableOpacity style={styles.glassBtn} onPress={() => setConfirmLogout(true)}>
                  <MaterialIcons name="more-horiz" size={20} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.balanceBlock}>
              <View style={styles.shopChip}>
                <MaterialIcons name="storefront" size={13} color="#FFFFFF" />
                <Text style={styles.shopChipText} numberOfLines={1}>{businessName || 'My shop'}</Text>
              </View>
              <TouchableOpacity style={styles.balanceLabelRow} onPress={() => setHideAmounts((v) => !v)} activeOpacity={0.8}>
                <Text style={styles.balanceLabel}>Today's sales</Text>
                <MaterialIcons name={hideAmounts ? 'visibility-off' : 'visibility'} size={15} color="rgba(255,255,255,0.75)" />
              </TouchableOpacity>
              <Text testID="owner-today-sales" style={styles.balance} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                {money(todaySales)}
              </Text>
              <Text style={styles.balanceSub} numberOfLines={1}>
                Revenue (6 months) · <Text style={styles.balanceSubStrong}>{hideAmounts ? '•••••' : formatMoneyCompact(revenue)}</Text>
              </Text>
            </View>

            <View style={styles.quickRow}>
              <QuickAction testID="owner-qa-orders" icon="receipt-long" label="Orders" onPress={() => router.push('/(owner)/(tabs)/orders')} />
              <QuickAction testID="owner-qa-stock" icon="inventory-2" label="Stock" onPress={() => router.push('/manage/inventory')} />
              <QuickAction testID="owner-qa-reports" icon="bar-chart" label="Reports" onPress={() => router.push('/(owner)/(tabs)/reports')} />
            </View>
          </View>

          {/* Sheet */}
          <View style={styles.sheet}>
            <View style={styles.grabber} />

            {loadError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{loadError}</Text>
                <TouchableOpacity onPress={loadDashboard} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={styles.errorRetry}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <View style={styles.statsRow}>
              <StatCell icon="receipt-long" label="Orders" value={formatCount(ordersCount)} onPress={() => router.push('/(owner)/(tabs)/orders')} />
              <StatCell icon="schedule" label="Pending" value={formatCount(pendingCount)} tone="#B45309" onPress={() => router.push('/(owner)/(tabs)/orders')} />
              <StatCell icon="inventory-2" label="Products" value={formatCount(productsCount)} onPress={() => router.push('/manage/inventory')} />
              <StatCell
                icon="warning-amber"
                label="Low stock"
                value={formatCount(lowStockCount)}
                tone={lowStockCount > 0 ? COLORS.red[500] : COLORS.success}
                onPress={() => router.push('/manage/inventory')}
              />
            </View>

            <View style={styles.chartCard} testID="owner-revenue-chart">
              <View style={styles.chartHead}>
                <View style={[styles.chartIcon, { backgroundColor: '#EFF6FF' }]}>
                  <MaterialIcons name="bar-chart" size={18} color="#3B82F6" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.chartTitle}>Revenue trend</Text>
                  <Text style={styles.chartSub}>Completed sales, last 6 months</Text>
                </View>
                <Text style={styles.chartTotal}>{hideAmounts ? '•••••' : formatMoneyCompact(revenue)}</Text>
              </View>
              <RevenueBars data={monthly} hidden={hideAmounts} />
            </View>

            <View style={styles.donutRow}>
              <View style={[styles.chartCard, styles.donutCard]} testID="owner-stock-chart">
                <Text style={styles.chartTitle}>Stock health</Text>
                <View style={styles.donutCenterWrap}>
                  <MiniDonut
                    parts={[
                      { value: Math.max(0, productsCount - lowStockCount), color: '#00D4AA' },
                      { value: lowStockCount, color: '#EF4444' },
                    ]}
                    center={productsCount > 0 ? `${Math.round(((Math.max(0, productsCount - lowStockCount)) / productsCount) * 100)}%` : '–'}
                    caption="healthy"
                  />
                </View>
                <Legend
                  items={[
                    { color: '#00D4AA', label: 'In stock', value: formatCount(Math.max(0, productsCount - lowStockCount)) },
                    { color: '#EF4444', label: 'Low stock', value: formatCount(lowStockCount) },
                  ]}
                />
              </View>
              <View style={[styles.chartCard, styles.donutCard]} testID="owner-orders-chart">
                <Text style={styles.chartTitle}>Order flow</Text>
                <View style={styles.donutCenterWrap}>
                  <MiniDonut
                    parts={[
                      { value: Math.max(0, ordersCount - pendingCount), color: '#8B5CF6' },
                      { value: pendingCount, color: '#F59E0B' },
                    ]}
                    center={formatCount(ordersCount)}
                    caption="orders"
                  />
                </View>
                <Legend
                  items={[
                    { color: '#8B5CF6', label: 'Handled', value: formatCount(Math.max(0, ordersCount - pendingCount)) },
                    { color: '#F59E0B', label: 'Pending', value: formatCount(pendingCount) },
                  ]}
                />
              </View>
            </View>

            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeader}>Transactions</Text>
              <TouchableOpacity onPress={() => router.push('/(owner)/(tabs)/orders')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={styles.viewAll}>View all</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.segment}>
              {ORDER_FILTERS.map((f) => {
                const active = orderFilter === f.key;
                const count = f.statuses
                  ? recentOrders.filter((o) => f.statuses!.includes((o.status || '').toLowerCase())).length
                  : recentOrders.length;
                return (
                  <TouchableOpacity
                    key={f.key}
                    testID={`owner-filter-${f.key}`}
                    style={[styles.segmentItem, active && styles.segmentItemActive]}
                    onPress={() => setOrderFilter(f.key)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>{f.label}</Text>
                    {count > 0 ? (
                      <View style={[styles.segmentCount, active && styles.segmentCountActive]}>
                        <Text style={[styles.segmentCountText, active && styles.segmentCountTextActive]}>{count}</Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>

            {groupedOrders.length > 0 ? (
              groupedOrders.map((group) => {
                const dayTotal = group.items.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
                return (
                  <View key={group.title} style={styles.dayBlock}>
                    <View style={styles.dayHeader}>
                      <Text style={styles.dayLabel}>{group.title.toUpperCase()}</Text>
                      <Text style={styles.dayMeta}>
                        {group.items.length} {group.items.length === 1 ? 'order' : 'orders'} · {hideAmounts ? '•••••' : formatMoneyCompact(dayTotal)}
                      </Text>
                    </View>
                    <View style={styles.dayCard}>
                      {group.items.map((order, idx) => {
                        const meta = getStatusMeta(order.status);
                        const key = (order.status || '').toLowerCase();
                        const cancelled = ['cancelled', 'canceled', 'rejected', 'failed'].includes(key);
                        const done = ['completed', 'delivered', 'received'].includes(key);
                        const name = customerNameOf(order);
                        const tint = tintFor(name);
                        const code = (order as { transaction_code?: string }).transaction_code || order.order_number || String(order.id);
                        return (
                          <TouchableOpacity
                            key={order.id}
                            testID="owner-txn"
                            style={[styles.txn, idx > 0 && styles.txnDivider]}
                            activeOpacity={0.7}
                            onPress={() => router.push({ pathname: '/order-detail', params: { id: String(order.id) } })}
                          >
                            <View style={[styles.txnAvatar, { backgroundColor: `${tint}1F` }]}>
                              <Text style={[styles.txnInitials, { color: tint }]}>{initialsOf(name)}</Text>
                              <View style={[styles.txnBadge, { backgroundColor: meta.color }]}>
                                <MaterialIcons name={STATUS_ICONS[key] ?? 'shopping-bag'} size={10} color="#FFFFFF" />
                              </View>
                            </View>
                            <View style={styles.txnInfo}>
                              <Text style={styles.txnName} numberOfLines={1}>{name}</Text>
                              <Text style={styles.txnMeta} numberOfLines={1}>{code} · {timeOf(order.created_at)}</Text>
                            </View>
                            <View style={styles.txnRight}>
                              <Text
                                style={[styles.txnAmount, done && styles.txnAmountDone, cancelled && styles.txnAmountCancelled]}
                                numberOfLines={1}
                              >
                                {hideAmounts ? '•••••' : `${done ? '+' : ''}${formatTZS(Number(order.total) || 0)}`}
                              </Text>
                              <View style={[styles.txnChip, { backgroundColor: `${meta.color}1A` }]}>
                                <Text style={[styles.txnChipText, { color: meta.color }]}>{meta.label}</Text>
                              </View>
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                );
              })
            ) : (
              <EmptyState
                icon={<MaterialIcons name="receipt-long" size={28} color={COLORS.gray[400]} />}
                title={orderFilter !== 'all' ? 'No matching orders' : 'No orders yet'}
                subtitle={orderFilter !== 'all' ? 'Try a different status.' : 'New orders from your customers will appear here.'}
                actionTitle="Go to Orders"
                onAction={() => router.push('/(owner)/(tabs)/orders')}
              />
            )}
          </View>
        </ScrollView>
      </SafeAreaView>

      <AlertModal
        visible={confirmLogout}
        title="Do you want to exit?"
        message="You will be logged out of your account."
        confirmText="Yes"
        cancelText="No"
        onConfirm={performLogout}
        onCancel={() => setConfirmLogout(false)}
      />
    </View>
  );
}

const HERO_HEIGHT = 330;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  heroBg: { position: 'absolute', left: 0, right: 0, top: 0, height: HERO_HEIGHT + 80, overflow: 'hidden' },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 26, borderColor: 'rgba(255,255,255,0.06)' },
  ringBig: { width: 300, height: 300, right: -110, top: -120 },
  ringSmall: { width: 180, height: 180, left: -80, top: 160 },
  scrollContent: { flexGrow: 1 },
  hero: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm, paddingBottom: SPACING.xl },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  greeting: { fontFamily: FONTS.regular, fontSize: 12, color: 'rgba(255,255,255,0.8)' },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  userName: { flexShrink: 1, fontFamily: FONTS.bold, fontSize: 16, color: '#FFFFFF' },
  topActions: { flexDirection: 'row', gap: 8 },
  glassBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceBlock: { alignItems: 'center', marginTop: SPACING.xl },
  shopChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '80%',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.16)',
  },
  shopChipText: { fontFamily: FONTS.semibold, fontSize: 12, color: '#FFFFFF' },
  balanceLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: SPACING.md },
  balanceLabel: { fontFamily: FONTS.medium, fontSize: 13, color: 'rgba(255,255,255,0.85)' },
  balance: { fontFamily: FONTS.bold, fontSize: 36, color: '#FFFFFF', marginTop: 2, letterSpacing: 0.3 },
  balanceSub: { fontFamily: FONTS.regular, fontSize: 12, color: 'rgba(255,255,255,0.8)', marginTop: 2 },
  balanceSubStrong: { fontFamily: FONTS.semibold, color: '#FFFFFF' },
  quickRow: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: SPACING.lg },
  quickAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  quickActionText: { fontFamily: FONTS.semibold, fontSize: 13, color: '#FFFFFF' },
  sheet: {
    flexGrow: 1,
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: 130,
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.gray[200], marginBottom: SPACING.md },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.red[50],
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  errorText: { flex: 1, fontFamily: FONTS.regular, fontSize: 13, color: COLORS.error, marginRight: SPACING.sm },
  errorRetry: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.primaryDark },
  statsRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.gray[100],
  },
  statCell: { flex: 1, alignItems: 'center' },
  statIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.text, marginTop: 6 },
  statLabel: { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.gray[500] },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACING.lg },
  sectionHeader: { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.text },
  viewAll: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.primaryDark },
  chartCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: SPACING.md,
    marginTop: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.gray[100],
  },
  chartHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chartIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chartTitle: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.text },
  chartSub: { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.gray[500] },
  chartTotal: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.primaryDark },
  barsWrap: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: SPACING.md, gap: 6 },
  barCol: { flex: 1, alignItems: 'center' },
  barValue: { fontFamily: FONTS.semibold, fontSize: 9, color: COLORS.gray[500], marginBottom: 4 },
  barTrack: { height: 110, width: '100%', maxWidth: 30, justifyContent: 'flex-end', borderRadius: 8, backgroundColor: COLORS.gray[50] },
  bar: { width: '100%', borderRadius: 8 },
  barLabel: { fontFamily: FONTS.medium, fontSize: 11, color: COLORS.gray[500], marginTop: 6 },
  barLabelCurrent: { fontFamily: FONTS.bold, color: COLORS.text },
  barOrders: { fontFamily: FONTS.regular, fontSize: 9, color: COLORS.gray[400] },
  donutRow: { flexDirection: 'row', gap: SPACING.md },
  donutCard: { flex: 1 },
  donutCenterWrap: { alignItems: 'center', marginTop: SPACING.sm },
  donutCenter: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.text },
  donutCaption: { fontFamily: FONTS.regular, fontSize: 10, color: COLORS.gray[500], marginTop: -2 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendLabel: { flex: 1, fontFamily: FONTS.regular, fontSize: 11, color: COLORS.gray[600] },
  legendValue: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.text },
  segment: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    padding: 4,
    marginTop: SPACING.sm + 2,
    borderWidth: 1,
    borderColor: COLORS.gray[100],
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 34,
    borderRadius: 999,
  },
  segmentItemActive: { backgroundColor: COLORS.primaryDark },
  segmentText: { fontFamily: FONTS.semibold, fontSize: 12, color: COLORS.gray[500] },
  segmentTextActive: { color: '#FFFFFF' },
  segmentCount: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: COLORS.gray[100], alignItems: 'center', justifyContent: 'center' },
  segmentCountActive: { backgroundColor: 'rgba(255,255,255,0.25)' },
  segmentCountText: { fontFamily: FONTS.bold, fontSize: 10, color: COLORS.gray[500] },
  segmentCountTextActive: { color: '#FFFFFF' },
  dayBlock: { marginTop: SPACING.lg },
  dayHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.sm, paddingHorizontal: 4 },
  dayLabel: { fontFamily: FONTS.bold, fontSize: 11, letterSpacing: 1.2, color: COLORS.gray[500] },
  dayMeta: { fontFamily: FONTS.medium, fontSize: 11, color: COLORS.gray[400] },
  dayCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.gray[100],
  },
  txn: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  txnDivider: { borderTopWidth: 1, borderTopColor: COLORS.gray[100] },
  txnAvatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  txnInitials: { fontFamily: FONTS.bold, fontSize: 15 },
  txnBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  txnInfo: { flex: 1, minWidth: 0 },
  txnName: { fontFamily: FONTS.semibold, fontSize: 15, color: COLORS.text },
  txnMeta: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.gray[400], marginTop: 2 },
  txnRight: { alignItems: 'flex-end', gap: 5, maxWidth: '45%' },
  txnAmount: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.text },
  txnAmountDone: { color: COLORS.primaryDark },
  txnAmountCancelled: { color: COLORS.gray[400], textDecorationLine: 'line-through' },
  txnChip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  txnChipText: { fontFamily: FONTS.semibold, fontSize: 10 },
});
