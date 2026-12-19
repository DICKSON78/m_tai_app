import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { useRouter } from 'expo-router';
import api from '../../src/api/client';
import { Shop } from '../../src/api/types';
import Gradient from '../../src/components/transport/Gradient';
import EmptyState from '../../src/components/EmptyState';
import Header from '../../src/components/Header';
import SearchBar from '../../src/components/SearchBar';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../src/constants/theme';

const COVERS = [
  ['#00D4AA', '#0E7C66', '#073B35'],
  ['#38BDF8', '#2563EB', '#1E3A8A'],
  ['#FBBF24', '#F97316', '#9A3412'],
  ['#A78BFA', '#7C3AED', '#4C1D95'],
  ['#F472B6', '#E11D48', '#881337'],
];

export default function ShopsScreen() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [shops, setShops] = useState<Shop[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  const fetchShops = useCallback(async (searchTerm: string) => {
    setError(null);
    try {
      const res = await api.get('/shops/search', {
        params: {
          q: searchTerm || undefined,
          page: 1,
        },
      });
      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      setShops(list);
    } catch (err: any) {
      setShops([]);
      setError(err?.response?.data?.message || 'Could not load shops.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    fetchShops(debouncedQuery);
  }, [debouncedQuery, fetchShops]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchShops(debouncedQuery);
  }, [debouncedQuery, fetchShops]);

  const renderShop = ({ item }: { item: Shop }) => {
    const location = [item.district, item.region].filter(Boolean).join(', ');
    const code = item.code || item.business_code;
    const category = item.business_category || item.business_type;
    const name = item.business_name || item.name || 'Shop';
    const cover = COVERS[item.id % COVERS.length];
    const open = () => router.push({ pathname: '/shop-detail', params: { id: String(item.id) } });
    return (
      <TouchableOpacity activeOpacity={0.9} onPress={open} style={styles.shopCard} testID="shop-card">
        <View style={styles.cover}>
          <Gradient colors={cover} angle="diagonal" />
          <View style={styles.coverGlow} />
          <MaterialIcons name="storefront" size={96} color="rgba(255,255,255,0.14)" style={styles.coverIcon} />
          {typeof item.products_count === 'number' ? (
            <View style={styles.countChip}>
              <MaterialIcons name="inventory-2" size={12} color={COLORS.white} />
              <Text style={styles.countText}>
                {item.products_count} product{item.products_count === 1 ? '' : 's'}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.logoRing}>
          {item.logo_url ? (
            <Image source={{ uri: item.logo_url }} style={styles.logoImg} />
          ) : (
            <View style={[styles.logoImg, styles.logoFallback]}>
              <Text style={styles.logoInitial}>{name.charAt(0).toUpperCase()}</Text>
            </View>
          )}
        </View>

        <View style={styles.shopBody}>
          <View style={styles.nameRow}>
            <Text style={styles.shopName} numberOfLines={1}>{name}</Text>
            <MaterialIcons name="verified" size={17} color="#1D9BF0" />
          </View>
          <View style={styles.metaRow}>
            {code ? (
              <View style={styles.codeChip}>
                <MaterialIcons name="tag" size={12} color={COLORS.gray[500]} />
                <Text style={styles.codeText}>{code}</Text>
              </View>
            ) : null}
            {category ? (
              <View style={styles.catChip}>
                <Text style={styles.catText} numberOfLines={1}>{category}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.footerRow}>
            <View style={styles.locationRow}>
              <MaterialIcons name="place" size={15} color={COLORS.red[500]} />
              <Text style={styles.locationText} numberOfLines={1}>{location || 'Tanzania'}</Text>
            </View>
            <View style={styles.visitBtn}>
              <Text style={styles.visitText}>Visit</Text>
              <MaterialIcons name="arrow-forward" size={14} color={COLORS.white} />
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header
        title="Shops"
        subtitle="Browse and search available shops"
        onBack={() => router.back()}
      />

      <View style={styles.searchWrap}>
        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder="Search shops by name or code..."
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={shops}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderShop}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon={<MaterialIcons name="storefront" size={32} color={COLORS.gray[400]} />}
              title={error ? 'Failed to load shops' : 'No shops found'}
              subtitle={error ?? 'Try searching with a different shop name or code.'}
              actionTitle={query ? 'Clear Search' : 'Retry'}
              onAction={() => {
                if (query) setQuery('');
                else {
                  setLoading(true);
                  fetchShops('');
                }
              }}
              style={styles.empty}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  searchWrap: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    padding: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  shopCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    marginBottom: SPACING.md,
    ...SHADOWS.md,
  },
  cover: { height: 110, overflow: 'hidden' },
  coverGlow: { position: 'absolute', width: 180, height: 180, borderRadius: 90, right: -50, top: -90, backgroundColor: 'rgba(255,255,255,0.12)' },
  coverIcon: { position: 'absolute', right: 14, bottom: -18 },
  countChip: {
    position: 'absolute',
    top: SPACING.sm + 2,
    left: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(5,8,20,0.35)',
  },
  countText: { fontSize: 11, fontFamily: FONTS.semibold, color: COLORS.white },
  logoRing: {
    position: 'absolute',
    top: 110 - 34,
    left: SPACING.md,
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.white,
    padding: 4,
    ...SHADOWS.sm,
  },
  logoImg: { width: 60, height: 60, borderRadius: 30 },
  logoFallback: { backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  logoInitial: { fontSize: 24, fontFamily: FONTS.bold, color: COLORS.white },
  shopBody: { paddingHorizontal: SPACING.md, paddingTop: 40, paddingBottom: SPACING.md },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shopName: { fontSize: FONTS.size.lg, fontFamily: FONTS.bold, color: COLORS.text, flexShrink: 1 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 },
  codeChip: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: COLORS.gray[100] },
  codeText: { fontSize: 11, fontFamily: FONTS.semibold, color: COLORS.gray[600] },
  catChip: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: COLORS.teal[50] },
  catText: { fontSize: 11, fontFamily: FONTS.semibold, color: COLORS.primaryDark },
  footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACING.sm + 4, gap: SPACING.sm },
  locationRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  locationText: { fontSize: FONTS.size.sm, fontFamily: FONTS.medium, color: COLORS.textLight, flexShrink: 1 },
  visitBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.full, backgroundColor: COLORS.primary },
  visitText: { fontSize: FONTS.size.sm, fontFamily: FONTS.bold, color: COLORS.white },
  empty: {
    marginTop: SPACING.xl,
  },
});
