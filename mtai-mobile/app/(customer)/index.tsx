import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { productImageUri } from '../../src/utils/image';
import { OrdersSummaryCard, ProductRail, ShopRail } from '../../src/components/customer/HomeRails';
import Gradient from '../../src/components/transport/Gradient';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import api from '../../src/api/client';
import { Product, Shop } from '../../src/api/types';
import ShopCard from '../../src/components/ShopCard';
import AlertModal from '../../src/components/AlertModal';
import Avatar from '../../src/components/Avatar';
import Badge from '../../src/components/Badge';
import Button from '../../src/components/Button';
import EmptyState from '../../src/components/EmptyState';
import PriceTag from '../../src/components/PriceTag';
import SearchBar from '../../src/components/SearchBar';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../src/constants/theme';
import { useAuthStore } from '../../src/store/authStore';
import { useCartStore } from '../../src/store/cartStore';
import { FIELD } from '../../src/constants/inputStyle';

const PLACEHOLDER_COLORS = ['#0FAE8C', '#2F80ED', '#F2994A', '#EB5757', '#9B51E0', '#27AE60'];
const SEARCH_DEBOUNCE_MS = 400;

const TRUST_ITEMS = [
  { icon: 'local-shipping' as const, label: 'Get Fast' },
  { icon: 'verified-user' as const, label: 'Secure Payment' },
  { icon: 'support-agent' as const, label: '24/7 Support' },
  { icon: 'autorenew' as const, label: 'Easy Returns' },
];

const BANNER_FALLBACKS = [
  {
    url: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=80',
    title: 'Fresh produce\ndelivered daily',
    subtitle: 'Farm-fresh fruits & veggies at your door.',
  },
  {
    url: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=80',
    title: 'Groceries\nyou can trust',
    subtitle: 'Quality pantry staples for the whole family.',
  },
  {
    url: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=900&q=80',
    title: 'Everyday\nkitchen essentials',
    subtitle: 'Everything for your home, delivered fast.',
  },
  {
    url: 'https://images.unsplash.com/photo-1610348725531-843dff563e2c?auto=format&fit=crop&w=900&q=80',
    title: 'Shop fresh\nthis week',
    subtitle: 'New arrivals & unbeatable deals inside.',
  },
  {
    url: 'https://images.unsplash.com/photo-1606787366850-de6330128bfc?auto=format&fit=crop&w=900&q=80',
    title: 'Hot deals\njust for you',
    subtitle: 'Save big on your favorite products today.',
  },
];

const CATEGORY_ACCENTS = ['#0FAE8C', '#2F80ED', '#F2994A', '#EB5757', '#9B51E0', '#27AE60'];

type StockStatus = {
  label: string;
  color: string;
  textColor?: string;
};

function getStockStatus(quantity: number): StockStatus {
  if (quantity <= 0) return { label: 'Out of stock', color: COLORS.red[500] };
  if (quantity <= 5) return { label: `Low stock · ${quantity}`, color: COLORS.warning };
  return { label: 'In stock', color: COLORS.green[100], textColor: COLORS.primaryDark };
}

function stockOf(product: Product): number {
  const raw = product.quantity ?? (product as any)?.stock_quantity;
  // Public listings hide exact quantities and send in_stock instead; the store confirms after ordering.
  if ((raw === undefined || raw === null) && typeof (product as any)?.in_stock === 'boolean') {
    return (product as any).in_stock ? 9999 : 0;
  }
  const value = Number(raw ?? 0);
  return Number.isNaN(value) ? 0 : value;
}

function priceOf(product: Product): number {
  const price = Number(product.price ?? 0);
  if (price > 0) return price;
  const selling = Number((product as any)?.selling_price ?? 0);
  if (selling > 0) return selling;
  return Number((product as any)?.retail_price ?? 0);
}

function placeholderColor(seed: number): string {
  return PLACEHOLDER_COLORS[Math.abs(seed) % PLACEHOLDER_COLORS.length];
}

function categoryAccent(seed: number): string {
  return CATEGORY_ACCENTS[Math.abs(seed) % CATEGORY_ACCENTS.length];
}

function categoryIcon(name: string): keyof typeof MaterialIcons.glyphMap {
  const n = (name || '').toLowerCase();
  if (n.includes('groc') || n.includes('food') || n.includes('produc')) return 'storefront';
  if (n.includes('fruit') || n.includes('veget') || n.includes('fresh')) return 'eco';
  if (n.includes('drink') || n.includes('bever')) return 'local-drink';
  if (n.includes('baker') || n.includes('bread')) return 'bakery-dining';
  if (n.includes('dairy') || n.includes('milk')) return 'local-cafe';
  if (n.includes('cloth') || n.includes('fashion') || n.includes('apparel')) return 'checkroom';
  if (n.includes('elect') || n.includes('gadget')) return 'devices';
  if (n.includes('home') || n.includes('house')) return 'home';
  if (n.includes('beaut') || n.includes('cosmetic')) return 'spa';
  if (n.includes('health') || n.includes('pharm')) return 'medical-services';
  if (n.includes('station') || n.includes('office')) return 'inventory-2';
  if (n.includes('all')) return 'apps';
  return 'category';
}

