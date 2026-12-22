import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../../api/client';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';
import { FIELD } from '../../constants/inputStyle';
import { vehicleIcon } from '../../constants/vehicles';
import { confirmAction, showMessage } from '../../utils/dialog';
import { extractErrorMessage } from '../../utils/transport';
import Button from '../Button';
import { tzs } from './VehicleQuoteList';

interface Tracking {
  status: string;
  searching: boolean;
  offered_to_driver: boolean;
  offer_expires_at: string | null;
  vehicle_type: string | null;
  fare: number | null;
  trip_km: number | null;
  can_cancel: boolean;
  can_rate: boolean;
  rating: number | null;
  transporter: { full_name: string; vehicle_type?: string; plate_number?: string; rating?: number } | null;
  poll_seconds?: number;
}

/** Expanding rings behind the vehicle icon while we look for a driver. */
function Pulse({ icon }: { icon: keyof typeof MaterialIcons.glyphMap }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 1800, easing: Easing.out(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  const ring = (delay: number) => {
    const v = Animated.modulo(Animated.add(a, new Animated.Value(delay)), 1);
    return (
      <Animated.View
        style={[
          styles.ring,
          { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.8] }) }] },
        ]}
      />
    );
  };
  return (
    <View style={styles.pulseBox}>
      {ring(0)}
      {ring(0.5)}
      <View style={styles.pulseCore}>
        <MaterialIcons name={icon} size={28} color={COLORS.white} />
      </View>
    </View>
  );
}

/**
 * Uber-style request status for the receiver side (customer or shop): "finding a driver"
 * with cancel, then the driver, then a star rating once the goods arrived.
 * Polls the tracking endpoint (every 5 s while searching) and tells the parent on changes.
 */
