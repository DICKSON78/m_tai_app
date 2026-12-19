import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import api from '../../src/api/client';
import { showMessage } from '../../src/utils/dialog';
import { Delivery } from '../../src/api/types';
import EmptyState from '../../src/components/EmptyState';
import Header from '../../src/components/Header';
import { resolveAssetUrl } from '../../src/utils/image';
import PriceTag from '../../src/components/PriceTag';
import TransporterMap, { TransporterMapHandle } from '../../src/components/TransporterMap';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../src/constants/theme';

interface Coordinates {
  latitude: number;
  longitude: number;
}

const DEFAULT_REGION = {
  latitude: -6.7924,
  longitude: 39.2083,
  latitudeDelta: 0.08,
  longitudeDelta: 0.08,
};

const ACTIVE_STATUSES = new Set(['accepted', 'assigned', 'picked_up', 'in_transit']);

const STATUS_META: Record<string, { label: string; color: string }> = {
  accepted: { label: 'Going to pickup', color: COLORS.info },
  assigned: { label: 'Assigned', color: COLORS.info },
  picked_up: { label: 'Picked Up', color: COLORS.primaryDark },
  in_transit: { label: 'In Transit', color: COLORS.warning },
};

function normalizeList(payload: unknown): Delivery[] {
  if (Array.isArray(payload)) return payload as Delivery[];
  const data = (payload as { data?: unknown })?.data;
  if (Array.isArray(data)) return data as Delivery[];
  const nested = (data as { data?: unknown })?.data;
  if (Array.isArray(nested)) return nested as Delivery[];
  return [];
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object') {
    const response = (error as { response?: { data?: unknown } }).response;
    const data = response?.data;
    if (typeof data === 'string' && data.length > 0) return data;
    const message = (data as { message?: string } | undefined)?.message;
    if (message) return message;
  }
  return fallback;
}

function orderLabel(delivery: Delivery): string {
  const number = delivery.order?.order_number;
  if (number) return number.startsWith('#') ? number : `#${number}`;
  return `#${delivery.id}`;
}

function haversineKm(a: Coordinates, b: Coordinates): number {
  const earthRadius = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.sqrt(h));
}

function statusMeta(status: string): { label: string; color: string } {
  return (
    STATUS_META[status] ?? {
      label: status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, ' '),
      color: COLORS.gray[400],
    }
  );
}

type DeliverableWithCoords = Delivery & Required<Pick<Delivery, 'latitude' | 'longitude'>>;

/** Next stop for a job: pickup until collected, then the drop-off (P9 live map). */
function toNextStop(delivery: Delivery): DeliverableWithCoords | null {
  const toward = delivery.status === 'in_transit' ? 'destination' : 'pickup';
  const lat = toward === 'destination' ? delivery.destination_latitude ?? delivery.pickup_latitude : delivery.pickup_latitude;
  const lng = toward === 'destination' ? delivery.destination_longitude ?? delivery.pickup_longitude : delivery.pickup_longitude;
  const latitude = Number(lat ?? delivery.latitude);
  const longitude = Number(lng ?? delivery.longitude);
  if (lat == null && delivery.latitude == null) return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return {
    ...delivery,
    latitude,
    longitude,
    delivery_address: toward === 'destination' ? delivery.destination : delivery.pickup_location,
  } as DeliverableWithCoords;
}

