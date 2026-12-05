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
import Badge from '../../src/components/Badge';
import Card from '../../src/components/Card';
import EmptyState from '../../src/components/EmptyState';
import Header from '../../src/components/Header';
import SearchBar from '../../src/components/SearchBar';
import { COLORS, FONTS, RADIUS, SPACING } from '../../src/constants/theme';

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
    return (
      <Card
        onPress={() =>
          router.push({ pathname: '/shop-detail', params: { id: String(item.id) } })
        }
        style={styles.shopCard}
      >
        <View style={styles.shopRow}>
          <View style={styles.logoBox}>
            {item.logo_url ? (
              <Image source={{ uri: item.logo_url }} style={styles.logoImg} />
            ) : (
              <Text style={styles.logoInitial}>
                {(item.business_name || 'S').charAt(0).toUpperCase()}
              </Text>
            )}
          </View>
          <View style={styles.shopBody}>
            <View style={styles.nameRow}>
              <Text style={styles.shopName} numberOfLines={1}>
                {item.business_name}
              </Text>
              <MaterialIcons name="verified" size={16} color="#1D9BF0" />
            </View>
            {code ? <Text style={styles.shopCode}>{code}</Text> : null}
            <View style={styles.metaRow}>
              {item.business_category || item.business_type ? (
                <Badge
                  label={item.business_category || item.business_type || 'Shop'}
                  color={COLORS.teal[50]}
                  textColor={COLORS.primaryDark}
                  size="sm"
                />
              ) : null}
              {location ? (
                <Text style={styles.locationText} numberOfLines={1}>
                  {location}
                </Text>
              ) : null}
            </View>
          </View>
          <MaterialIcons name="chevron-right" size={22} color={COLORS.gray[400]} />
        </View>
      </Card>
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
    gap: SPACING.sm,
    paddingBottom: SPACING.xl,
  },
  shopCard: {
    padding: SPACING.md,
  },
  shopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  logoBox: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.teal[50],
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImg: {
    width: 52,
    height: 52,
  },
  logoInitial: {
    fontSize: FONTS.size.xl,
    fontFamily: FONTS.bold,
    color: COLORS.primaryDark,
  },
  shopBody: {
    flex: 1,
    gap: 3,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  shopName: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.bold,
    color: COLORS.text,
    flexShrink: 1,
  },
  shopCode: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.medium,
    color: COLORS.textLight,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 2,
  },
  locationText: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
    flexShrink: 1,
  },
  empty: {
    marginTop: SPACING.xl,
  },
});
