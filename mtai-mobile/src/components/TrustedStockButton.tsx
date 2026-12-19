import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../api/client';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';

interface Item { id: number; name: string; unit?: string | null; status: 'in_stock' | 'out_of_stock' }

/** Create Order §9: key icon → store-issued code → read-only In/Out of stock list. */
export default function TrustedStockButton({ businessId, style }: { businessId: number | string; style?: object }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => { setOpen(false); setItems(null); setCode(''); setError(''); };

  const unlock = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.post(`/shops/${businessId}/trusted-view`, { code: code.trim() });
      setItems(res.data?.items ?? []);
      setName(res.data?.business?.name ?? '');
    } catch (e: any) {
      setError(e?.response?.status === 429 ? 'Too many attempts. Please wait a minute.' : e?.response?.data?.message || 'Could not open the stock view.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <TouchableOpacity testID="trusted-stock-open" onPress={() => setOpen(true)} style={style} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel="Trusted stock view">
        <MaterialIcons name="vpn-key" size={20} color={COLORS.primaryDark} />
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          <View style={styles.card}>
            <View style={styles.head}>
              <MaterialIcons name="vpn-key" size={18} color={COLORS.primaryDark} />
              <Text style={styles.title}>{items ? name || 'Availability' : 'Trusted stock view'}</Text>
              <TouchableOpacity onPress={close} accessibilityLabel="Close"><MaterialIcons name="close" size={20} color={COLORS.gray[400]} /></TouchableOpacity>
            </View>
            {!items ? (
              <View style={{ padding: SPACING.md }}>
                <Text style={styles.text}>Enter the access code this store gave you. It only works on your account.</Text>
                <TextInput
                  testID="trusted-code"
                  value={code}
                  onChangeText={(t) => setCode(t.toUpperCase())}
                  placeholder="XXXX-XXXX"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  style={styles.input}
                />
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <TouchableOpacity style={[styles.button, (busy || code.trim().length < 4) && { opacity: 0.5 }]} disabled={busy || code.trim().length < 4} onPress={unlock}>
                  {busy ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.buttonText}>View availability</Text>}
                </TouchableOpacity>
              </View>
            ) : (
              <FlatList
                testID="trusted-list"
                data={items}
                keyExtractor={(i) => String(i.id)}
                style={{ maxHeight: 420 }}
                ListHeaderComponent={<Text style={[styles.text, { paddingHorizontal: SPACING.md, paddingTop: SPACING.sm }]}>Read-only. Shows availability only.</Text>}
                renderItem={({ item }) => (
                  <View style={styles.row}>
                    <Text style={styles.rowName} numberOfLines={1}>{item.name}{item.unit ? ` · ${item.unit}` : ''}</Text>
                    <Text style={[styles.status, { color: item.status === 'in_stock' ? COLORS.primaryDark : COLORS.gray[400] }]}>
                      {item.status === 'in_stock' ? 'In stock' : 'Out of stock'}
                    </Text>
                  </View>
                )}
              />
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(11,19,43,0.45)', justifyContent: 'center', padding: SPACING.lg },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, overflow: 'hidden', ...SHADOWS.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.gray[100] },
  title: { flex: 1, fontFamily: FONTS.bold, fontSize: 16, color: COLORS.secondary },
  text: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.gray[500] },
  input: { marginTop: SPACING.md, borderWidth: 1, borderColor: COLORS.gray[200], borderRadius: RADIUS.md, paddingVertical: 12, textAlign: 'center', fontSize: 18, letterSpacing: 4, fontFamily: FONTS.semibold, color: COLORS.secondary },
  error: { color: COLORS.error, marginTop: 8, fontFamily: FONTS.regular, fontSize: 13 },
  button: { marginTop: SPACING.md, backgroundColor: COLORS.primaryDark, borderRadius: RADIUS.md, height: 48, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: COLORS.white, fontFamily: FONTS.semibold, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.gray[50] },
  rowName: { flex: 1, fontFamily: FONTS.medium, fontSize: 14, color: COLORS.secondary, paddingRight: 8 },
  status: { fontFamily: FONTS.semibold, fontSize: 12 },
});