export default function ActiveMapScreen() {
  const insets = useSafeAreaInsets();
  const mapRef = useRef<TransporterMapHandle>(null);

  const [deliveries, setDeliveries] = useState<DeliverableWithCoords[]>([]);
  const [userCoords, setUserCoords] = useState<Coordinates | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadDeliveries = useCallback(async () => {
    try {
      const response = await api.get('/transporter/deliveries');
      const withCoords = normalizeList(response.data)
        .filter((d) => ACTIVE_STATUSES.has(d.status))
        .map(toNextStop)
        .filter((d): d is DeliverableWithCoords => d !== null)
        .sort((a, b) => b.id - a.id);
      setDeliveries(withCoords);
      setNotice(null);
    } catch (error) {
      setNotice(extractErrorMessage(error, 'Could not load your active deliveries.'));
    }
  }, []);

  const locateUser = useCallback(async () => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setNotice('Location permission denied — showing the default area instead.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setUserCoords({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
      mapRef.current?.animateToRegion(
        {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          latitudeDelta: 0.02,
          longitudeDelta: 0.02,
        },
        600
      );
    } catch {
      setNotice('Could not determine your current location.');
    }
  }, []);

  useEffect(() => {
    Promise.all([locateUser(), loadDeliveries()]).finally(() => setLoading(false));
  }, [locateUser, loadDeliveries]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadDeliveries();
    setRefreshing(false);
  }, [loadDeliveries]);

  const selected =
    deliveries.find((d) => d.id === selectedId) ?? deliveries[0] ?? null;

  const openNavigation = useCallback((latitude: number, longitude: number) => {
    const fallbackUrl = `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}&travelmode=driving`;
    const appUrl = Platform.select({
      ios: `maps:?daddr=${latitude},${longitude}&dirflg=d`,
      android: `google.navigation:q=${latitude},${longitude}&mode=d`,
    });
    Linking.openURL(appUrl ?? fallbackUrl).catch(() => Linking.openURL(fallbackUrl));
  }, []);

  const recenter = useCallback(() => {
    if (!userCoords) {
      showMessage('Location unavailable', 'We could not find your current position.');
      return;
    }
    mapRef.current?.animateToRegion(
      {
        latitude: userCoords.latitude,
        longitude: userCoords.longitude,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      },
      500
    );
  }, [userCoords]);

  const distanceLabel = useMemo(() => {
    if (!selected || !userCoords) return null;
    return `${haversineKm(userCoords, {
      latitude: selected.latitude,
      longitude: selected.longitude,
    }).toFixed(1)} km away`;
  }, [selected, userCoords]);

  return (
    <View style={styles.container}>
      <TransporterMap
        ref={mapRef}
        initialRegion={DEFAULT_REGION}
        userCoords={userCoords}
        deliveries={deliveries}
        selectedId={selectedId}
        onSelectId={setSelectedId}
        loading={loading}
        statusColor={(s) => statusMeta(s).color}
        onNavigate={openNavigation}
      />

      <View style={[styles.headerOverlay, { paddingTop: insets.top }]}>
        <Header title="Active Map" onBack={() => router.back()} />
        {notice ? (
          <View style={styles.noticeBanner}>
            <Text style={styles.noticeText} numberOfLines={2}>
              {notice}
            </Text>
            <TouchableOpacity onPress={handleRefresh} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={styles.noticeRetry}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      <TouchableOpacity style={styles.recenterButton} onPress={recenter} activeOpacity={0.7}>
        <View style={styles.recenterRing}>
          <View style={styles.recenterDot} />
        </View>
      </TouchableOpacity>

      <View style={styles.sheet} testID="map-sheet">
        <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
          {selected ? (
            <>
              <View style={styles.cardTop}>
                {resolveAssetUrl(selected.cover_image) ? (
                  <Image source={{ uri: resolveAssetUrl(selected.cover_image) }} style={styles.thumb} />
                ) : (
                  <View style={[styles.thumb, styles.thumbIcon]}>
                    <MaterialIcons name="local-shipping" size={24} color={COLORS.white} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <View style={styles.titleRow}>
                    <Text style={styles.sheetOrderNumber} numberOfLines={1}>Order {orderLabel(selected)}</Text>
                    <View style={[styles.statusChip, { backgroundColor: `${statusMeta(selected.status).color}1A` }]}>
                      <View style={[styles.statusDot, { backgroundColor: statusMeta(selected.status).color }]} />
                      <Text style={[styles.statusText, { color: statusMeta(selected.status).color }]}>
                        {statusMeta(selected.status).label}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.shopName} numberOfLines={1}>
                    {selected.business?.business_name ?? selected.business?.name ?? 'M-TAI delivery'}
                  </Text>
                </View>
              </View>

              <View style={styles.metaRow}>
                {selected.order ? (
                  <View style={styles.metaPill}>
                    <MaterialIcons name="payments" size={15} color={COLORS.primaryDark} />
                    <PriceTag price={selected.order.total} size="sm" />
                  </View>
                ) : null}
                {distanceLabel ? (
                  <View style={styles.metaPill}>
                    <MaterialIcons name="near-me" size={15} color={COLORS.primaryDark} />
                    <Text style={styles.metaText}>{distanceLabel}</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.route}>
                <View style={styles.routeRail}>
                  <View style={[styles.routeDot, styles.routeDotPickup]} />
                  <View style={styles.routeLine} />
                  <MaterialIcons name="location-on" size={18} color={COLORS.red[500]} />
                </View>
                <View style={{ flex: 1, gap: SPACING.sm + 2 }}>
                  <View>
                    <Text style={styles.routeLabel}>PICKUP</Text>
                    <Text style={styles.sheetAddressText} numberOfLines={1}>
                      {selected.pickup_location ?? selected.pickup_address}
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.routeLabel}>DROP-OFF</Text>
                    <Text style={styles.sheetAddressText} numberOfLines={1}>
                      {selected.destination ?? selected.delivery_address}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.sheetActions}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.navigateBtn}
                  onPress={() => openNavigation(selected.latitude, selected.longitude)}
                >
                  <MaterialIcons name="navigation" size={18} color={COLORS.white} />
                  <Text style={styles.navigateText}>Navigate</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.detailsBtn}
                  onPress={() =>
                    router.push({ pathname: '/(transporter)/delivery-detail', params: { id: String(selected.id) } })
                  }
                >
                  <Text style={styles.detailsText}>Details</Text>
                  <MaterialIcons name="arrow-forward" size={16} color={COLORS.primaryDark} />
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <EmptyState
              title="No active deliveries"
              subtitle="Accepted deliveries with a location will appear on this map."
              actionTitle={refreshing ? 'Refreshing…' : 'Refresh'}
              onAction={handleRefresh}
            />
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  headerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.overlay,
    marginHorizontal: SPACING.md,
    marginTop: SPACING.sm,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  noticeText: {
    flex: 1,
    color: COLORS.white,
    fontSize: FONTS.size.sm,
    marginRight: SPACING.sm,
  },
  noticeRetry: {
    color: COLORS.primary,
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.bold,
  },
  userMarker: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(91, 141, 239, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  userMarkerCore: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.info,
    borderWidth: 2,
    borderColor: COLORS.white,
  },
  recenterButton: {
    position: 'absolute',
    right: SPACING.md,
    bottom: 345,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOWS.md,
  },
  recenterRing: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: COLORS.gray[700],
    justifyContent: 'center',
    alignItems: 'center',
  },
  recenterDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.gray[700],
  },
  sheet: {
    position: 'absolute',
    left: SPACING.md,
    right: SPACING.md,
    bottom: SPACING.sm,
    maxHeight: 330,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    ...SHADOWS.lg,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm + 2 },
  thumb: { width: 48, height: 48, borderRadius: RADIUS.md, backgroundColor: COLORS.gray[100] },
  thumbIcon: { backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  sheetOrderNumber: { flexShrink: 1, fontSize: FONTS.size.lg, fontFamily: FONTS.bold, color: COLORS.text },
  shopName: { marginTop: 2, fontSize: FONTS.size.sm, fontFamily: FONTS.regular, color: COLORS.textLight },
  statusChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontFamily: FONTS.semibold },
  metaRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md },
  metaPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.teal[50], paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full },
  metaText: { fontSize: FONTS.size.sm, fontFamily: FONTS.semibold, color: COLORS.primaryDark },
  route: { flexDirection: 'row', gap: SPACING.sm + 2, marginTop: SPACING.md, padding: SPACING.sm + 4, backgroundColor: COLORS.background, borderRadius: RADIUS.lg },
  routeRail: { width: 18, alignItems: 'center', paddingTop: 14 },
  routeDot: { width: 12, height: 12, borderRadius: 6 },
  routeDotPickup: { borderWidth: 3, borderColor: COLORS.primary, backgroundColor: COLORS.white },
  routeLine: { width: 2, flex: 1, minHeight: 22, marginVertical: 3, backgroundColor: COLORS.gray[300], borderRadius: 1 },
  routeLabel: { fontSize: 10, fontFamily: FONTS.semibold, letterSpacing: 0.8, color: COLORS.gray[400] },
  sheetAddressText: { fontSize: FONTS.size.md, fontFamily: FONTS.medium, color: COLORS.text, marginTop: 1 },
  sheetActions: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md },
  navigateBtn: { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: RADIUS.lg, backgroundColor: COLORS.primary },
  navigateText: { fontSize: FONTS.size.md, fontFamily: FONTS.bold, color: COLORS.white },
  detailsBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 48, borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: COLORS.teal[100], backgroundColor: COLORS.white },
  detailsText: { fontSize: FONTS.size.md, fontFamily: FONTS.semibold, color: COLORS.primaryDark },
});
