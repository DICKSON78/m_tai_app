import React, { useEffect, useMemo } from 'react';
import { productImageUri } from '../../src/utils/image';
import { FlatList, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Product } from '../../src/api/types';
import Button from '../../src/components/Button';
import Card from '../../src/components/Card';
import EmptyState from '../../src/components/EmptyState';
import Header from '../../src/components/Header';
import Gradient from '../../src/components/transport/Gradient';
import PriceTag from '../../src/components/PriceTag';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../src/constants/theme';
import { useCartStore } from '../../src/store/cartStore';

const PLACEHOLDER_COLORS = ['#0FAE8C', '#2F80ED', '#F2994A', '#EB5757', '#9B51E0', '#27AE60'];

function placeholderColor(seed: number): string {
  return PLACEHOLDER_COLORS[Math.abs(seed) % PLACEHOLDER_COLORS.length];
}

function formatTZS(amount: number): string {
  const rounded = Math.round(amount);
  const withSeparators = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `TZS ${withSeparators}`;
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

export default function CartScreen() {
  const router = useRouter();

  const items = useCartStore((s) => s.items);
  const removeItem = useCartStore((s) => s.removeItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const clearCart = useCartStore((s) => s.clearCart);
  const loadServerCart = useCartStore((s) => s.loadServerCart);
  const getTotal = useCartStore((s) => s.getTotal);

  useEffect(() => {
    void loadServerCart();
  }, [loadServerCart]);

  const total = useMemo(() => getTotal(), [getTotal, items]);
  const itemCount = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items]
  );

  const handleQuantityChange = (product: Product, nextQuantity: number) => {
    if (nextQuantity > stockOf(product)) return;
    updateQuantity(product.id, nextQuantity);
  };

  const renderCartItem = ({ item }: { item: { product: Product; quantity: number } }) => {
    const { product, quantity } = item;
    const outOfStock = stockOf(product) <= 0;
    const lineTotal = priceOf(product) * quantity;
    const imageUri = productImageUri(product as any);

    const maxed = outOfStock || quantity >= stockOf(product);
    const shopName = product.business?.name ?? (product.business as { business_name?: string } | undefined)?.business_name;

    return (
      <View style={styles.itemCard} testID="cart-item">
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => router.push({ pathname: '/product-detail', params: { id: String(product.id) } })}
          style={[styles.thumb, { backgroundColor: placeholderColor(product.id) }]}
        >
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <>
              <Gradient colors={['rgba(255,255,255,0.2)', 'rgba(0,0,0,0.3)']} angle="diagonal" />
              <MaterialIcons name="shopping-bag" size={30} color="rgba(255,255,255,0.85)" />
            </>
          )}
          <View style={styles.thumbQty}>
            <Text style={styles.thumbQtyText}>×{quantity}</Text>
          </View>
        </TouchableOpacity>

        <View style={styles.itemInfo}>
          <View style={styles.itemTopRow}>
            <View style={{ flex: 1 }}>
              {shopName ? (
                <View style={styles.shopRow}>
                  <MaterialIcons name="storefront" size={12} color={COLORS.gray[400]} />
                  <Text style={styles.shopText} numberOfLines={1}>{shopName}</Text>
                </View>
              ) : null}
              <Text style={styles.itemName} numberOfLines={2}>{product.name}</Text>
              <Text style={styles.unitPrice}>{formatTZS(priceOf(product))} each</Text>
            </View>
            <TouchableOpacity
              onPress={() => removeItem(product.id)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              activeOpacity={0.6}
              style={styles.removeButton}
              accessibilityLabel="Remove item"
            >
              <MaterialIcons name="delete-outline" size={18} color={COLORS.red[500]} />
            </TouchableOpacity>
          </View>

          <View style={styles.itemBottomRow}>
            <View style={styles.stepper}>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => handleQuantityChange(product, quantity - 1)}
                activeOpacity={0.7}
                accessibilityLabel="Decrease quantity"
              >
                <MaterialIcons name={quantity <= 1 ? 'delete-outline' : 'remove'} size={16} color={COLORS.white} />
              </TouchableOpacity>
              <Text style={styles.stepValue}>{quantity}</Text>
              <TouchableOpacity
                style={[styles.stepBtn, maxed && styles.stepBtnDisabled]}
                onPress={() => handleQuantityChange(product, quantity + 1)}
                disabled={maxed}
                activeOpacity={0.7}
                accessibilityLabel="Increase quantity"
              >
                <MaterialIcons name="add" size={16} color={COLORS.white} />
              </TouchableOpacity>
            </View>
            <Text style={styles.lineTotal}>{formatTZS(lineTotal)}</Text>
          </View>

          {outOfStock ? (
            <View style={styles.stockWarningRow}>
              <MaterialIcons name="error-outline" size={13} color={COLORS.red[500]} />
              <Text style={styles.stockWarning}>Currently unavailable</Text>
            </View>
          ) : null}
        </View>
      </View>
    );
  };

  if (items.length === 0) {
    return (
      <SafeAreaView style={[styles.safe, styles.root]} edges={['top']}>
        <Header title="My Cart" onBack={() => router.back()} />
        <EmptyState
          icon={<MaterialIcons name="shopping-cart" size={32} color={COLORS.gray[400]} />}
          title="Your cart is empty"
          subtitle="Browse featured products and add items to get started."
          actionTitle="Browse Products"
          onAction={() => router.push('/')}
          style={styles.emptyContainer}
        />
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header
          title="My Cart"
          subtitle={`${itemCount} item${itemCount === 1 ? '' : 's'}`}
          onBack={() => router.back()}
          rightAction={
            <TouchableOpacity onPress={clearCart} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={styles.clearText}>Clear</Text>
            </TouchableOpacity>
          }
        />

        <FlatList
          data={items}
          keyExtractor={(item) => String(item.product.id)}
          renderItem={renderCartItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />

        <View style={styles.summaryBar}>
          <View style={styles.summaryMeta}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Subtotal ({itemCount} item{itemCount === 1 ? '' : 's'})</Text>
              <Text style={styles.summaryValue}>{formatTZS(total)}</Text>
            </View>
            <View style={styles.deliveryHint}>
              <MaterialIcons name="local-shipping" size={14} color={COLORS.primaryDark} />
              <Text style={styles.deliveryHintText}>Delivery calculated at checkout</Text>
            </View>
          </View>
          <Button
            title={`Checkout · ${formatTZS(total)}`}
            size="lg"
            onPress={() => router.push('/checkout')}
            disabled={itemCount === 0}
            style={styles.checkoutButton}
          />
        </View>
      </SafeAreaView>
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
  clearText: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.semibold,
    color: COLORS.error,
  },
  listContent: {
    padding: SPACING.md,
    gap: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  itemCard: {
    flexDirection: 'row',
    gap: SPACING.md,
    padding: SPACING.sm + 2,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.xl,
    ...SHADOWS.sm,
  },
  thumb: {
    width: 92,
    height: 108,
    borderRadius: RADIUS.lg,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  thumbQty: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(5,8,20,0.55)',
  },
  thumbQtyText: { fontSize: 11, fontFamily: FONTS.bold, color: COLORS.white },
  itemInfo: { flex: 1, justifyContent: 'space-between', paddingVertical: 2 },
  itemTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginBottom: 2 },
  shopText: { fontSize: 11, fontFamily: FONTS.medium, color: COLORS.gray[400], flexShrink: 1 },
  itemName: { fontSize: FONTS.size.md, fontFamily: FONTS.bold, color: COLORS.text, lineHeight: 20 },
  unitPrice: { marginTop: 2, fontSize: FONTS.size.xs, fontFamily: FONTS.medium, color: COLORS.textLight },
  removeButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.red[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACING.sm },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 3,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.teal[50],
  },
  stepBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  stepBtnDisabled: { backgroundColor: COLORS.gray[300] },
  stepValue: { minWidth: 18, textAlign: 'center', fontSize: FONTS.size.md, fontFamily: FONTS.bold, color: COLORS.text },
  lineTotal: { fontSize: FONTS.size.md, fontFamily: FONTS.bold, color: COLORS.primaryDark },
  stockWarningRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  stockWarning: { fontSize: FONTS.size.xs, fontFamily: FONTS.medium, color: COLORS.red[500] },
  summaryBar: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.lg,
    backgroundColor: COLORS.white,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.gray[200],
    gap: SPACING.md,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryMeta: {
    gap: SPACING.xs,
  },
  deliveryHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginTop: SPACING.xs,
  },
  deliveryHintText: {
    fontSize: FONTS.size.sm,
    color: COLORS.textLight,
    fontFamily: FONTS.regular,
  },
  summaryLabel: {
    fontSize: FONTS.size.md,
    color: COLORS.textLight,
  },
  summaryValue: {
    fontSize: FONTS.size.xl,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  checkoutButton: {
    marginTop: SPACING.xs,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
  },
});
