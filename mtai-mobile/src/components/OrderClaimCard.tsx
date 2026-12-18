import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../api/client';
import { useAuthStore } from '../store/authStore';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { showMessage } from '../utils/dialog';
import { extractErrorMessage } from '../utils/transport';
import Button from './Button';

const STAGES = ['preparing', 'packed', 'ready'] as const;
const LABEL: Record<string, string> = { preparing: 'Preparing', packed: 'Packed', ready: 'Ready' };

interface ClaimableOrder {
  id: number;
  status: string;
  claimed_by?: number | null;
  claimer?: { id: number; name: string } | null;
  packaging_stage?: string | null;
}

/** Requirements §8: staff claim an order so only one person prepares it. */
export default function OrderClaimCard({ order, rolePrefix = 'owner', onChanged }: { order: ClaimableOrder; rolePrefix?: 'owner' | 'employee'; onChanged: () => void }) {
  const user = useAuthStore((s) => s.user);
  const [busy, setBusy] = useState(false);
  if (['cancelled', 'delivered', 'completed'].includes(order.status)) return null;

  const call = async (action: 'claim' | 'release' | 'stage', body?: object) => {
    setBusy(true);
    try {
      await api.post(`/${rolePrefix}/orders/${order.id}/${action}`, body);
    } catch (e) {
      showMessage('Could not update', extractErrorMessage(e, 'Please try again.'));
    } finally {
      setBusy(false);
      onChanged();
    }
  };

  const mine = order.claimed_by != null && Number(order.claimed_by) === Number(user?.id);
  const idx = order.packaging_stage ? STAGES.indexOf(order.packaging_stage as (typeof STAGES)[number]) : -1;
  const next = STAGES[idx + 1];

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.icon}>
          <MaterialIcons name="back-hand" size={18} color={COLORS.primaryDark} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Handling</Text>
          <Text style={styles.sub}>
            {order.claimed_by ? `Claimed by ${mine ? 'you' : order.claimer?.name ?? 'staff'}` : 'Nobody is preparing this order yet'}
            {order.packaging_stage ? ` · ${LABEL[order.packaging_stage]}` : ''}
          </Text>
        </View>
      </View>
      <View style={styles.actions}>
        {!order.claimed_by ? <Button testID="order-claim" title="Claim order" size="sm" onPress={() => call('claim')} loading={busy} /> : null}
        {mine && next ? <Button title={`Mark ${LABEL[next]}`} size="sm" onPress={() => call('stage', { stage: next })} loading={busy} /> : null}
        {order.claimed_by && (mine || rolePrefix === 'owner') ? <Button title="Release" size="sm" variant="outline" onPress={() => call('release')} disabled={busy} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: SPACING.md, gap: SPACING.sm, marginBottom: SPACING.md, ...SHADOWS.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.text },
  sub: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
});
