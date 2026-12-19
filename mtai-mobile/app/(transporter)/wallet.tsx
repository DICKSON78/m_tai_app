import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import api from '../../src/api/client';
import Gradient from '../../src/components/transport/Gradient';
import { WeekBars, type Wallet } from '../../src/components/transport/WalletCard';
import { COLORS, FONTS, SPACING } from '../../src/constants/theme';
import { formatMoney } from '../../src/utils/transport';

const BG = '#0B0F1A';
const CARD = '#151B2B';

/** Earnings statement for the driver: what was earned, deducted and is still on the road. */
export default function TransporterWallet() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<'earnings' | 'deductions'>('earnings');

  const load = useCallback(async () => {
    try {
      const r = await api.get('/transporter/wallet');
      setWallet(r.data);
    } catch {}
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.back}>
          <MaterialIcons name="arrow-back" size={22} color={COLORS.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Wallet</Text>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: SPACING.md, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={COLORS.primary} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        <View style={styles.balance}>
          <Gradient colors={['#00D4AA', '#0E7C66', '#073B35']} angle="diagonal" />
          <Text style={styles.eyebrow}>TOTAL EARNED (NET)</Text>
          <Text style={styles.amount} testID="wallet-balance">{formatMoney(wallet?.net ?? 0)}</Text>
          <View style={styles.split}>
            <Split label="Earned" value={wallet?.total_earned ?? 0} icon="trending-up" />
            <Split label="Deducted" value={wallet?.deductions ?? 0} negative icon="remove-circle-outline" />
            <Split label="On the road" value={wallet?.pending ?? 0} icon="local-shipping" />
          </View>
          {wallet ? <View style={{ marginTop: 16 }}><WeekBars days={wallet.last_7_days} height={70} /></View> : null}
        </View>

        <View style={styles.periods}>
          <Period label="Today" value={wallet?.today ?? 0} />
          <Period label="This week" value={wallet?.this_week ?? 0} />
          <Period label="This month" value={wallet?.this_month ?? 0} />
        </View>

        <View style={styles.note}>
          <MaterialIcons name="info-outline" size={18} color="#9CA3AF" />
          <Text style={styles.noteText}>
            Earnings are the agreed fare of each delivered job, less any deduction approved after an incident. Payment is settled with the shop or M-TAI outside the app; this is your statement.
          </Text>
        </View>

        <View style={styles.tabs}>
          {(['earnings', 'deductions'] as const).map((k) => (
            <TouchableOpacity key={k} onPress={() => setTab(k)} style={[styles.tab, tab === k && styles.tabOn]}>
              <Text style={[styles.tabText, tab === k && styles.tabTextOn]}>
                {k === 'earnings' ? `Earnings (${wallet?.completed_jobs ?? 0})` : `Deductions (${wallet?.deduction_items.length ?? 0})`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {tab === 'earnings'
          ? (wallet?.recent ?? []).map((r) => (
              <TouchableOpacity
                key={r.delivery_id}
                style={styles.row}
                onPress={() => router.push({ pathname: '/(transporter)/delivery-detail', params: { id: String(r.delivery_id) } })}
              >
                <View style={[styles.rowIcon, { backgroundColor: 'rgba(0,212,170,0.15)' }]}>
                  <MaterialIcons name="south-west" size={16} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{r.from} → {r.to}</Text>
                  <Text style={styles.rowSub}>#{r.delivery_id} · {r.shop ?? 'M-TAI'} · {new Date(r.date).toLocaleDateString()}</Text>
                </View>
                <Text style={[styles.rowAmt, { color: COLORS.primary }]}>+{formatMoney(r.amount)}</Text>
              </TouchableOpacity>
            ))
          : (wallet?.deduction_items ?? []).map((d, i) => (
              <View key={i} style={styles.row}>
                <View style={[styles.rowIcon, { backgroundColor: 'rgba(239,68,68,0.15)' }]}>
                  <MaterialIcons name="north-east" size={16} color="#F87171" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={2}>{d.reason || 'Approved deduction'}</Text>
                  <Text style={styles.rowSub}>#{d.delivery_id}{d.date ? ` · ${new Date(d.date).toLocaleDateString()}` : ''}</Text>
                </View>
                <Text style={[styles.rowAmt, { color: '#F87171' }]}>-{formatMoney(d.amount)}</Text>
              </View>
            ))}
        {tab === 'earnings' && !wallet?.recent.length ? <Text style={styles.empty}>Delivered jobs will appear here.</Text> : null}
        {tab === 'deductions' && !wallet?.deduction_items.length ? <Text style={styles.empty}>No deductions. Keep it up!</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Split({ label, value, icon, negative }: { label: string; value: number; icon: keyof typeof MaterialIcons.glyphMap; negative?: boolean }) {
  return (
    <View style={styles.splitItem}>
      <MaterialIcons name={icon} size={14} color="rgba(255,255,255,0.8)" />
      <Text style={styles.splitLabel}>{label}</Text>
      <Text style={styles.splitValue} numberOfLines={1}>{negative && value > 0 ? `-${formatMoney(value)}` : formatMoney(value)}</Text>
    </View>
  );
}

function Period({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.period}>
      <Text style={styles.periodLabel}>{label}</Text>
      <Text style={styles.periodValue} numberOfLines={1}>{formatMoney(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: FONTS.bold, fontSize: 20, color: COLORS.white },
  balance: { borderRadius: 24, overflow: 'hidden', padding: 20 },
  eyebrow: { fontFamily: FONTS.bold, fontSize: 11, letterSpacing: 1.5, color: 'rgba(255,255,255,0.85)' },
  amount: { fontFamily: FONTS.bold, fontSize: 36, color: COLORS.white, marginTop: 6 },
  split: { flexDirection: 'row', gap: 8, marginTop: 14 },
  splitItem: { flex: 1, backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: 14, padding: 10, gap: 2 },
  splitLabel: { fontFamily: FONTS.medium, fontSize: 10, color: 'rgba(255,255,255,0.75)' },
  splitValue: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.white },
  periods: { flexDirection: 'row', gap: 8, marginTop: 14 },
  period: { flex: 1, backgroundColor: CARD, borderRadius: 14, padding: 12 },
  periodLabel: { fontFamily: FONTS.medium, fontSize: 11, color: '#9CA3AF' },
  periodValue: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.white, marginTop: 4 },
  note: { flexDirection: 'row', gap: 8, backgroundColor: CARD, borderRadius: 14, padding: 12, marginTop: 14 },
  noteText: { flex: 1, fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17, color: '#9CA3AF' },
  tabs: { flexDirection: 'row', backgroundColor: CARD, borderRadius: 999, padding: 4, marginTop: 18, marginBottom: 10 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 999 },
  tabOn: { backgroundColor: COLORS.white },
  tabText: { fontFamily: FONTS.semibold, fontSize: 13, color: '#9CA3AF' },
  tabTextOn: { color: COLORS.secondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: CARD, borderRadius: 14, padding: 12, marginBottom: 8 },
  rowIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.white },
  rowSub: { fontFamily: FONTS.regular, fontSize: 11, color: '#9CA3AF', marginTop: 1 },
  rowAmt: { fontFamily: FONTS.bold, fontSize: 13 },
  empty: { fontFamily: FONTS.regular, fontSize: 13, color: '#6B7280', textAlign: 'center', marginTop: 16 },
});
