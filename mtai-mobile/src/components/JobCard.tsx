import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { Delivery } from '../api/types';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { deliveryLabel, deliveryStatusMeta, destinationOf, formatMoney, pickupOf } from '../utils/transport';
import Badge from './Badge';

/** Delivery/job card shared by the transporter Home and Jobs tabs. */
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
  return (
    <View style={styles.card}>
      <TouchableOpacity testID={`job-${delivery.id}`} activeOpacity={0.85} onPress={onPress}>
        <View style={styles.cardTop}>
          <Badge label={meta.label} color={meta.color} size="sm" />
          <Text style={styles.fare}>{formatMoney(delivery.offered_price)}</Text>
        </View>
        <Text style={styles.cardTitle}>{deliveryLabel(delivery)}</Text>
        {delivery.business?.business_name ? <Text style={styles.cardSub}>{delivery.business.business_name}</Text> : null}
        <View style={styles.route}>
          <View style={styles.routeRow}>
            <View style={[styles.routeDot, { backgroundColor: COLORS.primary }]} />
            <Text style={styles.routeText} numberOfLines={1}>{pickupOf(delivery)}</Text>
          </View>
          <View style={styles.routeLine} />
          <View style={styles.routeRow}>
            <View style={[styles.routeDot, { backgroundColor: COLORS.red[500] }]} />
            <Text style={styles.routeText} numberOfLines={1}>{destinationOf(delivery)}</Text>
          </View>
        </View>
        {distance != null ? (
          <View style={styles.distance}>
            <MaterialIcons name="near-me" size={14} color={COLORS.primaryDark} />
            <Text style={styles.distanceText}>{distance.toFixed(1)} km to pickup</Text>
          </View>
        ) : null}
      </TouchableOpacity>
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: SPACING.md, marginBottom: SPACING.md, ...SHADOWS.sm },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fare: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.primaryDark },
  cardTitle: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.text, marginTop: SPACING.sm },
  cardSub: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight },
  route: { marginTop: SPACING.sm },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  routeDot: { width: 10, height: 10, borderRadius: 5 },
  routeLine: { width: 2, height: 12, backgroundColor: COLORS.gray[200], marginLeft: 4 },
  routeText: { flex: 1, fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.text },
  distance: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: SPACING.sm, backgroundColor: COLORS.teal[50], borderRadius: RADIUS.full, paddingHorizontal: SPACING.sm, paddingVertical: 3 },
  distanceText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.xs, color: COLORS.primaryDark },
});
