import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Gradient from './transport/Gradient';
import { THEME_GRADIENT } from './Header';
import { COLORS, FONTS, RADIUS, SPACING } from '../constants/theme';

/** Teal brand card at the top of the sign-in / sign-up screens. */
export default function AuthHero({
  title,
  subtitle,
  icon = 'storefront',
  style,
}: {
  title?: string;
  subtitle?: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.card, style]} testID="auth-hero">
      <Gradient colors={THEME_GRADIENT} angle="diagonal" />
      <View style={styles.glow} />
      <MaterialIcons name={icon} size={120} color="rgba(255,255,255,0.12)" style={styles.bgIcon} />
      <View style={styles.badge}>
        <MaterialIcons name={icon} size={28} color={COLORS.primaryDark} />
      </View>
      <Text style={styles.logo}>
        M<Text style={styles.dash}>-</Text>TAI
      </Text>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    shadowColor: '#0E7C66',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 6,
  },
  glow: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    right: -70,
    top: -90,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  bgIcon: { position: 'absolute', right: 8, bottom: -20 },
  badge: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  logo: { fontSize: 30, fontFamily: FONTS.bold, color: COLORS.white, letterSpacing: 1 },
  dash: { color: '#B5FFF0' },
  title: { marginTop: SPACING.sm, fontSize: FONTS.size.xl, fontFamily: FONTS.bold, color: COLORS.white },
  subtitle: { marginTop: 4, fontSize: FONTS.size.sm, fontFamily: FONTS.regular, color: 'rgba(255,255,255,0.88)', lineHeight: 20 },
});