function formatPrice(amount: number): string {
  const withSeparators = Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `TZS ${withSeparators}`;
}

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

export default function CustomerHomeScreen() {
  const router = useRouter();
  const cartCount = useCartStore((s) => s.items.reduce((sum, i) => sum + i.quantity, 0));
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [menuError, setMenuError] = useState<string | null>(null);

  // ShopLink is the default: customers reach a shop by name or Shop Code first.
  const [searchMode, setSearchMode] = useState<SearchMode>('shops');
  const [shopResults, setShopResults] = useState<Shop[]>([]);
  const [shopSearching, setShopSearching] = useState(false);
  const [shopSearchError, setShopSearchError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');
  const [filteredProducts, setFilteredProducts] = useState<Product[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const requestSeqRef = useRef(0);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const userName = useMemo(() => {
    const name = user?.name?.trim() ?? '';
    if (name) return name;
    return 'Shopper';
  }, [user]);


  const filterCount = (selectedCategoryId !== null ? 1 : 0);

  const displayProducts = useMemo(() => {
    if (!filteredProducts) return products;
    return filteredProducts;
  }, [filteredProducts, products]);

  const applyPriceFilter = useCallback(() => {
    const min = priceMin ? Number(priceMin) : null;
    const max = priceMax ? Number(priceMax) : null;
    const filtered = products.filter((p) => {
      if (min !== null && priceOf(p) < min) return false;
      if (max !== null && priceOf(p) > max) return false;
      return true;
    });
    setFilteredProducts(filtered);
    setFilterOpen(false);
  }, [products, priceMin, priceMax]);

  const clearPriceFilter = useCallback(() => {
    setPriceMin('');
    setPriceMax('');
    setFilteredProducts(null);
    setFilterOpen(false);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(searchText.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchText]);

  const mergeCategories = useCallback((list: Product[]) => {
    setCategories((prev) => {
      const map = new Map<number, string>();
      prev.forEach((c) => map.set(c.id, c.name));
      list.forEach((p) => {
        if (p.category?.name && p.category.id && !map.has(p.category.id)) {
          map.set(p.category.id, p.category.name);
        }
      });
      return Array.from(map.entries())
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name));
    });
  }, []);

  const productSearch = searchMode === 'products' ? searchQuery : '';

  const fetchProducts = useCallback(
    async (targetPage: number, mode: 'replace' | 'append') => {
      requestSeqRef.current += 1;
      const requestId = requestSeqRef.current;
      if (mode === 'replace') setError(null);
      try {
        const res = await api.get('/shop/products', {
          params: {
            search: productSearch || undefined,
            category_id: selectedCategoryId ?? undefined,
            page: targetPage,
          },
        });
        if (requestId !== requestSeqRef.current) return;
        const result = normalizePaginated<Product>(res.data);
        setPage(result.currentPage);
        setLastPage(result.lastPage);
        mergeCategories(result.items);
        setProducts((prev) =>
          mode === 'append' && result.currentPage > 1
            ? [...prev, ...result.items]
            : result.items
        );
        setError(null);
      } catch (err: any) {
        if (requestId !== requestSeqRef.current) return;
        if (mode === 'replace') {
          setProducts([]);
          setError(
            err?.response?.data?.message ||
              err?.message ||
              'Something went wrong while loading products.'
          );
        }
      } finally {
        if (requestId === requestSeqRef.current) {
          setInitialLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
        }
      }
    },
    [productSearch, selectedCategoryId, mergeCategories]
  );

  const showShopResults = searchMode === 'shops' && searchQuery.length > 0;

  const searchShops = useCallback(async (q: string) => {
    const res = await api.get('/shops/search', { params: { q, page: 1 } });
    return (Array.isArray(res.data?.data) ? res.data.data : []) as Shop[];
  }, []);

  useEffect(() => {
    if (!showShopResults) {
      setShopResults([]);
      setShopSearchError(null);
      return;
    }
    let cancelled = false;
    setShopSearching(true);
    setShopSearchError(null);
    searchShops(searchQuery)
      .then((list) => !cancelled && setShopResults(list))
      .catch((err: any) => {
        if (cancelled) return;
        setShopResults([]);
        setShopSearchError(err?.response?.data?.message || 'Could not search shops.');
      })
      .finally(() => !cancelled && setShopSearching(false));
    return () => {
      cancelled = true;
    };
  }, [showShopResults, searchQuery, searchShops]);

  const openShop = useCallback(
    (id: number) => router.push({ pathname: '/shop-detail', params: { id: String(id) } }),
    [router]
  );

  /** Submitting a valid Shop Code opens that shop straight away. */
  const handleSearchSubmit = useCallback(async () => {
    const q = searchText.trim();
    if (searchMode !== 'shops' || !q) return;
    try {
      const list = await searchShops(q);
      const exact = list.find((sh) => String(sh.code || sh.business_code || '').toLowerCase() === q.toLowerCase());
      if (exact) openShop(exact.id);
      else setSearchQuery(q);
    } catch {
      setSearchQuery(q);
    }
  }, [searchText, searchMode, searchShops, openShop]);

  useEffect(() => {
    setInitialLoading(true);
    fetchProducts(1, 'replace');
  }, [fetchProducts]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchProducts(1, 'replace');
  }, [fetchProducts]);

  const handleLoadMore = useCallback(() => {
    if (loadingMore || refreshing || initialLoading || page >= lastPage || error) return;
    setLoadingMore(true);
    fetchProducts(page + 1, 'append');
  }, [loadingMore, refreshing, initialLoading, page, lastPage, error, fetchProducts]);

  const handleSelectCategory = useCallback((id: number | null) => {
    setSelectedCategoryId(id);
  }, []);

  const handleRetry = useCallback(() => {
    setInitialLoading(true);
    fetchProducts(1, 'replace');
  }, [fetchProducts]);

  const openProduct = useCallback(
    (product: Product) => {
      router.push({ pathname: '/product-detail', params: { id: String(product.id) } });
    },
    [router]
  );

  const isOnSale = (p: Product) => (p.compare_at_price ?? 0) > priceOf(p);

  const handleShare = useCallback(async (item: Product) => {
    const shopName = item.business?.name || 'M-TAI seller';
    const message = `${item.name}\n${await formatPrice(priceOf(item))} from ${shopName} on M-TAI.`;
    try {
      await Share.share({ message, title: item.name });
    } catch {
      // silently ignore share dismissal/cancel
    }
  }, []);

  const renderProductCard = useCallback(
    ({ item }: { item: Product }) => {
      const stock = getStockStatus(stockOf(item));
      const imageUri = productImageUri(item as any);
      const sale = isOnSale(item);
      const shopName = item.business?.name || 'M-TAI Seller';
      const outOfStock = stockOf(item) <= 0;
      return (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => openProduct(item)}
          style={styles.poster}
          testID="feed-poster"
        >
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <>
              <View style={[StyleSheet.absoluteFill, { backgroundColor: placeholderColor(item.id) }]} />
              <Gradient colors={['rgba(255,255,255,0.18)', 'rgba(0,0,0,0.25)']} angle="diagonal" />
              <View style={styles.posterIcon}>
                <MaterialIcons name="shopping-bag" size={44} color="rgba(255,255,255,0.85)" />
              </View>
            </>
          )}
          <Gradient colors={['rgba(5,8,20,0.45)', 'rgba(5,8,20,0)', 'rgba(5,8,20,0.25)', 'rgba(5,8,20,0.92)']} stops={[0, 0.28, 0.55, 1]} />

          <View style={styles.posterTop}>
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={!item.business?.id}
              onPress={() =>
                item.business?.id &&
                router.push({ pathname: '/shop-detail', params: { id: String(item.business.id) } })
              }
              style={styles.posterShop}
            >
              <View style={styles.posterShopAvatar}>
                <Text style={styles.posterShopInitial}>{shopName.charAt(0).toUpperCase()}</Text>
              </View>
              <Text style={styles.posterShopName} numberOfLines={1}>{shopName}</Text>
              <MaterialIcons name="verified" size={12} color="#7DD3FC" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => handleShare(item)}
              style={styles.posterShare}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialIcons name="share" size={15} color={COLORS.white} />
            </TouchableOpacity>
          </View>

          {sale || outOfStock ? (
            <View style={[styles.posterTag, outOfStock ? styles.posterTagSold : null]}>
              <Text style={styles.posterTagText}>{outOfStock ? 'SOLD OUT' : 'SALE'}</Text>
            </View>
          ) : null}

          <View style={styles.posterBottom}>
            {item.category?.name ? (
              <Text style={styles.posterCategory} numberOfLines={1}>{item.category.name.toUpperCase()}</Text>
            ) : null}
            <Text style={styles.posterName} numberOfLines={2}>{item.name}</Text>
            <View style={styles.posterPriceRow}>
              <Text style={styles.posterPrice}>TZS {Number(priceOf(item) || 0).toLocaleString()}</Text>
              <View style={[styles.stockDot, { backgroundColor: outOfStock ? COLORS.red[500] : stock.color }]} />
            </View>
          </View>
        </TouchableOpacity>
      );
    },
    [openProduct, handleShare]
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.listHeader}>
        <View style={styles.trustRow}>
          {TRUST_ITEMS.map((item) => (
            <View key={item.label} style={styles.trustItem}>
              <View style={styles.trustIconWrap}>
                <MaterialIcons name={item.icon} size={16} color={COLORS.primaryDark} />
              </View>
              <Text style={styles.trustLabel} numberOfLines={1}>
                {item.label}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {searchQuery ? 'Search Results' : productGridLabel(products.length)}
          </Text>
          <View style={styles.sectionRight}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => router.push('/shops')}
              style={styles.browseShopsPill}
            >
              <MaterialIcons name="storefront" size={14} color={COLORS.primaryDark} />
              <Text style={styles.browseShopsText}>Browse Shops</Text>
            </TouchableOpacity>
            {!initialLoading && !error ? (
              <Text style={styles.sectionCount}>
                {products.length} item{products.length === 1 ? '' : 's'}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    ),
    [searchQuery, products.length, initialLoading, error]
  );

  const listFooter = useMemo(() => {
    if (!loadingMore) return null;
    return (
      <View style={styles.footer}>
        <ActivityIndicator size="small" color={COLORS.primary} />
      </View>
    );
  }, [loadingMore]);

  const listEmpty = useMemo(() => {
    if (initialLoading || loadingMore) return null;
    if (error) {
      return (
        <EmptyState
          title="Failed to load products"
          subtitle={error}
          actionTitle="Try Again"
          onAction={handleRetry}
          style={styles.empty}
        />
      );
    }
    return (
      <EmptyState
        title={searchQuery || selectedCategoryId !== null ? 'No products found' : 'No products yet'}
        subtitle={
          searchQuery || selectedCategoryId !== null
            ? 'Try a different search or category.'
            : 'Check back soon — new products are on the way.'
        }
        actionTitle={searchQuery || selectedCategoryId !== null ? 'Clear Filters' : undefined}
        onAction={
          searchQuery || selectedCategoryId !== null
            ? () => {
                setSearchText('');
                setSelectedCategoryId(null);
              }
            : undefined
        }
        style={styles.empty}
      />
    );
  }, [initialLoading, loadingMore, error, searchQuery, selectedCategoryId, handleRetry]);

  const categoryChips = useMemo(() => {
    const list = [{ name: 'All', id: null as number | null }, ...categories];
    return list.map((c) => {
      const active = selectedCategoryId === c.id;
      const icon = c.id !== null ? categoryIcon(c.name) : 'apps';
      return (
        <TouchableOpacity
          key={c.name || 'all'}
          activeOpacity={0.8}
          style={[styles.trustItem, styles.catTouchable]}
          onPress={() => handleSelectCategory(c.id)}
        >
          <View
            style={[
              styles.trustIconWrap,
              active && styles.catIconWrapActive,
            ]}
          >
            <MaterialIcons
              name={icon}
              size={16}
              color={active ? '#FFFFFF' : COLORS.primaryDark}
            />
          </View>
          <Text
            style={[styles.trustLabel, active && styles.catTileTextActive]}
            numberOfLines={1}
          >
            {c.name}
          </Text>
        </TouchableOpacity>
      );
    });
  }, [categories, selectedCategoryId, handleSelectCategory]);

  // Movie-style rail: products with photos first.
  const topPicks = useMemo(
    () => [...products].sort((a, b) => Number(!!productImageUri(b as any)) - Number(!!productImageUri(a as any))).slice(0, 10),
    [products]
  );

  const bannerSlides = useMemo(() => {
    const withImages: { url: string | null; title: string; subtitle: string }[] = [];
    for (const p of products) {
      const url = productImageUri(p as any);
      if (url) {
        withImages.push({
          url,
          title: p.name.length > 26 ? p.name.slice(0, 26) + '…' : p.name,
          subtitle: p.business?.name ?? TAGLINE,
        });
      }
      if (withImages.length >= 5) break;
    }
    if (withImages.length >= 3) return withImages;
    return BANNER_FALLBACKS.map((b) => ({ ...b }));
  }, [products]);

  const performLogout = async () => {
    setConfirmLogout(false);
    setLoggingOut(true);
    try {
      await logout();
      router.replace('/(auth)/login');
    } catch {
      setMenuError('Failed to log out. Please try again.');
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.homeHeader}>
        <View style={styles.avatarCircle}>
          <MaterialIcons name="person" size={24} color={COLORS.primaryDark} />
        </View>
        <View style={styles.homeHeaderText}>
          <Text style={styles.greeting} numberOfLines={1}>{greeting}</Text>
          <Text style={styles.userName} numberOfLines={1}>{userName}</Text>
          <Text style={styles.tagline} numberOfLines={1}>{TAGLINE}</Text>
        </View>
        <View style={styles.homeHeaderActions}>
          <TouchableOpacity
            activeOpacity={0.7}
            style={styles.dotsButton}
            onPress={() => setConfirmLogout(true)}
            hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
          >
            <MaterialIcons name="more-horiz" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            style={styles.cartButton}
            onPress={() => router.push('/cart')}
            hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
          >
            <MaterialIcons name="shopping-bag" size={22} color={COLORS.primaryDark} />
            {cartCount > 0 ? (
              <View style={styles.cartCount}>
                <Text style={styles.cartCountText}>{cartCount > 99 ? '99+' : cartCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.searchWrap}>
        <View style={styles.searchBox}>
          <SearchBar
            value={searchText}
            onChangeText={setSearchText}
            onSubmitEditing={handleSearchSubmit}
            placeholder={searchMode === 'shops' ? 'Search shop name or Shop Code…' : 'Search products…'}
            style={styles.searchBarInner}
          />
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.searchFilterIcon}
            onPress={() => setFilterOpen(true)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <MaterialIcons name="tune" size={20} color={COLORS.primaryDark} />
          </TouchableOpacity>
        </View>
      </View>

      {showShopResults ? null : (
        <View style={styles.staticCategories}>
          <ScrollCategories chips={categoryChips} />
        </View>
      )}

      <FilterSheetModal
        visible={filterOpen}
        searchMode={searchMode}
        onChangeMode={(m) => {
          setSearchMode(m);
          setFilteredProducts(null);
        }}
        priceMin={priceMin}
        priceMax={priceMax}
        onChangeMin={setPriceMin}
        onChangeMax={setPriceMax}
        onApply={applyPriceFilter}
        onClear={clearPriceFilter}
        onClose={() => setFilterOpen(false)}
      />

      {showShopResults ? (
        <FlatList
          key="shop-results"
          data={shopResults}
          keyExtractor={(item) => `shop-${item.id}`}
          renderItem={({ item }) => <ShopCard item={item} onPress={() => openShop(item.id)} />}
          contentContainerStyle={styles.shopResultsContent}
          ListHeaderComponent={
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Shops</Text>
              <TouchableOpacity activeOpacity={0.75} onPress={() => router.push('/shops')} style={styles.browseShopsPill}>
                <MaterialIcons name="storefront" size={14} color={COLORS.primaryDark} />
                <Text style={styles.browseShopsText}>Browse Shops</Text>
              </TouchableOpacity>
            </View>
          }
          ListEmptyComponent={
            shopSearching ? (
              <View style={styles.footer}>
                <ActivityIndicator size="small" color={COLORS.primary} />
              </View>
            ) : (
              <EmptyState
                icon={<MaterialIcons name="storefront" size={32} color={COLORS.gray[400]} />}
                title="No shop found"
                subtitle={shopSearchError ?? `Nothing matches "${searchQuery}". Check the Shop Code, or search products instead.`}
                actionTitle="Search products"
                onAction={() => setSearchMode('products')}
              />
            )
          }
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        />
      ) : (
      <FlatList
        key="product-feed"
        data={displayProducts}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderProductCard}
        numColumns={2}
        columnWrapperStyle={styles.posterRow}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View>
            <BannerCarousel slides={bannerSlides} />
            {!searchQuery && selectedCategoryId == null ? (
              <>
                <OrdersSummaryCard />
                <ProductRail title="Top picks for you" products={topPicks} onOpen={openProduct} />
                <ShopRail />
              </>
            ) : null}
            {listHeader}
          </View>
        }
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
      )}

      <AlertModal
        visible={confirmLogout}
        type="warning"
        title="Do you want to exit?"
        message="You will be logged out of your account."
        confirmText="Yes"
        cancelText="No"
        onConfirm={performLogout}
        onCancel={() => setConfirmLogout(false)}
      />
      <AlertModal
        visible={menuError !== null}
        type="error"
        title="Error"
        message={menuError ?? ''}
        confirmText="OK"
        onConfirm={() => setMenuError(null)}
      />
    </SafeAreaView>
  );
}

function BannerCarousel({ slides }: { slides: { url: string | null; title: string; subtitle: string }[] }) {
  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const width = Dimensions.get('window').width - LIST_PADDING * 2;

  const goTo = useCallback((i: number) => {
    const target = ((i % slides.length) + slides.length) % slides.length;
    scrollRef.current?.scrollTo({ x: target * width, animated: true });
    setIndex(target);
  }, [slides.length, width]);

  useEffect(() => {
    if (slides.length < 2) return;
    timerRef.current = setInterval(() => {
      setIndex((prev) => {
        const next = (prev + 1) % slides.length;
        scrollRef.current?.scrollTo({ x: next * width, animated: true });
        return next;
      });
    }, 4000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [slides.length, width]);

  useEffect(() => {
    setIndex(0);
    scrollRef.current?.scrollTo({ x: 0, animated: false });
  }, [slides]);

  if (!slides || slides.length === 0) return null;

  return (
    <View style={styles.bannerWrap}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.x / width);
          if (i !== index) setIndex(i);
        }}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => {
          if (timerRef.current) clearInterval(timerRef.current);
        }}
        onScrollEndDrag={() => {
          if (slides.length > 1 && timerRef.current === null) {
            timerRef.current = setInterval(() => {
              setIndex((prev) => {
                const next = (prev + 1) % slides.length;
                scrollRef.current?.scrollTo({ x: next * width, animated: true });
                return next;
              });
            }, 4000);
          }
        }}
      >
        {slides.map((slide, i) => (
          <View key={i} style={[styles.bannerSlide, { width }]}>
            {slide.url ? (
              <Image source={{ uri: slide.url }} style={styles.bannerImage} resizeMode="cover" />
            ) : (
              <View style={[styles.bannerImage, styles.bannerImageFallback]} />
            )}
            <Gradient colors={["rgba(0,0,0,0.02)", "rgba(0,0,0,0.18)", "rgba(0,0,0,0.72)"]} stops={[0, 0.35, 1]} angle="vertical" />
            <Text style={styles.bannerEyebrow}>M-TAI • FEATURED</Text>
            <Text style={styles.bannerTitle}>{slide.title}</Text>
            <Text style={styles.bannerSubtitle}>{slide.subtitle}</Text>
          </View>
        ))}
      </ScrollView>
      {slides.length > 1 && (
        <View style={styles.bannerDots}>
          {slides.map((_, i) => (
            <View key={i} style={[styles.bannerDot, i === index && styles.bannerDotActive]} />
          ))}
        </View>
      )}
    </View>
  );
}

