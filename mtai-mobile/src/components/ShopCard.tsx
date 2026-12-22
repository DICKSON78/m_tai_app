import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { Shop } from '../api/types';
import Gradient from './transport/Gradient';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';

const COVERS = [
  ['#00D4AA', '#0E7C66', '#073B35'],
  ['#38BDF8', '#2563EB', '#1E3A8A'],
  ['#FBBF24', '#F97316', '#9A3412'],
  ['#A78BFA', '#7C3AED', '#4C1D95'],
  ['#F472B6', '#E11D48', '#881337'],
];

/** Shop card with cover, logo, shop code, category, location and a Visit button. */
export default function ShopCard({ item, onPress }: { item: Shop; onPress: () => void }) {
  const location = [item.district, item.region].filter(Boolean).join(', ');
  const code = item.code || item.business_code;
  const category = item.business_category || item.business_type;
  const name = item.business_name || item.name || 'Shop';
  const cover = COVERS[item.id % COVERS.length];
  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={styles.shopCard} testID="shop-card">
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
}

const styles = StyleSheet.create({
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
});
