import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Gradient from '../transport/Gradient';
import { AUTH_IMAGES, type AuthImageKey } from '../../constants/authImages';
import { COLORS, FONTS, SPACING } from '../../constants/theme';
import { useLightStatusBar } from '../../hooks/useLightStatusBar';

export function BrandMark({ size = 26, light = true }: { size?: number; light?: boolean }) {
  return (
    <Text style={[styles.brand, { fontSize: size, color: light ? COLORS.white : COLORS.text }]}>
      M<Text style={{ color: COLORS.primary }}>-</Text>TAI
    </Text>
  );
}

/**
 * Photo header for the auth screens: the picture under a dark fade, the brand,
 * an optional back button and right slot, and a title/subtitle at the bottom.
 * The form below should overlap it with a rounded sheet (marginTop: -28).
 */
export default function PhotoHeader({
  image,
  height = 300,
  eyebrow,
  title,
  subtitle,
  onBack,
  right,
  blur,
  style,
}: {
  image: AuthImageKey;
  height?: number;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  blur?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  useLightStatusBar();
  return (
    <View style={[{ height: height + insets.top }, styles.wrap, style]}>
      <Image source={AUTH_IMAGES[image]} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={blur ?? 2} />
      <Gradient
        colors={['rgba(4,20,18,0.55)', 'rgba(4,20,18,0.15)', 'rgba(4,20,18,0.55)', 'rgba(4,20,18,0.92)']}
        stops={[0, 0.3, 0.65, 1]}
      />
      <View style={[styles.top, { paddingTop: insets.top + SPACING.sm }]}>
        {onBack ? (
          <TouchableOpacity onPress={onBack} style={styles.back} accessibilityLabel="Back">
            <MaterialIcons name="arrow-back-ios-new" size={18} color={COLORS.white} />
          </TouchableOpacity>
        ) : (
          <BrandMark size={22} />
        )}
        <View style={styles.right}>{right}</View>
      </View>
      <View style={styles.bottom}>
        {onBack ? <BrandMark size={18} /> : null}
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        {title ? <Text style={styles.title}>{title}</Text> : null}
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden', backgroundColor: '#0B2B27' },
  brand: { fontFamily: FONTS.bold, letterSpacing: 2 },
  top: { position: 'absolute', left: SPACING.lg, right: SPACING.lg, top: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  right: { flexDirection: 'row', alignItems: 'center' },
  bottom: { position: 'absolute', left: SPACING.lg, right: SPACING.lg, bottom: SPACING.xl + 12 },
  eyebrow: { marginTop: SPACING.sm, fontSize: 11, fontFamily: FONTS.bold, letterSpacing: 1.4, color: COLORS.primary },
  title: { marginTop: 4, fontSize: 28, lineHeight: 34, fontFamily: FONTS.bold, color: COLORS.white },
  subtitle: { marginTop: 6, fontSize: FONTS.size.md, lineHeight: 21, fontFamily: FONTS.regular, color: 'rgba(255,255,255,0.85)' },
});
