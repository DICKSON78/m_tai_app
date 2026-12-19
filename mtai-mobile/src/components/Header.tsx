import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Gradient from './transport/Gradient';
import { COLORS, SPACING, RADIUS, FONTS } from '../constants/theme';

type IconName = keyof typeof MaterialIcons.glyphMap;

interface Props {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightAction?: React.ReactNode;
  titleColor?: string;
  titleSize?: number;
  /** 'hero' (default) is the teal app-theme card; 'plain' is for screens that already open with a teal cover. */
  variant?: 'hero' | 'plain';
  /** Faint background icon on the hero card; picked from the title when omitted. */
  icon?: IconName;
}

export const THEME_GRADIENT = ['#00D4AA', '#0E7C66', '#073B35'];

const ICONS: [RegExp, IconName][] = [
  [/cart|checkout/i, 'shopping-cart'],
  [/order|du4me|purchase/i, 'receipt-long'],
  [/deliver|transport|map|job/i, 'local-shipping'],
  [/wish/i, 'favorite'],
  [/shop|business/i, 'storefront'],
  [/product|inventory|stock|warehouse/i, 'inventory-2'],
  [/notif|announce/i, 'notifications'],
  [/incident|report/i, 'assessment'],
  [/finance|expense|sale|point of sale/i, 'account-balance-wallet'],
  [/hr|attendance|employee|user/i, 'groups'],
  [/crm|customer/i, 'people'],
  [/manufactur/i, 'precision-manufacturing'],
  [/setting|device/i, 'settings'],
  [/password|privacy|delete|terms/i, 'lock'],
  [/help|faq|support|contact|about/i, 'help'],
  [/profile/i, 'person'],
];

function iconFor(title: string): IconName {
  return ICONS.find(([re]) => re.test(title))?.[1] ?? 'auto-awesome';
}

export default function Header({ title, subtitle, onBack, rightAction, titleColor, titleSize, variant = 'hero', icon }: Props) {
  const themed = variant === 'hero';
  return (
    <View style={styles.container} testID={themed ? 'screen-hero' : undefined}>
      <View style={styles.row}>
        {onBack ? (
          <TouchableOpacity
            onPress={onBack}
            activeOpacity={0.7}
            style={styles.backButton}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityLabel="Back"
          >
            <MaterialIcons name="arrow-back-ios-new" size={17} color={COLORS.text} />
          </TouchableOpacity>
        ) : null}
        {themed ? (
          <View style={styles.iconTile}>
            <Gradient colors={THEME_GRADIENT} angle="diagonal" />
            <MaterialIcons name={icon ?? iconFor(title)} size={20} color={COLORS.white} />
          </View>
        ) : null}
        <View style={styles.center}>
          <Text
            style={[styles.title, titleColor ? { color: titleColor } : null, titleSize ? { fontSize: titleSize } : null]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {rightAction ?? null}
      </View>
      {themed ? <View style={styles.accent} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.background,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm + 4,
    paddingBottom: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    gap: SPACING.sm + 2,
  },
  center: { flex: 1, alignItems: 'flex-start' },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: FONTS.size.xl, fontFamily: FONTS.bold, color: COLORS.text },
  subtitle: { fontSize: FONTS.size.sm, fontFamily: FONTS.regular, color: COLORS.textLight, marginTop: 1 },
  accent: { marginTop: SPACING.sm, width: 36, height: 3, borderRadius: 2, backgroundColor: COLORS.primary },
});
