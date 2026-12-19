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
  const scroll = tabs.length > 4;
  const items = tabs.map((t) => {
    const active = t.key === value;
    return (
      <TouchableOpacity
        key={t.key}
        testID={`segment-${t.key}`}
        activeOpacity={0.8}
        onPress={() => onChange(t.key)}
        style={[styles.tab, !scroll && styles.tabFlex]}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
      >
        <View style={styles.labelRow}>
          {t.icon ? <MaterialIcons name={t.icon} size={16} color={active ? COLORS.primaryDark : COLORS.gray[400]} /> : null}
          <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>{t.label}</Text>
          {typeof t.count === 'number' ? (
            <View style={[styles.count, active && styles.countActive]}>
              <Text style={[styles.countText, active && styles.countTextActive]}>{t.count}</Text>
            </View>
          ) : null}
        </View>
        <View style={[styles.indicator, active && styles.indicatorActive]} />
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

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: SPACING.md,
    marginBottom: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray[200],
  },
  row: { flexDirection: 'row', gap: SPACING.xs },
  tab: { paddingTop: SPACING.sm, paddingHorizontal: SPACING.sm, alignItems: 'center' },
  tabFlex: { flex: 1 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: SPACING.sm },
  label: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.gray[500] },
  labelActive: { color: COLORS.primaryDark, fontFamily: FONTS.bold },
  count: { minWidth: 20, paddingHorizontal: 6, height: 20, borderRadius: RADIUS.full, backgroundColor: COLORS.gray[100], alignItems: 'center', justifyContent: 'center' },
  countActive: { backgroundColor: COLORS.primary },
  countText: { fontFamily: FONTS.bold, fontSize: 11, color: COLORS.gray[500] },
  countTextActive: { color: COLORS.white },
  indicator: { height: 3, alignSelf: 'stretch', borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: 'transparent', marginBottom: -1 },
  indicatorActive: { backgroundColor: COLORS.primary },
});
