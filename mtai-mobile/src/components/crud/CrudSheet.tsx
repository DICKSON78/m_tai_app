import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { fabStore } from '../fab/fabStore';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import Input from '../Input';
import { COLORS, FONTS, RADIUS, SPACING } from '../../constants/theme';
import { FIELD, FIELD_COMPACT } from '../../constants/inputStyle';
import { confirmAsync } from '../../utils/dialog';

type IconName = keyof typeof MaterialIcons.glyphMap;

export interface Option {
  value: string | number;
  label: string;
  hint?: string;
}

interface BaseField {
  key: string;
  label: string;
  required?: boolean;
  icon?: IconName;
  placeholder?: string;
  /** Shown only when editing / only when creating. */
  only?: 'create' | 'edit';
  /** Small button beside a text field, e.g. scan a barcode or generate an SKU. */
  action?: { icon: IconName; label: string; onPress: (setValue: (v: string) => void, current: string) => void };
}

export interface LineColumn {
  key: string;
  label: string;
  type: 'picker' | 'number' | 'text';
  options?: Option[];
  flex?: number;
  placeholder?: string;
}

export type FieldDef =
  | (BaseField & { type: 'text' | 'email' | 'phone' | 'number' | 'multiline' | 'date' })
  | (BaseField & { type: 'select'; options: Option[] })
  | (BaseField & { type: 'picker'; options: Option[] })
  | (BaseField & { type: 'lines'; columns: LineColumn[]; minRows?: number; addLabel?: string });

export type Values = Record<string, any>;

export interface ExtraAction {
  label: string;
  icon: IconName;
  tone?: 'primary' | 'danger' | 'neutral';
  onPress: () => Promise<void> | void;
}

const today = () => new Date().toISOString().slice(0, 10);

/** Turns a Laravel 422 into { field: message } plus a top-level message. */
function readErrors(err: any): { message: string; fields: Record<string, string> } {
  const data = err?.response?.data;
  const fields: Record<string, string> = {};
  if (data?.errors && typeof data.errors === 'object') {
    for (const [k, v] of Object.entries(data.errors)) {
      fields[k.split('.')[0]] = Array.isArray(v) ? String(v[0]) : String(v);
    }
  }
  return { message: data?.message || err?.message || 'Could not save. Please try again.', fields };
}

function OptionPicker({
  visible,
  title,
  options,
  value,
  onPick,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: Option[];
  value: unknown;
  onPick: (o: Option) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  useEffect(() => {
    if (visible) setQ('');
  }, [visible]);
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(n)) : options;
  }, [options, q]);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
      <View style={[styles.sheet, styles.pickerSheet]}>
        <View style={styles.handle} />
        <Text style={styles.sheetTitle}>{title}</Text>
        <View style={styles.pickerSearch}>
          <MaterialIcons name="search" size={18} color={COLORS.primaryDark} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={`Search ${title.toLowerCase()}`}
            placeholderTextColor={COLORS.gray[400]}
            style={styles.pickerInput}
          />
        </View>
        <FlatList
          data={list}
          keyExtractor={(o) => String(o.value)}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={styles.empty}>Nothing found</Text>}
          renderItem={({ item }) => {
            const selected = String(item.value) === String(value);
            return (
              <TouchableOpacity
                style={[styles.pickRow, selected && styles.pickRowOn]}
                onPress={() => {
                  onPick(item);
                  onClose();
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.pickLabel}>{item.label}</Text>
                  {item.hint ? <Text style={styles.pickHint}>{item.hint}</Text> : null}
                </View>
                {selected ? <MaterialIcons name="check-circle" size={20} color={COLORS.primary} /> : null}
              </TouchableOpacity>
            );
          }}
        />
      </View>
    </Modal>
  );
}

