import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { Delivery } from '../api/types';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { loadSizeLabel, vehicleIcon } from '../constants/vehicles';
import { deliveryLabel, deliveryStatusMeta, destinationOf, formatMoney, pickupOf } from '../utils/transport';
import CargoPoster from './transport/CargoPoster';

/** What the driver does next on an open job. */
const NEXT_STEP: Record<string, { icon: keyof typeof MaterialIcons.glyphMap; text: string }> = {
  pending: { icon: 'notifications-active', text: 'Waiting for your answer' },
  accepted: { icon: 'storefront', text: 'Go to pickup' },
  in_transit: { icon: 'local-shipping', text: 'Deliver to the receiver' },
};

function when(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return sameDay ? `Today ${time}` : `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} · ${time}`;
}

/** Delivery/job card for the transporter's jobs list. */
export default function JobCard({
  delivery,
  onPress,
  distance,
  footer,
}: {
  delivery: Delivery;
  onPress: () => void;
  distance?: number | null;
  footer?: React.ReactNode;
}) {
  const meta = deliveryStatusMeta(delivery.status);
  const next = NEXT_STEP[delivery.status];
  const load = loadSizeLabel(delivery.load_size);
  const stamp = when(delivery.updated_at ?? delivery.created_at);

  return (
    <View style={styles.card}>
      <TouchableOpacity testID={`job-${delivery.id}`} activeOpacity={0.85} onPress={onPress}>
        <View style={styles.head}>
          <View style={styles.thumb}>
            <CargoPoster delivery={delivery} style={StyleSheet.absoluteFill} iconSize={26} />
          </View>
          <View style={styles.headText}>
            <View style={styles.headRow}>
              <Text style={styles.code} numberOfLines={1}>{deliveryLabel(delivery)}</Text>
              <View style={[styles.status, { backgroundColor: meta.color + '1F' }]}>
                <View style={[styles.statusDot, { backgroundColor: meta.color }]} />
                <Text style={[styles.statusText, { color: meta.color }]} numberOfLines={1}>{meta.label}</Text>
              </View>
            </View>
            <Text style={styles.item} numberOfLines={1}>
              {delivery.item_description || delivery.business?.business_name || 'Delivery'}
            </Text>
            <Text style={styles.fare}>{formatMoney(delivery.offered_price)}</Text>
          </View>
        </View>

        <View style={styles.route}>
          <View style={styles.rail}>
            <View style={[styles.dot, { backgroundColor: COLORS.primary }]} />
            <View style={styles.line} />
            <View style={[styles.dot, { backgroundColor: COLORS.secondary }]} />
          </View>
          <View style={styles.stops}>
            <Text style={styles.stop} numberOfLines={1}>{pickupOf(delivery)}</Text>
            <Text style={styles.stop} numberOfLines={1}>{destinationOf(delivery)}</Text>
          </View>
        </View>

        <View style={styles.meta}>
          {delivery.vehicle_type ? (
            <View style={styles.tag}>
              <MaterialIcons name={vehicleIcon(delivery.vehicle_type)} size={13} color={COLORS.gray[600]} />
              <Text style={styles.tagText}>{delivery.vehicle_type.charAt(0).toUpperCase() + delivery.vehicle_type.slice(1)}</Text>
            </View>
          ) : null}
          {delivery.distance_km != null ? (
            <View style={styles.tag}>
              <MaterialIcons name="route" size={13} color={COLORS.gray[600]} />
              <Text style={styles.tagText}>{Number(delivery.distance_km).toFixed(1)} km</Text>
            </View>
          ) : null}
          {load ? (
            <View style={styles.tag}>
              <MaterialIcons name={load.icon} size={13} color={COLORS.gray[600]} />
              <Text style={styles.tagText}>{load.label}</Text>
            </View>
          ) : null}
          {distance != null ? (
            <View style={[styles.tag, styles.tagTeal]}>
              <MaterialIcons name="near-me" size={13} color={COLORS.primaryDark} />
              <Text style={[styles.tagText, { color: COLORS.primaryDark }]}>{distance.toFixed(1)} km away</Text>
            </View>
          ) : null}
          {stamp ? <Text style={styles.stamp} numberOfLines={1}>{stamp}</Text> : null}
        </View>

        {next ? (
          <View style={styles.next}>
            <MaterialIcons name={next.icon} size={16} color={COLORS.primaryDark} />
            <Text style={styles.nextText}>{next.text}</Text>
            <MaterialIcons name="chevron-right" size={20} color={COLORS.primaryDark} />
          </View>
        ) : null}
      </TouchableOpacity>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.gray[100],
    overflow: 'hidden',
    ...SHADOWS.sm,
  },
  head: { flexDirection: 'row', gap: SPACING.md, padding: SPACING.md, paddingBottom: SPACING.sm },
  thumb: { width: 64, height: 64, borderRadius: RADIUS.md, overflow: 'hidden', backgroundColor: COLORS.gray[100] },
  headText: { flex: 1, minWidth: 0 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  code: { flexShrink: 1, fontFamily: FONTS.medium, fontSize: FONTS.size.xs, color: COLORS.textMuted },
  status: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: RADIUS.full, paddingHorizontal: 8, paddingVertical: 3 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontFamily: FONTS.semibold, fontSize: 11 },
  item: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text, marginTop: 2 },
  fare: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.primaryDark, marginTop: 1 },
  route: { flexDirection: 'row', gap: SPACING.sm + 2, marginHorizontal: SPACING.md, padding: SPACING.sm + 2, backgroundColor: COLORS.gray[50], borderRadius: RADIUS.md },
  rail: { alignItems: 'center', paddingTop: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  line: { width: 2, height: 14, backgroundColor: COLORS.gray[300], marginVertical: 3 },
  stops: { flex: 1, gap: 6, minWidth: 0 },
  stop: { fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.text },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingHorizontal: SPACING.md, paddingTop: SPACING.sm, paddingBottom: SPACING.md },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.gray[100], borderRadius: RADIUS.full, paddingHorizontal: 8, paddingVertical: 3 },
  tagTeal: { backgroundColor: COLORS.teal[50] },
  tagText: { fontFamily: FONTS.medium, fontSize: 11, color: COLORS.gray[600] },
  stamp: { marginLeft: 'auto', fontFamily: FONTS.regular, fontSize: 11, color: COLORS.textMuted },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    backgroundColor: COLORS.teal[50],
    borderTopWidth: 1,
    borderTopColor: COLORS.teal[100],
  },
  nextText: { flex: 1, fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.primaryDark },
  footer: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.md },
});
