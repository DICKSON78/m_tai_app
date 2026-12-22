import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { COLORS, FONTS } from '../constants/theme';

type IconName = keyof typeof MaterialIcons.glyphMap;

const BAR = '#073B35';
export const BAR_HEIGHT = 60;
const BUBBLE = 50;
const RING = 6;

/** Space under the dark bar (safe-area aware); the bar sits this far above the screen bottom. */
export const barBottomPadding = (insetBottom: number) => Math.max(10, insetBottom);

/**
 * Dark rounded bottom bar with icons only; the active tab rises out of the bar
 * in a teal bubble sitting in a notch. Shared by every role's tab layout.
 *
 * Each layout's tabBarIcon renders <TabIcon icon=... focused=... />, so the bar
 * reads the icon name from it and also its `focused` flag, which the layouts
 * already compute for nested screens (e.g. order-detail keeps Orders lit).
 */
export default function NotchTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const focusedKey = state.routes[state.index]?.key;
  // Full-screen pages (e.g. driver navigation) hide the bar with tabBarStyle display:none.
  const focusedStyle = StyleSheet.flatten(descriptors[focusedKey ?? '']?.options?.tabBarStyle as any);
  const hidden = focusedStyle?.display === 'none';

  const tabs = state.routes
    .map((route) => {
      const options = descriptors[route.key]?.options;
      if (!options?.tabBarIcon) return null;
      const el = options.tabBarIcon({ focused: route.key === focusedKey, color: '', size: 22 }) as
        | React.ReactElement<{ icon?: IconName; focused?: boolean }>
        | null;
      return {
        route,
        options,
        icon: (el?.props?.icon ?? 'circle') as IconName,
        active: Boolean(el?.props?.focused) || route.key === focusedKey,
      };
    })
    .filter((t): t is NonNullable<typeof t> => t !== null);
  // A hidden screen with no parent tab (e.g. admin orders) keeps the first tab lit.
  if (tabs.length && !tabs.some((t) => t.active)) tabs[0].active = true;

  const activeIndex = Math.max(0, tabs.findIndex((t) => t.active));
  const activeIcon = tabs[activeIndex]?.icon ?? 'circle';
  const [width, setWidth] = useState(0);
  const slide = useRef(new Animated.Value(activeIndex)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const nativeDriver = Platform.OS !== 'web';

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slide, { toValue: activeIndex, duration: 420, easing: Easing.out(Easing.back(1.1)), useNativeDriver: nativeDriver }),
      Animated.sequence([
        Animated.timing(pop, { toValue: 0.75, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: nativeDriver }),
        Animated.spring(pop, { toValue: 1, useNativeDriver: nativeDriver, friction: 4, tension: 120 }),
      ]),
    ]).start();
  }, [activeIndex, slide, pop, nativeDriver]);

  const slotWidth = tabs.length ? width / tabs.length : 0;
  const notchSize = BUBBLE + RING * 2;
  const translateX =
    tabs.length > 1
      ? slide.interpolate({
          inputRange: tabs.map((_, i) => i),
          outputRange: tabs.map((_, i) => i * slotWidth + slotWidth / 2 - notchSize / 2),
        })
      : slotWidth / 2 - notchSize / 2;

  if (hidden) return null;

  return (
    <View style={[styles.wrap, { paddingBottom: barBottomPadding(insets.bottom) }]}>
      <View style={styles.bar} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Animated.View pointerEvents="none" style={[styles.notch, { transform: [{ translateX }] }]}>
            <Animated.View style={[styles.bubble, { transform: [{ scale: pop }] }]}>
              <MaterialIcons name={activeIcon} size={24} color={COLORS.white} />
            </Animated.View>
          </Animated.View>
        ) : null}
        {tabs.map(({ route, options, icon, active }) => {
          const label = typeof options.title === 'string' ? options.title : route.name;
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (route.key !== focusedKey && !event.defaultPrevented) navigation.navigate(route.name as never);
          };
          return (
            <TouchableOpacity
              key={route.key}
              testID={options.tabBarButtonTestID ?? `tab-${route.name}`}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: active }}
              activeOpacity={0.8}
              onPress={onPress}
              style={styles.slot}
            >
              {active ? (
                <Animated.Text
                  numberOfLines={1}
                  style={[styles.activeLabel, { opacity: pop.interpolate({ inputRange: [0.75, 1], outputRange: [0, 1], extrapolate: 'clamp' }) }]}
                >
                  {label}
                </Animated.Text>
              ) : (
                <MaterialIcons name={icon} size={23} color="rgba(255,255,255,0.62)" />
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: COLORS.background,
    paddingHorizontal: 14,
    paddingTop: BUBBLE / 2 + RING,
  },
  bar: {
    height: BAR_HEIGHT,
    borderRadius: 26,
    backgroundColor: BAR,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#073B35',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  slot: { flex: 1, height: BAR_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  activeLabel: {
    position: 'absolute',
    bottom: 7,
    fontSize: 11,
    fontFamily: FONTS.semibold,
    color: COLORS.white,
    letterSpacing: 0.2,
  },
  notch: {
    position: 'absolute',
    left: 0,
    zIndex: 2,
    top: -(BUBBLE / 2) - RING,
    width: BUBBLE + RING * 2,
    height: BUBBLE + RING * 2,
    borderRadius: (BUBBLE + RING * 2) / 2,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    width: BUBBLE,
    height: BUBBLE,
    borderRadius: BUBBLE / 2,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
});
