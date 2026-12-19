import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import api from '../api/client';
import Header from '../components/Header';
import EmptyState from '../components/EmptyState';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { confirmAction, showMessage } from '../utils/dialog';

/**
 * Du4Me — account-holder side (Req §5 steps 4 and 7). Approve or decline a
 * shop assistant's request, then confirm or send back the prepared order.
 */

interface Line { name: string; unit_label?: string | null; quantity: number; line_total: number }
interface Incoming {
  id: number;
  status: string;
  shop: { id: number; name: string };
  assistant: { name: string };
  items: Line[];
  total: number | null;
  payment_method?: string | null;
  delivery_address?: string | null;
  code?: string | null;
  code_expires_at?: string | null;
  close_reason?: string | null;
  order_id?: number | null;
  created_at: string;
}

const money = (n: number | null | undefined) => `TZS ${Math.round(Number(n || 0)).toLocaleString()}`;
const PAYMENT: Record<string, string> = { cash: 'Cash', mobile_money: 'Mobile money', bank_transfer: 'Bank transfer', card: 'Card', other: 'Other' };
const CLOSED_LABEL: Record<string, string> = {
  order_confirmed: 'Order placed',
  customer_declined: 'Declined',
  assistant_cancelled: 'Cancelled by the shop',
  expired: 'Expired',
  replaced: 'Replaced by a newer request',
  too_many_attempts: 'Locked after wrong codes',
};

