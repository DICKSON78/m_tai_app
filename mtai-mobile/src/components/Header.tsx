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
  const hero = variant === 'hero';
  const fg = hero ? COLORS.white : COLORS.text;
  return (
    <View style={hero ? styles.heroWrap : styles.container}>
      <View style={hero ? styles.hero : null} testID={hero ? 'screen-hero' : undefined}>
        {hero ? (
          <>
            <Gradient colors={THEME_GRADIENT} angle="diagonal" />
            <View style={styles.glow} />
            <MaterialIcons name={icon ?? iconFor(title)} size={78} color="rgba(255,255,255,0.13)" style={styles.bgIcon} />
          </>
        ) : null}
        <View style={styles.row}>
          {onBack ? (
            <TouchableOpacity
              onPress={onBack}
              activeOpacity={0.7}
              style={[styles.backButton, hero ? styles.backHero : null]}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityLabel="Back"
            >
              <MaterialIcons name="arrow-back-ios-new" size={18} color={fg} />
            </TouchableOpacity>
          ) : null}
          <View style={styles.center}>
            <Text
              style={[
                styles.title,
                { color: fg },
                !hero && titleColor ? { color: titleColor } : null,
                titleSize ? { fontSize: titleSize } : null,
              ]}
              numberOfLines={1}
            >
              {title}
            </Text>
            {subtitle ? (
              <Text style={[styles.subtitle, hero ? styles.subtitleHero : null]} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {rightAction ? <View style={hero ? styles.actionPill : null}>{rightAction}</View> : null}
        </View>
      </View>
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
  heroWrap: {
    backgroundColor: COLORS.background,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  hero: {
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    minHeight: 72,
    justifyContent: 'center',
    shadowColor: '#0E7C66',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 5,
  },
  glow: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    right: -50,
    top: -70,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  bgIcon: { position: 'absolute', right: 14, bottom: -14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    gap: SPACING.sm,
  },
  center: {
    flex: 1,
    alignItems: 'flex-start',
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.gray[100],
    justifyContent: 'center',
    alignItems: 'center',
  },
  backHero: { backgroundColor: 'rgba(255,255,255,0.22)' },
  title: {
    fontSize: FONTS.size.xl,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  subtitle: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
    marginTop: 2,
  },
  subtitleHero: { color: 'rgba(255,255,255,0.85)' },
  actionPill: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.full,
    paddingHorizontal: 6,
    paddingVertical: 4,
    minHeight: 36,
    justifyContent: 'center',
  },
});
