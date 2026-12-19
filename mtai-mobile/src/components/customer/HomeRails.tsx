import React, { useEffect, useState } from 'react';
import { FlatList, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import api from '../../api/client';
import { personalApiPath } from '../../api/personalMode';
import type { Product } from '../../api/types';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';
import { productImageUri } from '../../utils/image';
import Gradient from '../transport/Gradient';

const money = (n: number) => `TZS ${Math.round(n).toLocaleString()}`;
const DONE = new Set(['completed', 'delivered', 'cancelled', 'refunded']);
const POSTER_COLORS: [string, string][] = [
  ['#00D4AA', '#0B4F45'], ['#0EA5E9', '#1E3A8A'], ['#F59E0B', '#9A3412'],
  ['#8B5CF6', '#312E81'], ['#22C55E', '#065F46'], ['#EC4899', '#831843'],
];

/** Teal summary card (same look as the driver wallet): active orders and this month's spend. */
export function OrdersSummaryCard() {
  const [data, setData] = useState<{ active: number; month: number; total: number } | null>(null);

  useEffect(() => {
    api.get(personalApiPath('/customer/orders'), { params: { page: 1 } })
      .then((res) => {
        const body = res.data;
        const list: any[] = Array.isArray(body) ? body : Array.isArray(body?.data) ? body.data : Array.isArray(body?.orders) ? body.orders : [];
        const total = Number(body?.total ?? body?.meta?.total ?? list.length);
        const start = new Date();
        start.setDate(1);
        start.setHours(0, 0, 0, 0);
        setData({
          active: list.filter((o) => !DONE.has(String(o.status))).length,
          month: list
            .filter((o) => o.status !== 'cancelled' && new Date(o.created_at) >= start)
            .reduce((s, o) => s + Number(o.total ?? 0), 0),
          total,
        });
      })
      .catch(() => setData({ active: 0, month: 0, total: 0 }));
  }, []);

  return (
    <TouchableOpacity activeOpacity={0.9} style={styles.summary} onPress={() => router.push('/orders')} testID="orders-summary">
      <Gradient colors={['#00D4AA', '#0E7C66', '#073B35']} angle="diagonal" />
      <View style={styles.summaryTop}>
        <View style={styles.summaryBadge}><MaterialIcons name="receipt-long" size={16} color="#073B35" /></View>
        <Text style={styles.summaryEyebrow}>MY ORDERS</Text>
        <MaterialIcons name="chevron-right" size={20} color="rgba(255,255,255,0.85)" style={{ marginLeft: 'auto' }} />
      </View>
      <Text style={styles.summaryBig}>{data ? `${data.active} active` : '—'}</Text>
      <Text style={styles.summarySub}>{data && data.active > 0 ? 'Tap to track them' : 'Nothing on the way right now'}</Text>
      <View style={styles.summaryPills}>
        <View style={styles.summaryPill}>
          <Text style={styles.pillLabel}>Spent this month</Text>
          <Text style={styles.pillValue} numberOfLines={1}>{money(data?.month ?? 0)}</Text>
        </View>
        <View style={styles.summaryPill}>
          <Text style={styles.pillLabel}>All orders</Text>
          <Text style={styles.pillValue}>{data?.total ?? 0}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

function RailHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.railHeader}>
      <Text style={styles.railTitle}>{title}</Text>
      {action ? (
        <TouchableOpacity onPress={onAction}><Text style={styles.railAction}>{action}</Text></TouchableOpacity>
      ) : null}
    </View>
  );
}