type SearchMode = 'shops' | 'products';
const TAGLINE = 'Buy · Sell · Connect · Manage · Grow';
const SEARCH_MODES: { key: SearchMode; label: string; hint: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { key: 'shops', label: 'Shops', hint: 'Name or Shop Code', icon: 'storefront' },
  { key: 'products', label: 'Products', hint: 'Across all shops', icon: 'shopping-bag' },
];

function FilterSheetModal({
  visible,
  searchMode,
  onChangeMode,
  priceMin,
  priceMax,
  onChangeMin,
  onChangeMax,
  onApply,
  onClear,
  onClose,
}: {
  visible: boolean;
  searchMode: SearchMode;
  onChangeMode: (m: SearchMode) => void;
  priceMin: string;
  priceMax: string;
  onChangeMin: (v: string) => void;
  onChangeMax: (v: string) => void;
  onApply: () => void;
  onClear: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.sheetBackdrop}>
        <TouchableOpacity
          style={styles.sheetBackdropTouch}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={styles.sheetCard}>
          <View style={styles.sheetHandle} />
          <View style={styles.filterSheetHeader}>
            <Text style={styles.filterSheetTitle}>Search & Filter</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <MaterialIcons name="close" size={22} color={COLORS.gray[600]} />
            </TouchableOpacity>
          </View>

          <Text style={styles.filterLabel}>Search in</Text>
          <View style={styles.modeRow}>
            {SEARCH_MODES.map((m) => {
              const on = searchMode === m.key;
              return (
                <TouchableOpacity
                  key={m.key}
                  testID={`search-mode-${m.key}`}
                  activeOpacity={0.85}
                  onPress={() => onChangeMode(m.key)}
                  style={[styles.modeCard, on && styles.modeCardOn]}
                >
                  <View style={[styles.modeIcon, on && styles.modeIconOn]}>
                    <MaterialIcons name={m.icon} size={18} color={on ? COLORS.white : COLORS.primaryDark} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.modeLabel, on && { color: COLORS.primaryDark }]}>{m.label}</Text>
                    <Text style={styles.modeHint} numberOfLines={2}>{m.hint}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.filterLabel}>Price Range (TZS) · products</Text>
          <View style={styles.priceRowInputs}>
            <View style={styles.priceInputWrap}>
              <Text style={styles.priceInputPrefix}>Min</Text>
              <TextInput
                style={styles.priceInput}
                value={priceMin}
                onChangeText={onChangeMin}
                placeholder="0"
                keyboardType="numeric"
                placeholderTextColor={COLORS.gray[400]}
              />
            </View>
            <View style={styles.priceInputWrap}>
              <Text style={styles.priceInputPrefix}>Max</Text>
              <TextInput
                style={styles.priceInput}
                value={priceMax}
                onChangeText={onChangeMax}
                placeholder="Any"
                keyboardType="numeric"
                placeholderTextColor={COLORS.gray[400]}
              />
            </View>
          </View>

          <View style={styles.filterActions}>
            <TouchableOpacity style={styles.clearButton} onPress={onClear} activeOpacity={0.8}>
              <Text style={styles.clearButtonText}>Clear</Text>
            </TouchableOpacity>
            <Button title="Apply" onPress={onApply} size="md" style={styles.applyButton} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function ScrollCategories({ chips }: { chips: React.ReactNode[] }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipRow}
      style={styles.chipWrap}
    >
      {chips}
    </ScrollView>
  );
}

