import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../api/client';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import LiveMap from './LiveMap';
import type { LatLng } from './LiveMap';

interface Tracking {
  status: string;
  pickup: (LatLng & { label?: string }) | null;
  destination: (LatLng & { label?: string }) | null;
  pickup_label?: string;
  destination_label?: string;
  vehicle: (LatLng & { updated_at?: string | null; is_online?: boolean }) | null;
  heading_to: 'pickup' | 'destination' | null;
  distance_km: number | null;
  eta_minutes: number | null;
  transporter: { full_name: string; vehicle_type?: string; plate_number?: string; phone?: string | null } | null;
  poll_seconds?: number;
}

function ago(iso?: string | null, now = Date.now()): string {
  if (!iso) return 'no signal yet';
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `updated ${s}s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `updated ${m} min ago` : 'signal lost';
}

/** P9 Uber-style tracking card: live vehicle on the map, polling every 15s. */
export default function LiveTrackingCard({ deliveryId }: { deliveryId: number }) {
  const [data, setData] = useState<Tracking | null>(null);
  const [route, setRoute] = useState<{ distance_km: number; duration_min: number } | null>(null);
  const [, tick] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/deliveries/${deliveryId}/tracking`);
      setData(res.data);
    } catch {
      /* keep the last known position */
    }
  }, [deliveryId]);

  useEffect(() => {
    void load();
    timer.current = setInterval(load, 15000);
    const clock = setInterval(() => tick((n) => n + 1), 5000);
    return () => {
      if (timer.current) clearInterval(timer.current);
      clearInterval(clock);
    };
  }, [load]);

  const onRoute = useCallback((r: { distance_km: number; duration_min: number }) => setRoute(r), []);

  if (!data) return null;

  const live = data.status === 'accepted' || data.status === 'in_transit';
  const km = route?.distance_km ?? data.distance_km;
  const min = route?.duration_min ?? data.eta_minutes;
  const heading = data.heading_to === 'pickup' ? 'Heading to pickup' : 'On the way to you';
  const t = data.transporter;

  return (
    <View style={styles.card} testID="live-tracking-card">
      <View style={styles.header}>
        <View style={[styles.liveDot, !data.vehicle && { backgroundColor: COLORS.gray[400] }]} />
        <Text style={styles.title}>{live ? 'Track your delivery' : 'Delivery route'}</Text>
        {live && data.vehicle ? <Text style={styles.liveTag}>LIVE</Text> : null}
      </View>

      <LiveMap
        height={260}
        pickup={data.pickup ? { ...data.pickup, label: data.pickup_label } : null}
        destination={data.destination ? { ...data.destination, label: data.destination_label } : null}
        vehicle={data.vehicle}
        headingTo={data.heading_to}
        onRoute={onRoute}
      />

      {live && data.vehicle ? (
        <View style={styles.etaRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eta}>{min != null ? `~${min} min` : '—'}</Text>
            <Text style={styles.etaSub}>{heading}{km != null ? ` · ${km} km` : ''}</Text>
          </View>
          <Text style={styles.updated}>{ago(data.vehicle.updated_at)}</Text>
        </View>
      ) : live ? (
        <Text style={styles.waiting}>Waiting for the transporter's location…</Text>
      ) : null}

      {t ? (
        <View style={styles.driver}>
          <View style={styles.avatar}>
            <MaterialIcons name="local-shipping" size={18} color={COLORS.primaryDark} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.driverName}>{t.full_name}</Text>
            <Text style={styles.driverMeta}>{[t.vehicle_type, t.plate_number].filter(Boolean).join(' · ')}</Text>
          </View>
          {t.phone ? (
            <TouchableOpacity style={styles.call} onPress={() => Linking.openURL(`tel:${t.phone}`)} accessibilityLabel="Call transporter">
              <MaterialIcons name="call" size={18} color={COLORS.white} />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: SPACING.md, marginBottom: SPACING.md, ...SHADOWS.sm },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.sm },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.primary, marginRight: 8 },
  title: { flex: 1, fontSize: 16, fontFamily: FONTS.bold, color: COLORS.secondary },
  liveTag: { fontSize: 10, fontFamily: FONTS.bold, color: COLORS.white, backgroundColor: '#EF4444', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' },
  etaRow: { flexDirection: 'row', alignItems: 'center', marginTop: SPACING.sm },
  eta: { fontSize: 22, fontFamily: FONTS.bold, color: COLORS.secondary },
  etaSub: { fontSize: 13, fontFamily: FONTS.regular, color: COLORS.gray[500] },
  updated: { fontSize: 11, fontFamily: FONTS.regular, color: COLORS.gray[400] },
  waiting: { marginTop: SPACING.sm, fontSize: 13, color: COLORS.gray[500], fontFamily: FONTS.regular },
  driver: { flexDirection: 'row', alignItems: 'center', marginTop: SPACING.sm, paddingTop: SPACING.sm, borderTopWidth: 1, borderTopColor: COLORS.gray[100] },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center', marginRight: SPACING.sm },
  driverName: { fontSize: 14, fontFamily: FONTS.semibold, color: COLORS.secondary },
  driverMeta: { fontSize: 12, fontFamily: FONTS.regular, color: COLORS.gray[500] },
  call: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.primaryDark, alignItems: 'center', justifyContent: 'center' },
});
