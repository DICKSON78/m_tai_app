import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../src/api/client';
import { personalApiPath } from '../../src/api/personalMode';
import { Order } from '../../src/api/types';
import Avatar from '../../src/components/Avatar';
import CustomerOrderSheet from '../../src/components/orders/CustomerOrderSheet';
import { formatOrderDate, formatTZS, normalizeOrder, orderStatusMeta, stockMeta } from '../../src/components/orders/orderMeta';
import EmptyState from '../../src/components/EmptyState';
import Header from '../../src/components/Header';
import LoadingScreen from '../../src/components/LoadingScreen';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../src/constants/theme';
import { productImageUri } from '../../src/utils/image';

interface PageResult<T> {
  items: T[];
  currentPage: number;
  lastPage: number;
}

function normalizePaginated<T>(payload: unknown): PageResult<T> {
  const body = payload as Record<string, any> | null;
  const paginated =
    body && typeof body === 'object' && Array.isArray(body.data?.data) ? body.data : body;
  const items: T[] = Array.isArray(paginated?.data) ? paginated.data : [];
  return {
    items,
    currentPage: typeof paginated?.current_page === 'number' ? paginated.current_page : 1,
    lastPage: typeof paginated?.last_page === 'number' ? paginated.last_page : 1,
  };
}

