import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SPACING } from '../../constants/theme';
import { LOAD_SIZES } from '../../constants/vehicles';

/** "What are you sending?" — the load size decides which vehicles can take it. */
export default function LoadSizePicker({ value, onChange }: { value: string | null; onChange: (k: string) => void }) {
  return (
    <View style={styles.grid} testID="load-sizes">
      {LOAD_SIZES.map((l) => {
        const on = value === l.key;
        return (
          <TouchableOpacity
            key={l.key}
            style={[styles.card, on && styles.cardOn]}
            onPress={() => onChange(l.key)}
            activeOpacity={0.85}
            testID={`load-${l.key}`}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
          >
            <View style={styles.top}>
              <View style={[styles.icon, on && styles.iconOn]}>
                <MaterialIcons name={l.icon} size={18} color={on ? COLORS.white : COLORS.primaryDark} />
              </View>
              {on ? <MaterialIcons name="check-circle" size={18} color={COLORS.primaryDark} /> : null}
            </View>
            <Text style={styles.label}>{l.label}</Text>
            <Text style={styles.hint} numberOfLines={2}>{l.hint}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  card: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: SPACING.sm + 4,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.gray[200],
    backgroundColor: COLORS.white,
  },
  cardOn: { borderColor: COLORS.primary, backgroundColor: COLORS.teal[50] },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  icon: { width: 32, height: 32, borderRadius: RADIUS.sm, backgroundColor: COLORS.primary + '1A', alignItems: 'center', justifyContent: 'center' },
  iconOn: { backgroundColor: COLORS.primary },
  label: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  hint: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.textLight, marginTop: 2, lineHeight: 15 },
});