/** Poster row of products, like "Trending now" in a movie app. */
export function ProductRail({ title, products, onOpen }: { title: string; products: Product[]; onOpen: (p: Product) => void }) {
  if (!products.length) return null;
  return (
    <View>
      <RailHeader title={title} />
      <FlatList
        horizontal
        data={products}
        keyExtractor={(p) => `rail-${p.id}`}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}
        renderItem={({ item, index }) => {
          const uri = productImageUri(item as any);
          const [c1, c2] = POSTER_COLORS[item.id % POSTER_COLORS.length];
          const price = Number((item as any).selling_price ?? item.price ?? 0);
          return (
            <TouchableOpacity activeOpacity={0.9} style={styles.poster} onPress={() => onOpen(item)} testID="product-poster">
              {uri ? (
                <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              ) : (
                <>
                  <Gradient colors={[c1, c2]} angle="diagonal" />
                  <View style={styles.posterIcon}><MaterialIcons name="shopping-bag" size={46} color="rgba(255,255,255,0.85)" /></View>
                </>
              )}
              <Gradient colors={['rgba(5,8,20,0)', 'rgba(5,8,20,0.2)', 'rgba(5,8,20,0.9)']} stops={[0.35, 0.6, 1]} />
              <View style={styles.rank}><Text style={styles.rankText}>{index + 1}</Text></View>
              <View style={styles.posterBottom}>
                <Text style={styles.posterName} numberOfLines={2}>{item.name}</Text>
                <Text style={styles.posterPrice}>{money(price)}</Text>
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

interface ShopRow { id: number; business_name?: string; name?: string; logo_url?: string | null; region?: string | null; products_count?: number }

/** Shops as round "channels" with their logo. */
export function ShopRail() {
  const [shops, setShops] = useState<ShopRow[]>([]);
  useEffect(() => {
    api.get('/shops/search', { params: { page: 1 } })
      .then((res) => setShops(Array.isArray(res.data?.data) ? res.data.data.slice(0, 12) : []))
      .catch(() => setShops([]));
  }, []);
  if (!shops.length) return null;
  return (
    <View>
      <RailHeader title="Shops" action="See all" onAction={() => router.push('/shops')} />
      <FlatList
        horizontal
        data={shops}
        keyExtractor={(s) => `shop-${s.id}`}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}
        renderItem={({ item }) => {
          const name = item.business_name || item.name || 'Shop';
          return (
            <TouchableOpacity
              style={styles.shop}
              activeOpacity={0.85}
              onPress={() => router.push({ pathname: '/(customer)/shop-detail', params: { id: String(item.id) } })}
            >
              <View style={styles.shopRing}>
                {item.logo_url ? (
                  <Image source={{ uri: item.logo_url }} style={styles.shopLogo} />
                ) : (
                  <View style={[styles.shopLogo, styles.shopFallback]}>
                    <Gradient colors={['#00D4AA', '#0E7C66']} angle="diagonal" />
                    <Text style={styles.shopInitial}>{name.charAt(0).toUpperCase()}</Text>
                  </View>
                )}
              </View>
              <Text style={styles.shopName} numberOfLines={1}>{name}</Text>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { borderRadius: RADIUS.lg, overflow: 'hidden', padding: SPACING.md, marginHorizontal: SPACING.md, marginTop: SPACING.md, ...SHADOWS.md },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  summaryBadge: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  summaryEyebrow: { fontFamily: FONTS.bold, fontSize: 11, letterSpacing: 1.5, color: 'rgba(255,255,255,0.9)' },
  summaryBig: { fontFamily: FONTS.bold, fontSize: 26, color: '#fff', marginTop: 10 },
  summarySub: { fontFamily: FONTS.regular, fontSize: 12, color: 'rgba(255,255,255,0.8)' },
  summaryPills: { flexDirection: 'row', gap: 8, marginTop: 12 },
  summaryPill: { flex: 1, backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 10 },
  pillLabel: { fontFamily: FONTS.medium, fontSize: 10, color: 'rgba(255,255,255,0.75)' },
  pillValue: { fontFamily: FONTS.bold, fontSize: 14, color: '#fff', marginTop: 2 },
  railHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: SPACING.md, marginTop: SPACING.lg, marginBottom: SPACING.sm },
  railTitle: { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.text },
  railAction: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.primaryDark },
  rail: { gap: 12, paddingHorizontal: SPACING.md },
  poster: { width: 140, height: 210, borderRadius: 16, overflow: 'hidden', backgroundColor: COLORS.gray[100], ...SHADOWS.sm },
  posterIcon: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 },
  rank: { position: 'absolute', top: 8, left: 8, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  rankText: { fontFamily: FONTS.bold, fontSize: 12, color: '#fff' },
  posterBottom: { position: 'absolute', left: 10, right: 10, bottom: 10 },
  posterName: { fontFamily: FONTS.semibold, fontSize: 13, color: '#fff' },
  posterPrice: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.primary, marginTop: 2 },
  shop: { width: 76, alignItems: 'center' },
  shopRing: { padding: 3, borderRadius: 40, borderWidth: 2, borderColor: COLORS.primary },
  shopLogo: { width: 62, height: 62, borderRadius: 31 },
  shopFallback: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  shopInitial: { fontFamily: FONTS.bold, fontSize: 24, color: '#fff' },
  shopName: { fontFamily: FONTS.medium, fontSize: 11, color: COLORS.text, marginTop: 6, textAlign: 'center' },
});