export default function AssistRequestsScreen({ orderDetailPath = '/(customer)/order-detail' }: { orderDetailPath?: string | null }) {
  const [rows, setRows] = useState<Incoming[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [notes, setNotes] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    try {
      const r = await api.get('/assisted-sessions/incoming');
      setRows(r.data?.data ?? []);
    } catch {
      setRows([]);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => {
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  const post = async (id: number, action: string, body?: any, success?: string) => {
    try {
      const r = await api.post(`/assisted-sessions/${id}/${action}`, body);
      if (success) showMessage(success, r.data?.message, undefined, { tone: 'success' });
      await load();
    } catch (e: any) {
      showMessage('Something went wrong', e?.response?.data?.message || 'Please try again.', undefined, { tone: 'error' });
      await load();
    }
  };

  const open = rows.filter((r) => ['REQUESTED', 'SUBMITTED', 'AUTHORIZED', 'ORDER_DRAFT', 'CONFIRMING'].includes(r.status));
  const past = rows.filter((r) => !open.includes(r));

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title="Du4Me requests" subtitle="Shops preparing an order for you" onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={{ padding: SPACING.md, paddingBottom: 80 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        {rows.length === 0 ? (
          <EmptyState icon={<MaterialIcons name="support-agent" size={40} color={COLORS.gray[300]} />} title="No requests" subtitle="When a shop offers to prepare an order for you, it appears here for your approval." />
        ) : null}

        {open.map((s) => (
          <View key={s.id} style={styles.card} testID="assist-request">
            <View style={styles.row}>
              <View style={styles.avatar}><MaterialIcons name="storefront" size={22} color={COLORS.primaryDark} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{s.shop.name}</Text>
                <Text style={styles.muted}>{s.assistant.name} · {new Date(s.created_at).toLocaleString()}</Text>
              </View>
            </View>

            {s.status === 'REQUESTED' ? (
              <>
                <Text style={styles.body}>
                  {s.assistant.name} wants to prepare a new order for you at {s.shop.name}. They will not see your orders, history, profile or balances, and nothing is ordered until you confirm the final items and total.
                </Text>
                {s.code ? (
                  <View style={styles.codeBox}>
                    <Text style={styles.codeLabel}>If they ask, read them this code</Text>
                    <Text style={styles.code} testID="assist-code">{s.code}</Text>
                    <Text style={styles.muted}>Only share it with someone you are talking to now.</Text>
                  </View>
                ) : null}
                <View style={styles.actions}>
                  <TouchableOpacity style={styles.btnGhost} onPress={() => confirmAction('Decline this request?', `${s.shop.name} will not be able to prepare this order.`, () => post(s.id, 'decline'), 'Decline', true, { icon: 'block' })}>
                    <Text style={styles.btnGhostText}>Decline</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnPrimary} onPress={() => post(s.id, 'approve', undefined, 'Approved')} testID="assist-approve">
                    <Text style={styles.btnPrimaryText}>Approve</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : null}

            {s.status === 'AUTHORIZED' || s.status === 'ORDER_DRAFT' ? (
              <Text style={styles.body}>Approved. {s.assistant.name} is preparing your order. You will be asked to confirm it.</Text>
            ) : null}

            {s.status === 'SUBMITTED' || s.status === 'CONFIRMING' ? (
              <>
                <Text style={styles.sectionTitle}>Please confirm your order</Text>
                {s.items.map((l, i) => (
                  <View key={i} style={styles.lineRow}>
                    <Text style={styles.lineName} numberOfLines={2}>{l.quantity} × {l.name}{l.unit_label ? ` (${l.unit_label})` : ''}</Text>
                    <Text style={styles.lineAmt}>{money(l.line_total)}</Text>
                  </View>
                ))}
                <View style={[styles.lineRow, styles.totalRow]}>
                  <Text style={styles.totalLabel}>Total</Text>
                  <Text style={styles.totalAmt}>{money(s.total)}</Text>
                </View>
                <Text style={styles.muted}>
                  Payment: {PAYMENT[s.payment_method || 'cash'] ?? s.payment_method}
                  {s.delivery_address ? ` · Deliver to ${s.delivery_address}` : ''}
                </Text>
                <TextInput
                  value={notes[s.id] ?? ''}
                  onChangeText={(v) => setNotes((n) => ({ ...n, [s.id]: v }))}
                  placeholder="Need a change? Write it here and send it back"
                  style={styles.input}
                  placeholderTextColor={COLORS.gray[400]}
                />
                <View style={styles.actions}>
                  <TouchableOpacity style={styles.btnGhost} onPress={() => post(s.id, 'send-back', { note: notes[s.id] || null }, 'Sent back')}>
                    <Text style={styles.btnGhostText}>Send back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.btnPrimary}
                    testID="assist-confirm"
                    onPress={() => confirmAction('Place this order?', `${money(s.total)} at ${s.shop.name}.`, () => post(s.id, 'confirm', undefined, 'Order placed'), 'Place order', false, { icon: 'shopping-bag' })}
                  >
                    <Text style={styles.btnPrimaryText}>Confirm order</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : null}
          </View>
        ))}

        {past.length ? <Text style={styles.label}>Earlier</Text> : null}
        {past.map((s) => (
          <TouchableOpacity
            key={s.id}
            style={styles.pastRow}
            disabled={!s.order_id || !orderDetailPath}
            onPress={() => s.order_id && orderDetailPath && router.push({ pathname: orderDetailPath as any, params: { id: String(s.order_id) } })}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{s.shop.name}</Text>
              <Text style={styles.muted}>{s.assistant.name} · {CLOSED_LABEL[s.close_reason || ''] ?? s.status}</Text>
            </View>
            {s.total != null ? <Text style={styles.lineAmt}>{money(s.total)}</Text> : null}
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.md, ...SHADOWS.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: FONTS.semibold, fontSize: 15, color: COLORS.secondary },
  muted: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.gray[500], marginTop: 2 },
  body: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.gray[700] ?? COLORS.secondary, marginTop: SPACING.sm, lineHeight: 19 },
  sectionTitle: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.secondary, marginTop: SPACING.md, marginBottom: 4 },
  label: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.gray[600], marginTop: SPACING.sm, marginBottom: 6 },
  codeBox: { alignItems: 'center', backgroundColor: COLORS.teal[50], borderRadius: RADIUS.md, padding: SPACING.md, marginTop: SPACING.md },
  codeLabel: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.gray[600] },
  code: { fontFamily: FONTS.bold, fontSize: 30, letterSpacing: 8, color: COLORS.secondary, marginVertical: 4 },
  actions: { flexDirection: 'row', gap: 10, marginTop: SPACING.md },
  btnPrimary: { flex: 1, backgroundColor: COLORS.primary, borderRadius: RADIUS.md, paddingVertical: 13, alignItems: 'center' },
  btnPrimaryText: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.secondary },
  btnGhost: { flex: 1, borderWidth: 1, borderColor: COLORS.gray[200], borderRadius: RADIUS.md, paddingVertical: 13, alignItems: 'center' },
  btnGhostText: { fontFamily: FONTS.semibold, fontSize: 14, color: COLORS.gray[600] },
  input: { backgroundColor: COLORS.gray[50], borderWidth: 1, borderColor: COLORS.gray[200], borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10, fontFamily: FONTS.regular, fontSize: 13, color: COLORS.secondary, marginTop: SPACING.sm },
  lineRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4, gap: 8 },
  lineName: { flex: 1, fontFamily: FONTS.regular, fontSize: 13, color: COLORS.secondary },
  lineAmt: { fontFamily: FONTS.medium, fontSize: 13, color: COLORS.secondary },
  totalRow: { borderTopWidth: 1, borderTopColor: COLORS.gray[100], marginTop: 6, paddingTop: 8 },
  totalLabel: { fontFamily: FONTS.semibold, fontSize: 14, color: COLORS.gray[600] },
  totalAmt: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.secondary },
  pastRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.sm },
});
