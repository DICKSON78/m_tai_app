import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SPACING } from '../../constants/theme';
import { vehicleIcon } from '../../constants/vehicles';

export interface QuoteOption {
  vehicle_type: string;
  label: string;
  fare: number;
  drivers_nearby: number;
  pickup_eta_minutes: number | null;
  /** What the vehicle carries, in plain words */
  capacity?: string | null;
  /** false when the load is too big for this vehicle */
  fits?: boolean;
}

export interface Quote {
  distance_km: number;
  eta_minutes: number;
  options: QuoteOption[];
  load_size?: string | null;
  /** Cheapest vehicle that can carry the load */
  recommended?: string | null;
}

export const tzs = (n: number | string | null | undefined) =>
  `TZS ${Math.round(Number(n) || 0).toLocaleString('en-US')}`;

/** Uber-style vehicle picker: each type with its fare and how soon a driver can come. */
export default function VehicleQuoteList({
  quote,
  loading,
  error,
  value,
  onChange,
}: {
  quote: Quote | null;
  loading?: boolean;
  error?: string | null;
  value: string | null;
  onChange: (vehicleType: string) => void;
}) {
  if (loading && !quote) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={COLORS.primary} />
        <Text style={styles.muted}>Working out prices…</Text>
      </View>
    );
  }
  if (error) {
    return (
      <View style={styles.errorBox}>
        <MaterialIcons name="info-outline" size={18} color={COLORS.warning} />
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }
  if (!quote) return null;

  return (
    <View style={{ gap: SPACING.sm }} testID="vehicle-quotes">
      <Text style={styles.trip}>
        {quote.distance_km} km · about {quote.eta_minutes} min on the road
      </Text>
      {/* Vehicles that can carry the load first; too-small ones stay visible but can't be picked. */}
      {[...quote.options].sort((a, b) => Number(b.fits !== false) - Number(a.fits !== false)).map((o) => {
        const on = value === o.vehicle_type;
        const available = o.drivers_nearby > 0;
        const tooSmall = o.fits === false;
        const best = !tooSmall && quote.recommended === o.vehicle_type;
        return (
          <TouchableOpacity
            key={o.vehicle_type}
            style={[styles.row, on && styles.rowOn, tooSmall && styles.rowOff]}
            onPress={() => !tooSmall && onChange(o.vehicle_type)}
            disabled={tooSmall}
            activeOpacity={0.85}
            testID={`vehicle-${o.vehicle_type}`}
            accessibilityState={{ disabled: tooSmall, selected: on }}
          >
            <View style={[styles.icon, on && styles.iconOn, tooSmall && styles.iconOff]}>
              <MaterialIcons name={vehicleIcon(o.vehicle_type)} size={22} color={on ? COLORS.white : tooSmall ? COLORS.gray[400] : COLORS.primaryDark} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.labelRow}>
                <Text style={[styles.label, tooSmall && styles.textOff]} numberOfLines={1}>{o.label}</Text>
                {best ? (
                  <View style={styles.bestPill}>
                    <Text style={styles.bestText} numberOfLines={1}>Best fit</Text>
                  </View>
                ) : null}
              </View>
              {o.capacity ? <Text style={[styles.capacity, tooSmall && styles.textOff]} numberOfLines={2}>{o.capacity}</Text> : null}
              <Text style={[styles.sub, available && !tooSmall && { color: COLORS.primaryDark }, tooSmall && { color: COLORS.error }]} numberOfLines={2}>
                {tooSmall
                  ? 'Too small for your load'
                  : available
                    ? `${o.drivers_nearby} nearby${o.pickup_eta_minutes != null ? ` · ${o.pickup_eta_minutes} min away` : ''}`
                    : 'None nearby now — we keep looking'}
              </Text>
            </View>
            <Text style={[styles.fare, on && { color: COLORS.primaryDark }, tooSmall && styles.textOff]}>{tzs(o.fare)}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: SPACING.sm, paddingVertical: SPACING.lg },
  muted: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight },
  errorBox: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'flex-start', backgroundColor: '#FFF7E6', borderRadius: RADIUS.md, padding: SPACING.md },
  errorText: { flex: 1, fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: '#92400E', lineHeight: 18 },
  trip: { fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.textLight },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, padding: SPACING.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.gray[200], backgroundColor: COLORS.white },
  rowOn: { borderColor: COLORS.primary, backgroundColor: COLORS.teal[50] },
  rowOff: { backgroundColor: COLORS.gray[50], borderColor: COLORS.gray[100] },
  iconOff: { backgroundColor: COLORS.gray[100] },
  textOff: { color: COLORS.gray[400] },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bestPill: { backgroundColor: COLORS.primary, borderRadius: RADIUS.full, paddingHorizontal: 8, paddingVertical: 1 },
  bestText: { fontFamily: FONTS.semibold, fontSize: 10, color: COLORS.white },
  capacity: { marginTop: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.gray[600] },
  icon: { width: 44, height: 44, borderRadius: RADIUS.md, backgroundColor: COLORS.primary + '1A', alignItems: 'center', justifyContent: 'center' },
  iconOn: { backgroundColor: COLORS.primary },
  label: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  sub: { marginTop: 2, fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.textLight },
  fare: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.text },
});
