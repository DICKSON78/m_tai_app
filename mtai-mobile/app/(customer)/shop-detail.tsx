import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ShopCodeChip } from '../../src/components/ShopCodeCard';
import { productImageUri } from '../../src/utils/image';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../src/api/client';
import { personalApiPath } from '../../src/api/personalMode';
import { Product, Shop } from '../../src/api/types';
import AlertModal from '../../src/components/AlertModal';
import Badge from '../../src/components/Badge';
import Button from '../../src/components/Button';
import Card from '../../src/components/Card';
import EmptyState from '../../src/components/EmptyState';
import Header from '../../src/components/Header';
import Input from '../../src/components/Input';
import LoadingScreen from '../../src/components/LoadingScreen';
import PriceTag from '../../src/components/PriceTag';
import SearchBar from '../../src/components/SearchBar';
import SavedOrdersBar, { type SavedOrderDetail } from '../../src/components/SavedOrdersBar';
import ClosureNoticeBanner, { type ClosureNotice } from '../../src/components/ClosureNoticeBanner';
import TrustedStockButton from '../../src/components/TrustedStockButton';
import ExcelImportButton from '../../src/components/ExcelImportButton';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../src/constants/theme';
import { useAuthStore } from '../../src/store/authStore';
import { useCartStore } from '../../src/store/cartStore';
import SegmentTabs from '../../src/components/SegmentTabs';
import { STAR_COLOR } from '../../src/constants/reviewTags';
import { FIELD_COMPACT } from '../../src/constants/inputStyle';

type ShopMode = 'browse' | 'create_order';
type CreateOrderStep = 'entry' | 'preview' | 'direct_submit';
type PaymentMethod = 'mobile_money' | 'cash';

interface SellingUnit {
  id: number | null;
  unit_label: string;
  price: number;
  pack_size?: number | null;
  is_default?: boolean;
}

interface OrderRow {
  key: number;
  query: string;
  product: Product | null;
  /** Create Order §2/§4: the merchant-registered unit chosen for this row */
  unit: SellingUnit | null;
  quantity: string;
  suggestions: Product[];
  searching: boolean;
  notListed: boolean;
  dropdownOpen: boolean;
}

function createEmptyRow(key: number): OrderRow {
  return {
    key,
    query: '',
    product: null,
    unit: null,
    quantity: '',
    suggestions: [],
    searching: false,
    notListed: false,
    dropdownOpen: false,
  };
}

function priceOf(product: Product): number {
  const price = Number(product.price ?? 0);
  if (price > 0) return price;
  const selling = Number(product.selling_price ?? 0);
  if (selling > 0) return selling;
  return Number((product as any)?.retail_price ?? 0);
}

function unitsOf(product: Product | null): SellingUnit[] {
  const u = (product as unknown as { units?: SellingUnit[] } | null)?.units;
  return Array.isArray(u) ? u : [];
}

function defaultUnit(product: Product | null, label?: string | null): SellingUnit | null {
  const units = unitsOf(product);
  if (!units.length) return null;
  return (
    (label ? units.find((u) => u.unit_label.toLowerCase() === label.toLowerCase()) : undefined) ??
    units.find((u) => u.is_default) ??
    units[0]
  );
}

function rowPrice(row: OrderRow): number {
  return row.unit ? Number(row.unit.price) : row.product ? priceOf(row.product) : 0;
}

function rowUnitLabel(row: OrderRow): string {
  return row.unit?.unit_label ?? row.product?.unit ?? '';
}

