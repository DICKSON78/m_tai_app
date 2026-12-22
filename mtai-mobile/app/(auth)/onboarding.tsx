import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import Gradient from '../../src/components/transport/Gradient';
import LanguageToggle from '../../src/components/LanguageToggle';
import { BrandMark } from '../../src/components/auth/PhotoHeader';
import { AUTH_IMAGES, type AuthImageKey } from '../../src/constants/authImages';
import { COLORS, FONTS, RADIUS, SPACING } from '../../src/constants/theme';
import { useLightStatusBar } from '../../src/hooks/useLightStatusBar';

type Slide = { image: AuthImageKey; tag: string; icon: keyof typeof MaterialIcons.glyphMap; title: string; subtitle: string };

const SLIDES: Slide[] = [
  {
    image: 'checkout',
    tag: 'Shop',
    icon: 'shopping-bag',
    title: 'Shop from trusted stores near you',
    subtitle: 'Browse real shops, order in a few taps and follow every order to your door.',
  },
  {
    image: 'stock',
    tag: 'Sell',
    icon: 'storefront',
    title: 'Run your shop from your phone',
    subtitle: 'Orders, stock, staff and sales in one place, so customers find you first.',
  },
  {
    image: 'driver',
    tag: 'Deliver',
    icon: 'local-shipping',
    title: 'Move cargo and earn',
    subtitle: 'Transporters get loads nearby, a live map and a wallet that shows every shilling earned.',
  },
];

const INTERVAL = 5000;

export default function OnboardingScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  useLightStatusBar();
  const [index, setIndex] = useState(0);
  const fades = useRef(SLIDES.map((_, i) => new Animated.Value(i === 0 ? 1 : 0))).current;
  const textIn = useRef(new Animated.Value(1)).current;

  const go = (next: number) => {
    const to = (next + SLIDES.length) % SLIDES.length;
    setIndex((cur) => {
      if (cur === to) return cur;
      Animated.parallel([
        Animated.timing(fades[cur], { toValue: 0, duration: 650, useNativeDriver: true }),
        Animated.timing(fades[to], { toValue: 1, duration: 650, useNativeDriver: true }),
      ]).start();
      textIn.setValue(0);
      Animated.timing(textIn, { toValue: 1, duration: 500, delay: 150, useNativeDriver: true }).start();
      return to;
    });
  };

  useEffect(() => {
    const id = setInterval(() => go(index + 1), INTERVAL);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const slide = SLIDES[index];

  return (
    <View style={styles.root} testID="onboarding">
      {SLIDES.map((s, i) => (
        <Animated.View key={s.image} style={[StyleSheet.absoluteFill, { opacity: fades[i] }]}>
          <Image source={AUTH_IMAGES[s.image]} style={styles.slideImage} resizeMode="cover" />
        </Animated.View>
      ))}
      <Gradient
        colors={['rgba(4,20,18,0.55)', 'rgba(4,20,18,0.03)', 'rgba(4,20,18,0.30)', 'rgba(4,20,18,0.96)']}
        stops={[0, 0.28, 0.48, 1]}
      />

      <View style={[styles.top, { paddingTop: insets.top + SPACING.md }]}>
        <BrandMark size={24} />
        <LanguageToggle compact />
      </View>

      <TouchableOpacity
        style={styles.tapLeft}
        activeOpacity={1}
        onPress={() => go(index - 1)}
        accessibilityLabel="Previous"
      />
      <TouchableOpacity
        style={styles.tapRight}
        activeOpacity={1}
        onPress={() => go(index + 1)}
        accessibilityLabel="Next"
      />

      <View style={[styles.bottom, { paddingBottom: insets.bottom + SPACING.lg }]}>
        <Animated.View
          style={{
            opacity: textIn,
            transform: [{ translateY: textIn.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
          }}
        >
          <View style={styles.tag}>
            <MaterialIcons name={slide.icon} size={14} color={COLORS.white} />
            <Text style={styles.tagText}>{t(slide.tag)}</Text>
          </View>
          <Text style={styles.title}>{t(slide.title)}</Text>
          <Text style={styles.subtitle}>{t(slide.subtitle)}</Text>
        </Animated.View>

        <View style={styles.dots}>
          {SLIDES.map((s, i) => (
            <TouchableOpacity key={s.image} onPress={() => go(i)} hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}>
              <View style={[styles.dot, i === index && styles.dotActive]} />
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          testID="onboarding-login"
          style={styles.loginBtn}
          activeOpacity={0.9}
          onPress={() => router.push('/(auth)/login')}
        >
          <Text style={styles.loginText}>{t('Log In')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="onboarding-register"
          style={styles.registerBtn}
          activeOpacity={0.9}
          onPress={() => router.push('/(auth)/register')}
        >
          <Text style={styles.registerText}>{t('Create an Account')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#04201C' },
  slideImage: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
  top: {
    position: 'absolute',
    top: 0,
    left: SPACING.lg,
    right: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2,
  },
  tapLeft: { position: 'absolute', top: 120, bottom: 380, left: 0, width: '35%' },
  tapRight: { position: 'absolute', top: 120, bottom: 380, right: 0, width: '65%' },
  bottom: { position: 'absolute', left: SPACING.lg, right: SPACING.lg, bottom: 0 },
  tag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(0,212,170,0.85)',
  },
  tagText: { fontSize: 12, fontFamily: FONTS.bold, color: COLORS.white, letterSpacing: 0.4 },
  title: { marginTop: SPACING.md, fontSize: 32, lineHeight: 38, fontFamily: FONTS.bold, color: COLORS.white },
  subtitle: { marginTop: SPACING.sm, fontSize: FONTS.size.md, lineHeight: 22, fontFamily: FONTS.regular, color: 'rgba(255,255,255,0.82)' },
  dots: { flexDirection: 'row', gap: 6, marginTop: SPACING.lg, marginBottom: SPACING.lg },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotActive: { width: 26, backgroundColor: COLORS.primary },
  loginBtn: {
    height: 54,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginText: { fontSize: FONTS.size.md, fontFamily: FONTS.bold, color: COLORS.text },
  registerBtn: {
    marginTop: SPACING.sm + 2,
    height: 54,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  registerText: { fontSize: FONTS.size.md, fontFamily: FONTS.bold, color: COLORS.white },
});
