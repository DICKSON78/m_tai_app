import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../api/client';
import { COLORS, FONTS, RADIUS, SPACING } from '../constants/theme';
import { confirmAction, showMessage } from '../utils/dialog';
import { extractErrorMessage } from '../utils/transport';
import Button from './Button';

export interface SavedOrderLine {
  id: number;
  product_id: number;
  product_variant_id?: number | null;
  quantity: number;
  unit_label?: string | null;
  name?: string | null;
  unit?: string | null;
  unit_price?: number | null;
  reason?: string;
}

export interface SavedOrderDetail {
  id: number;
  name: string;
  items: SavedOrderLine[];
  hidden_items: SavedOrderLine[];
}

interface SavedOrderSummary {
  id: number;
  name: string;
  items_count?: number;
}

interface Props {
  shopId: string | number;
  /** Current working copy, used for Save New / Save Changes. */
  items: { product_id: number; quantity: number }[];
  onLoad: (list: SavedOrderDetail) => void;
  onNew: () => void;
}

/**
 * Create Order §7: saved lists are per customer AND per store. Loading one
 * gives an editable working copy; the template only changes on Save Changes.
 */
export default function SavedOrdersBar({ shopId, items, onLoad, onNew }: Props) {
  const [lists, setLists] = useState<SavedOrderSummary[]>([]);
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [active, setActive] = useState<SavedOrderDetail | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await api.get(`/shops/${shopId}/saved-orders`);
      setLists(res.data?.data ?? []);
    } catch {
      setLists([]);
    }
  }, [shopId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const open = async (id: number) => {
    setBusy(true);
    try {
      const res = await api.get(`/saved-orders/${id}`);
      const detail: SavedOrderDetail = res.data?.data;
      setActive(detail);
      onLoad(detail);
    } catch (e) {
      showMessage('Could not open list', extractErrorMessage(e, 'Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const saveNew = async () => {
    if (!items.length) return showMessage('Nothing to save', 'Add at least one product with a quantity first.');
    if (!name.trim()) return showMessage('Name required', 'Give this list a name, e.g. "Weekly restock".');
    setBusy(true);
    try {
      const res = await api.post(`/shops/${shopId}/saved-orders`, { name: name.trim(), items });
      setActive(res.data?.data);
      setMode('existing');
      setName('');
      await refresh();
      showMessage('Saved', 'Your order list was saved for this store.');
    } catch (e) {
      showMessage('Could not save', extractErrorMessage(e, 'Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const saveChanges = async () => {
    if (!active) return;
    if (!items.length) return showMessage('Nothing to save', 'Add at least one product with a quantity first.');
    // Hidden lines are kept in the template even though they cannot be ordered now.
    const hidden = active.hidden_items.map((h) => ({ product_id: h.product_id, quantity: h.quantity }));
    setBusy(true);
    try {
      const res = await api.put(`/saved-orders/${active.id}`, { items: [...items, ...hidden] });
      setActive(res.data?.data);
      await refresh();
      showMessage('Changes saved', `"${active.name}" was updated.`);
    } catch (e) {
      showMessage('Could not save changes', extractErrorMessage(e, 'Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    if (!active) return;
    confirmAction('Delete saved list?', `"${active.name}" will be removed. Past orders are not affected.`, async () => {
      try {
        await api.delete(`/saved-orders/${active.id}`);
        setActive(null);
        onNew();
        await refresh();
      } catch (e) {
        showMessage('Could not delete', extractErrorMessage(e, 'Please try again.'));
      }
    }, 'Delete', true);
  };

  return (
    <View style={styles.wrap} testID="saved-orders">
      <View style={styles.segment}>
        {(['new', 'existing'] as const).map((m) => (
          <TouchableOpacity
            key={m}
            testID={`saved-mode-${m}`}
            style={[styles.segBtn, mode === m && styles.segBtnActive]}
            onPress={() => {
              setMode(m);
              if (m === 'new') {
                setActive(null);
                onNew();
              }
            }}
          >
            <Text style={[styles.segText, mode === m && styles.segTextActive]}>{m === 'new' ? 'New Order' : `Edit Existing (${lists.length})`}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {mode === 'existing' ? (
        lists.length === 0 ? (
          <Text style={styles.hint}>No saved lists for this store yet. Build an order and use “Save New”.</Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACING.sm }}>
            {lists.map((l) => (
              <TouchableOpacity key={l.id} testID={`saved-list-${l.id}`} onPress={() => open(l.id)} style={[styles.chip, active?.id === l.id && styles.chipActive]}>
                <MaterialIcons name="bookmark" size={14} color={active?.id === l.id ? COLORS.white : COLORS.primaryDark} />
                <Text style={[styles.chipText, active?.id === l.id && { color: COLORS.white }]}>
                  {l.name}
                  {l.items_count != null ? ` · ${l.items_count}` : ''}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )
      ) : null}

      {active && active.hidden_items.length > 0 ? (
        <View style={styles.hidden}>
          <MaterialIcons name="visibility-off" size={16} color="#92400E" />
          <Text style={styles.hiddenText}>
            Not available now (kept in your list): {active.hidden_items.map((h) => h.name ?? `#${h.product_id}`).join(', ')}
          </Text>
        </View>
      ) : null}

      {active ? (
        <View style={styles.actions}>
          <Button testID="saved-save-changes" title="Save Changes" size="sm" onPress={saveChanges} loading={busy} />
          <Button testID="saved-ignore" title="Ignore Changes" size="sm" variant="outline" onPress={() => open(active.id)} disabled={busy} />
          <TouchableOpacity onPress={remove} style={styles.iconBtn} accessibilityLabel="Delete saved list">
            <MaterialIcons name="delete-outline" size={20} color={COLORS.red[500]} />
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.actions}>
          <TextInput testID="saved-name" style={styles.input} value={name} onChangeText={setName} placeholder="List name (optional save)" placeholderTextColor={COLORS.gray[400]} />
          <Button testID="saved-save-new" title="Save New" size="sm" variant="outline" onPress={saveNew} loading={busy} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACING.sm, marginBottom: SPACING.md, padding: SPACING.sm, borderRadius: RADIUS.md, backgroundColor: COLORS.gray[50], borderWidth: 1, borderColor: COLORS.gray[200] },
  segment: { flexDirection: 'row', backgroundColor: COLORS.white, borderRadius: RADIUS.full, padding: 3, borderWidth: 1, borderColor: COLORS.gray[200] },
  segBtn: { flex: 1, paddingVertical: 7, borderRadius: RADIUS.full, alignItems: 'center' },
  segBtnActive: { backgroundColor: COLORS.primaryDark },
  segText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.gray[600] },
  segTextActive: { color: COLORS.white },
  hint: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: SPACING.md, paddingVertical: 6, borderRadius: RADIUS.full, backgroundColor: COLORS.teal[50] },
  chipActive: { backgroundColor: COLORS.primaryDark },
  chipText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.primaryDark },
  hidden: { flexDirection: 'row', gap: 6, backgroundColor: '#FFF7E6', borderRadius: RADIUS.md, padding: SPACING.sm },
  hiddenText: { flex: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: '#78350F' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  input: { flex: 1, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingHorizontal: SPACING.sm, paddingVertical: 7, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.text, backgroundColor: COLORS.white },
  iconBtn: { padding: 6 },
});
