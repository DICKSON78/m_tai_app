import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import api from '../../src/api/client';
import { Shop } from '../../src/api/types';
import ShopCard from '../../src/components/ShopCard';
import EmptyState from '../../src/components/EmptyState';
import Header from '../../src/components/Header';
import SearchBar from '../../src/components/SearchBar';
import { COLORS, SPACING } from '../../src/constants/theme';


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

  const renderShop = ({ item }: { item: Shop }) => (
    <ShopCard item={item} onPress={() => router.push({ pathname: '/shop-detail', params: { id: String(item.id) } })} />
  );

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























  empty: {
    marginTop: SPACING.xl,
  },
});