function formatTZS(amount: number): string {
  return `TZS ${Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export default function ShopDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const shopId = Array.isArray(params.id) ? params.id[0] : params.id;

  const user = useAuthStore((s) => s.user);
  const addItem = useCartStore((s) => s.addItem);

  const [shop, setShop] = useState<Shop | null>(null);
  const [closureNotice, setClosureNotice] = useState<ClosureNotice | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<ShopMode>('browse');
  const [toastText, setToastText] = useState<string | null>(null);

  // Create Order state
  const [rows, setRows] = useState<OrderRow[]>([createEmptyRow(1)]);
  const [nextKey, setNextKey] = useState(2);
  const [orderStep, setOrderStep] = useState<CreateOrderStep>('entry');
  const [customerName, setCustomerName] = useState(user?.name ?? '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone ?? '');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mobile_money');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<{
    id?: number;
    transaction_code?: string;
    order_number?: string;
  } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchText.trim()), 350);
    return () => clearTimeout(t);
  }, [searchText]);

  const fetchShop = useCallback(async () => {
    if (!shopId) {
      setError('Shop not found.');
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const res = await api.get(`/shops/${shopId}`);
      setShop(res.data?.data ?? res.data);
      setClosureNotice(res.data?.closure_notice ?? null);
    } catch (err: any) {
      setShop(null);
      setError(
        err?.response?.status === 404
          ? 'This shop is currently closed, suspended, or unavailable.'
          : err?.response?.data?.message || 'Could not load shop details.'
      );
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  const fetchProducts = useCallback(async () => {
    if (!shopId) return;
    setProductsLoading(true);
    try {
      const res = await api.get(`/shops/${shopId}/products`, {
        params: {
          search: debouncedSearch || undefined,
          category_id: selectedCategoryId ?? undefined,
          per_page: 24,
        },
      });
      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      setProducts(list);
      if (Array.isArray(res.data?.categories) && categories.length === 0) {
        setCategories(res.data.categories);
      }
    } catch {
      setProducts([]);
    } finally {
      setProductsLoading(false);
      setRefreshing(false);
    }
  }, [shopId, debouncedSearch, selectedCategoryId, categories.length]);

  useEffect(() => {
    setLoading(true);
    fetchShop();
  }, [fetchShop]);

  useEffect(() => {
    if (shop) {
      fetchProducts();
    }
  }, [shop, fetchProducts]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchShop();
    fetchProducts();
  }, [fetchShop, fetchProducts]);

  const handleShareShop = async () => {
    if (!shop) return;
    const url = `https://www.mtai.co.tz/marketplace/${shop.id}`;
    try {
      await Share.share({
        title: `${shop.business_name} — M-TAI`,
        message: `Shop with ${shop.business_name} on M-TAI:\n${url}`,
        url,
      });
    } catch {
      // ignore dismissed share dialog
    }
  };

  const handleAddToCart = (product: Product) => {
    addItem(
      {
        ...product,
        price: priceOf(product),
        business: product.business ?? { id: shop!.id, name: shop!.business_name },
      },
      1
    );
    setToastText(`"${product.name}" added to cart`);
    setTimeout(() => setToastText(null), 2500);
  };

  // Create Order helpers
  const validItems = useMemo(
    () =>
      rows.filter(
        (r) => r.product && Number(r.quantity) > 0 && Number.isInteger(Number(r.quantity))
      ),
    [rows]
  );

  const loadSavedList = useCallback(
    (list: SavedOrderDetail) => {
      const base = nextKey;
      const loaded: OrderRow[] = list.items.map((it, i) => ({
        ...createEmptyRow(base + i),
        query: it.name ?? '',
        product: {
          id: it.product_id,
          name: it.name ?? '',
          price: it.unit_price ?? 0,
          selling_price: it.unit_price ?? 0,
          unit: (it as { unit_label?: string }).unit_label ?? it.unit ?? undefined,
        } as unknown as Product,
        quantity: String(it.quantity),
      }));
      loaded.push(createEmptyRow(base + loaded.length));
      setRows(loaded);
      setNextKey(base + loaded.length + 1);
    },
    [nextKey]
  );

  const grandTotal = useMemo(
    () => validItems.reduce((sum, r) => sum + rowPrice(r) * Number(r.quantity), 0),
    [validItems]
  );

  const searchCatalogForRow = useCallback(
    async (rowKey: number, term: string) => {
      const q = term.trim();
      if (!q || !shopId) {
        setRows((prev) =>
          prev.map((r) =>
            r.key === rowKey
              ? { ...r, suggestions: [], searching: false, notListed: false, dropdownOpen: false }
              : r
          )
        );
        return;
      }

      setRows((prev) =>
        prev.map((r) => (r.key === rowKey ? { ...r, searching: true, dropdownOpen: true } : r))
      );

      try {
        const res = await api.get(`/shops/${shopId}/products`, {
          params: {
            search: q,
            include_out_of_stock: 1,
            per_page: 10,
          },
        });
        const list: Product[] = Array.isArray(res.data?.data) ? res.data.data : [];
        setRows((prev) =>
          prev.map((r) =>
            r.key === rowKey
              ? {
                  ...r,
                  suggestions: list,
                  searching: false,
                  notListed: list.length === 0,
                  dropdownOpen: true,
                }
              : r
          )
        );
      } catch {
        setRows((prev) =>
          prev.map((r) => (r.key === rowKey ? { ...r, suggestions: [], searching: false } : r))
        );
      }
    },
    [shopId]
  );

  const handleRowQueryChange = (rowKey: number, text: string) => {
    setOrderError(null);
    setRows((prev) =>
      prev.map((r) =>
        r.key === rowKey ? { ...r, query: text, product: null, notListed: false } : r
      )
    );
    searchCatalogForRow(rowKey, text);
  };

  const handleSelectRowProduct = (rowKey: number, product: Product) => {
    setOrderError(null);
    setRows((prev) =>
      prev.map((r) =>
        r.key === rowKey
          ? {
              ...r,
              query: product.name,
              product,
              unit: defaultUnit(product),
              suggestions: [],
              notListed: false,
              dropdownOpen: false,
            }
          : r
      )
    );
  };

  const handleRowQuantityChange = (rowKey: number, raw: string) => {
    setOrderError(null);
    const cleaned = raw.replace(/[^0-9]/g, '');
    setRows((prev) => {
      const updated = prev.map((r) => (r.key === rowKey ? { ...r, quantity: cleaned } : r));
      const idx = updated.findIndex((r) => r.key === rowKey);
      const target = updated[idx];
      if (idx === updated.length - 1 && target?.product && Number(cleaned) > 0) {
        const newKey = nextKey;
        setNextKey((k) => k + 1);
        return [...updated, createEmptyRow(newKey)];
      }
      return updated;
    });
  };

  const handleRemoveRow = (rowKey: number) => {
    setRows((prev) => {
      const remaining = prev.filter((r) => r.key !== rowKey);
      if (remaining.length === 0) {
        const newKey = nextKey;
        setNextKey((k) => k + 1);
        return [createEmptyRow(newKey)];
      }
      return remaining;
    });
  };

  const handleSubmitCreateOrder = async () => {
    if (!shop) return;
    if (validItems.length === 0) {
      setOrderError('Select at least one listed product from this store and enter a quantity.');
      return;
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      setOrderError('Please enter your contact name and phone number.');
      return;
    }

    setSubmittingOrder(true);
    setOrderError(null);
    try {
      const res = await api.post(personalApiPath(`/shops/${shop.id}/orders`), {
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        delivery_address: deliveryAddress.trim() || undefined,
        payment_method: paymentMethod,
        items: validItems.map((r) => ({
          product_id: r.product!.id,
          quantity: Number(r.quantity),
          ...(r.unit?.id ? { product_unit_id: r.unit.id } : {}),
        })),
      });
      const body = res.data?.data ?? res.data;
      const order = (body?.orders && body.orders[0]) || body;
      setSubmittedOrder(order ?? {});
    } catch (err: any) {
      setOrderError(
        err?.response?.data?.message || 'Could not submit order. Please review your items.'
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="Shop" onBack={() => router.back()} />
        <LoadingScreen />
      </SafeAreaView>
    );
  }

  if (!shop) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="Shop Unavailable" onBack={() => router.back()} />
        <EmptyState
          icon={<MaterialIcons name="storefront" size={32} color={COLORS.gray[400]} />}
          title="Shop Unavailable"
          subtitle={error ?? 'This shop is currently closed, suspended, or unavailable.'}
          actionTitle="Browse Shops"
          onAction={() => router.replace('/shops')}
          style={styles.empty}
        />
      </SafeAreaView>
    );
  }

  const location = [shop.district, shop.region].filter(Boolean).join(', ');
  const shopCode = shop.code || shop.business_code;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header
        title={shop.business_name}
        subtitle={shopCode}
        icon="storefront"
        onBack={() => router.back()}
        rightAction={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TrustedStockButton businessId={shop.id} style={styles.headerShareBtn} />
            <TouchableOpacity
              onPress={handleShareShop}
              style={styles.headerShareBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialIcons name="share" size={20} color={COLORS.primaryDark} />
            </TouchableOpacity>
          </View>
        }
      />

      {toastText ? (
        <View style={styles.toast}>
          <MaterialIcons name="check-circle" size={16} color={COLORS.white} />
          <Text style={styles.toastText}>{toastText}</Text>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        <ClosureNoticeBanner notice={closureNotice} />
        {/* Shop Banner Card */}
        <Card style={styles.shopCard}>
          <View style={styles.shopHeaderRow}>
            <View style={styles.shopLogoBox}>
              {shop.logo_url ? (
                <Image source={{ uri: shop.logo_url }} style={styles.shopLogoImg} />
              ) : (
                <Text style={styles.shopLogoInitial}>
                  {(shop.business_name || 'S').charAt(0).toUpperCase()}
                </Text>
              )}
            </View>
            <View style={styles.shopHeaderBody}>
              <Text style={styles.shopTitle}>{shop.business_name}</Text>
              {shopCode ? (
                <View style={{ alignSelf: 'flex-start', marginTop: 4 }}>
                  <ShopCodeChip code={shopCode} shopName={shop.business_name} compact />
                </View>
              ) : null}
              <View style={styles.shopMetaRow}>
                <Badge
                  label={shop.business_category || shop.business_type || 'Shop'}
                  color={COLORS.teal[50]}
                  textColor={COLORS.primaryDark}
                  size="sm"
                />
                {location ? <Text style={styles.shopLocation}>{location}</Text> : null}
              </View>
            </View>
          </View>
        </Card>

        {/* Mode Switcher: Browse & Cart vs Create Order */}
        <SegmentTabs
          style={{ marginHorizontal: 0 }}
          tabs={[
            { key: 'browse', label: 'Browse & Cart' },
            { key: 'create_order', label: 'Create Order' },
          ]}
          value={mode}
          onChange={setMode}
        />

        {mode === 'browse' ? (
          <View style={styles.browseWrap}>
            <SearchBar
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Search products in shop..."
            />

            {categories.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.catRow}
              >
                <TouchableOpacity
                  onPress={() => setSelectedCategoryId(null)}
                  style={[styles.catChip, selectedCategoryId === null && styles.catChipActive]}
                >
                  <Text
                    style={[
                      styles.catChipText,
                      selectedCategoryId === null && styles.catChipTextActive,
                    ]}
                  >
                    All Products
                  </Text>
                </TouchableOpacity>
                {categories.map((cat) => {
                  const active = selectedCategoryId === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      onPress={() => setSelectedCategoryId(cat.id)}
                      style={[styles.catChip, active && styles.catChipActive]}
                    >
                      <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                        {cat.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}

            {productsLoading ? (
              <View style={styles.loadingBlock}>
                <ActivityIndicator size="small" color={COLORS.primary} />
              </View>
            ) : products.length === 0 ? (
              <EmptyState
                icon={<MaterialIcons name="inventory-2" size={28} color={COLORS.gray[400]} />}
                title="No products found"
                subtitle="Try a different search or category."
              />
            ) : (
              <View style={styles.grid}>
                {products.map((product) => {
                  const inStock = product.in_stock ?? Number(product.quantity) > 0;
                  const imageUri = productImageUri(product as any);
                  const price = priceOf(product);
                  const compare = Number(product.compare_at_price ?? 0);
                  const off = compare > price && price > 0 ? Math.round((1 - price / compare) * 100) : 0;
                  const rating = Number(product.rating ?? 0);
                  const ratingCount = Number(product.rating_count ?? 0);
                  return (
                    <TouchableOpacity
                      key={product.id}
                      activeOpacity={0.9}
                      style={styles.pCard}
                      testID={`shop-product-${product.id}`}
                      onPress={() =>
                        router.push({ pathname: '/product-detail', params: { id: String(product.id) } })
                      }
                    >
                      <View style={styles.pImgBox}>
                        {imageUri ? (
                          <Image source={{ uri: imageUri }} style={styles.pImg} resizeMode="cover" />
                        ) : (
                          <Text style={styles.pInitial}>{product.name.charAt(0).toUpperCase()}</Text>
                        )}
                        {off > 0 ? (
                          <View style={styles.pOff}>
                            <Text style={styles.pOffText}>-{off}%</Text>
                          </View>
                        ) : null}
                        {!inStock ? (
                          <View style={styles.pSoldOut}>
                            <Text style={styles.pSoldOutText}>Out of stock</Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.pBody}>
                        <Text style={styles.pName} numberOfLines={2}>
                          {product.name}
                        </Text>
                        <View style={styles.pRating}>
                          <MaterialIcons name="star" size={13} color={ratingCount > 0 ? STAR_COLOR : COLORS.gray[300]} />
                          {ratingCount > 0 ? (
                            <Text style={styles.pRatingText}>
                              {rating.toFixed(1)} <Text style={styles.pRatingCount}>({ratingCount})</Text>
                            </Text>
                          ) : (
                            <Text style={styles.pRatingCount}>No ratings</Text>
                          )}
                        </View>
                        <View style={styles.pFoot}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.pPrice} numberOfLines={1}>
                              {formatTZS(price)}
                            </Text>
                            {off > 0 ? (
                              <Text style={styles.pCompare} numberOfLines={1}>
                                {formatTZS(compare)}
                              </Text>
                            ) : null}
                          </View>
                          <TouchableOpacity
                            onPress={() => handleAddToCart(product)}
                            disabled={!inStock}
                            style={[styles.pAdd, !inStock && styles.pAddOff]}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            accessibilityLabel={`Add ${product.name} to cart`}
                            testID={`shop-add-${product.id}`}
                          >
                            <MaterialIcons name="add" size={20} color={inStock ? COLORS.white : COLORS.gray[400]} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        ) : submittedOrder ? (
          <Card style={styles.successCard}>
            <View style={styles.successIcon}>
              <MaterialIcons name="check-circle" size={40} color={COLORS.primaryDark} />
            </View>
            <Text style={styles.successTitle}>Order Sent to {shop.business_name}</Text>
            {submittedOrder.transaction_code || submittedOrder.order_number ? (
              <Text style={styles.successCode}>
                {submittedOrder.transaction_code ?? submittedOrder.order_number}
              </Text>
            ) : null}
            <Text style={styles.successSub}>
              Your order has been submitted. The store will confirm stock availability for each item next.
            </Text>
            <View style={styles.successActions}>
              {submittedOrder.id ? (
                <Button
                  title="View Order"
                  size="md"
                  onPress={() =>
                    router.replace({
                      pathname: '/order-detail',
                      params: { id: String(submittedOrder.id) },
                    })
                  }
                />
              ) : null}
              <Button
                title="Create Another Order"
                variant="outline"
                size="md"
                onPress={() => {
                  setSubmittedOrder(null);
                  setRows([createEmptyRow(nextKey)]);
                  setNextKey((k) => k + 1);
                  setOrderStep('entry');
                }}
              />
            </View>
          </Card>
        ) : (
          <Card style={styles.createOrderCard}>
            <View style={styles.createHeader}>
              <Text style={styles.createTitle}>Create Order · {shop.business_name}</Text>
              <Badge
                label={`${validItems.length} item${validItems.length === 1 ? '' : 's'} · ${formatTZS(grandTotal)}`}
                color={COLORS.teal[50]}
                textColor={COLORS.primaryDark}
                size="sm"
              />
            </View>
            <Text style={styles.createHint}>
              Type products listed in this store and enter quantity. Stock availability is confirmed by the store after submission.
            </Text>

            {user && shopId && orderStep === 'entry' ? (
              <SavedOrdersBar
                shopId={shopId}
                items={validItems.map((r) => ({ product_id: Number(r.product!.id), quantity: Number(r.quantity), unit_label: rowUnitLabel(r) || undefined }))}
                onLoad={loadSavedList}
                onNew={() => {
                  setRows([createEmptyRow(nextKey)]);
                  setNextKey((k) => k + 1);
                }}
              />
            ) : null}

            {orderStep === 'preview' ? (
              <View style={styles.previewWrap}>
                {validItems.map((row) => {
                  const p = row.product!;
                  const unitPrice = rowPrice(row);
                  const qty = Number(row.quantity);
                  return (
                    <View key={row.key} style={styles.previewRow}>
                      <View style={styles.previewLeft}>
                        <Text style={styles.previewName}>{p.name}</Text>
                        <Text style={styles.previewMeta}>
                          {qty} {rowUnitLabel(row) ? `${rowUnitLabel(row)} ` : ''}× {formatTZS(unitPrice)}
                        </Text>
                      </View>
                      <Text style={styles.previewTotal}>{formatTZS(unitPrice * qty)}</Text>
                      <TouchableOpacity
                        onPress={() => handleRemoveRow(row.key)}
                        style={styles.removeBtn}
                      >
                        <MaterialIcons name="delete-outline" size={20} color={COLORS.red[500]} />
                      </TouchableOpacity>
                    </View>
                  );
                })}
                <View style={styles.grandTotalRow}>
                  <Text style={styles.grandTotalLabel}>GRAND TOTAL</Text>
                  <Text style={styles.grandTotalValue}>{formatTZS(grandTotal)}</Text>
                </View>

                <Input
                  label="Contact Name"
                  value={customerName}
                  onChangeText={setCustomerName}
                  placeholder="Your full name"
                />
                <Input
                  label="Phone Number"
                  value={customerPhone}
                  onChangeText={setCustomerPhone}
                  placeholder="07XXXXXXXX"
                  keyboardType="phone-pad"
                />
                <Input
                  label="Delivery Address (optional)"
                  value={deliveryAddress}
                  onChangeText={setDeliveryAddress}
                  placeholder="Street, area or pickup note"
                />

                <Text style={styles.fieldLabel}>Payment Method</Text>
                <View style={styles.payRow}>
                  {(['mobile_money', 'cash'] as PaymentMethod[]).map((method) => (
                    <TouchableOpacity
                      key={method}
                      onPress={() => setPaymentMethod(method)}
                      style={[
                        styles.payPill,
                        paymentMethod === method && styles.payPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.payPillText,
                          paymentMethod === method && styles.payPillTextActive,
                        ]}
                      >
                        {method === 'mobile_money' ? 'Mobile Money' : 'Cash on Delivery'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.stepActions}>
                  <Button
                    title="Back to Edit"
                    variant="outline"
                    size="md"
                    onPress={() => setOrderStep('entry')}
                    style={styles.stepBtn}
                  />
                  <Button
                    title="Submit Order"
                    size="md"
                    loading={submittingOrder}
                    onPress={handleSubmitCreateOrder}
                    style={styles.stepBtn}
                  />
                </View>
              </View>
            ) : (
              <View style={styles.entryWrap}>
                <View style={styles.tableHead}>
                  <Text style={[styles.tableHeadText, { flex: 1 }]}>PRODUCT / SIZE</Text>
                  <Text style={[styles.tableHeadText, { width: 72, textAlign: 'center' }]}>
                    QTY
                  </Text>
                </View>

                {rows.map((row) => {
                  const unitPrice = rowPrice(row);
                  const units = unitsOf(row.product);
                  return (
                    <View key={row.key} style={styles.entryRowCard}>
                      <View style={styles.entryInputsRow}>
                        <TextInput
                          value={row.query}
                          onChangeText={(text) => handleRowQueryChange(row.key, text)}
                          placeholder="Type product in this store..."
                          placeholderTextColor={COLORS.gray[400]}
                          style={styles.productInput}
                        />
                        <TextInput
                          value={row.quantity}
                          onChangeText={(text) => handleRowQuantityChange(row.key, text)}
                          placeholder="Qty"
                          placeholderTextColor={COLORS.gray[400]}
                          keyboardType="numeric"
                          editable={Boolean(row.product)}
                          style={[
                            styles.qtyInput,
                            !row.product && styles.qtyInputDisabled,
                          ]}
                        />
                        {rows.length > 1 ? (
                          <TouchableOpacity
                            onPress={() => handleRemoveRow(row.key)}
                            style={styles.rowTrash}
                          >
                            <MaterialIcons name="close" size={18} color={COLORS.gray[400]} />
                          </TouchableOpacity>
                        ) : null}
                      </View>

                      {units.length > 1 ? (
                        <View style={styles.unitChips} testID="unit-chips">
                          {units.map((u) => {
                            const on = row.unit?.id === u.id;
                            return (
                              <TouchableOpacity
                                key={String(u.id)}
                                onPress={() => setRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, unit: u } : r)))}
                                style={[styles.unitChip, on && styles.unitChipOn]}
                              >
                                <Text style={[styles.unitChipText, on && styles.unitChipTextOn]}>
                                  {u.unit_label} · {formatTZS(Number(u.price))}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ) : null}

                      {row.product ? (
                        <Text style={styles.greyPrice}>
                          {formatTZS(unitPrice)}
                          {rowUnitLabel(row) ? ` / ${rowUnitLabel(row)}` : ''}
                          {row.product.in_stock === false
                            ? ' · Store will confirm availability'
                            : ''}
                        </Text>
                      ) : row.notListed ? (
                        <Text style={styles.notListedText}>Not listed in this store</Text>
                      ) : null}

                      {row.dropdownOpen && (row.searching || row.suggestions.length > 0) ? (
                        <View style={styles.suggestionsBox}>
                          {row.searching ? (
                            <Text style={styles.searchingText}>Searching store...</Text>
                          ) : (
                            row.suggestions.map((prod) => (
                              <TouchableOpacity
                                key={prod.id}
                                onPress={() => handleSelectRowProduct(row.key, prod)}
                                style={styles.suggestionItem}
                              >
                                <Text style={styles.suggestionName} numberOfLines={1}>
                                  {prod.name}
                                </Text>
                                <Text style={styles.suggestionPrice}>
                                  {formatTZS(priceOf(prod))}
                                  {prod.unit ? ` / ${prod.unit}` : ''}
                                </Text>
                              </TouchableOpacity>
                            ))
                          )}
                        </View>
                      ) : null}
                    </View>
                  );
                })}

                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <TouchableOpacity
                    onPress={() => {
                      const k = nextKey;
                      setNextKey((prev) => prev + 1);
                      setRows((prev) => [...prev, createEmptyRow(k)]);
                    }}
                    style={styles.addRowBtn}
                  >
                    <MaterialIcons name="add" size={16} color={COLORS.primaryDark} />
                    <Text style={styles.addRowText}>Add another product row</Text>
                  </TouchableOpacity>
                  <ExcelImportButton
                    shopId={shop.id}
                    onAdd={(matched) => {
                      setRows((prev) => {
                        const kept = prev.filter((r) => r.product || r.query);
                        let k = nextKey;
                        const added: OrderRow[] = matched.map((m) => ({
                          ...createEmptyRow(k++),
                          query: m.product?.name ?? '',
                          product: m.product as Product,
                          unit: m.unit?.id ? (m.unit as SellingUnit) : defaultUnit(m.product as Product, m.unit?.unit_label),
                          quantity: String(m.quantity ?? 1),
                        }));
                        const next = [...kept, ...added, createEmptyRow(k++)];
                        setNextKey(k);
                        return next;
                      });
                    }}
                  />
                </View>

                {orderStep === 'direct_submit' ? (
                  <View style={styles.directForm}>
                    <Input
                      label="Contact Name"
                      value={customerName}
                      onChangeText={setCustomerName}
                      placeholder="Your full name"
                    />
                    <Input
                      label="Phone Number"
                      value={customerPhone}
                      onChangeText={setCustomerPhone}
                      placeholder="07XXXXXXXX"
                      keyboardType="phone-pad"
                    />
                    <Input
                      label="Delivery Address (optional)"
                      value={deliveryAddress}
                      onChangeText={setDeliveryAddress}
                      placeholder="Street, area or pickup note"
                    />
                    <View style={styles.stepActions}>
                      <Button
                        title="Cancel"
                        variant="outline"
                        size="sm"
                        onPress={() => setOrderStep('entry')}
                        style={styles.stepBtn}
                      />
                      <Button
                        title="Confirm & Send"
                        size="sm"
                        loading={submittingOrder}
                        onPress={handleSubmitCreateOrder}
                        style={styles.stepBtn}
                      />
                    </View>
                  </View>
                ) : (
                  <View style={styles.stepActions}>
                    <Button
                      title="Preview Order"
                      variant="outline"
                      size="md"
                      disabled={validItems.length === 0}
                      onPress={() => setOrderStep('preview')}
                      style={styles.stepBtn}
                    />
                    <Button
                      title="Submit Without Preview"
                      size="md"
                      disabled={validItems.length === 0}
                      onPress={() => setOrderStep('direct_submit')}
                      style={styles.stepBtn}
                    />
                  </View>
                )}
              </View>
            )}
          </Card>
        )}
      </ScrollView>

      <AlertModal
        visible={orderError !== null}
        type="error"
        title="Order Error"
        message={orderError ?? ''}
        confirmText="OK"
        onConfirm={() => setOrderError(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  empty: {
    marginTop: SPACING.xl,
  },
  headerShareBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.teal[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    backgroundColor: COLORS.primaryDark,
    marginHorizontal: SPACING.md,
    marginTop: SPACING.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
  },
  toastText: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.medium,
    color: COLORS.white,
  },
  shopCard: {
    padding: SPACING.md,
  },
  shopHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  shopLogoBox: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.teal[50],
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  shopLogoImg: {
    width: 56,
    height: 56,
  },
  shopLogoInitial: {
    fontSize: FONTS.size.xxl,
    fontFamily: FONTS.bold,
    color: COLORS.primaryDark,
  },
  shopHeaderBody: {
    flex: 1,
    gap: 3,
  },
  shopTitle: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  shopSubCode: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.medium,
    color: COLORS.textLight,
  },
  shopMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 2,
  },
  shopLocation: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
    flexShrink: 1,
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 4,
    gap: 4,
    ...SHADOWS.sm,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
  },
  modeTabActive: {
    backgroundColor: COLORS.primary,
  },
  modeTabText: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.semibold,
    color: COLORS.gray[600],
  },
  modeTabTextActive: {
    color: COLORS.white,
  },
  browseWrap: {
    gap: SPACING.md,
  },
  catRow: {
    gap: SPACING.xs,
    paddingVertical: 2,
  },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  catChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  catChipText: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.medium,
    color: COLORS.gray[600],
  },
  catChipTextActive: {
    color: COLORS.white,
    fontFamily: FONTS.semibold,
  },
  loadingBlock: {
    paddingVertical: SPACING.xl,
    alignItems: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  pCard: {
    width: '48.5%',
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.gray[100],
    overflow: 'hidden',
    ...SHADOWS.sm,
  },
  pImgBox: {
    aspectRatio: 1,
    backgroundColor: COLORS.gray[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  pImg: { width: '100%', height: '100%' },
  pInitial: { fontSize: 34, fontFamily: FONTS.bold, color: COLORS.gray[300] },
  pOff: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: COLORS.text,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  pOffText: { fontFamily: FONTS.semibold, fontSize: 10, color: COLORS.white },
  pSoldOut: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pSoldOutText: {
    fontFamily: FONTS.semibold,
    fontSize: FONTS.size.xs,
    color: COLORS.gray[700],
    backgroundColor: COLORS.white,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  pBody: { padding: 10, gap: 4 },
  pName: { fontFamily: FONTS.medium, fontSize: 13, lineHeight: 18, color: COLORS.text, minHeight: 36 },
  pRating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  pRatingText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.xs, color: COLORS.text },
  pRatingCount: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.textMuted },
  pFoot: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 2 },
  pPrice: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.text },
  pCompare: {
    fontFamily: FONTS.regular,
    fontSize: 10,
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  pAdd: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pAddOff: { backgroundColor: COLORS.gray[100] },
  productTop: {
    flexDirection: 'row',
    gap: SPACING.md,
    alignItems: 'center',
  },
  productImgBox: {
    width: 72,
    height: 72,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.teal[50],
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  productImg: {
    width: 72,
    height: 72,
  },
  productInitial: {
    fontSize: FONTS.size.xl,
    fontFamily: FONTS.bold,
    color: COLORS.primaryDark,
  },
  productInfo: {
    flex: 1,
    gap: 4,
  },
  productName: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
  },
  addBtn: {
    alignSelf: 'flex-end',
  },
  createOrderCard: {
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  createHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  createTitle: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  createHint: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
    lineHeight: 18,
  },
  entryWrap: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  tableHead: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.xs,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  tableHeadText: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.bold,
    color: COLORS.textLight,
    letterSpacing: 0.5,
  },
  entryRowCard: {
    paddingVertical: SPACING.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
    gap: 4,
  },
  entryInputsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  productInput: { ...FIELD_COMPACT, flex: 1, fontSize: FONTS.size.sm },
  qtyInput: {
    width: 68,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
    textAlign: 'center',
    backgroundColor: COLORS.white,
  },
  qtyInputDisabled: {
    backgroundColor: COLORS.gray[100],
    color: COLORS.gray[400],
  },
  rowTrash: {
    padding: 4,
  },
  unitChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  unitChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: COLORS.gray[200], backgroundColor: COLORS.white },
  unitChipOn: { borderColor: COLORS.primaryDark, backgroundColor: COLORS.teal[50] },
  unitChipText: { fontSize: 12, fontFamily: FONTS.medium, color: COLORS.gray[600] },
  unitChipTextOn: { color: COLORS.primaryDark, fontFamily: FONTS.semibold },
  greyPrice: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.regular,
    color: COLORS.gray[400],
    paddingLeft: 2,
  },
  notListedText: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.medium,
    color: COLORS.error,
    paddingLeft: 2,
  },
  suggestionsBox: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    marginTop: 4,
    ...SHADOWS.sm,
  },
  searchingText: {
    padding: SPACING.sm,
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.gray[100],
  },
  suggestionName: {
    flex: 1,
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.medium,
    color: COLORS.text,
  },
  suggestionPrice: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.bold,
    color: COLORS.primaryDark,
  },
  addRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  addRowText: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.semibold,
    color: COLORS.primaryDark,
  },
  directForm: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  stepActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  stepBtn: {
    flex: 1,
  },
  previewWrap: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  previewLeft: {
    flex: 1,
  },
  previewName: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
  },
  previewMeta: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
  },
  previewTotal: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  removeBtn: {
    padding: 4,
  },
  grandTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.teal[50],
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    marginVertical: SPACING.xs,
  },
  grandTotalLabel: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  grandTotalValue: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.bold,
    color: COLORS.primaryDark,
  },
  fieldLabel: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
  },
  payRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  payPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    backgroundColor: COLORS.white,
  },
  payPillActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.teal[50],
  },
  payPillText: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.semibold,
    color: COLORS.gray[600],
  },
  payPillTextActive: {
    color: COLORS.primaryDark,
  },
  successCard: {
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  successIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.teal[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.bold,
    color: COLORS.text,
    textAlign: 'center',
  },
  successCode: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.bold,
    color: COLORS.primaryDark,
  },
  successSub: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
    textAlign: 'center',
    lineHeight: 20,
  },
  successActions: {
    width: '100%',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
});
