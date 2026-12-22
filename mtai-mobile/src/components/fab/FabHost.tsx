import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, SPACING } from '../../constants/theme';
import { BAR_HEIGHT, barBottomPadding } from '../NotchTabBar';
import { useFabState } from './fabStore';

const GAP = 2;
const SIZE = 56;

/** Draws the registered "+" 2px above the dark bottom bar; slides away while lists scroll. */
export default function FabHost() {
  const insets = useSafeAreaInsets();
  const { fab, hidden } = useFabState();
  const show = !!fab && !hidden;
  const anim = useRef(new Animated.Value(show ? 1 : 0)).current;
  const [mounted, setMounted] = useState(show);
  const native = Platform.OS !== 'web';

  useEffect(() => {
    if (show) setMounted(true);
    Animated.spring(anim, {
      toValue: show ? 1 : 0,
      damping: 18,
      stiffness: 260,
      useNativeDriver: native,
    }).start(({ finished }) => {
      if (finished && !show) setMounted(false);
    });
  }, [show, anim, native]);

  if (!fab && !mounted) return null;

  const bottom = barBottomPadding(insets.bottom) + BAR_HEIGHT + GAP;
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Animated.View
        pointerEvents={show ? 'auto' : 'none'}
        style={[
          styles.wrap,
          {
            bottom,
            opacity: anim,
            transform: [
              { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
              { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
            ],
          },
        ]}
      >
        <TouchableOpacity
          style={styles.fab}
          activeOpacity={0.85}
          onPress={() => fab?.onPress()}
          testID={fab?.testID}
          accessibilityLabel={fab?.label}
        >
          <MaterialIcons name={(fab?.icon as any) ?? 'add'} size={28} color={COLORS.white} />
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', right: SPACING.lg + 4 },
  fab: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: COLORS.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 8,
  },
});
