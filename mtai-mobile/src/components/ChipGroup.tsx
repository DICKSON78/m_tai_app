import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SPACING } from '../constants/theme';

export interface ChipOption<T extends string | number> {
  key: T;
  label: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
}

interface Props<T extends string | number> {
  options: readonly ChipOption<T>[];
  value: T | null | undefined;
  onChange: (value: T) => void;
  testIDPrefix?: string;
}

/** Tinted selectable pills in the customer-app style. */
export default function ChipGroup<T extends string | number>({ options, value, onChange, testIDPrefix }: Props<T>) {
  return (
    <View style={styles.row}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <TouchableOpacity
            key={String(o.key)}
            testID={testIDPrefix ? `${testIDPrefix}-${o.key}` : undefined}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            activeOpacity={0.8}
            onPress={() => onChange(o.key)}
            style={[styles.chip, active && styles.chipActive]}
          >
            {o.icon ? (
              <MaterialIcons name={o.icon} size={16} color={active ? COLORS.white : COLORS.primaryDark} />
            ) : null}
            <Text style={[styles.text, active && styles.textActive]}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md - 2,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.teal[50],
    borderWidth: 1,
    borderColor: COLORS.teal[100],
  },
  chipActive: { backgroundColor: COLORS.primaryDark, borderColor: COLORS.primaryDark },
  text: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.primaryDark },
  textActive: { color: COLORS.white },
});
