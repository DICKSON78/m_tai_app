import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { productImageUri } from '../../src/utils/image';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../src/api/client';
import { personalApiPath } from '../../src/api/personalMode';
import { Product } from '../../src/api/types';
import Avatar from '../../src/components/Avatar';
import Button from '../../src/components/Button';
import Card from '../../src/components/Card';
import EmptyState from '../../src/components/EmptyState';
import Header from '../../src/components/Header';
import Gradient from '../../src/components/transport/Gradient';
import Input from '../../src/components/Input';
import LoadingScreen from '../../src/components/LoadingScreen';
import PriceTag from '../../src/components/PriceTag';
import ReviewSheet from '../../src/components/reviews/ReviewSheet';
import { Stars } from '../../src/components/reviews/Stars';
import { STAR_COLOR, tagLabel, REVIEW_TAGS } from '../../src/constants/reviewTags';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../src/constants/theme';
import { useCartStore } from '../../src/store/cartStore';
import { useLightStatusBar } from '../../src/hooks/useLightStatusBar';

const PLACEHOLDER_COLORS = ['#0FAE8C', '#2F80ED', '#F2994A', '#EB5757', '#9B51E0', '#27AE60'];

function placeholderColor(seed: number): string {
  return PLACEHOLDER_COLORS[Math.abs(seed) % PLACEHOLDER_COLORS.length];
}

function unwrap<T>(payload: unknown): T {
  const body = payload as Record<string, any> | null;
  if (body && typeof body === 'object' && !Array.isArray(body.data) && 'data' in body) {
    return body.data as T;
  }
  return payload as T;
}

interface Review {
  id: number;
  rating: number;
  comment?: string;
  tags?: string[];
  created_at?: string;
  user?: { id: number; name: string };
}