function PickerField({
  label,
  icon,
  value,
  options,
  placeholder,
  error,
  onChange,
  compact,
}: {
  label?: string;
  icon?: IconName;
  value: unknown;
  options: Option[];
  placeholder?: string;
  error?: string;
  onChange: (v: string | number) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => String(o.value) === String(value));
  return (
    <View>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TouchableOpacity
        style={[compact ? styles.pickCompact : styles.pickField, error ? styles.fieldError : null]}
        onPress={() => setOpen(true)}
        activeOpacity={0.8}
      >
        {!compact ? (
          <View style={styles.pickIcon}>
            <MaterialIcons name={icon ?? 'list'} size={18} color={COLORS.primaryDark} />
          </View>
        ) : null}
        <Text style={[styles.pickValue, !current && styles.pickPlaceholder]} numberOfLines={1}>
          {current?.label ?? placeholder ?? 'Choose'}
        </Text>
        <MaterialIcons name="expand-more" size={20} color={COLORS.gray[500]} />
      </TouchableOpacity>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <OptionPicker
        visible={open}
        title={label || placeholder || 'Choose'}
        options={options}
        value={value}
        onPick={(o) => onChange(o.value)}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

export default function CrudSheet({
  visible,
  title,
  subtitle,
  icon = 'edit',
  fields,
  initial,
  isEdit,
  submitLabel,
  onSubmit,
  onDelete,
  deleteLabel = 'Delete',
  extraActions = [],
  hideSubmit,
  children,
  onClose,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  icon?: IconName;
  fields: FieldDef[];
  initial?: Values | null;
  isEdit?: boolean;
  submitLabel?: string;
  onSubmit: (values: Values) => Promise<void>;
  onDelete?: () => Promise<void>;
  deleteLabel?: string;
  extraActions?: ExtraAction[];
  /** Read-only sheets (e.g. a posted journal entry) show no save button. */
  hideSubmit?: boolean;
  /** Extra content shown above the fields, such as a read-only summary. */
  children?: React.ReactNode;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const shown = fields.filter((f) => !f.only || (f.only === 'edit') === !!isEdit);

  useEffect(() => {
    if (!visible) return;
    const v: Values = {};
    for (const f of fields) {
      const raw = initial?.[f.key];
      if (f.type === 'lines') {
        const rows = Array.isArray(raw) && raw.length ? raw : Array.from({ length: f.minRows ?? 1 }, () => ({}));
        v[f.key] = rows.map((r: Values) => ({ ...r }));
      } else if (f.type === 'date') {
        v[f.key] = raw ? String(raw).slice(0, 10) : f.required ? today() : '';
      } else {
        v[f.key] = raw == null ? '' : raw;
      }
    }
    setValues(v);
    setErrors({});
    setMessage(null);
    setBusy(false);
  }, [visible, initial, fields]);

  const set = (key: string, val: unknown) => {
    setValues((prev) => ({ ...prev, [key]: val }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: '' }));
  };

  const run = async (fn: () => Promise<void> | void) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } catch (err) {
      const { message: m, fields: fe } = readErrors(err);
      setErrors(fe);
      setMessage(m);
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    const missing: Record<string, string> = {};
    for (const f of shown) {
      if (!f.required) continue;
      const v = values[f.key];
      if (f.type === 'lines' ? !Array.isArray(v) || v.length === 0 : v === '' || v == null) {
        missing[f.key] = `${f.label} is required`;
      }
    }
    if (Object.keys(missing).length) {
      setErrors(missing);
      setMessage('Please fill in the required fields.');
      return;
    }
    const out: Values = {};
    for (const f of shown) {
      const v = values[f.key];
      if (f.type === 'number') out[f.key] = v === '' ? null : Number(v);
      else if (f.type === 'lines') {
        out[f.key] = (v as Values[]).map((row) => {
          const r: Values = {};
          for (const c of f.columns) r[c.key] = c.type === 'number' ? Number(row[c.key] || 0) : row[c.key] ?? null;
          return r;
        });
      } else out[f.key] = v === '' ? null : v;
      // On create, leave blank fields out so the server's defaults apply.
      if (!isEdit && (out[f.key] === null || out[f.key] === undefined)) delete out[f.key];
    }
    void run(() => onSubmit(out));
  };

  const del = async () => {
    if (!onDelete) return;
    const ok = await confirmAsync(`${deleteLabel}?`, 'This cannot be undone.', deleteLabel, true);
    if (ok) void run(onDelete);
  };

  const renderField = (f: FieldDef) => {
    const err = errors[f.key];
    const label = `${f.label}${f.required ? ' *' : ''}`;
    switch (f.type) {
      case 'select':
        return (
          <View key={f.key}>
            <Text style={styles.label}>{label}</Text>
            <View style={styles.chips}>
              {f.options.map((o) => {
                const on = String(values[f.key]) === String(o.value);
                return (
                  <TouchableOpacity
                    key={String(o.value)}
                    testID={`crud-${f.key}-${o.value}`}
                    style={[styles.chip, on && styles.chipOn]}
                    onPress={() => set(f.key, o.value)}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{o.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {err ? <Text style={styles.error}>{err}</Text> : null}
          </View>
        );
      case 'picker':
        return (
          <PickerField
            key={f.key}
            label={label}
            icon={f.icon}
            value={values[f.key]}
            options={f.options}
            placeholder={f.placeholder}
            error={err}
            onChange={(v) => set(f.key, v)}
          />
        );
      case 'lines': {
        const rows: Values[] = values[f.key] ?? [];
        const setRow = (i: number, key: string, val: unknown) =>
          set(f.key, rows.map((r, idx) => (idx === i ? { ...r, [key]: val } : r)));
        return (
          <View key={f.key}>
            <Text style={styles.label}>{label}</Text>
            {rows.map((row, i) => (
              <View key={i} style={styles.lineCard}>
                <View style={styles.lineHead}>
                  <Text style={styles.lineNo}>#{i + 1}</Text>
                  {rows.length > (f.minRows ?? 1) ? (
                    <TouchableOpacity onPress={() => set(f.key, rows.filter((_, idx) => idx !== i))} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <MaterialIcons name="delete-outline" size={18} color={COLORS.red[500]} />
                    </TouchableOpacity>
                  ) : null}
                </View>
                <View style={styles.lineCols}>
                  {f.columns.map((c) => (
                    <View key={c.key} style={{ flex: c.flex ?? 1, minWidth: c.type === 'picker' ? '100%' : 0 }}>
                      <Text style={styles.lineLabel}>{c.label}</Text>
                      {c.type === 'picker' ? (
                        <PickerField
                          compact
                          value={row[c.key]}
                          options={c.options ?? []}
                          placeholder={c.placeholder ?? `Choose ${c.label.toLowerCase()}`}
                          onChange={(v) => setRow(i, c.key, v)}
                        />
                      ) : (
                        <TextInput
                          value={row[c.key] == null ? '' : String(row[c.key])}
                          onChangeText={(t) => setRow(i, c.key, c.type === 'number' ? t.replace(/[^0-9.]/g, '') : t)}
                          keyboardType={c.type === 'number' ? 'decimal-pad' : 'default'}
                          placeholder={c.placeholder ?? (c.type === 'number' ? '0' : '')}
                          placeholderTextColor={COLORS.gray[400]}
                          style={FIELD_COMPACT}
                        />
                      )}
                    </View>
                  ))}
                </View>
              </View>
            ))}
            <TouchableOpacity style={styles.addLine} onPress={() => set(f.key, [...rows, {}])}>
              <MaterialIcons name="add" size={18} color={COLORS.primaryDark} />
              <Text style={styles.addLineText}>{f.addLabel ?? 'Add line'}</Text>
            </TouchableOpacity>
            {err ? <Text style={styles.error}>{err}</Text> : null}
          </View>
        );
      }
      default: {
        const iconName: IconName =
          f.icon ??
          ({ email: 'alternate-email', phone: 'phone', number: 'tag', date: 'event', multiline: 'notes', text: 'edit' } as Record<string, IconName>)[f.type];
        const input = (
          <Input
            key={f.key}
            label={label}
            value={values[f.key] == null ? '' : String(values[f.key])}
            onChangeText={(t) => set(f.key, f.type === 'number' ? t.replace(/[^0-9.]/g, '') : t)}
            placeholder={f.placeholder ?? (f.type === 'date' ? 'YYYY-MM-DD' : undefined)}
            keyboardType={
              f.type === 'number' ? 'decimal-pad' : f.type === 'phone' ? 'phone-pad' : f.type === 'email' ? 'email-address' : 'default'
            }
            autoCapitalize={f.type === 'email' ? 'none' : undefined}
            multiline={f.type === 'multiline'}
            error={err}
            icon={<MaterialIcons name={iconName} size={20} />}
            style={f.action ? { flex: 1 } : undefined}
          />
        );
        if (!f.action) return input;
        const action = f.action;
        return (
          <View key={f.key} style={styles.actionRow}>
            {input}
            <TouchableOpacity
              style={[styles.actionBtn, label ? { marginTop: 26 } : null]}
              onPress={() => action.onPress((v) => set(f.key, v), values[f.key] == null ? '' : String(values[f.key]))}
              accessibilityLabel={action.label}
              testID={`crud-${f.key}-action`}
            >
              <MaterialIcons name={action.icon} size={22} color={COLORS.primaryDark} />
            </TouchableOpacity>
          </View>
        );
      }
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetWrap}>
        <View style={styles.sheet} testID="crud-sheet">
          <View style={styles.handle} />
          <View style={styles.head}>
            <View style={styles.headIcon}>
              <MaterialIcons name={icon} size={20} color={COLORS.primaryDark} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>{title}</Text>
              {subtitle ? <Text style={styles.sheetSub}>{subtitle}</Text> : null}
            </View>
            <TouchableOpacity style={styles.close} onPress={onClose} testID="crud-close">
              <MaterialIcons name="close" size={18} color={COLORS.gray[500]} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {message ? (
              <View style={styles.banner}>
                <MaterialIcons name="error-outline" size={18} color={COLORS.red[700]} />
                <Text style={styles.bannerText}>{message}</Text>
              </View>
            ) : null}
            {children}
            {shown.map(renderField)}

            {extraActions.length ? (
              <View style={styles.extraRow}>
                {extraActions.map((a) => (
                  <TouchableOpacity
                    key={a.label}
                    style={[styles.extra, a.tone === 'danger' && styles.extraDanger, a.tone === 'primary' && styles.extraPrimary]}
                    onPress={() => void run(a.onPress)}
                    disabled={busy}
                  >
                    <MaterialIcons
                      name={a.icon}
                      size={16}
                      color={a.tone === 'danger' ? COLORS.red[700] : a.tone === 'primary' ? COLORS.white : COLORS.primaryDark}
                    />
                    <Text style={[styles.extraText, a.tone === 'danger' && { color: COLORS.red[700] }, a.tone === 'primary' && { color: COLORS.white }]}>
                      {a.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, SPACING.md) }]}>
            {onDelete ? (
              <TouchableOpacity style={styles.deleteBtn} onPress={del} disabled={busy} testID="crud-delete">
                <MaterialIcons name="delete-outline" size={20} color={COLORS.red[700]} />
              </TouchableOpacity>
            ) : null}
            {hideSubmit ? (
              <TouchableOpacity style={[styles.saveBtn, styles.closeBtn]} onPress={onClose} testID="crud-done">
                <Text style={[styles.saveText, { color: COLORS.primaryDark }]}>Close</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={[styles.saveBtn, busy && { opacity: 0.7 }]} onPress={submit} disabled={busy} testID="crud-save">
                {busy ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={styles.saveText}>{submitLabel ?? (isEdit ? 'Save changes' : 'Create')}</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Round "+" button that floats above the tab bar. */
let fabIds = 0;

/**
 * The screen's "+" button. It registers with the tabs layout's FabHost while
 * the screen is focused; FabHost draws it 2px above the bottom bar and hides
 * it while lists scroll (spread useFabScroll() on the list).
 */
export function AddFab({ onPress, label, testID, icon }: { onPress: () => void; label: string; testID?: string; icon?: string }) {
  const id = useRef(0);
  if (!id.current) id.current = ++fabIds;
  const config = { id: id.current, label, testID, icon, onPress };
  const latest = useRef(config);
  latest.current = config;

  useFocusEffect(
    useCallback(() => {
      fabStore.register(latest.current);
      return () => fabStore.unregister(id.current);
    }, [])
  );
  useEffect(() => {
    fabStore.update(config);
  });
  return null;
}

const styles = StyleSheet.create({
  actionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  actionBtn: { width: 52, height: 52, borderRadius: 16, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(5,8,20,0.5)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '92%',
    paddingBottom: SPACING.md,
  },
  pickerSheet: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '75%', paddingHorizontal: SPACING.lg },
  handle: { alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: COLORS.gray[300], marginTop: 10, marginBottom: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm },
  headIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.text },
  sheetSub: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.gray[500] },
  close: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.gray[100], alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.lg, gap: SPACING.md },
  banner: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: COLORS.red[50], borderRadius: 14, padding: 12 },
  bannerText: { flex: 1, fontFamily: FONTS.medium, fontSize: 13, color: COLORS.red[700] },
  label: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.text, marginBottom: SPACING.xs + 2, marginLeft: 4 },
  error: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.error, marginTop: 6, marginLeft: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: COLORS.white, borderWidth: 1.5, borderColor: '#A7EBDC' },
  chipOn: { backgroundColor: COLORS.primaryDark, borderColor: COLORS.primaryDark },
  chipText: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.primaryDark },
  chipTextOn: { color: COLORS.white },
  pickField: { ...(FIELD as object), flexDirection: 'row', alignItems: 'center', paddingLeft: 7, paddingVertical: 0, minHeight: 54 },
  pickCompact: { ...(FIELD_COMPACT as object), flexDirection: 'row', alignItems: 'center' },
  fieldError: { borderColor: COLORS.error },
  pickIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  pickValue: { flex: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.md, color: COLORS.text },
  pickPlaceholder: { color: COLORS.gray[400] },
  pickerSearch: { ...(FIELD as object), flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 0, marginVertical: SPACING.sm },
  pickerInput: { flex: 1, minWidth: 0, fontFamily: FONTS.regular, fontSize: FONTS.size.md, color: COLORS.text, paddingVertical: 12, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  pickRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 12, borderRadius: 14 },
  pickRowOn: { backgroundColor: COLORS.teal[50] },
  pickLabel: { fontFamily: FONTS.medium, fontSize: 15, color: COLORS.text },
  pickHint: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.gray[500] },
  empty: { textAlign: 'center', fontFamily: FONTS.regular, color: COLORS.gray[500], marginTop: SPACING.lg },
  lineCard: { backgroundColor: COLORS.white, borderRadius: 18, padding: 12, borderWidth: 1, borderColor: COLORS.gray[100], marginBottom: 8 },
  lineHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  lineNo: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.gray[500] },
  lineCols: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lineLabel: { fontFamily: FONTS.medium, fontSize: 11, color: COLORS.gray[500], marginBottom: 4, marginLeft: 4 },
  addLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 999, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#A7EBDC', backgroundColor: COLORS.white },
  addLineText: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.primaryDark },
  extraRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  extra: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, backgroundColor: COLORS.teal[50] },
  extraPrimary: { backgroundColor: COLORS.primaryDark },
  extraDanger: { backgroundColor: COLORS.red[50] },
  extraText: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.primaryDark },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm, borderTopWidth: 1, borderTopColor: COLORS.gray[100] },
  deleteBtn: { width: 52, height: 52, borderRadius: 26, backgroundColor: COLORS.red[50], alignItems: 'center', justifyContent: 'center' },
  saveBtn: { flex: 1, height: 52, borderRadius: RADIUS.full, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  closeBtn: { backgroundColor: COLORS.teal[50], borderWidth: 1.5, borderColor: '#A7EBDC' },
  saveText: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.white },
});
