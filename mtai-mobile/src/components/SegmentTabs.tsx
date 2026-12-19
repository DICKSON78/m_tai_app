import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SPACING } from '../constants/theme';

export type SegmentTab<K extends string> = {
  key: K;
  label: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
  count?: number;
};

/** Underline tabs: teal label + indicator on the active tab, optional icon and count. */
export default function SegmentTabs<K extends string>({
  tabs,
  value,
  onChange,
  style,
}: {
  tabs: readonly SegmentTab<K>[];
  value: K;
  onChange: (key: K) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const scroll = tabs.length > 5;
  const items = tabs.map((t, i) => {
    const active = t.key === value;
    return (
      <TouchableOpacity
        key={t.key}
        testID={`segment-${t.key}`}
        activeOpacity={0.8}
        onPress={() => onChange(t.key)}
        style={[styles.tab, !scroll && styles.tabFlex, i > 0 && styles.tabJoin, active && styles.tabActive]}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
      >
        {t.icon ? <MaterialIcons name={t.icon} size={15} color={active ? COLORS.text : COLORS.gray[500]} /> : null}
        <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>{t.label}</Text>
        {typeof t.count === 'number' ? (
          <Text style={[styles.count, active && styles.countActive]}>{t.count}</Text>
        ) : null}
      </TouchableOpacity>
    );
  });
  return (
    <View style={[styles.wrap, style]}>
      {scroll ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>{items}</ScrollView>
      ) : (
        <View style={styles.row}>{items}</View>
      )}
    </View>
  );
}

const BORDER = COLORS.gray[300];

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: SPACING.md,
    marginBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: SPACING.md,
    backgroundColor: COLORS.gray[100],
    borderWidth: 1,
    borderColor: BORDER,
    borderTopLeftRadius: RADIUS.sm,
    borderTopRightRadius: RADIUS.sm,
    marginBottom: -1,
  },
  tabFlex: { flex: 1, paddingHorizontal: SPACING.xs },
  tabJoin: { marginLeft: -1 },
  tabActive: {
    backgroundColor: COLORS.background,
    borderBottomColor: COLORS.background,
    paddingVertical: SPACING.sm + 6,
    zIndex: 1,
  },
  label: { fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.gray[600] },
  labelActive: { color: COLORS.text, fontFamily: FONTS.bold },
  count: { fontFamily: FONTS.semibold, fontSize: 11, color: COLORS.gray[500] },
  countActive: { color: COLORS.primaryDark },
});
