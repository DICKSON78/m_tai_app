import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS } from '../../constants/theme';
import { STAR_COLOR } from '../../constants/reviewTags';

/** Read-only stars; halves are shown for averages like 4.5. */
export function Stars({ value, size = 14, empty = COLORS.gray[300] }: { value: number; size?: number; empty?: string }) {
  return (
    <View style={styles.row}>
      {[1, 2, 3, 4, 5].map((n) => {
        const name = value >= n ? 'star' : value >= n - 0.5 ? 'star-half' : 'star-border';
        return <MaterialIcons key={n} name={name} size={size} color={name === 'star-border' ? empty : STAR_COLOR} />;
      })}
    </View>
  );
}

/** Tap-to-rate stars. */
export function StarInput({
  value,
  onChange,
  size = 40,
  testID,
}: {
  value: number;
  onChange: (n: number) => void;
  size?: number;
  testID?: string;
}) {
  return (
    <View style={[styles.row, { gap: 6 }]} testID={testID}>
      {[1, 2, 3, 4, 5].map((n) => (
        <TouchableOpacity
          key={n}
          onPress={() => onChange(n)}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 2, right: 2 }}
          accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
          testID={testID ? `${testID}-${n}` : undefined}
        >
          <MaterialIcons name={n <= value ? 'star' : 'star-border'} size={size} color={n <= value ? STAR_COLOR : COLORS.gray[300]} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