function productGridLabel(count: number): string {
  if (count === 0) return 'Explore';
  return 'For You';
}

const CARD_GAP = SPACING.md;
const LIST_PADDING = SPACING.md;

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  homeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: LIST_PADDING,
    paddingTop: SPACING.sm + 4,
    paddingBottom: SPACING.xs,
    backgroundColor: COLORS.background,
  },
  homeHeaderText: {
    flex: 1,
    marginLeft: SPACING.sm,
    marginRight: SPACING.sm,
    justifyContent: 'center',
  },
  greeting: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
  },
  userName: {
    fontSize: FONTS.size.xxl,
    fontFamily: FONTS.bold,
    color: COLORS.text,
    marginTop: 2,
    flexShrink: 1,
  },
  tagline: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
    marginTop: 2,
  },
  homeHeaderActions: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 2,
  },
  dotsButton: {
    width: 26,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.teal[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: FONTS.size.xl,
    fontFamily: FONTS.bold,
    color: COLORS.primaryDark,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    overflow: 'hidden',
    height: 46,
  },
  searchBarInner: {
    flex: 1,
    borderWidth: 0,
    backgroundColor: 'transparent',
    borderRadius: 0,
  },
  searchFilterIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderLeftColor: COLORS.gray[200],
  },
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetBackdropTouch: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
  },
  sheetCard: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xl,
    ...SHADOWS.md,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.gray[300],
    marginBottom: SPACING.md,
  },
  filterSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  modeRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md },
  modeCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: COLORS.gray[200],
    backgroundColor: COLORS.white,
  },
  modeCardOn: { borderColor: COLORS.primary, backgroundColor: COLORS.teal[50] },
  modeIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  modeIconOn: { backgroundColor: COLORS.primary },
  modeLabel: { fontSize: FONTS.size.md, fontFamily: FONTS.semibold, color: COLORS.text },
  modeHint: { fontSize: FONTS.size.xs, fontFamily: FONTS.regular, color: COLORS.textLight },
  shopResultsContent: { paddingHorizontal: LIST_PADDING, paddingBottom: 140, gap: SPACING.md },
  filterSheetTitle: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  filterLabel: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.semibold,
    color: COLORS.textLight,
    marginBottom: SPACING.sm,
  },
  priceRowInputs: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  priceInputWrap: { ...FIELD, flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 0, paddingHorizontal: 16 },

  priceInputPrefix: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.semibold,
    color: COLORS.gray[500],
    marginRight: SPACING.xs,
  },
  priceInput: { flex: 1, minWidth: 0, fontFamily: FONTS.regular, fontSize: FONTS.size.md, color: COLORS.text, paddingVertical: 12, marginLeft: 8, ...(FIELD.outlineStyle ? { outlineStyle: 'none' } : null) } as any,
  filterActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: SPACING.lg,
  },
  clearButton: {
    paddingVertical: SPACING.sm + 4,
    paddingHorizontal: SPACING.lg,
  },
  clearButtonText: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.semibold,
    color: COLORS.primaryDark,
  },
  applyButton: {
    flex: 1,
    marginLeft: SPACING.sm,
  },
  bannerWrap: {
    minHeight: 210,
    marginHorizontal: LIST_PADDING,
    marginTop: SPACING.sm,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    ...SHADOWS.md,
  },
  bannerSlide: {
    minHeight: 210,
    justifyContent: 'flex-end',
    padding: SPACING.lg,
    paddingTop: SPACING.xl,
    backgroundColor: COLORS.primaryDark,
  },
  bannerImage: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.primaryDark,
  },
  bannerImageFallback: {
    backgroundColor: COLORS.primary,
  },

  bannerEyebrow: {
    color: COLORS.white,
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.bold,
    letterSpacing: 1.5,
    marginBottom: SPACING.xs,
  },
  bannerTitle: {
    color: COLORS.white,
    fontSize: 24,
    fontFamily: FONTS.bold,
    lineHeight: 29,
  },
  bannerSubtitle: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.regular,
    marginTop: SPACING.xs,
    maxWidth: 280,
  },
  bannerDots: {
    position: 'absolute',
    right: SPACING.md,
    bottom: SPACING.sm,
    flexDirection: 'row',
    gap: 5,
  },
  bannerDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
  bannerDotActive: {
    backgroundColor: COLORS.white,
    width: 18,
  },
  searchWrap: {
    paddingHorizontal: LIST_PADDING,
    paddingVertical: SPACING.md,
  },
  staticCategories: {
    paddingBottom: SPACING.md,
    backgroundColor: COLORS.background,
  },
  chipWrap: {
    paddingBottom: SPACING.xs,
  },
  chipRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingHorizontal: LIST_PADDING,
  },
  catIconWrapActive: {
    backgroundColor: COLORS.primaryDark,
  },
  catTouchable: {
    flex: undefined,
    width: 64,
  },
  catTileTextActive: {
    color: COLORS.primaryDark,
    fontFamily: FONTS.semibold,
  },
  trustRow: {
    flexDirection: 'row',
    marginHorizontal: LIST_PADDING,
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
    gap: SPACING.sm,
  },
  trustItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  trustIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.teal[50],
    justifyContent: 'center',
    alignItems: 'center',
  },
  trustLabel: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.medium,
    color: COLORS.textLight,
    textAlign: 'center',
  },
  listHeader: {
    paddingBottom: SPACING.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: LIST_PADDING,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md - CARD_GAP / 2,
  },
  sectionTitle: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  sectionCount: {
    fontSize: FONTS.size.sm,
    color: COLORS.textLight,
    fontFamily: FONTS.regular,
  },
  sectionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  browseShopsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.teal[50],
  },
  browseShopsText: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.semibold,
    color: COLORS.primaryDark,
  },
  postShopTouchable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  column: {
    gap: CARD_GAP,
    paddingHorizontal: LIST_PADDING,
    marginBottom: CARD_GAP,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    marginHorizontal: LIST_PADDING,
    marginBottom: SPACING.lg,
    ...SHADOWS.md,
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: SPACING.sm + 2,
  },
  shopAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.teal[100],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm + 2,
  },
  shopAvatarText: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.bold,
    color: COLORS.primaryDark,
  },
  shopInfo: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  shopNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  shopName: {
    flexShrink: 1,
    fontSize: FONTS.size.md,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
  },
  shopCategory: {
    fontSize: FONTS.size.xs,
    color: COLORS.textLight,
    marginTop: 1,
  },
  shareBtn: {
    padding: 6,
  },
  imageBox: {
    height: 260,
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imageInitial: {
    fontSize: FONTS.size.xxxl,
    fontFamily: FONTS.bold,
    color: COLORS.white,
  },
  saleTag: {
    position: 'absolute',
    top: SPACING.sm,
    left: SPACING.sm,
    backgroundColor: COLORS.error,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  saleTagText: {
    color: COLORS.white,
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.bold,
    letterSpacing: 0.5,
  },
  soldOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  soldText: {
    color: COLORS.white,
    fontFamily: FONTS.bold,
    fontSize: FONTS.size.md,
  },
  cardBody: {
    padding: SPACING.sm + 4,
    gap: SPACING.xs,
  },
  category: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.semibold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: COLORS.primaryDark,
  },
  name: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
    lineHeight: 22,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.xs,
  },
  cartButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.teal[50],
  },
  cartCount: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.error,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  cartCountText: {
    color: COLORS.white,
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.bold,
  },
  posterRow: { gap: SPACING.sm + 4, paddingHorizontal: LIST_PADDING, marginBottom: SPACING.sm + 4 },
  poster: {
    flex: 1,
    aspectRatio: 0.66,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    backgroundColor: COLORS.gray[200],
    ...SHADOWS.md,
  },
  posterIcon: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 },
  posterTop: { position: 'absolute', top: 8, left: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  posterShop: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingRight: 8,
    paddingLeft: 3,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(5,8,20,0.45)',
  },
  posterShopAvatar: { width: 20, height: 20, borderRadius: 10, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  posterShopInitial: { fontSize: 10, fontFamily: FONTS.bold, color: COLORS.white },
  posterShopName: { flexShrink: 1, fontSize: 10, fontFamily: FONTS.semibold, color: COLORS.white },
  posterShare: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(5,8,20,0.45)', alignItems: 'center', justifyContent: 'center' },
  posterTag: { position: 'absolute', top: 42, left: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: COLORS.primary },
  posterTagSold: { backgroundColor: COLORS.red[500] },
  posterTagText: { fontSize: 10, fontFamily: FONTS.bold, color: COLORS.white, letterSpacing: 0.6 },
  posterBottom: { position: 'absolute', left: 10, right: 10, bottom: 10 },
  posterCategory: { fontSize: 9, fontFamily: FONTS.semibold, color: 'rgba(255,255,255,0.7)', letterSpacing: 0.8, marginBottom: 2 },
  posterName: { fontSize: FONTS.size.md, fontFamily: FONTS.bold, color: COLORS.white, lineHeight: 20 },
  posterPriceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  posterPrice: { fontSize: FONTS.size.sm, fontFamily: FONTS.bold, color: COLORS.primary },
  stockDot: { width: 8, height: 8, borderRadius: 4 },
  listContent: {
    paddingBottom: SPACING.xl,
    flexGrow: 1,
  },
  footer: {
    paddingVertical: SPACING.lg,
    alignItems: 'center',
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: LIST_PADDING,
  },
});
