import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../src/api/client';
import Badge from '../../src/components/Badge';
import Card from '../../src/components/Card';
import EmptyState from '../../src/components/EmptyState';
import Header from '../../src/components/Header';
import LoadingScreen from '../../src/components/LoadingScreen';
import PriceTag from '../../src/components/PriceTag';
import { COLORS, FONTS, RADIUS, SPACING } from '../../src/constants/theme';
import { showMessage } from '../../src/utils/dialog';

interface OwnerProduct {
  is_discontinued?: boolean;
  id: number;
  name: string;
  description?: string;
  sku?: string;
  barcode?: string;
  price: number;
  compare_at_price?: number;
  cost_price?: number;
  wholesale_price?: number;
  stock_quantity: number;
  quantity: number;
  low_stock_threshold: number;
  category?: { id: number; name: string };
  is_active: boolean;
  location?: string;
}

function unwrap<T>(payload: unknown): T {
  const body = payload as Record<string, any> | null;
  if (body && typeof body === 'object' && !Array.isArray(body.data) && 'data' in body) {
    return body.data as T;
  }
  return payload as T;
}

interface StockStatus {
  label: string;
  bg: string;
  text: string;
}

const LOW_STOCK_BG = 'rgba(245, 158, 11, 0.14)';
const LOW_STOCK_TEXT = '#92400E';

function getStockStatus(quantity: number, threshold: number): StockStatus {
  if (quantity <= 0) return { label: 'Out of Stock', bg: COLORS.red[100], text: COLORS.red[700] };
  if (quantity <= threshold) return { label: 'Low Stock', bg: LOW_STOCK_BG, text: LOW_STOCK_TEXT };
  return { label: 'In Stock', bg: COLORS.green[100], text: COLORS.green[700] };
}

