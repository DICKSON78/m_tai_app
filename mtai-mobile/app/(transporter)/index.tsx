import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Dimensions, FlatList, RefreshControl, ScrollView, StatusBar, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import api from '../../src/api/client';
import { Delivery } from '../../src/api/types';
import CargoPoster from '../../src/components/transport/CargoPoster';
import Gradient from '../../src/components/transport/Gradient';
import WalletCard, { type Wallet } from '../../src/components/transport/WalletCard';
import LoadingScreen from '../../src/components/LoadingScreen';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../src/constants/theme';
import { useAuthStore } from '../../src/store/authStore';
import { confirmAction, showMessage } from '../../src/utils/dialog';
import {
  deliveryLabel,
  deliveryStatusMeta,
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
  const [wallet, setWallet] = useState<Wallet | null>(null);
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
    const [avail, my, off, unreadRes, profile, walletRes] = await Promise.allSettled([
      api.get('/transporter/deliveries/available'),
      api.get('/transporter/deliveries'),
      api.get('/transporter/deliveries/offers'),
      api.get('/notifications/unread-count'),
      api.get('/transporter/profile'),
      api.get('/transporter/wallet'),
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
    if (walletRes.status === 'fulfilled') setWallet(walletRes.value.data as Wallet);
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
  const featured = active[0] ?? null;
  const name = user?.name?.trim() || 'Driver';
  const initial = name.charAt(0).toUpperCase();
  const openJob = (d: Delivery) => router.push({ pathname: '/(transporter)/delivery-detail', params: { id: String(d.id) } });
  const distanceTo = (d: Delivery) =>
    myCoords && d.pickup_latitude != null && d.pickup_longitude != null
      ? kmBetween(myCoords, { latitude: Number(d.pickup_latitude), longitude: Number(d.pickup_longitude) })
      : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={COLORS.primary} colors={[COLORS.primary]} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={styles.headerText}>
            <Text style={styles.greeting}>{greetingFor()}</Text>
            <Text style={styles.userName} numberOfLines={1}>{name}</Text>
          </View>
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

        {/* Online chip */}
        <View style={styles.onlineRow}>
          <View style={[styles.onlineDot, { backgroundColor: online ? COLORS.primary : COLORS.gray[400] }]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.onlineTitle}>{online ? 'You are online' : 'You are offline'}</Text>
            <Text style={styles.onlineSub}>{online ? 'Nearby loads will be offered to you.' : 'Go online to receive load requests.'}</Text>
          </View>
          <Switch
            testID="online-switch"
            value={online}
            disabled={savingOnline}
            onValueChange={toggleOnline}
            trackColor={{ false: COLORS.gray[300], true: COLORS.primary }}
            thumbColor={COLORS.white}
          />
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
            <CargoPoster delivery={offers[0]} style={styles.offerThumb} iconSize={26} shade={false} />
            <View style={{ flex: 1 }}>
              <Text style={styles.offerEyebrow}>NEW REQUEST</Text>
              <Text style={styles.offerTitle} numberOfLines={1}>{pickupOf(offers[0])} → {destinationOf(offers[0])}</Text>
              <Text style={styles.offerFare}>{formatMoney(offers[0].offered_price)}{offers.length > 1 ? ` · +${offers.length - 1} more` : ''}</Text>
            </View>
            <MaterialIcons name="play-circle-filled" size={36} color={COLORS.primary} />
          </TouchableOpacity>
        ) : null}

        {/* Hero: the job you are on now, like "Continue watching" */}
        {featured ? (
          <TouchableOpacity activeOpacity={0.92} onPress={() => openJob(featured)} style={styles.hero} testID="hero-job">
            <CargoPoster delivery={featured} style={StyleSheet.absoluteFill} iconSize={96} />
            <View style={styles.heroTopRow}>
              <View style={styles.livePill}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>{deliveryStatusMeta(featured.status).label.toUpperCase()}</Text>
              </View>
              <Text style={styles.heroFare}>{formatMoney(featured.offered_price)}</Text>
            </View>
            <View style={styles.heroBottom}>
              <Text style={styles.heroEyebrow}>CONTINUE YOUR TRIP · {deliveryLabel(featured)}</Text>
              <Text style={styles.heroTitle} numberOfLines={2}>{pickupOf(featured)} → {destinationOf(featured)}</Text>
              <Text style={styles.heroShop} numberOfLines={1}>
                {(featured.business as any)?.business_name ?? featured.business?.name ?? 'M-TAI shop'}
                {featured.item_description ? ` · ${featured.item_description}` : ''}
              </Text>
              <View style={styles.heroActions}>
                <TouchableOpacity style={styles.playBtn} onPress={() => openJob(featured)}>
                  <MaterialIcons name="play-arrow" size={22} color={COLORS.secondary} />
                  <Text style={styles.playText}>Continue</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.ghostBtn} onPress={() => router.push('/map')}>
                  <MaterialIcons name="near-me" size={18} color={COLORS.white} />
                  <Text style={styles.ghostText}>Map</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        ) : (
          <View style={[styles.hero, styles.heroEmpty]}>
            <Gradient colors={['#00D4AA', '#0E7C66', '#073B35']} angle="diagonal" />
            <MaterialIcons name="local-shipping" size={56} color="rgba(255,255,255,0.5)" />
            <Text style={styles.heroTitle}>No trip in progress</Text>
            <Text style={styles.heroShop}>Pick a load below to start your next trip.</Text>
          </View>
        )}

        <WalletCard wallet={wallet} onPress={() => router.push('/(transporter)/wallet')} />

        {active.length > 1 ? (
          <>
            <Row title="Your trips" action="See all" onAction={() => router.push('/jobs')} />
            <FlatList
              horizontal
              data={active.slice(1)}
              keyExtractor={(d) => String(d.id)}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.rail}
              renderItem={({ item }) => (
                <TouchableOpacity activeOpacity={0.9} onPress={() => openJob(item)} style={styles.poster}>
                  <CargoPoster delivery={item} style={StyleSheet.absoluteFill} iconSize={44} />
                  <View style={styles.posterBadge}><Text style={styles.posterBadgeText}>{formatMoney(item.offered_price)}</Text></View>
                  <View style={styles.posterBottom}>
                    <Text style={styles.posterId}>{deliveryLabel(item)}</Text>
                    <Text style={styles.posterRoute} numberOfLines={2}>{pickupOf(item)} → {destinationOf(item)}</Text>
                  </View>
                </TouchableOpacity>
              )}
            />
          </>
        ) : null}

        <Row title="Loads near you" action={available.length ? `${available.length}` : undefined} />
        {available.length === 0 ? (
          <View style={styles.emptyCard}>
            <MaterialIcons name="inventory-2" size={22} color={COLORS.gray[400]} />
            <Text style={styles.emptyText}>No loads right now. New loads near you appear here.</Text>
          </View>
        ) : (
          <FlatList
            horizontal
            data={available}
            keyExtractor={(d) => String(d.id)}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.rail}
            snapToInterval={LOAD_W + 12}
            decelerationRate="fast"
            renderItem={({ item }) => {
              const km = distanceTo(item);
              return (
                <View style={styles.load}>
                  <TouchableOpacity activeOpacity={0.9} onPress={() => openJob(item)} style={styles.loadArt}>
                    <CargoPoster delivery={item} style={StyleSheet.absoluteFill} iconSize={56} />
                    <View style={styles.posterBadge}><Text style={styles.posterBadgeText}>{formatMoney(item.offered_price)}</Text></View>
                    {km != null ? (
                      <View style={styles.kmPill}>
                        <MaterialIcons name="near-me" size={12} color={COLORS.white} />
                        <Text style={styles.kmText}>{km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`}</Text>
                      </View>
                    ) : null}
                    <View style={styles.posterBottom}>
                      <Text style={styles.posterId}>{(item.business as any)?.business_name ?? item.business?.name ?? deliveryLabel(item)}</Text>
                      <Text style={styles.posterRoute} numberOfLines={1}>{pickupOf(item)}</Text>
                      <Text style={styles.posterTo} numberOfLines={1}>→ {destinationOf(item)}</Text>
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    testID={`accept-${item.id}`}
                    style={[styles.acceptBtn, acceptingId !== null && acceptingId !== item.id && { opacity: 0.5 }]}
                    disabled={acceptingId !== null}
                    onPress={() => accept(item)}
                  >
                    <MaterialIcons name={acceptingId === item.id ? 'hourglass-top' : 'add-circle'} size={18} color={COLORS.secondary} />
                    <Text style={styles.acceptText}>{acceptingId === item.id ? 'Accepting…' : 'Accept load'}</Text>
                  </TouchableOpacity>
                </View>
              );
            }}
          />
        )}

        {wallet && wallet.recent.length > 0 ? (
          <>
            <Row title="Recently delivered" action="Wallet" onAction={() => router.push('/(transporter)/wallet')} />
            {wallet.recent.slice(0, 3).map((r) => (
              <View key={r.delivery_id} style={styles.recentRow}>
                <View style={styles.recentIcon}><MaterialIcons name="check" size={16} color={COLORS.primary} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.recentTitle} numberOfLines={1}>{r.from} → {r.to}</Text>
                  <Text style={styles.recentSub}>{r.shop ?? 'M-TAI'} · {new Date(r.date).toLocaleDateString()}</Text>
                </View>
                <Text style={styles.recentAmt}>+{formatMoney(r.amount)}</Text>
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? (
        <TouchableOpacity onPress={onAction} disabled={!onAction}>
          <Text style={styles.sectionAction}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const W = Dimensions.get('window').width;
const LOAD_W = Math.min(280, W * 0.72);
const BG = COLORS.background;
const CARD = COLORS.white;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  scroll: { paddingHorizontal: SPACING.md, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: SPACING.sm, paddingBottom: SPACING.md },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.secondary },
  headerText: { flex: 1 },
  greeting: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.textLight },
  userName: { fontFamily: FONTS.bold, fontSize: 20, color: COLORS.text },
  roundButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOWS.sm },
  dot: { position: 'absolute', top: 4, right: 4, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: '#EF4444', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  dotText: { fontFamily: FONTS.bold, fontSize: 9, color: COLORS.white },
  onlineRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: CARD, ...SHADOWS.sm, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, marginBottom: SPACING.md },
  onlineDot: { width: 10, height: 10, borderRadius: 5 },
  onlineTitle: { fontFamily: FONTS.semibold, fontSize: 14, color: COLORS.text },
  onlineSub: { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.textLight },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.red[50], borderRadius: 12, padding: 12, marginBottom: SPACING.md },
  errorText: { flex: 1, fontFamily: FONTS.medium, fontSize: 12, color: COLORS.red[700] },
  offer: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: CARD, ...SHADOWS.sm, borderRadius: 18, padding: 10, marginBottom: SPACING.md, borderWidth: 1, borderColor: 'rgba(0,212,170,0.5)' },
  offerThumb: { width: 54, height: 54, borderRadius: 12 },
  offerEyebrow: { fontFamily: FONTS.bold, fontSize: 10, letterSpacing: 1.2, color: COLORS.primary },
  offerTitle: { fontFamily: FONTS.semibold, fontSize: 14, color: COLORS.text, marginTop: 2 },
  offerFare: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.textLight, marginTop: 2 },
  hero: { height: 380, borderRadius: 24, overflow: 'hidden', marginBottom: 18, justifyContent: 'space-between', backgroundColor: CARD },
  heroEmpty: { height: 200, alignItems: 'center', justifyContent: 'center', gap: 6, padding: SPACING.lg },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#EF4444' },
  liveText: { fontFamily: FONTS.bold, fontSize: 10, letterSpacing: 1, color: COLORS.white },
  heroFare: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.white, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  heroBottom: { padding: 18 },
  heroEyebrow: { fontFamily: FONTS.bold, fontSize: 10, letterSpacing: 1.5, color: COLORS.primary },
  heroTitle: { fontFamily: FONTS.bold, fontSize: 24, lineHeight: 30, color: COLORS.white, marginTop: 4, textAlign: 'left' },
  heroShop: { fontFamily: FONTS.regular, fontSize: 13, color: '#D1D5DB', marginTop: 4 },
  heroActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  playBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: COLORS.white, borderRadius: 12, paddingVertical: 12 },
  playText: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.secondary },
  ghostBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18 },
  ghostText: { fontFamily: FONTS.semibold, fontSize: 14, color: COLORS.white },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, marginTop: 4 },
  sectionTitle: { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.text },
  sectionAction: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.primaryDark },
  rail: { gap: 12, paddingBottom: 22, paddingRight: SPACING.md },
  poster: { width: 150, height: 220, borderRadius: 16, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: CARD },
  posterBadge: { position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  posterBadgeText: { fontFamily: FONTS.bold, fontSize: 11, color: COLORS.white },
  posterBottom: { position: 'absolute', left: 12, right: 12, bottom: 12 },
  posterId: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.primary },
  posterRoute: { fontFamily: FONTS.semibold, fontSize: 14, color: COLORS.white, marginTop: 2 },
  posterTo: { fontFamily: FONTS.regular, fontSize: 12, color: '#D1D5DB', marginTop: 1 },
  load: { width: LOAD_W },
  loadArt: { height: 200, borderRadius: 18, overflow: 'hidden', backgroundColor: CARD },
  kmPill: { position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  kmText: { fontFamily: FONTS.semibold, fontSize: 11, color: COLORS.white },
  acceptBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 11, marginTop: 8 },
  acceptText: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.secondary },
  emptyCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: CARD, ...SHADOWS.sm, borderRadius: 16, padding: 16, marginBottom: 22 },
  emptyText: { flex: 1, fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textLight },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: CARD, ...SHADOWS.sm, borderRadius: 14, padding: 12, marginBottom: 8 },
  recentIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  recentTitle: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.text },
  recentSub: { fontFamily: FONTS.regular, fontSize: 11, color: COLORS.textLight, marginTop: 1 },
  recentAmt: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.primaryDark },
});