export default function OrdersScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ open?: string }>();
  const [openId, setOpenId] = useState<string | null>(null);

  // /order-detail and notifications land here with ?open=<id>: show its sheet.
  useEffect(() => {
    if (params.open) {
      setOpenId(String(params.open));
      router.setParams({ open: undefined });
    }
  }, [params.open, router]);

  const [orders, setOrders] = useState<Order[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);

  const fetchOrders = useCallback(async (targetPage: number, mode: 'replace' | 'append') => {
    requestSeqRef.current += 1;
    const requestId = requestSeqRef.current;

    try {
      const res = await api.get(personalApiPath('/customer/orders'), { params: { page: targetPage } });
      if (requestId !== requestSeqRef.current) return;

      const result = normalizePaginated<Order>(res.data);
      setPage(result.currentPage);
      setLastPage(result.lastPage);
      setOrders((prev) =>
        mode === 'append' && result.currentPage > 1
          ? [...prev, ...result.items]
          : result.items
      );
      setError(null);
    } catch (err: any) {
      if (requestId !== requestSeqRef.current) return;
      if (mode === 'replace') {
        setOrders([]);
        setError(
          err?.response?.data?.message ||
            err?.message ||
            'Something went wrong while loading your orders.'
        );
      }
    } finally {
      if (requestId === requestSeqRef.current) {
        setInitialLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchOrders(1, 'replace');
  }, [fetchOrders]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchOrders(1, 'replace');
  }, [fetchOrders]);

  const handleLoadMore = useCallback(() => {
    if (loadingMore || refreshing || initialLoading || page >= lastPage || error) return;
    setLoadingMore(true);
    fetchOrders(page + 1, 'append');
  }, [loadingMore, refreshing, initialLoading, page, lastPage, error, fetchOrders]);

  const handleRetry = useCallback(() => {
    setInitialLoading(true);
    fetchOrders(1, 'replace');
  }, [fetchOrders]);

  const openOrder = useCallback((order: Order) => setOpenId(String(order.id)), []);

  const renderOrderCard = useCallback(
    ({ item }: { item: Order }) => {
      const o = normalizeOrder(item as unknown as Record<string, any>);
      const status = orderStatusMeta(o.status);
      const stock = o.stock_status && o.stock_status !== 'pending' ? stockMeta(o.stock_status) : null;
      const shopName = o.business?.business_name || o.business?.name || 'Shop';
      const pieces = o.items.reduce((sum, i) => sum + i.quantity, 0) || o.items_count;
      const thumbs = o.items.slice(0, 3);
      const extra = o.items.length - thumbs.length;
      const names = o.items.slice(0, 2).map((i) => i.name).join(', ');

      return (
        <TouchableOpacity activeOpacity={0.88} onPress={() => openOrder(item)} style={styles.card} testID="order-card">
          <View style={styles.cardTop}>
            <Avatar name={shopName} size={40} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.shop} numberOfLines={1}>{shopName}</Text>
              <Text style={styles.date} numberOfLines={1}>{formatOrderDate(o.created_at)}</Text>
            </View>
            <View style={[styles.pill, { backgroundColor: `${status.color}1A` }]}>
              <View style={[styles.dot, { backgroundColor: status.color }]} />
              <Text style={[styles.pillText, { color: status.color }]}>{status.label}</Text>
            </View>
          </View>

          {o.items.length > 0 ? (
            <View style={styles.products}>
              <View style={styles.thumbs}>
                {thumbs.map((i, idx) => {
                  const uri = productImageUri(i.product);
                  return uri ? (
                    <Image key={i.id} source={{ uri }} style={[styles.thumb, idx > 0 && styles.thumbStack]} />
                  ) : (
                    <View key={i.id} style={[styles.thumb, styles.thumbEmpty, idx > 0 && styles.thumbStack]}>
                      <Text style={styles.thumbInitial}>{i.name.charAt(0).toUpperCase()}</Text>
                    </View>
                  );
                })}
                {extra > 0 ? (
                  <View style={[styles.thumb, styles.thumbMore, styles.thumbStack]}>
                    <Text style={styles.thumbMoreText}>+{extra}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.names} numberOfLines={2}>
                {names}
                {o.items.length > 2 ? ` +${o.items.length - 2} more` : ''}
              </Text>
            </View>
          ) : null}

          <View style={styles.cardBottom}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.code} numberOfLines={1}>{o.order_number}</Text>
              <Text style={styles.meta} numberOfLines={1}>
                {pieces} item{pieces === 1 ? '' : 's'}
                {stock ? ` · ${stock.label}` : ''}
              </Text>
            </View>
            <Text style={styles.total}>{formatTZS(o.total)}</Text>
            <MaterialIcons name="chevron-right" size={22} color={COLORS.gray[400]} />
          </View>
        </TouchableOpacity>
      );
    },
    [openOrder]
  );

  const listFooter = useMemo(() => {
    if (!loadingMore) return null;
    return (
      <View style={styles.footer}>
        <Text style={styles.footerText}>Loading more orders…</Text>
      </View>
    );
  }, [loadingMore]);

  const listEmpty = useMemo(() => {
    if (initialLoading || loadingMore) return null;
    if (error) {
      return (
        <EmptyState
          title="Failed to load orders"
          subtitle={error}
          actionTitle="Try Again"
          onAction={handleRetry}
          style={styles.empty}
        />
      );
    }
    return (
      <EmptyState
        icon={<MaterialIcons name="inventory-2" size={32} color={COLORS.gray[400]} />}
        title="No orders yet"
        subtitle="When you place an order it will show up here."
        actionTitle="Start Shopping"
        onAction={() => router.push('/')}
        style={styles.empty}
      />
    );
  }, [initialLoading, loadingMore, error, handleRetry, router]);

  if (initialLoading) {
    return <LoadingScreen />;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title="My Orders" />

      <FlatList
        data={orders}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderOrderCard}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={listEmpty}
        ListFooterComponent={listFooter}
        onEndReachedThreshold={0.4}
        onEndReached={handleLoadMore}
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

      <CustomerOrderSheet
        orderId={openId}
        onClose={() => setOpenId(null)}
        onChanged={handleRefresh}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  listContent: {
    padding: SPACING.md,
    gap: SPACING.md,
    paddingBottom: SPACING.xl,
    flexGrow: 1,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg + 4,
    padding: SPACING.md,
    gap: SPACING.sm + 4,
    ...SHADOWS.sm,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm + 2 },
  shop: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  date: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.gray[500], marginTop: 1 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontFamily: FONTS.semibold, fontSize: 11 },
  products: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
    backgroundColor: COLORS.gray[50],
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
  },
  thumbs: { flexDirection: 'row' },
  thumb: { width: 38, height: 38, borderRadius: 10, borderWidth: 2, borderColor: COLORS.white, backgroundColor: COLORS.gray[100] },
  thumbStack: { marginLeft: -12 },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primarySurface },
  thumbInitial: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.primaryDark },
  thumbMore: { alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.gray[200] },
  thumbMoreText: { fontFamily: FONTS.semibold, fontSize: 11, color: COLORS.gray[700] },
  names: { flex: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.gray[700] },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.gray[200],
    paddingTop: SPACING.sm + 2,
  },
  code: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.text, letterSpacing: 0.3 },
  meta: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.gray[500], marginTop: 1 },
  total: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.primaryDark },
  footer: {
    paddingVertical: SPACING.lg,
    alignItems: 'center',
  },
  footerText: {
    fontSize: FONTS.size.sm,
    color: COLORS.textLight,
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
  },
});