export default function OwnerProductDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const productId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [product, setProduct] = useState<OwnerProduct | null>(null);
  const [savingStatus, setSavingStatus] = useState(false);

  const toggleDiscontinued = async (value: boolean) => {
    if (!product) return;
    setSavingStatus(true);
    try {
      await api.put(`/owner/products/${product.id}`, { is_discontinued: value });
      setProduct({ ...product, is_discontinued: value });
    } catch (e: any) {
      showMessage('Could not update product', e?.response?.data?.message || 'Please try again.', undefined, { tone: 'error' });
    } finally {
      setSavingStatus(false);
    }
  };
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProduct = useCallback(async () => {
    if (!productId) {
      setError('Product not found.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/owner/products/${productId}`);
      setProduct(unwrap<OwnerProduct>(res.data));
    } catch (err: any) {
      setError(
        err?.response?.status === 404
          ? 'This product could not be found.'
          : err?.response?.data?.message || err?.message || 'Failed to load product.'
      );
      setProduct(null);
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    fetchProduct();
  }, [fetchProduct]);

  const stockStatus = useMemo(() => {
    if (!product) return null;
    return getStockStatus(product.quantity, product.low_stock_threshold);
  }, [product]);

  if (loading) return <LoadingScreen />;

  if (!product) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="Product Detail" onBack={() => router.back()} />
        <EmptyState
          title="Could not load product"
          subtitle={error ?? 'Please try again.'}
          actionTitle="Retry"
          onAction={fetchProduct}
        />
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header
          title="Product Detail"
          onBack={() => router.back()}
        />

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <Card style={styles.mainCard}>
            <View style={styles.nameRow}>
              <Text style={styles.name}>{product.name}</Text>
              {stockStatus ? (
                <Badge label={stockStatus.label} color={stockStatus.bg} textColor={stockStatus.text} size="sm" />
              ) : null}
            </View>

            {product.category ? (
              <Badge label={product.category.name} color={COLORS.primaryLight} textColor={COLORS.primaryDark} size="sm" style={styles.selfStart} />
            ) : null}

            {product.sku ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>SKU</Text>
                <Text style={styles.infoValue}>{product.sku}</Text>
              </View>
            ) : null}

            {product.barcode ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Barcode</Text>
                <Text style={styles.infoValue}>{product.barcode}</Text>
              </View>
            ) : null}

            {product.location ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Location</Text>
                <Text style={styles.infoValue}>{product.location}</Text>
              </View>
            ) : null}

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Active</Text>
              <Text style={styles.infoValue}>{product.is_active ? 'Yes' : 'No'}</Text>
            </View>

            {/* Create Order §8: discontinued is separate from temporary zero stock. */}
            <View style={styles.infoRow}>
              <View style={{ flex: 1, paddingRight: SPACING.sm }}>
                <Text style={styles.infoLabel}>Discontinued</Text>
                <Text style={styles.hint}>
                  {product.is_discontinued
                    ? 'Hidden from customers.'
                    : product.quantity <= 0
                      ? 'Out of stock: stays listed for 29 days, then hides automatically.'
                      : 'Listed for customers.'}
                </Text>
              </View>
              <Switch
                testID="toggle-discontinued"
                value={!!product.is_discontinued}
                disabled={savingStatus}
                onValueChange={toggleDiscontinued}
                trackColor={{ true: COLORS.primary, false: COLORS.gray[300] }}
              />
            </View>
          </Card>

          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Pricing & Stock</Text>
            <View style={styles.stockBar}>
              <View style={[styles.stockFill, { width: `${Math.min((product.quantity / Math.max(product.quantity + 10, 1)) * 100, 100)}%`, backgroundColor: stockStatus?.bg }]} />
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Selling Price</Text>
              <PriceTag price={product.price} size="md" />
            </View>
            {typeof product.cost_price === 'number' ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Buying Price</Text>
                <PriceTag price={product.cost_price} size="md" />
              </View>
            ) : null}
            {typeof product.wholesale_price === 'number' ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Wholesale Price</Text>
                <PriceTag price={product.wholesale_price} size="md" />
              </View>
            ) : null}
            {typeof product.compare_at_price === 'number' && product.compare_at_price > 0 ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Compare At</Text>
                <PriceTag price={product.compare_at_price} size="md" />
              </View>
            ) : null}
            <View style={styles.divider} />
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Quantity</Text>
              <Text style={[styles.infoValue, { fontFamily: FONTS.bold, fontSize: FONTS.size.lg }]}>
                {product.quantity}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Low Stock Threshold</Text>
              <Text style={styles.infoValue}>{product.low_stock_threshold}</Text>
            </View>
          </Card>

          {product.description ? (
            <Card style={styles.card}>
              <Text style={styles.cardTitle}>Description</Text>
              <Text style={styles.description}>{product.description}</Text>
            </Card>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  safe: { flex: 1 },
  scrollContent: { padding: SPACING.md, paddingBottom: SPACING.xl, gap: SPACING.md },
  mainCard: { gap: SPACING.sm + 2 },
  nameRow: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: SPACING.sm,
  },
  name: { flex: 1, fontSize: FONTS.size.xl, fontFamily: FONTS.bold, color: COLORS.text },
  selfStart: { alignSelf: 'flex-start' },
  card: { gap: SPACING.sm + 2 },
  cardTitle: { fontSize: FONTS.size.lg, fontFamily: FONTS.bold, color: COLORS.text },
  infoRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  infoLabel: { fontSize: FONTS.size.md, color: COLORS.textLight },
  hint: { fontSize: FONTS.size.sm, color: COLORS.gray[500], marginTop: 2 },
  infoValue: { fontSize: FONTS.size.md, fontFamily: FONTS.semibold, color: COLORS.text },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: COLORS.gray[200], marginVertical: SPACING.xs },
  stockBar: {
    height: 8, borderRadius: RADIUS.full, backgroundColor: COLORS.gray[100], overflow: 'hidden',
  },
  stockFill: { height: '100%', borderRadius: RADIUS.full },
  description: { fontSize: FONTS.size.md, color: COLORS.textLight, lineHeight: 22 },
});
