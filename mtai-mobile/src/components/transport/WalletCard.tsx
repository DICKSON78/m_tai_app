import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { FONTS, RADIUS } from '../../constants/theme';
import { formatMoney } from '../../utils/transport';
import Gradient from './Gradient';

export interface Wallet {
  currency: string;
  total_earned: number;
  deductions: number;
  net: number;
  today: number;
  this_week: number;
  this_month: number;
  pending: number;
  pending_jobs: number;
  completed_jobs: number;
  last_7_days: { date: string; amount: number }[];
  recent: { delivery_id: number; shop?: string | null; from?: string; to?: string; amount: number; date: string }[];
  deduction_items: { delivery_id: number; amount: number; reason?: string | null; date?: string | null }[];
}

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function WeekBars({ days, height = 46 }: { days: Wallet['last_7_days']; height?: number }) {
  const max = Math.max(1, ...days.map((d) => d.amount));
  return (
    <View style={[styles.bars, { height: height + 16 }]}>
      {days.map((d, i) => {
        const h = Math.max(4, Math.round((d.amount / max) * height));
        const today = i === days.length - 1;
        return (
          <View key={d.date} style={styles.barCol}>
            <View style={[styles.bar, { height: h, backgroundColor: today ? '#FFFFFF' : 'rgba(255,255,255,0.45)' }]} />
            <Text style={[styles.barLabel, today && { color: '#fff' }]}>{DAY[new Date(d.date + 'T00:00:00').getDay()].charAt(0)}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** Earnings at a glance on the driver home. Tap for the full statement. */
export default function WalletCard({ wallet, onPress }: { wallet: Wallet | null; onPress: () => void }) {
  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={styles.card} testID="wallet-card">
      <Gradient colors={['#00D4AA', '#0E7C66', '#073B35']} angle="diagonal" />
      <View style={styles.top}>
        <View style={styles.badge}>
          <MaterialIcons name="account-balance-wallet" size={16} color="#073B35" />
        </View>
        <Text style={styles.eyebrow}>WALLET · EARNINGS</Text>
        <MaterialIcons name="chevron-right" size={20} color="rgba(255,255,255,0.8)" style={{ marginLeft: 'auto' }} />
      </View>
      <View style={styles.middle}>
        <View style={{ flex: 1 }}>
          <Text style={styles.amount} testID="wallet-net">{formatMoney(wallet?.net ?? 0)}</Text>
          <Text style={styles.sub}>
            {wallet?.completed_jobs ?? 0} delivered job{wallet?.completed_jobs === 1 ? '' : 's'}
            {wallet && wallet.deductions > 0 ? ` · ${formatMoney(wallet.deductions)} deducted` : ''}
          </Text>
        </View>
        {wallet ? <View style={{ width: 130 }}><WeekBars days={wallet.last_7_days} height={40} /></View> : null}
      </View>
      <View style={styles.pills}>
        <Pill label="Today" value={wallet?.today ?? 0} />
        <Pill label="This week" value={wallet?.this_week ?? 0} />
        <Pill label="On the road" value={wallet?.pending ?? 0} />
      </View>
    </TouchableOpacity>
  );
}

function Pill({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.pill}>
      <Text style={styles.pillLabel}>{label}</Text>
      <Text style={styles.pillValue} numberOfLines={1}>{formatMoney(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADIUS.xl ?? 24, overflow: 'hidden', padding: 18, marginBottom: 22 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  eyebrow: { fontFamily: FONTS.bold, fontSize: 11, letterSpacing: 1.5, color: 'rgba(255,255,255,0.9)' },
  middle: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 12 },
  amount: { fontFamily: FONTS.bold, fontSize: 30, color: '#fff' },
  sub: { fontFamily: FONTS.regular, fontSize: 12, color: 'rgba(255,255,255,0.8)', marginTop: 2 },
  pills: { flexDirection: 'row', gap: 8, marginTop: 14 },
  pill: { flex: 1, backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 10 },
  pillLabel: { fontFamily: FONTS.medium, fontSize: 10, color: 'rgba(255,255,255,0.75)' },
  pillValue: { fontFamily: FONTS.bold, fontSize: 13, color: '#fff', marginTop: 2 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  barCol: { alignItems: 'center', flex: 1 },
  bar: { width: 10, borderRadius: 5 },
  barLabel: { fontFamily: FONTS.medium, fontSize: 9, color: 'rgba(255,255,255,0.6)', marginTop: 4 },
});
