import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import LiveMap, { RouteStep } from '../../src/components/LiveMap';
import useMyPosition from '../../src/hooks/useMyPosition';
import api from '../../src/api/client';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../src/constants/theme';

/** Within this many metres of a turn, the next turn takes over. */
const TURN_REACHED_M = 30;
/** Within this many metres of the stop, the driver has arrived. */
const ARRIVED_M = 60;
const REPORT_EVERY_MS = 8000;

function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function formatDistance(m: number): string {
  if (m < 50) return 'now';
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

type IconName = keyof typeof MaterialIcons.glyphMap;

/** Plain-language instruction and arrow for one OSRM maneuver. */
function describe(step: RouteStep): { icon: IconName; text: string } {
  const onto = step.name ? ` onto ${step.name}` : '';
  const mod = step.modifier ?? 'straight';
  const turnIcon: Record<string, IconName> = {
    left: 'turn-left',
    'sharp left': 'turn-sharp-left',
    'slight left': 'turn-slight-left',
    right: 'turn-right',
    'sharp right': 'turn-sharp-right',
    'slight right': 'turn-slight-right',
    straight: 'straight',
    uturn: 'u-turn-left',
  };
  const icon = turnIcon[mod] ?? 'straight';
  switch (step.type) {
    case 'arrive':
      return { icon: 'flag', text: 'Arrive at the stop' };
    case 'depart':
      return { icon: 'navigation', text: `Head out${onto}` };
    case 'roundabout':
    case 'rotary':
    case 'exit roundabout':
    case 'exit rotary':
      return { icon: 'roundabout-right', text: `At the roundabout take exit ${step.exit ?? 1}${onto}` };
    case 'merge':
      return { icon: 'merge', text: `Merge${onto}` };
    case 'fork':
      return { icon, text: `Keep ${mod.includes('left') ? 'left' : 'right'}${onto}` };
    case 'on ramp':
      return { icon, text: `Take the ramp${onto}` };
    case 'off ramp':
      return { icon, text: `Take the exit${onto}` };
    case 'continue':
    case 'new name':
      return { icon: mod === 'uturn' ? 'u-turn-left' : 'straight', text: mod === 'uturn' ? `Make a U-turn${onto}` : `Continue${onto}` };
    case 'end of road':
    case 'turn':
    default:
      if (mod === 'uturn') return { icon, text: `Make a U-turn${onto}` };
      if (mod === 'straight') return { icon, text: `Go straight${onto}` };
      return { icon, text: `Turn ${mod}${onto}` };
  }
}

/**
 * In-app turn-by-turn navigation to a delivery stop. The map follows the
 * driver, the route redraws when they leave it, and the driver's position is
 * shared so the customer sees them move.
 */
const KEEP_AWAKE_TAG = 'driver-navigation';

export default function NavigateScreen() {
  // Screen stays on while driving (browsers may refuse; that's fine).
  useEffect(() => {
    if (Platform.OS === 'web') return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => {
      void Promise.resolve(deactivateKeepAwake(KEEP_AWAKE_TAG)).catch(() => undefined);
    };
  }, []);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    lat: string;
    lng: string;
    label?: string;
    stage?: 'pickup' | 'destination';
    phone?: string;
  }>();
  const target = useMemo(
    () => ({ lat: Number(params.lat), lng: Number(params.lng), label: params.label || 'Stop' }),
    [params.lat, params.lng, params.label]
  );
  const stage = params.stage === 'pickup' ? 'pickup' : 'destination';
  const me = useMyPosition(true);

  const [steps, setSteps] = useState<RouteStep[]>([]);
  const [stepIdx, setStepIdx] = useState(1);
  const [route, setRoute] = useState<{ km: number; min: number } | null>(null);

  const onRoute = useCallback((info: { distance_km: number; duration_min: number; steps?: RouteStep[] }) => {
    setRoute({ km: info.distance_km, min: info.duration_min });
    if (info.steps && info.steps.length) {
      setSteps(info.steps);
      setStepIdx(info.steps.length > 1 ? 1 : 0);
    }
  }, []);

  // Move on to the following turn once this one is passed.
  useEffect(() => {
    if (!me || !steps.length) return;
    const step = steps[stepIdx];
    if (step && step.type !== 'arrive' && metresBetween(me, step) < TURN_REACHED_M && stepIdx < steps.length - 1) {
      setStepIdx((i) => i + 1);
    }
  }, [me, steps, stepIdx]);

  // Share the driver's position while navigating (the customer's live map uses it).
  const lastReport = useRef(0);
  useEffect(() => {
    if (!me) return;
    const now = Date.now();
    if (now - lastReport.current < REPORT_EVERY_MS) return;
    lastReport.current = now;
    api.post('/transporter/location', { latitude: me.lat, longitude: me.lng }).catch(() => undefined);
  }, [me]);

  const toStop = me ? metresBetween(me, target) : null;
  const arrived = toStop !== null && toStop < ARRIVED_M;
  const next = steps[stepIdx];
  const toNext = me && next ? metresBetween(me, next) : null;
  const instruction = next ? describe(next) : null;

  // Remaining = to the next turn + every step after it (the map only reroutes when off the road).
  const remainingM = useMemo(() => {
    if (!steps.length || toNext === null) return route ? route.km * 1000 : toStop;
    return toNext + steps.slice(stepIdx).reduce((sum, s) => sum + (s.distance || 0), 0);
  }, [steps, stepIdx, toNext, route, toStop]);
  const remainingMin = route && route.km > 0 && remainingM != null
    ? Math.max(1, Math.round(route.min * (remainingM / (route.km * 1000))))
    : route?.min ?? null;

  const mapState = useMemo(
    () => ({
      nav: true,
      vehicle: me ? { lat: me.lat, lng: me.lng } : null,
      headingTo: stage as 'pickup' | 'destination',
      pickup: stage === 'pickup' ? target : null,
      destination: stage === 'destination' ? target : null,
      fitPadding: { top: 170, bottom: 200 },
    }),
    [me, stage, target]
  );

  if (!Number.isFinite(target.lat) || !Number.isFinite(target.lng)) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <MaterialIcons name="location-off" size={40} color={COLORS.gray[400]} />
        <Text style={styles.emptyText}>This stop has no map location.</Text>
        <TouchableOpacity style={styles.endBtn} onPress={() => router.back()}>
          <Text style={styles.endText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container} testID="navigate-screen">
      <LiveMap {...mapState} height={null} style={StyleSheet.absoluteFill} onRoute={onRoute} />

      {/* Next turn */}
      <View style={[styles.turnCard, { top: insets.top + SPACING.sm }]} testID="nav-instruction">
        {arrived ? (
          <>
            <View style={[styles.turnIcon, { backgroundColor: COLORS.success }]}>
              <MaterialIcons name="flag" size={30} color={COLORS.white} />
            </View>
            <View style={styles.turnBody}>
              <Text style={styles.turnDistance}>You have arrived</Text>
              <Text style={styles.turnText} numberOfLines={2}>
                {stage === 'pickup' ? 'Pick up the goods at ' : 'Hand over the goods at '}
                {target.label}
              </Text>
            </View>
          </>
        ) : (
          <>
            <View style={styles.turnIcon}>
              <MaterialIcons name={instruction?.icon ?? 'navigation'} size={32} color={COLORS.white} />
            </View>
            <View style={styles.turnBody}>
              <Text style={styles.turnDistance}>
                {toNext !== null ? formatDistance(toNext) : me ? 'Finding the route…' : 'Finding your location…'}
              </Text>
              <Text style={styles.turnText} numberOfLines={2}>
                {instruction?.text ?? `Drive to ${target.label}`}
              </Text>
            </View>
          </>
        )}
      </View>

      {/* Trip summary */}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + SPACING.md }]}>
        <View style={styles.summaryRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eta} testID="nav-eta">
              {remainingMin != null ? `${remainingMin} min` : '—'}
              <Text style={styles.etaSub}>
                {remainingM != null ? `  ·  ${formatDistance(remainingM).replace('now', '0 m')}` : ''}
              </Text>
            </Text>
            <Text style={styles.stageLabel} numberOfLines={1}>
              {stage === 'pickup' ? 'To pickup · ' : 'To drop-off · '}
              {target.label}
            </Text>
          </View>
          {params.phone ? (
            <TouchableOpacity
              style={styles.roundBtn}
              onPress={() => Linking.openURL(`tel:${params.phone}`).catch(() => undefined)}
              accessibilityLabel="Call"
            >
              <MaterialIcons name="call" size={22} color={COLORS.primaryDark} />
            </TouchableOpacity>
          ) : null}
        </View>
        <TouchableOpacity style={styles.endBtn} onPress={() => router.back()} testID="nav-end">
          <Text style={styles.endText}>{arrived ? 'Done' : 'End navigation'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray[100] },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACING.md, padding: SPACING.lg, backgroundColor: COLORS.background },
  emptyText: { fontFamily: FONTS.medium, fontSize: FONTS.size.md, color: COLORS.textLight },
  turnCard: {
    position: 'absolute',
    left: SPACING.md,
    right: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.secondary,
    ...SHADOWS.md,
  },
  turnIcon: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  turnBody: { flex: 1 },
  turnDistance: { fontFamily: FONTS.bold, fontSize: 22, color: COLORS.white },
  turnText: { fontFamily: FONTS.medium, fontSize: FONTS.size.md, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    gap: SPACING.md,
    ...SHADOWS.md,
  },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  eta: { fontFamily: FONTS.bold, fontSize: 22, color: COLORS.primaryDark },
  etaSub: { fontFamily: FONTS.medium, fontSize: FONTS.size.md, color: COLORS.textLight },
  stageLabel: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight, marginTop: 2 },
  roundBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endBtn: {
    height: 50,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.white },
});
