import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FIELD } from '../../constants/inputStyle';
import BottomSheet from '../BottomSheet';
import { SheetIcon } from '../details/DetailKit';
import { COLORS, FONTS, RADIUS, SPACING } from '../../constants/theme';

export type Place = { id: number | null; name: string };

/**
 * A field that opens a searchable bottom sheet of places (region, district,
 * ward, street). With allowCustom, a name typed that is not in the list can be
 * used as is (streets are not all in the reference data yet).
 */
export default function LocationSelect({
  label,
  icon,
  value,
  placeholder,
  disabled,
  load,
  onChange,
  allowCustom,
  error,
  testID,
}: {
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  value: Place | null;
  placeholder: string;
  disabled?: boolean;
  load: () => Promise<Place[]>;
  onChange: (p: Place) => void;
  allowCustom?: boolean;
  error?: string;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Place[]>([]);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!open) return;
    setQ('');
    setLoading(true);
    load()
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [open, load]);

  const filtered = useMemo(() => {
    const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
    const term = norm(q);
    return term ? items.filter((i) => norm(i.name).includes(term)) : items;
  }, [items, q]);

  const custom = allowCustom && q.trim() && !items.some((i) => i.name.toLowerCase() === q.trim().toLowerCase());

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity
        testID={testID}
        activeOpacity={0.8}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[styles.input, disabled && styles.inputDisabled, error ? styles.inputError : null]}
      >
        <View style={styles.iconCircle}>
          <MaterialIcons name={icon} size={18} color={COLORS.primaryDark} />
        </View>
        <Text style={[styles.value, !value && styles.placeholder]} numberOfLines={1}>
          {value?.name ?? placeholder}
        </Text>
        <MaterialIcons name="expand-more" size={22} color={COLORS.gray[400]} />
      </TouchableOpacity>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={label}
        subtitle={allowCustom ? 'Search, pick, or type a new name' : 'Search or pick from the list'}
        leading={<SheetIcon icon={icon} />}
        testID="location-sheet"
      >
          <View style={styles.pickBody}>
            <View style={styles.search}>
              <MaterialIcons name="search" size={20} color={COLORS.gray[400]} />
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder={`Search ${label.toLowerCase()}`}
                placeholderTextColor={COLORS.gray[400]}
                style={styles.searchInput}
                autoFocus
              />
            </View>
            {loading ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginVertical: SPACING.xl }} />
            ) : (
              <FlatList
                data={filtered}
                keyExtractor={(i, k) => `${i.id ?? 'c'}-${k}`}
                keyboardShouldPersistTaps="handled"
                style={{ maxHeight: 380 }}
                ListHeaderComponent={
                  custom ? (
                    <TouchableOpacity
                      style={styles.row}
                      onPress={() => {
                        onChange({ id: null, name: q.trim() });
                        setOpen(false);
                      }}
                    >
                      <MaterialIcons name="add-location-alt" size={20} color={COLORS.primaryDark} />
                      <Text style={styles.rowText}>Use “{q.trim()}”</Text>
                    </TouchableOpacity>
                  ) : null
                }
                ListEmptyComponent={
                  custom ? null : <Text style={styles.empty}>Nothing found{allowCustom ? ' — type a name to add it' : ''}.</Text>
                }
                renderItem={({ item }) => {
                  const selected = value?.name === item.name;
                  return (
                    <TouchableOpacity
                      style={[styles.row, selected && styles.rowSelected]}
                      onPress={() => {
                        onChange(item);
                        setOpen(false);
                      }}
                    >
                      <MaterialIcons name="place" size={18} color={selected ? COLORS.primaryDark : COLORS.gray[400]} />
                      <Text style={[styles.rowText, selected && styles.rowTextSelected]}>{item.name}</Text>
                      {selected ? <MaterialIcons name="check" size={18} color={COLORS.primaryDark} /> : null}
                    </TouchableOpacity>
                  );
                }}
              />
            )}
          </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: SPACING.md },
  label: { fontSize: FONTS.size.sm, fontFamily: FONTS.semibold, color: COLORS.text, marginBottom: 6, marginLeft: 4 },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
    height: 54,
    paddingLeft: 7,
    paddingRight: SPACING.md,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
    borderColor: '#A7EBDC',
    backgroundColor: COLORS.white,
  },
  iconCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  inputDisabled: { opacity: 0.5 },
  inputError: { borderColor: COLORS.red[500] },
  value: { flex: 1, fontSize: FONTS.size.md, fontFamily: FONTS.regular, color: COLORS.text },
  placeholder: { color: COLORS.gray[400] },
  error: { marginTop: 4, marginLeft: 6, fontSize: FONTS.size.xs, color: COLORS.red[500], fontFamily: FONTS.regular },
  pickBody: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.md },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(5,8,20,0.5)' },
  sheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
  },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: COLORS.gray[200], marginBottom: SPACING.md },
  sheetTitle: { fontSize: FONTS.size.lg, fontFamily: FONTS.bold, color: COLORS.text, marginBottom: SPACING.sm },
  search: { ...FIELD, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingVertical: 0, marginBottom: SPACING.sm },

  searchInput: { flex: 1, minWidth: 0, fontSize: FONTS.size.md, fontFamily: FONTS.regular, color: COLORS.text, paddingVertical: 12, ...(FIELD.outlineStyle ? { outlineStyle: 'none' } : null) } as any,
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingVertical: 13, paddingHorizontal: SPACING.sm, borderRadius: RADIUS.md },
  rowSelected: { backgroundColor: COLORS.teal[50] },
  rowText: { flex: 1, fontSize: FONTS.size.md, fontFamily: FONTS.medium, color: COLORS.text },
  rowTextSelected: { color: COLORS.primaryDark, fontFamily: FONTS.semibold },
  empty: { textAlign: 'center', marginVertical: SPACING.lg, color: COLORS.textLight, fontFamily: FONTS.regular },
});