function extractRating(value: unknown): string {
  const n = Number(value);
  if (Number.isNaN(n)) return '—';
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function normalizeReview(raw: any): Review | null {
  if (!raw || typeof raw !== 'object') return null;
  return {
    id: Number(raw.id ?? 0),
    rating: Number(raw.rating ?? 0),
    comment: raw.comment ?? undefined,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    created_at: raw.created_at ?? undefined,
    user: raw.user
      ? { id: Number(raw.user?.id ?? 0), name: String(raw.user?.name ?? 'Customer') }
      : undefined,
  };
}

function formatReviewDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function ProductDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Small phones: the price is already on the page, so the button keeps a short label.
  const narrow = useWindowDimensions().width < 360;
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const productId = Array.isArray(params.id) ? params.id[0] : params.id;

  const addItem = useCartStore((s) => s.addItem);
  const cartCount = useCartStore((s) => s.items.reduce((sum, i) => sum + i.quantity, 0));

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [wishlistRecordId, setWishlistRecordId] = useState<number | null>(null);
  const [wishlistLoading, setWishlistLoading] = useState(false);

  const [reviews, setReviews] = useState<Review[]>([]);
  const [averageRating, setAverageRating] = useState<number>(0);
  const [totalReviews, setTotalReviews] = useState<number>(0);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [myReview, setMyReview] = useState<{ rating: number; tags?: string[] | null } | null>(null);
  const [tagCounts, setTagCounts] = useState<Record<string, number>>({});
  const [breakdown, setBreakdown] = useState<Record<string, number>>({});

  // The photo poster runs under the status bar: white icons once it shows.
  useLightStatusBar(!!product);

  const fetchProduct = useCallback(async () => {
    if (!productId) {
      setError('Product not found.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/shop/products/${productId}`);
      setProduct(unwrap<Product>(res.data));
      setQuantity(1);
    } catch (err: any) {
      setError(
        err?.response?.status === 404
          ? 'This product is no longer available.'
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

  useEffect(() => {
    if (!product?.id) return;
    let cancelled = false;
    api
      .get(personalApiPath('/customer/wishlist'))
      .then((res) => {
        const body = res.data as { data?: Array<{ id: number; product_id?: number; product?: { id: number } }> };
        const list = Array.isArray(body)
          ? body
          : Array.isArray(body?.data)
            ? body.data
            : [];
        const match = list.find(
          (item) => item.product_id === product.id || item.product?.id === product.id
        );
        if (!cancelled) {
          setIsWishlisted(Boolean(match));
          setWishlistRecordId(match?.id ?? null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsWishlisted(false);
          setWishlistRecordId(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [product?.id]);

  const fetchReviews = useCallback(async () => {
    if (!product?.id) return;
    try {
      const res = await api.get(`/products/${product.id}/reviews`);
      const body = res.data as {
        reviews?: { data?: Array<Record<string, any>> } | Array<Record<string, any>>;
        average_rating?: number;
        total_reviews?: number;
        tag_counts?: Record<string, number> | unknown[];
        breakdown?: Record<string, number>;
        my_review?: { rating: number; tags?: string[] | null } | null;
      } | null;
      const reviewsRaw: any = body?.reviews ?? [];
      const rawList: Array<Record<string, any>> = Array.isArray(reviewsRaw)
        ? reviewsRaw
        : Array.isArray(reviewsRaw?.data)
          ? reviewsRaw.data
          : [];
      setReviews(rawList.map((r) => normalizeReview(r)).filter(Boolean) as Review[]);
      setAverageRating(Number(body?.average_rating ?? 0));
      setTotalReviews(Number(body?.total_reviews ?? rawList.length));
      setTagCounts(body?.tag_counts && !Array.isArray(body.tag_counts) ? body.tag_counts : {});
      setBreakdown(body?.breakdown ?? {});
      setMyReview(body?.my_review ?? null);
    } catch {
      setReviews([]);
    } finally {
      setReviewsLoading(false);
    }
  }, [product?.id]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  const handleToggleWishlist = useCallback(async () => {
    if (!product?.id || wishlistLoading) return;
    setWishlistLoading(true);
    const wasWishlisted = isWishlisted;
    const wasRecordId = wishlistRecordId;
    setIsWishlisted(!wasWishlisted);
    setWishlistRecordId(null);
    try {
      if (wasWishlisted && wasRecordId != null) {
        await api.delete(`/wishlist/${wasRecordId}`);
      } else {
        await api.post('/wishlist', { product_id: product.id });
      }
    } catch {
      setIsWishlisted(wasWishlisted);
      setWishlistRecordId(wasRecordId);
    } finally {
      setWishlistLoading(false);
    }
  }, [product?.id, isWishlisted, wishlistRecordId, wishlistLoading]);

  useEffect(() => {
    if (!justAdded) return;
    const timer = setTimeout(() => setJustAdded(false), 1600);
    return () => clearTimeout(timer);
  }, [justAdded]);

  // The public catalogue hides exact quantities; it sends in_stock / stock_status instead.
  const rawQty = product?.quantity ?? (product as any)?.stock_quantity;
  const hasQty = rawQty !== undefined && rawQty !== null && !Number.isNaN(Number(rawQty));
  const stockQuantity = hasQty ? Number(rawQty) : 0;
  const inStock = typeof (product as any)?.in_stock === 'boolean' ? (product as any).in_stock : stockQuantity > 0;
  const lowStock = inStock && (hasQty ? stockQuantity <= 5 : (product as any)?.stock_status === 'low');
  const businessName: string | undefined = (product?.business as any)?.name ?? (product?.business as any)?.business_name;

  const maxQuantity = hasQty ? Math.max(stockQuantity, 1) : 9999;

  const decrement = useCallback(() => {
    setQuantity((q) => Math.max(1, q - 1));
  }, []);

  const increment = useCallback(() => {
    setQuantity((q) => Math.min(maxQuantity, q + 1));
  }, [maxQuantity]);

  const lineTotal = useMemo(
    () => (product ? productPrice(product) * quantity : 0),
    [product, quantity]
  );

  const handleAddToCart = useCallback(() => {
    if (!product || !inStock) return;
    for (let i = 0; i < quantity; i++) {
      addItem(product, product.business?.id ?? 0);
    }
    setJustAdded(true);
  }, [product, inStock, quantity, addItem]);

  if (loading) {
    return <LoadingScreen />;
  }

  if (!product) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="Product" onBack={() => router.back()} />
        <EmptyState
          title="Could not load product"
          subtitle={error ?? 'Please try again.'}
          actionTitle="Retry"
          onAction={fetchProduct}
        />
      </SafeAreaView>
    );
  }

  const imageUri = productImageUri(product as any);

  return (
    <View style={styles.root}>
      <View style={styles.safe}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: SPACING.xl }}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={[styles.poster, { backgroundColor: placeholderColor(product.id) }]} testID="product-poster-hero">
            {imageUri ? (
              <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            ) : (
              <>
                <Gradient colors={['rgba(255,255,255,0.18)', 'rgba(0,0,0,0.3)']} angle="diagonal" />
                <View style={styles.posterIcon}>
                  <MaterialIcons name="shopping-bag" size={84} color="rgba(255,255,255,0.8)" />
                </View>
              </>
            )}
            <Gradient
              colors={['rgba(5,8,20,0.55)', 'rgba(5,8,20,0)', 'rgba(5,8,20,0.35)', 'rgba(5,8,20,0.95)']}
              stops={[0, 0.25, 0.55, 1]}
            />

            <View style={[styles.posterNav, { paddingTop: insets.top + SPACING.sm }]}>
              <TouchableOpacity onPress={() => router.back()} style={styles.glassBtn} accessibilityLabel="Back">
                <MaterialIcons name="arrow-back-ios-new" size={18} color={COLORS.white} />
              </TouchableOpacity>
              <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
                <TouchableOpacity
                  onPress={handleToggleWishlist}
                  disabled={wishlistLoading}
                  style={styles.glassBtn}
                  accessibilityLabel="Wishlist"
                >
                  <MaterialIcons
                    name={isWishlisted ? 'favorite' : 'favorite-border'}
                    size={20}
                    color={isWishlisted ? '#FB7185' : COLORS.white}
                  />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => router.push('/cart')} style={styles.glassBtn} accessibilityLabel="Cart">
                  <MaterialIcons name="shopping-bag" size={20} color={COLORS.white} />
                  {cartCount > 0 ? (
                    <View style={styles.cartCount}>
                      <Text style={styles.cartCountText}>{cartCount > 99 ? '99+' : cartCount}</Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.posterInfo}>
              <View style={styles.posterChips}>
                {product.category?.name ? (
                  <View style={styles.glassChip}>
                    <Text style={styles.glassChipText}>{product.category.name.toUpperCase()}</Text>
                  </View>
                ) : null}
                <View style={[styles.glassChip, { backgroundColor: inStock ? 'rgba(0,212,170,0.9)' : 'rgba(239,68,68,0.9)' }]}>
                  <MaterialIcons name={inStock ? 'check-circle' : 'error'} size={12} color={COLORS.white} />
                  <Text style={styles.glassChipText}>{inStock ? (lowStock ? (hasQty ? `Low stock · ${stockQuantity}` : 'Low stock') : 'In stock') : 'Out of stock'}</Text>
                </View>
              </View>
              <Text style={styles.posterName}>{product.name}</Text>
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={!product.business?.id}
                onPress={() =>
                  product.business?.id &&
                  router.push({ pathname: '/shop-detail', params: { id: String(product.business.id) } })
                }
                style={styles.posterShop}
              >
                <MaterialIcons name="storefront" size={14} color="rgba(255,255,255,0.85)" />
                <Text style={styles.posterShopText} numberOfLines={1}>{businessName ?? 'M-TAI Store'}</Text>
                <MaterialIcons name="verified" size={13} color="#7DD3FC" />
              </TouchableOpacity>
              <View style={styles.posterPriceRow}>
                <Text style={styles.posterPrice}>TZS {Number(productPrice(product) || 0).toLocaleString()}</Text>
                {product.compare_at_price && Number(product.compare_at_price) > Number(productPrice(product)) ? (
                  <Text style={styles.posterCompare}>TZS {Number(product.compare_at_price).toLocaleString()}</Text>
                ) : null}
              </View>
            </View>
          </View>

          <View style={styles.sheet}>
          {lowStock && hasQty ? (
            <Text style={styles.lowStockNote}>Only {stockQuantity} left in stock</Text>
          ) : null}
          <View style={styles.trustStrip}>
            <TrustItem icon="verified" text="Authentic" />
            <TrustItem icon="local-shipping" text="Delivery" />
            <TrustItem icon="autorenew" text="Returns" />
          </View>

          {product.description ? (
            <Card style={styles.descriptionCard}>
              <Text style={styles.cardTitle}>Description</Text>
              <Text style={styles.description}>{product.description}</Text>
            </Card>
          ) : null}

          {product.business ? (
            <Card
              style={styles.businessCard}
              onPress={() =>
                product.business?.id &&
                router.push({
                  pathname: '/shop-detail',
                  params: { id: String(product.business.id) },
                })
              }
            >
              <View style={styles.businessRow}>
                <Avatar name={businessName ?? ''} size={44} />
                <View style={styles.businessInfo}>
                  <View style={styles.verifiedRow}>
                    <Text style={styles.businessName} numberOfLines={1}>
                      {businessName}
                    </Text>
                    <MaterialIcons name="verified" size={16} color="#1D9BF0" />
                  </View>
                  <Text style={styles.businessSubtitle}>Visit Shop & Create Order · M-TAI</Text>
                </View>
                <MaterialIcons name="chevron-right" size={20} color={COLORS.gray[400]} />
              </View>
            </Card>
          ) : null}

          <Card style={styles.reviewsCard}>
            <Text style={styles.cardTitle}>Ratings & reviews</Text>

            <View style={styles.summaryRow}>
              <View style={styles.summaryScore}>
                <Text style={styles.summaryBig}>{totalReviews > 0 ? extractRating(averageRating) : '–'}</Text>
                <Stars value={averageRating} size={16} />
                <Text style={styles.summaryCount}>
                  {totalReviews > 0 ? `${totalReviews} rating${totalReviews === 1 ? '' : 's'}` : 'No ratings yet'}
                </Text>
              </View>
              <View style={styles.bars}>
                {[5, 4, 3, 2, 1].map((star) => {
                  const n = Number(breakdown[String(star)] ?? 0);
                  const pct = totalReviews > 0 ? n / totalReviews : 0;
                  return (
                    <View key={star} style={styles.barRow}>
                      <Text style={styles.barLabel}>{star}</Text>
                      <MaterialIcons name="star" size={11} color={STAR_COLOR} />
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { width: `${Math.round(pct * 100)}%` }]} />
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>

            {Object.keys(tagCounts).length > 0 ? (
              <View style={styles.tagCloud}>
                {Object.entries(tagCounts)
                  .slice(0, 6)
                  .map(([key, n]) => {
                    const good = REVIEW_TAGS.find((t) => t.key === key)?.good ?? true;
                    return (
                      <View key={key} style={[styles.tagPill, good ? styles.tagGood : styles.tagBad]}>
                        <Text style={[styles.tagPillText, { color: good ? COLORS.primaryDark : COLORS.red[700] }]}>
                          {tagLabel(key)} · {n}
                        </Text>
                      </View>
                    );
                  })}
              </View>
            ) : null}

            <TouchableOpacity style={styles.rateBtn} activeOpacity={0.85} onPress={() => setReviewOpen(true)} testID="rate-product">
              {myReview ? (
                <>
                  <Stars value={myReview.rating} size={16} />
                  <Text style={styles.rateBtnText}>Your rating · Change</Text>
                </>
              ) : (
                <>
                  <MaterialIcons name="star-outline" size={18} color={COLORS.primaryDark} />
                  <Text style={styles.rateBtnText}>Rate this product</Text>
                </>
              )}
            </TouchableOpacity>

            {reviewsLoading ? (
              <Text style={styles.reviewsEmpty}>Loading reviews…</Text>
            ) : reviews.length === 0 ? (
              <Text style={styles.reviewsEmpty}>
                Be the first to rate this product.
              </Text>
            ) : (
              reviews.map((review) => (
                <View key={String(review.id)} style={styles.reviewItem}>
                  <View style={styles.reviewTopRow}>
                    <View style={styles.reviewAuthorRow}>
                      <Avatar name={review.user?.name ?? 'Customer'} size={32} />
                      <View>
                        <Text style={styles.reviewAuthorName}>
                          {review.user?.name ?? 'Customer'}
                        </Text>
                        <Text style={styles.reviewDate}>
                          {formatReviewDate(review.created_at)}
                        </Text>
                      </View>
                    </View>
                    <Stars value={review.rating} size={14} empty={COLORS.gray[200]} />
                  </View>
                  {review.tags && review.tags.length > 0 ? (
                    <View style={styles.reviewTags}>
                      {review.tags.map((t) => (
                        <View key={t} style={styles.reviewTag}>
                          <Text style={styles.reviewTagText}>{tagLabel(t)}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                  {review.comment ? (
                    <Text style={styles.reviewComment}>{review.comment}</Text>
                  ) : null}
                </View>
              ))
            )}
          </Card>
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <View style={styles.quantitySelector}>
            <TouchableOpacity
              style={[styles.qtyButton, quantity <= 1 && styles.qtyButtonDisabled]}
              onPress={decrement}
              disabled={quantity <= 1}
              activeOpacity={0.7}
            >
              <View style={[styles.qtyMinus, quantity <= 1 && { backgroundColor: COLORS.gray[300] }]} />
            </TouchableOpacity>
            <Text style={styles.qtyValue}>{quantity}</Text>
            <TouchableOpacity
              style={[styles.qtyButton, !inStock && styles.qtyButtonDisabled]}
              onPress={increment}
              disabled={!inStock}
              activeOpacity={0.7}
            >
              <View style={styles.qtyPlusVertical} />
              <View style={styles.qtyPlusHorizontal} />
            </TouchableOpacity>
          </View>

          <Button
            title={justAdded ? 'Added to Cart' : narrow ? 'Add to Cart' : `Add to Cart · ${formatTZS(lineTotal)}`}
            onPress={handleAddToCart}
            size="lg"
            loading={false}
            disabled={!inStock || justAdded}
            variant={justAdded ? 'secondary' : 'primary'}
            style={styles.addButton}
          />
        </View>
      </View>
      <ReviewSheet
        visible={reviewOpen}
        onClose={() => setReviewOpen(false)}
        productId={product.id}
        productName={product.name}
        initial={myReview}
        onSaved={fetchReviews}
      />
    </View>
  );
}

function productPrice(product: Product): number {
  const price = Number(product?.price ?? 0);
  if (price > 0) return price;
  const selling = Number((product as any)?.selling_price ?? 0);
  if (selling > 0) return selling;
  return Number((product as any)?.retail_price ?? 0);
}

function formatTZS(amount: number): string {
  const rounded = Math.round(amount);
  const withSeparators = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `TZS ${withSeparators}`;
}

function TrustItem({ icon, text }: { icon: keyof typeof MaterialIcons.glyphMap; text: string }) {
  return (
    <View style={styles.trustItem}>
      <View style={styles.trustIconWrap}>
        <MaterialIcons name={icon} size={16} color={COLORS.primaryDark} />
      </View>
      <Text style={styles.trustItemText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  safe: {
    flex: 1,
  },
  cartButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.teal[50],
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  cartCount: {
    position: 'absolute',
    top: 0,
    right: 0,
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
  scrollContent: {
    paddingBottom: SPACING.xl,
    paddingHorizontal: SPACING.md,
  },
  poster: { height: 470, overflow: 'hidden', borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  posterIcon: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingBottom: 80 },
  posterNav: { position: 'absolute', left: SPACING.md, right: SPACING.md, top: 0, flexDirection: 'row', justifyContent: 'space-between' },
  glassBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(5,8,20,0.42)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  posterInfo: { position: 'absolute', left: SPACING.lg, right: SPACING.lg, bottom: SPACING.lg + 4 },
  posterChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: SPACING.sm },
  glassChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  glassChipText: { fontSize: 10, fontFamily: FONTS.bold, color: COLORS.white, letterSpacing: 0.6 },
  posterName: { fontSize: 26, lineHeight: 32, fontFamily: FONTS.bold, color: COLORS.white },
  posterShop: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, alignSelf: 'flex-start' },
  posterShopText: { fontSize: FONTS.size.sm, fontFamily: FONTS.medium, color: 'rgba(255,255,255,0.85)' },
  posterPriceRow: { flexDirection: 'row', alignItems: 'baseline', gap: SPACING.sm, marginTop: SPACING.sm },
  posterPrice: { fontSize: 22, fontFamily: FONTS.bold, color: COLORS.primary },
  posterCompare: { fontSize: FONTS.size.sm, fontFamily: FONTS.medium, color: 'rgba(255,255,255,0.6)', textDecorationLine: 'line-through' },
  sheet: { paddingHorizontal: SPACING.md, paddingTop: SPACING.xs },
  heroWrap: {
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    ...SHADOWS.md,
  },
  heroImage: {
    height: 250,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroImageContent: {
    width: '100%',
    height: '100%',
  },
  heroScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.10)',
  },
  heroInitial: {
    fontSize: 64,
    fontFamily: FONTS.bold,
    color: COLORS.white,
  },
  heroTopRow: {
    position: 'absolute',
    top: SPACING.sm,
    left: SPACING.sm,
    right: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  heroCategoryTag: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  heroCategoryText: {
    color: COLORS.white,
    fontFamily: FONTS.semibold,
    fontSize: FONTS.size.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  heroStockTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  heroStockText: {
    fontFamily: FONTS.semibold,
    fontSize: FONTS.size.xs,
  },
  section: {
    paddingTop: SPACING.md,
    gap: SPACING.xs,
  },
  name: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.bold,
    color: COLORS.text,
    lineHeight: 24,
  },
  priceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.xs,
  },
  businessLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  businessLinkText: {
    fontSize: FONTS.size.sm,
    color: COLORS.textLight,
    fontFamily: FONTS.regular,
    flexShrink: 1,
  },
  lowStockNote: {
    fontSize: FONTS.size.sm,
    color: COLORS.warning,
    fontFamily: FONTS.semibold,
  },
  trustStrip: {
    flexDirection: 'row',
    marginTop: SPACING.md,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm + 2,
    ...SHADOWS.sm,
  },
  trustItem: {
    flex: 1,
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  trustIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.teal[50],
    justifyContent: 'center',
    alignItems: 'center',
  },
  trustItemText: {
    fontSize: FONTS.size.xs,
    color: COLORS.textLight,
    fontFamily: FONTS.medium,
  },
  descriptionCard: {
    marginTop: SPACING.md,
  },
  cardTitle: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.bold,
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  description: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
    lineHeight: 22,
  },
  businessCard: {
    marginTop: SPACING.md,
  },
  businessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
  },
  businessInfo: {
    flex: 1,
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  businessName: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.bold,
    color: COLORS.text,
    flexShrink: 1,
  },
  businessSubtitle: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
    marginTop: 2,
  },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.lg, marginTop: SPACING.sm },
  summaryScore: { alignItems: 'center', minWidth: 92, gap: 2 },
  summaryBig: { fontFamily: FONTS.bold, fontSize: 36, lineHeight: 42, color: COLORS.text },
  summaryCount: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.textLight, marginTop: 2 },
  bars: { flex: 1, gap: 4 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  barLabel: { fontFamily: FONTS.medium, fontSize: FONTS.size.xs, color: COLORS.textLight, width: 8, textAlign: 'right' },
  barTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: COLORS.gray[100], overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: STAR_COLOR },
  tagCloud: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: SPACING.md },
  tagPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full },
  tagGood: { backgroundColor: COLORS.teal[50] },
  tagBad: { backgroundColor: COLORS.red[50] },
  tagPillText: { fontFamily: FONTS.medium, fontSize: FONTS.size.xs },
  rateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.teal[100],
    backgroundColor: COLORS.primarySurface,
  },
  rateBtnText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.primaryDark },
  reviewTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: SPACING.sm },
  reviewTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: COLORS.gray[100] },
  reviewTagText: { fontFamily: FONTS.medium, fontSize: 10, color: COLORS.gray[600] },
  reviewsCard: {
    marginTop: SPACING.md,
    gap: SPACING.sm + 2,
  },
  reviewsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gray[100],
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  ratingBadgeText: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  ratingBadgeCount: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.regular,
    color: COLORS.gray[400],
  },
  writeReviewButton: {
    alignSelf: 'flex-start',
  },
  reviewForm: {
    gap: SPACING.sm,
  },
  starRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  reviewError: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.regular,
    color: COLORS.error,
  },
  reviewFormActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    justifyContent: 'flex-end',
  },
  reviewsEmpty: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
  },
  reviewItem: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.gray[200],
    paddingTop: SPACING.sm + 2,
    gap: SPACING.xs + 2,
  },
  reviewTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  reviewAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  reviewAuthorName: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
  },
  reviewDate: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.regular,
    color: COLORS.gray[400],
    marginTop: 1,
  },
  reviewStarsSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  reviewComment: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
    lineHeight: 20,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md,
    backgroundColor: COLORS.white,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.gray[200],
  },
  quantitySelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.gray[100],
    borderRadius: RADIUS.md,
    padding: SPACING.xs + 2,
  },
  qtyButton: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOWS.sm,
  },
  qtyButtonDisabled: {
    opacity: 0.5,
  },
  qtyMinus: {
    width: 14,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: COLORS.text,
  },
  qtyPlusVertical: {
    position: 'absolute',
    width: 2.5,
    height: 14,
    borderRadius: 2,
    backgroundColor: COLORS.text,
  },
  qtyPlusHorizontal: {
    position: 'absolute',
    width: 14,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: COLORS.text,
  },
  qtyValue: {
    minWidth: 28,
    textAlign: 'center',
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  addButton: {
    flex: 1,
  },
});
