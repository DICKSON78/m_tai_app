import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { Delivery } from '../api/types';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { deliveryLabel, deliveryStatusMeta, destinationOf, formatMoney, pickupOf } from '../utils/transport';
import CargoPoster from './transport/CargoPoster';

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
      <TouchableOpacity testID={`job-${delivery.id}`} activeOpacity={0.9} onPress={onPress}>
        {/* Poster banner: cargo photo, shop logo or category art */}
        <View style={styles.banner}>
          <CargoPoster delivery={delivery} style={StyleSheet.absoluteFill} iconSize={48} />
          <View style={styles.bannerTop}>
            <View style={[styles.status, { backgroundColor: meta.color }]}>
              <Text style={styles.statusText}>{meta.label.toUpperCase()}</Text>
            </View>
            <Text style={styles.fare}>{formatMoney(delivery.offered_price)}</Text>
          </View>
          <View style={styles.bannerBottom}>
            <Text style={styles.cardTitle}>{deliveryLabel(delivery)}</Text>
            {delivery.business?.business_name ? <Text style={styles.cardSub} numberOfLines={1}>{delivery.business.business_name}</Text> : null}
          </View>
        </View>
        <View style={styles.body}>
          <View style={styles.routeRow}>
            <View style={[styles.routeDot, { backgroundColor: COLORS.primary }]} />
            <Text style={styles.routeText} numberOfLines={1}>{pickupOf(delivery)}</Text>
          </View>
          <View style={styles.routeLine} />
          <View style={styles.routeRow}>
            <View style={[styles.routeDot, { backgroundColor: COLORS.red[500] }]} />
            <Text style={styles.routeText} numberOfLines={1}>{destinationOf(delivery)}</Text>
          </View>
          {distance != null ? (
            <View style={styles.distance}>
              <MaterialIcons name="near-me" size={14} color={COLORS.primaryDark} />
              <Text style={styles.distanceText}>{distance.toFixed(1)} km to pickup</Text>
            </View>
          ) : null}
        </View>
      </TouchableOpacity>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, marginBottom: SPACING.md, overflow: 'hidden', ...SHADOWS.sm },
  banner: { height: 150, justifyContent: 'space-between' },
  bannerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.sm + 2 },
  status: { borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontFamily: FONTS.bold, fontSize: 10, letterSpacing: 0.8, color: COLORS.white },
  fare: { fontFamily: FONTS.bold, fontSize: FONTS.size.sm, color: COLORS.white, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  bannerBottom: { padding: SPACING.sm + 4 },
  cardTitle: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.white },
  cardSub: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: 'rgba(255,255,255,0.85)' },
  body: { padding: SPACING.md },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  routeDot: { width: 10, height: 10, borderRadius: 5 },
  routeLine: { width: 2, height: 12, backgroundColor: COLORS.gray[200], marginLeft: 4 },
  routeText: { flex: 1, fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.text },
  distance: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: SPACING.sm, backgroundColor: COLORS.teal[50], borderRadius: RADIUS.full, paddingHorizontal: SPACING.sm, paddingVertical: 3 },
  distanceText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.xs, color: COLORS.primaryDark },
  footer: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.md, marginTop: -SPACING.sm },
});
