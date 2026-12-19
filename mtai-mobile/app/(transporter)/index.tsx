import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import api from '../../src/api/client';
import { Delivery } from '../../src/api/types';
import Button from '../../src/components/Button';
import EmptyState from '../../src/components/EmptyState';
import JobCard from '../../src/components/JobCard';
import LoadingScreen from '../../src/components/LoadingScreen';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../src/constants/theme';
import { useAuthStore } from '../../src/store/authStore';
import { confirmAction, showMessage } from '../../src/utils/dialog';
import {
  destinationOf,
  extractErrorMessage,
  formatMoney,
  normalizeList,
  pickupOf,
} from '../../src/utils/transport';

// D-16: offers are polled every 5s and the driver location is reported every 15s.
const OFFER_POLL_MS = 5000;
const LOCATION_REPORT_MS = 15000;
const ACTIVE = new Set(['accepted', 'in_transit']);

interface Coords {
  latitude: number;
  longitude: number;
}

function kmBetween(a: Coords, b: Coords): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function greetingFor(date = new Date()): string {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function TransporterHome() {
  const user = useAuthStore((s) => s.user);
  const [available, setAvailable] = useState<Delivery[]>([]);
  const [mine, setMine] = useState<Delivery[]>([]);
  const [offers, setOffers] = useState<Delivery[]>([]);
  const [unread, setUnread] = useState(0);
  const [online, setOnline] = useState(false);
  const [savingOnline, setSavingOnline] = useState(false);
  const [completed, setCompleted] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acceptingId, setAcceptingId] = useState<number | null>(null);
  const [myCoords, setMyCoords] = useState<Coords | null>(null);
  const seenOffers = useRef<Set<number>>(new Set());
  const offersReady = useRef(false);

  // Share live location so dispatch can offer loads to the closest driver.
  useEffect(() => {
    let cancelled = false;
    const report = async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        const granted = perm.granted || (await Location.requestForegroundPermissionsAsync()).granted;
        if (!granted || cancelled) return;
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        if (cancelled) return;
        setMyCoords(coords);
        await api.post('/transporter/location', coords);
      } catch {
        // Best effort; dispatch falls back to the last known point.
      }
    };
    void report();
    const t = setInterval(() => void report(), LOCATION_REPORT_MS);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  const load = useCallback(async () => {
    const [avail, my, off, unreadRes, profile, stats] = await Promise.allSettled([
      api.get('/transporter/deliveries/available'),
      api.get('/transporter/deliveries'),
      api.get('/transporter/deliveries/offers'),
      api.get('/notifications/unread-count'),
      api.get('/transporter/profile'),
      api.get('/transporter/stats'),
    ]);
    setAvailable(avail.status === 'fulfilled' ? normalizeList<Delivery>(avail.value.data) : []);
    setMine(my.status === 'fulfilled' ? normalizeList<Delivery>(my.value.data) : []);
    if (off.status === 'fulfilled') {
      const incoming = normalizeList<Delivery>(off.value.data);
      setOffers(incoming);
      const fresh = incoming.filter((o) => !seenOffers.current.has(o.id));
      incoming.forEach((o) => seenOffers.current.add(o.id));
      if (fresh.length > 0 && offersReady.current) {
        router.push({ pathname: '/delivery-request', params: { id: String(fresh[0].id) } });
      }
      offersReady.current = true;
    }
    if (unreadRes.status === 'fulfilled') {
      const b = unreadRes.value.data as { unread_count?: number; count?: number } | number;
      setUnread(typeof b === 'number' ? b : b?.unread_count ?? b?.count ?? 0);
    }
    if (profile.status === 'fulfilled') setOnline(Boolean(profile.value.data?.is_online));
    if (stats.status === 'fulfilled') setCompleted(Number(stats.value.data?.completed ?? 0));
    setError(avail.status === 'rejected' && my.status === 'rejected' ? extractErrorMessage(avail.reason, 'Could not load deliveries.') : null);
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
    const t = setInterval(() => void load(), OFFER_POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const toggleOnline = async (value: boolean) => {
    setSavingOnline(true);
    setOnline(value);
    try {
      await api.put('/transporter/availability', { is_online: value });
      await load();
    } catch (e) {
      setOnline(!value);
      showMessage('Could not update status', extractErrorMessage(e, 'Please try again.'));
    } finally {
      setSavingOnline(false);
    }
  };

  const accept = (d: Delivery) => {
    confirmAction('Accept this load?', 'You commit to collect and deliver this cargo.', async () => {
      setAcceptingId(d.id);
      try {
        await api.post(`/transporter/deliveries/${d.id}/accept`);
        await load();
        router.push({ pathname: '/(transporter)/delivery-detail', params: { id: String(d.id) } });
      } catch (e) {
        showMessage('Could not accept', extractErrorMessage(e, 'Please try again.'));
      } finally {
        setAcceptingId(null);
      }
    }, 'Accept load', false, {
      icon: 'local-shipping',
      details: [
        { icon: 'trip-origin', label: 'Pickup', value: pickupOf(d) },
        { icon: 'place', label: 'Drop-off', value: destinationOf(d) },
        { icon: 'payments', label: 'Fare', value: formatMoney(d.offered_price) },
      ],
    });
  };

  if (loading) return <LoadingScreen />;

  const active = mine.filter((d) => ACTIVE.has(d.status));
  const name = user?.name?.trim() || 'Driver';
  const initial = name.charAt(0).toUpperCase();

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <View style={styles.headerText}>
          <Text style={styles.greeting}>{greetingFor()}</Text>
          <Text style={styles.userName} numberOfLines={1}>{name}</Text>
          <Text style={styles.tagline}>Move cargo, get paid</Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity testID="open-map" style={styles.roundButton} onPress={() => router.push('/map')}>
            <MaterialIcons name="map" size={20} color={COLORS.primaryDark} />
          </TouchableOpacity>
          <TouchableOpacity testID="open-notifications" style={styles.roundButton} onPress={() => router.push('/(transporter)/notifications')}>
            <MaterialIcons name="notifications-none" size={22} color={COLORS.primaryDark} />
            {unread > 0 ? (
              <View style={styles.dot}>
                <Text style={styles.dotText}>{unread > 9 ? '9+' : unread}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={COLORS.primary} colors={[COLORS.primary]} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroEyebrow}>M-TAI • TRANSPORT</Text>
              <Text style={styles.heroTitle}>{online ? 'You are online' : 'You are offline'}</Text>
              <Text style={styles.heroSub}>
                {online ? 'Nearby loads will be offered to you.' : 'Go online to receive load requests.'}
              </Text>
            </View>
            <Switch
              testID="online-switch"
              value={online}
              disabled={savingOnline}
              onValueChange={toggleOnline}
              trackColor={{ false: 'rgba(255,255,255,0.35)', true: COLORS.white }}
              thumbColor={online ? COLORS.primary : COLORS.gray[200]}
            />
          </View>
          <View style={styles.statsRow}>
            <Stat label="Active" value={active.length} />
            <Stat label="Available" value={available.length} />
            <Stat label="Completed" value={completed} />
          </View>
        </View>

        {error ? (
          <TouchableOpacity style={styles.errorBanner} onPress={refresh}>
            <MaterialIcons name="error-outline" size={18} color={COLORS.red[700]} />
            <Text style={styles.errorText}>{error} Tap to retry.</Text>
          </TouchableOpacity>
        ) : null}

        {offers.length > 0 ? (
          <TouchableOpacity
            testID="offer-banner"
            style={styles.offer}
            activeOpacity={0.85}
            onPress={() => router.push({ pathname: '/delivery-request', params: { id: String(offers[0].id) } })}
          >
            <View style={styles.offerIcon}>
              <MaterialIcons name="notifications-active" size={22} color={COLORS.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.offerTitle}>{offers.length === 1 ? 'New load request' : `${offers.length} load requests`}</Text>
              <Text style={styles.offerRoute} numberOfLines={1}>{pickupOf(offers[0])} → {destinationOf(offers[0])}</Text>
              <Text style={styles.offerFare}>{formatMoney(offers[0].offered_price)}</Text>
            </View>
            <MaterialIcons name="chevron-right" size={24} color={COLORS.primaryDark} />
          </TouchableOpacity>
        ) : null}

        <SectionHeader title="Current jobs" action={mine.length ? 'See all' : undefined} onAction={() => router.push('/jobs')} />
        {active.length === 0 ? (
          <View style={styles.emptyCard}>
            <MaterialIcons name="local-shipping" size={22} color={COLORS.gray[400]} />
            <Text style={styles.emptyText}>No active job. Accept a load below to start.</Text>
          </View>
        ) : (
          active.map((d) => (
            <JobCard key={d.id} delivery={d} onPress={() => router.push({ pathname: '/(transporter)/delivery-detail', params: { id: String(d.id) } })} />
          ))
        )}

        <SectionHeader title="Available loads" />
        {available.length === 0 ? (
          <EmptyState
            icon={<MaterialIcons name="inventory-2" size={40} color={COLORS.primary} />}
            title="No loads right now"
            subtitle="New loads near you appear here. Pull down to refresh."
          />
        ) : (
          available.map((d) => {
            const km =
              myCoords && d.pickup_latitude != null && d.pickup_longitude != null
                ? kmBetween(myCoords, { latitude: d.pickup_latitude, longitude: d.pickup_longitude })
                : null;
            return (
              <JobCard
                key={d.id}
                delivery={d}
                distance={km}
                onPress={() => router.push({ pathname: '/(transporter)/delivery-detail', params: { id: String(d.id) } })}
                footer={
                  <Button
                    testID={`accept-${d.id}`}
                    title="Accept load"
                    onPress={() => accept(d)}
                    loading={acceptingId === d.id}
                    disabled={acceptingId !== null && acceptingId !== d.id}
                    style={{ marginTop: SPACING.sm }}
                  />
                }
              />
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? (
        <TouchableOpacity onPress={onAction}>
          <Text style={styles.sectionAction}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.md, paddingTop: SPACING.sm + 4, paddingBottom: SPACING.sm },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: FONTS.size.xl, fontFamily: FONTS.bold, color: COLORS.primaryDark },
  headerText: { flex: 1, marginHorizontal: SPACING.sm },
  greeting: { fontSize: FONTS.size.sm, fontFamily: FONTS.regular, color: COLORS.textLight },
  userName: { fontSize: FONTS.size.xxl, fontFamily: FONTS.bold, color: COLORS.text, marginTop: 2 },
  tagline: { fontSize: FONTS.size.sm, fontFamily: FONTS.regular, color: COLORS.textLight, marginTop: 2 },
  headerActions: { flexDirection: 'row', gap: SPACING.sm },
  roundButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOWS.sm },
  dot: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: COLORS.red[500], alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  dotText: { color: COLORS.white, fontSize: 10, fontFamily: FONTS.bold },
  scroll: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.xxl },
  hero: { backgroundColor: COLORS.primaryDark, borderRadius: RADIUS.lg, padding: SPACING.lg, marginTop: SPACING.sm, ...SHADOWS.md },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  heroEyebrow: { color: COLORS.white, fontSize: FONTS.size.xs, fontFamily: FONTS.bold, letterSpacing: 1.5 },
  heroTitle: { color: COLORS.white, fontSize: 22, fontFamily: FONTS.bold, marginTop: SPACING.xs },
  heroSub: { color: 'rgba(255,255,255,0.92)', fontSize: FONTS.size.sm, fontFamily: FONTS.regular, marginTop: 2 },
  statsRow: { flexDirection: 'row', marginTop: SPACING.lg, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: RADIUS.md, paddingVertical: SPACING.sm },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { color: COLORS.white, fontSize: FONTS.size.xl, fontFamily: FONTS.bold },
  statLabel: { color: 'rgba(255,255,255,0.88)', fontSize: FONTS.size.xs, fontFamily: FONTS.medium },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: COLORS.red[50], borderRadius: RADIUS.md, padding: SPACING.sm + 2, marginTop: SPACING.md },
  errorText: { color: COLORS.red[700], fontFamily: FONTS.medium, fontSize: FONTS.size.sm, flex: 1 },
  offer: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: SPACING.md, marginTop: SPACING.md, borderWidth: 1.5, borderColor: COLORS.primary, ...SHADOWS.md },
  offerIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  offerTitle: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.text },
  offerRoute: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight },
  offerFare: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.primaryDark, marginTop: 2 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACING.lg, marginBottom: SPACING.sm },
  sectionTitle: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.text },
  sectionAction: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.primaryDark },
  emptyCard: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: SPACING.md, ...SHADOWS.sm },
  emptyText: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight, flex: 1 },
});
