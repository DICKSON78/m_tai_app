import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { COLORS } from '../constants/theme';

type IconName = keyof typeof MaterialIcons.glyphMap;

const BAR = '#073B35';
const BAR_HEIGHT = 58;
const BUBBLE = 50;
const RING = 6;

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

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(10, insets.bottom) }]}>
      <View style={styles.bar}>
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
                <View style={styles.notch}>
                  <View style={styles.bubble}>
                    <MaterialIcons name={icon} size={24} color={COLORS.white} />
                  </View>
                </View>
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
  notch: {
    position: 'absolute',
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
