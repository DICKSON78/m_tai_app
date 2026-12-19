import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SPACING } from '../constants/theme';

export type SegmentTab<K extends string> = {
  key: K;
  label: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
  count?: number;
};

const DEFAULT_ICONS: Record<string, keyof typeof MaterialIcons.glyphMap> = {
  all: 'apps',
  active: 'local-shipping',
  history: 'history',
  draft: 'edit-note',
  ordered: 'shopping-cart',
  received: 'inventory',
  cancelled: 'cancel',
  pending: 'schedule',
  processing: 'autorenew',
  completed: 'check-circle',
  today: 'today',
  week: 'date-range',
  month: 'calendar-month',
  custom: 'tune',
  confirmed: 'thumb-up-off-alt',
  earnings: 'payments',
  deductions: 'remove-circle-outline',
  leads: 'person-search',
  deals: 'handshake',
  activities: 'event-note',
  activity: 'event-note',
  browse: 'shopping-bag',
  create_order: 'assignment',
  new: 'add-circle-outline',
  existing: 'bookmarks',
};

/** Pill tab bar: icon over label; the active tab sits on a soft teal pill. */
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
  return (
    <View style={[styles.wrap, style]}>
      {tabs.map((t) => {
        const active = t.key === value;
        const icon = t.icon ?? DEFAULT_ICONS[t.key];
        const color = active ? COLORS.primaryDark : COLORS.gray[400];
        return (
          <TouchableOpacity
            key={t.key}
            testID={`segment-${t.key}`}
            activeOpacity={0.8}
            onPress={() => onChange(t.key)}
            style={[styles.tab, active && styles.tabActive]}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <View>
              {icon ? <MaterialIcons name={icon} size={17} color={color} /> : null}
              {typeof t.count === 'number' && t.count > 0 ? (
                <View style={[styles.badge, active && styles.badgeActive]}>
                  <Text style={styles.badgeText}>{t.count}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>{t.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    marginHorizontal: SPACING.md,
    marginBottom: SPACING.md,
    padding: 3,
    gap: 3,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.gray[100],
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  tabActive: { backgroundColor: COLORS.teal[50] },
  label: { fontFamily: FONTS.medium, fontSize: 11, color: COLORS.gray[400] },
  labelActive: { color: COLORS.primaryDark, fontFamily: FONTS.semibold },
  badge: {
    position: 'absolute',
    top: -6,
    right: -12,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: COLORS.gray[400],
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeActive: { backgroundColor: COLORS.primary },
  badgeText: { fontFamily: FONTS.bold, fontSize: 9, color: COLORS.white },
});