export default function RequestStatusCard({ deliveryId, onChanged }: { deliveryId: number; onChanged?: () => void }) {
  const [data, setData] = useState<Tracking | null>(null);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  const lastStatus = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/deliveries/${deliveryId}/tracking`);
      setData(res.data);
      if (lastStatus.current && lastStatus.current !== res.data.status) onChanged?.();
      lastStatus.current = res.data.status;
    } catch {
      /* keep what we have */
    }
  }, [deliveryId, onChanged]);

  useEffect(() => {
    void load();
  }, [load]);

  const pollMs = (data?.poll_seconds ?? 15) * 1000;
  const done = data && ['delivered', 'cancelled'].includes(data.status);
  useEffect(() => {
    if (done) return;
    const t = setInterval(() => void load(), pollMs);
    const clock = setInterval(() => tick((n) => n + 1), 1000);
    return () => {
      clearInterval(t);
      clearInterval(clock);
    };
  }, [load, pollMs, done]);

  if (!data) return null;

  const cancel = () =>
    confirmAction('Cancel this delivery?', data.searching ? 'We will stop looking for a driver.' : 'The driver has not picked up the goods yet and will be told.', async () => {
      setBusy(true);
      try {
        await api.post(`/deliveries/${deliveryId}/cancel`);
        await load();
        onChanged?.();
      } catch (e) {
        showMessage('Could not cancel', extractErrorMessage(e, 'Please try again.'));
      } finally {
        setBusy(false);
      }
    }, 'Cancel delivery');

  const rate = async () => {
    if (!stars) return;
    setBusy(true);
    try {
      await api.post(`/deliveries/${deliveryId}/rate`, { rating: stars, comment: comment.trim() || undefined });
      await load();
    } catch (e) {
      showMessage('Could not save rating', extractErrorMessage(e, 'Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const meta = [data.fare != null ? tzs(data.fare) : null, data.trip_km != null ? `${data.trip_km} km` : null].filter(Boolean).join(' · ');

  if (data.searching) {
    const left = data.offer_expires_at ? Math.max(0, Math.round((new Date(data.offer_expires_at).getTime() - Date.now()) / 1000)) : null;
    return (
      <View style={styles.card} testID="request-searching">
        <Pulse icon={vehicleIcon(data.vehicle_type)} />
        <Text style={styles.title}>Finding a driver…</Text>
        <Text style={styles.sub}>
          {data.offered_to_driver
            ? `Asking the nearest driver${left != null ? ` · ${left}s to answer` : ''}`
            : 'No driver free nearby yet — we keep looking and send it to the first one.'}
        </Text>
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
        {data.can_cancel ? (
          <Button title="Cancel request" variant="outline" size="md" onPress={cancel} loading={busy} testID="request-cancel" style={{ alignSelf: 'stretch', marginTop: SPACING.sm }} />
        ) : null}
      </View>
    );
  }

  if (data.status === 'cancelled') {
    return (
      <View style={[styles.card, styles.row]} testID="request-cancelled">
        <MaterialIcons name="block" size={20} color={COLORS.gray[500]} />
        <Text style={[styles.sub, { flex: 1, textAlign: 'left' }]}>This delivery was cancelled.</Text>
      </View>
    );
  }

  if (data.status === 'delivered') {
    if (data.rating) {
      return (
        <View style={[styles.card, styles.row]} testID="request-rated">
          <MaterialIcons name="star" size={20} color="#F5A524" />
          <Text style={[styles.sub, { flex: 1, textAlign: 'left' }]}>You rated {data.transporter?.full_name ?? 'the driver'} {data.rating}★ — thank you.</Text>
        </View>
      );
    }
    if (!data.can_rate) return null;
    return (
      <View style={styles.card} testID="request-rate">
        <Text style={styles.title}>How was your driver?</Text>
        {data.transporter ? <Text style={styles.sub}>{data.transporter.full_name}{data.transporter.plate_number ? ` · ${data.transporter.plate_number}` : ''}</Text> : null}
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map((n) => (
            <TouchableOpacity key={n} onPress={() => setStars(n)} hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }} testID={`star-${n}`}>
              <MaterialIcons name={n <= stars ? 'star' : 'star-border'} size={36} color={n <= stars ? '#F5A524' : COLORS.gray[300]} />
            </TouchableOpacity>
          ))}
        </View>
        <TextInput style={[styles.input]} value={comment} onChangeText={setComment} placeholder="Add a comment (optional)" placeholderTextColor={COLORS.gray[400]} />
        <Button title="Submit rating" size="md" onPress={rate} loading={busy} disabled={!stars} testID="rate-submit" style={{ alignSelf: 'stretch' }} />
      </View>
    );
  }

  // Driver on the way: the live map card shows where; here the driver and a cancel before pickup.
  const t = data.transporter;
  return (
    <View style={[styles.card, { alignItems: 'stretch' }]} testID="request-driver-found">
      <View style={styles.row}>
        <View style={styles.avatar}>
          <MaterialIcons name={vehicleIcon(t?.vehicle_type ?? data.vehicle_type)} size={22} color={COLORS.primaryDark} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { textAlign: 'left' }]}>{data.status === 'accepted' ? 'Driver is coming to pick up' : 'Your goods are on the way'}</Text>
          <Text style={[styles.sub, { textAlign: 'left' }]}>
            {[t?.full_name, t?.plate_number, t?.rating ? `${Number(t.rating).toFixed(1)}★` : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {meta ? <Text style={styles.metaRight}>{meta.split(' · ')[0]}</Text> : null}
      </View>
      {data.can_cancel ? (
        <TouchableOpacity onPress={cancel} disabled={busy} style={styles.cancelLink} testID="request-cancel">
          <Text style={styles.cancelText}>Cancel before pickup</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: SPACING.lg, alignItems: 'center', gap: SPACING.xs, ...SHADOWS.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  title: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.text, textAlign: 'center' },
  sub: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight, textAlign: 'center', lineHeight: 19 },
  meta: { marginTop: SPACING.xs, fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.primaryDark },
  metaRight: { fontFamily: FONTS.bold, fontSize: FONTS.size.sm, color: COLORS.primaryDark },
  pulseBox: { width: 110, height: 110, alignItems: 'center', justifyContent: 'center', marginBottom: SPACING.sm },
  ring: { position: 'absolute', width: 110, height: 110, borderRadius: 55, backgroundColor: COLORS.primary },
  pulseCore: { width: 60, height: 60, borderRadius: 30, backgroundColor: COLORS.primaryDark, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  stars: { flexDirection: 'row', gap: 6, marginVertical: SPACING.sm },
  input: { ...FIELD, alignSelf: 'stretch', marginBottom: SPACING.sm },
  cancelLink: { alignSelf: 'center', marginTop: SPACING.sm },
  cancelText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.red[500] },
});
