import React, { useCallback, useEffect, useState } from 'react';
import {
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { navigateInApp } from '../../src/utils/driverNavigation';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../../src/api/client';
import { Delivery } from '../../src/api/types';
import Avatar from '../../src/components/Avatar';
import Badge from '../../src/components/Badge';
import Button from '../../src/components/Button';
import DeliveryMap from '../../src/components/DeliveryMap';
import EmptyState from '../../src/components/EmptyState';
import Header from '../../src/components/Header';
import LoadingScreen from '../../src/components/LoadingScreen';
import PriceTag from '../../src/components/PriceTag';
import ChipGroup from '../../src/components/ChipGroup';
import CargoPoster from '../../src/components/transport/CargoPoster';
import { Banner, DetailCard, SheetIcon } from '../../src/components/details/DetailKit';
import BottomSheet from '../../src/components/BottomSheet';
import { loadSizeLabel, vehicleIcon } from '../../src/constants/vehicles';
import { confirmAction, showMessage } from '../../src/utils/dialog';
import { CARGO_DAMAGE, CARGO_STATUSES, deliveryLabel } from '../../src/utils/transport';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../src/constants/theme';
import { FIELD } from '../../src/constants/inputStyle';

// Backend statuses are accepted -> in_transit -> delivered.
const STATUS_FLOW = ['accepted', 'in_transit', 'delivered'] as const;

type FlowStatus = (typeof STATUS_FLOW)[number];

const STEP_LABELS = ['Accepted', 'In Transit', 'Delivered'];

const NEXT_ACTION: Record<
  Exclude<FlowStatus, 'delivered'>,
  { next: FlowStatus; label: string }
> = {
  accepted: { next: 'in_transit', label: 'Start Trip' },
  // Completion happens only through the receiver's code (Transport spec §7).
  in_transit: { next: 'delivered', label: 'Enter completion code' },
};

const STATUS_META: Record<string, { label: string; color: string }> = {
  pending: { label: 'Offer Pending', color: COLORS.warning },
  accepted: { label: 'Accepted', color: COLORS.info },
  in_transit: { label: 'In Transit', color: COLORS.warning },
  delivered: { label: 'Delivered', color: COLORS.success },
  cancelled: { label: 'Cancelled', color: COLORS.red[500] },
  transferred: { label: 'Transferred', color: COLORS.gray[500] },
};

function normalizeDetail(payload: unknown): Delivery {
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const data = (payload as { data?: unknown }).data;
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      return data as Delivery;
    }
  }
  return payload as Delivery;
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

function humanizeStatus(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, ' ');
}

function statusMeta(status: string): { label: string; color: string } {
  return STATUS_META[status] ?? { label: humanizeStatus(status), color: COLORS.gray[400] };
}

function orderLabel(delivery: Delivery): string {
  return deliveryLabel(delivery);
}

function pickupAddress(delivery: Delivery): string {
  return delivery.pickup_location ?? delivery.pickup_address ?? 'Pickup point';
}

function dropoffAddress(delivery: Delivery): string {
  return delivery.destination ?? delivery.delivery_address ?? 'Destination';
}

function formatDateTime(iso?: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const day = date.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return `${day}, ${time}`;
}

export default function DeliveryDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const deliveryId = Number(Array.isArray(params.id) ? params.id[0] : params.id);
  const insets = useSafeAreaInsets();

  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [code, setCode] = useState('');
  const [completing, setCompleting] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [handoverDamage, setHandoverDamage] = useState<number | null>(0);
  const [handoverStatus, setHandoverStatus] = useState<(typeof CARGO_STATUSES)[number]['key']>('safe');
  const [handoverFee, setHandoverFee] = useState('');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [handoverSent, setHandoverSent] = useState(false);
  const [sendingHandover, setSendingHandover] = useState(false);
  const [loadingCost, setLoadingCost] = useState('');
  const [sendingCost, setSendingCost] = useState(false);

  const fetchDelivery = useCallback(async () => {
    if (!Number.isFinite(deliveryId)) {
      setLoadError('Invalid delivery reference.');
      setLoading(false);
      return;
    }
    try {
      const response = await api.get(`/transporter/deliveries/${deliveryId}`);
      setDelivery(normalizeDetail(response.data));
      setLoadError(null);
    } catch (error) {
      setLoadError(extractErrorMessage(error, 'Could not load this delivery.'));
    } finally {
      setLoading(false);
    }
  }, [deliveryId]);

  useEffect(() => {
    void fetchDelivery();
  }, [fetchDelivery]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchDelivery();
    setRefreshing(false);
  }, [fetchDelivery]);

  const applyStatusUpdate = useCallback(
    async (next: FlowStatus, successTitle: string) => {
      if (!delivery || updating) return;
      setUpdating(true);
      try {
        const response = await api.post(`/transporter/deliveries/${delivery.id}/status`, {
          status: next,
        });
        const updated = normalizeDetail(response.data);
        setDelivery((prev) =>
          prev ? ({ ...prev, ...updated, status: updated.status ?? next } as Delivery) : prev
        );
        showMessage(successTitle, `Order ${orderLabel(delivery)} is now ${humanizeStatus(next).toLowerCase()}.`);
      } catch (error) {
        showMessage('Update failed', extractErrorMessage(error, 'Please try again.'));
      } finally {
        setUpdating(false);
      }
    },
    [delivery, updating]
  );

  const handleAccept = useCallback(async () => {
    if (!delivery || accepting) return;
    setAccepting(true);
    try {
      await api.post(`/transporter/deliveries/${delivery.id}/accept`);
      await fetchDelivery();
      showMessage('Delivery accepted', 'Head to the pickup point to begin.');
    } catch (error) {
      showMessage('Could not accept', extractErrorMessage(error, 'Please try again.'));
    } finally {
      setAccepting(false);
    }
  }, [delivery, accepting, fetchDelivery]);

  const handleReject = useCallback(async () => {
    if (!delivery || rejecting) return;
    confirmAction(
      'Reject this delivery?',
      `You will no longer be offered order ${orderLabel(delivery)}.`,
      async () => {
            setRejecting(true);
            try {
              await api.post(`/transporter/deliveries/${delivery.id}/reject`);
              await fetchDelivery();
              showMessage('Delivery rejected', 'This delivery has been released back to the pool.');
            } catch (error) {
              showMessage('Could not reject', extractErrorMessage(error, 'Please try again.'));
            } finally {
              setRejecting(false);
            }
      },
      'Reject',
      true,
    );
  }, [delivery, rejecting, fetchDelivery]);

  const handleComplete = useCallback(async () => {
    if (!delivery || completing || !code.trim()) return;
    setCompleting(true);
    try {
      await api.post(`/deliveries/${delivery.id}/confirm-completion`, { completion_code: code.trim() });
      setCode('');
      setCodeOpen(false);
      await fetchDelivery();
      showMessage('Delivery completed', `Order ${orderLabel(delivery)} was confirmed by the receiver.`);
    } catch (error) {
      showMessage('Code not accepted', extractErrorMessage(error, 'Check the code with the receiver and try again.'));
    } finally {
      setCompleting(false);
    }
  }, [delivery, completing, code, fetchDelivery]);

  const handleHandover = useCallback(async () => {
    if (!delivery || sendingHandover) return;
    setSendingHandover(true);
    try {
      await api.post(`/deliveries/${delivery.id}/handover-report`, {
        cargo_condition_percent: handoverDamage ?? 0,
        cargo_status: handoverStatus,
        shifting_fee: handoverFee.trim() ? Number(handoverFee) : undefined,
        notes: handoverNotes.trim() || undefined,
      });
      setHandoverSent(true);
      showMessage('Handover recorded', 'Cargo condition and shifting cost were sent to M TAI for review.');
    } catch (error) {
      showMessage('Could not send handover report', extractErrorMessage(error, 'Please try again.'));
    } finally {
      setSendingHandover(false);
    }
  }, [delivery, sendingHandover, handoverDamage, handoverStatus, handoverFee, handoverNotes]);

  const handleLoadingCost = useCallback(async () => {
    if (!delivery || sendingCost || !loadingCost.trim()) return;
    setSendingCost(true);
    try {
      await api.post(`/deliveries/${delivery.id}/loading-cost`, { amount: Number(loadingCost) });
      setLoadingCost('');
      await fetchDelivery();
      showMessage('Loading cost sent', 'The customer will verify the amount.');
    } catch (error) {
      showMessage('Could not send loading cost', extractErrorMessage(error, 'Please try again.'));
    } finally {
      setSendingCost(false);
    }
  }, [delivery, sendingCost, loadingCost, fetchDelivery]);

  // Turn-by-turn inside the app: to the pickup first, then to the drop-off once the goods are on board.
  const openDirections = useCallback((latitude: number, longitude: number) => {
    if (!delivery) return;
    const toDropOff =
      delivery.status === 'in_transit' &&
      delivery.destination_latitude != null &&
      delivery.destination_longitude != null;
    navigateInApp(
      toDropOff ? Number(delivery.destination_latitude) : latitude,
      toDropOff ? Number(delivery.destination_longitude) : longitude,
      {
        stage: toDropOff ? 'destination' : 'pickup',
        label: toDropOff ? delivery.destination : pickupAddress(delivery),
        phone: toDropOff ? delivery.customer?.phone ?? delivery.order?.customer?.phone : null,
      }
    );
  }, [delivery]);

  const callCustomer = useCallback(() => {
    const phone = delivery?.customer?.phone ?? delivery?.order?.customer?.phone;
    if (!phone) return;
    Linking.openURL(`tel:${phone}`).catch(() =>
      showMessage('Call failed', 'Could not place the call on this device.')
    );
  }, [delivery]);

  if (loading && !delivery) {
    return <LoadingScreen />;
  }

  if (!delivery) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <Header title="Delivery Detail" onBack={() => router.back()} />
        <EmptyState
          title="Delivery unavailable"
          subtitle={loadError ?? 'This delivery could not be found.'}
          actionTitle="Try Again"
          onAction={() => {
            setLoading(true);
            void fetchDelivery();
          }}
        />
      </SafeAreaView>
    );
  }

  const meta = statusMeta(delivery.status);
  const customer = delivery.customer ?? delivery.order?.customer;
  const customerName = customer?.name ?? customer?.full_name ?? 'Customer';
  const customerPhone = customer?.phone ?? null;
  const flowIndex = (STATUS_FLOW as readonly string[]).indexOf(delivery.status);
  const isCompleted = delivery.status === 'delivered';
  const isCancelled = delivery.status === 'cancelled' || delivery.status === 'transferred';
  const isPendingLike = delivery.status === 'pending';
  const active = delivery.status === 'accepted' || delivery.status === 'in_transit';
  const toDropOff = delivery.status === 'in_transit';
  const fare = Number(delivery.offered_price ?? delivery.order?.total ?? 0);
  const load = loadSizeLabel(delivery.load_size);
  const pickupCoords =
    delivery.pickup_latitude != null && delivery.pickup_longitude != null
      ? { latitude: Number(delivery.pickup_latitude), longitude: Number(delivery.pickup_longitude) }
      : delivery.latitude != null && delivery.longitude != null
        ? { latitude: delivery.latitude, longitude: delivery.longitude }
        : null;
  const dropCoords =
    delivery.destination_latitude != null && delivery.destination_longitude != null
      ? { latitude: Number(delivery.destination_latitude), longitude: Number(delivery.destination_longitude) }
      : null;
  const stopCoords = toDropOff ? dropCoords ?? pickupCoords : pickupCoords;
  const stopAddress = toDropOff ? dropoffAddress(delivery) : pickupAddress(delivery);

  const footerAction = isPendingLike
    ? 'respond'
    : delivery.status === 'accepted'
      ? 'start'
      : delivery.status === 'in_transit'
        ? 'complete'
        : null;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <Header title="Delivery" subtitle={orderLabel(delivery)} onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: (footerAction ? 120 : SPACING.xl) + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={COLORS.primary} colors={[COLORS.primary]} />
        }
        testID="transporter-delivery-detail"
      >
        {/* Trip summary */}
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={[styles.statusPill, { backgroundColor: meta.color + '22' }]}>
              <View style={[styles.statusDot, { backgroundColor: meta.color }]} />
              <Text style={[styles.statusText, { color: meta.color }]} numberOfLines={1}>{meta.label}</Text>
            </View>
            <Text style={styles.heroCode} numberOfLines={1}>{orderLabel(delivery)}</Text>
          </View>
          <Text style={styles.heroLabel}>Your fare</Text>
          <Text style={styles.heroFare} numberOfLines={1} adjustsFontSizeToFit>TZS {fare.toLocaleString()}</Text>
          <View style={styles.chips}>
            {delivery.vehicle_type ? (
              <View style={styles.chip}>
                <MaterialIcons name={vehicleIcon(delivery.vehicle_type)} size={14} color={COLORS.white} />
                <Text style={styles.chipText}>{delivery.vehicle_type.charAt(0).toUpperCase() + delivery.vehicle_type.slice(1)}</Text>
              </View>
            ) : null}
            {delivery.distance_km != null ? (
              <View style={styles.chip}>
                <MaterialIcons name="route" size={14} color={COLORS.white} />
                <Text style={styles.chipText}>{Number(delivery.distance_km).toFixed(1)} km</Text>
              </View>
            ) : null}
            {load ? (
              <View style={styles.chip}>
                <MaterialIcons name={load.icon} size={14} color={COLORS.white} />
                <Text style={styles.chipText}>{load.label} load</Text>
              </View>
            ) : null}
          </View>
          {flowIndex >= 0 ? (
            <View style={styles.progress} testID="delivery-stepper">
              {STEP_LABELS.map((label, i) => {
                const done = i <= flowIndex;
                return (
                  <React.Fragment key={label}>
                    {i > 0 ? <View style={[styles.progressLine, done && styles.progressLineOn]} /> : null}
                    <View style={styles.progressStep}>
                      <View style={[styles.progressDot, done && styles.progressDotOn]}>
                        {done ? <MaterialIcons name="check" size={12} color={COLORS.secondary} /> : null}
                      </View>
                      <Text style={[styles.progressLabel, done && styles.progressLabelOn]} numberOfLines={1}>{label}</Text>
                    </View>
                  </React.Fragment>
                );
              })}
            </View>
          ) : null}
        </View>

        {isCancelled ? (
          <Banner text={delivery.status === 'transferred' ? 'Transferred to another transporter after an approved incident.' : 'This delivery was cancelled.'} />
        ) : null}

        {isCompleted ? (
          <View style={styles.doneCard} testID="delivery-done">
            <View style={styles.doneIcon}>
              <MaterialIcons name="verified" size={26} color={COLORS.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.doneTitle}>Delivered</Text>
              <Text style={styles.doneSub}>
                {delivery.completion_code_used_at ? `Receiver confirmed · ${formatDateTime(delivery.completion_code_used_at) ?? ''}` : 'Nothing more to do.'}
              </Text>
              {delivery.rating ? (
                <View style={styles.ratingRow}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <MaterialIcons key={n} name={n <= Number(delivery.rating) ? 'star' : 'star-border'} size={16} color={COLORS.warning} />
                  ))}
                  {delivery.rating_comment ? <Text style={styles.ratingComment} numberOfLines={1}>“{delivery.rating_comment}”</Text> : null}
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* Where to go now */}
        {active ? (
          <View style={styles.card}>
            <Text style={styles.cardEyebrow}>{toDropOff ? 'NEXT · DROP-OFF' : 'NEXT · PICKUP'}</Text>
            <Text style={styles.stopTitle} numberOfLines={2}>{stopAddress}</Text>
            {stopCoords ? (
              <View style={styles.mapWrap}>
                <DeliveryMap
                  coordinate={pickupCoords ?? stopCoords}
                  address={pickupAddress(delivery)}
                  destination={dropCoords}
                  destinationAddress={delivery.destination}
                  headingTo={toDropOff ? 'destination' : 'pickup'}
                  height={180}
                  onNavigate={() => openDirections(stopCoords.latitude, stopCoords.longitude)}
                />
              </View>
            ) : (
              <Text style={styles.muted}>No map point for this stop — call the {toDropOff ? 'receiver' : 'shop'} for directions.</Text>
            )}
            <View style={styles.stopActions}>
              {stopCoords ? (
                <Button
                  title="Navigate"
                  size="md"
                  onPress={() => openDirections(stopCoords.latitude, stopCoords.longitude)}
                  icon={<MaterialIcons name="navigation" size={18} color={COLORS.white} />}
                  style={{ flex: 1 }}
                  testID="detail-navigate"
                />
              ) : null}
              {customerPhone ? (
                <Button
                  title="Call"
                  size="md"
                  variant="outline"
                  onPress={callCustomer}
                  icon={<MaterialIcons name="call" size={18} color={COLORS.primaryDark} />}
                  style={{ flex: stopCoords ? 0.6 : 1 }}
                />
              ) : null}
            </View>
          </View>
        ) : null}

        {/* Route */}
        <View style={styles.card}>
          <Text style={styles.cardEyebrow}>ROUTE</Text>
          <View style={styles.routeRow}>
            <View style={styles.routeRail}>
              <View style={[styles.routeDot, { backgroundColor: COLORS.primary }]} />
              <View style={styles.routeLine} />
              <View style={[styles.routeDot, { backgroundColor: COLORS.secondary }]} />
            </View>
            <View style={{ flex: 1, gap: SPACING.md }}>
              <View>
                <Text style={styles.routeLabel}>Pickup</Text>
                <Text style={styles.routeValue}>{pickupAddress(delivery)}</Text>
              </View>
              <View>
                <Text style={styles.routeLabel}>Drop-off</Text>
                <Text style={styles.routeValue}>{dropoffAddress(delivery)}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Cargo */}
        <View style={styles.card}>
          <Text style={styles.cardEyebrow}>CARGO</Text>
          <View style={styles.cargoRow}>
            <View style={styles.cargoThumb}>
              <CargoPoster delivery={delivery} style={StyleSheet.absoluteFill} iconSize={28} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.cargoTitle} numberOfLines={2}>{delivery.item_description || 'Goods'}</Text>
              <Text style={styles.muted}>
                {[delivery.quantity ? `${delivery.quantity} item${Number(delivery.quantity) === 1 ? '' : 's'}` : null, load ? `${load.label} · ${load.hint}` : null]
                  .filter(Boolean)
                  .join(' · ') || '—'}
              </Text>
            </View>
          </View>
        </View>

        {/* Customer */}
        {customer ? (
          <View style={styles.card}>
            <Text style={styles.cardEyebrow}>RECEIVER</Text>
            <View style={styles.personRow}>
              <Avatar uri={customer.avatar} name={customerName} size={44} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.personName} numberOfLines={1}>{customerName}</Text>
                {customerPhone ? <Text style={styles.muted}>{customerPhone}</Text> : null}
              </View>
              {customerPhone ? (
                <TouchableOpacity style={styles.roundBtn} onPress={callCustomer} accessibilityLabel="Call receiver">
                  <MaterialIcons name="call" size={20} color={COLORS.primaryDark} />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        ) : null}

        {(delivery.leg_number ?? 1) > 1 && active && !handoverSent ? (
          <DetailCard style={styles.section} title={`Handover report (leg ${delivery.leg_number})`}>
            <Text style={styles.codeHint}>This job continues an approved cargo shift. Record what you received.</Text>
            <Text style={styles.infoLabel}>Cargo status on receipt</Text>
            <ChipGroup options={CARGO_STATUSES} value={handoverStatus} onChange={setHandoverStatus} />
            <Text style={[styles.infoLabel, { marginTop: SPACING.sm }]}>Cargo damage observed</Text>
            <ChipGroup options={CARGO_DAMAGE.map((v) => ({ key: v, label: `${v}%` }))} value={handoverDamage} onChange={setHandoverDamage} />
            <View style={[styles.inputLike, { marginTop: SPACING.sm }]}>
              <TextInput value={handoverFee} onChangeText={(v) => setHandoverFee(v.replace(/[^0-9]/g, ''))} placeholder="Shifting / handling cost (TZS)" placeholderTextColor={COLORS.textMuted} keyboardType="number-pad" style={styles.textInput} />
            </View>
            <View style={[styles.inputLike, { marginTop: SPACING.sm }]}>
              <TextInput value={handoverNotes} onChangeText={setHandoverNotes} placeholder="Damage or missing items observed" placeholderTextColor={COLORS.textMuted} style={styles.textInput} multiline />
            </View>
            <Button title="Send handover report" onPress={handleHandover} loading={sendingHandover} style={{ marginTop: SPACING.sm }} />
            <Text style={styles.codeHint}>Costs are reviewed by M TAI before they count. Nothing is charged automatically.</Text>
          </DetailCard>
        ) : null}

        {active ? (
          <View style={styles.card}>
            <Text style={styles.cardEyebrow}>LOADING COST</Text>
            {delivery.loading_cost != null ? (
              <View style={styles.costRow}>
                <PriceTag price={Number(delivery.loading_cost)} />
                <Badge
                  label={delivery.loading_cost_verified_at ? 'Verified by customer' : delivery.loading_cost_disputed ? 'Disputed' : 'Awaiting customer'}
                  color={delivery.loading_cost_verified_at ? COLORS.success : delivery.loading_cost_disputed ? COLORS.red[500] : COLORS.warning}
                  size="sm"
                />
              </View>
            ) : (
              <Text style={styles.muted}>If loading cost applies, record it for the customer to verify.</Text>
            )}
            {!delivery.loading_cost_verified_at ? (
              <View style={styles.costInputRow}>
                <View style={[styles.inputLike, { flex: 1 }]}>
                  <TextInput value={loadingCost} onChangeText={(v) => setLoadingCost(v.replace(/[^0-9]/g, ''))} placeholder="Amount (TZS)" placeholderTextColor={COLORS.textMuted} keyboardType="number-pad" style={styles.textInput} />
                </View>
                <Button title="Send" size="sm" onPress={handleLoadingCost} loading={sendingCost} disabled={!loadingCost} />
              </View>
            ) : null}
          </View>
        ) : null}

        {!isCancelled && !isPendingLike ? (
          <TouchableOpacity
            style={[styles.card, styles.linkRow]}
            activeOpacity={0.8}
            onPress={() => router.push({ pathname: '/(transporter)/report-incident', params: { deliveryId: String(delivery.id) } })}
          >
            <View style={styles.linkIcon}>
              <MaterialIcons name="report-problem" size={20} color={COLORS.warning} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.personName}>Report an incident</Text>
              <Text style={styles.muted}>Accident, breakdown, theft or other</Text>
            </View>
            <MaterialIcons name="chevron-right" size={22} color={COLORS.gray[400]} />
          </TouchableOpacity>
        ) : null}
      </ScrollView>

      {/* One clear next step; nothing else sits over the content. */}
      {footerAction ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + SPACING.md }]}>
          {footerAction === 'respond' ? (
            <View style={styles.footerActions}>
              <Button title="Reject" variant="outline" size="lg" style={{ flex: 1 }} loading={rejecting} onPress={handleReject} />
              <Button title="Accept" size="lg" style={{ flex: 1.4 }} onPress={handleAccept} loading={accepting} />
            </View>
          ) : footerAction === 'start' ? (
            <Button
              title="Goods picked up · Start trip"
              size="lg"
              onPress={() =>
                confirmAction('Start the trip?', 'Confirm you have collected the goods from the pickup point.', () => {
                  void applyStatusUpdate('in_transit', 'Trip started');
                }, 'Start trip')
              }
              loading={updating}
              icon={<MaterialIcons name="local-shipping" size={18} color={COLORS.white} />}
              testID="start-trip"
            />
          ) : (
            <Button
              title="Complete delivery"
              size="lg"
              onPress={() => setCodeOpen(true)}
              icon={<MaterialIcons name="verified" size={18} color={COLORS.white} />}
              testID="open-completion"
            />
          )}
        </View>
      ) : null}

      <BottomSheet
        visible={codeOpen}
        onClose={() => setCodeOpen(false)}
        title="Complete delivery"
        subtitle="Ask the receiver for their 6-digit code"
        leading={<SheetIcon icon="verified" />}
        testID="completion-sheet"
        footer={
          <View style={{ flex: 1 }}>
            <Button
              testID="completion-submit"
              title="Confirm delivery"
              size="lg"
              onPress={handleComplete}
              loading={completing}
              disabled={code.length !== 6}
            />
          </View>
        }
      >
        <View style={styles.sheetBody}>
          <View style={styles.inspectNotice}>
            <MaterialIcons name="fact-check" size={18} color={COLORS.primaryDark} />
            <Text style={styles.inspectText}>Let the receiver check the goods first. Then they read you the code from their M-TAI app.</Text>
          </View>
          {delivery.has_active_completion_code === false ? (
            <Text style={styles.codeHint}>The receiver has no code yet — ask them to open this delivery in their app and tap “Get code”.</Text>
          ) : null}
          <TextInput
            testID="completion-code-input"
            value={code}
            onChangeText={(v) => setCode(v.replace(/[^0-9]/g, '').slice(0, 6))}
            placeholder="••••••"
            placeholderTextColor={COLORS.gray[300]}
            keyboardType="number-pad"
            maxLength={6}
            autoFocus
            style={styles.codeInput}
          />
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  scrollContent: { padding: SPACING.md, gap: SPACING.md },
  section: {},
  hero: { backgroundColor: COLORS.secondary, borderRadius: RADIUS.xl, padding: SPACING.md + 4, ...SHADOWS.md },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 4, flexShrink: 1 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.xs },
  heroCode: { fontFamily: FONTS.medium, fontSize: FONTS.size.xs, color: 'rgba(255,255,255,0.6)', flexShrink: 1 },
  heroLabel: { fontFamily: FONTS.medium, fontSize: FONTS.size.xs, color: 'rgba(255,255,255,0.6)', marginTop: SPACING.md },
  heroFare: { fontFamily: FONTS.bold, fontSize: 30, color: COLORS.white },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: SPACING.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontFamily: FONTS.medium, fontSize: FONTS.size.xs, color: COLORS.white },
  progress: { flexDirection: 'row', alignItems: 'flex-start', marginTop: SPACING.md + 4 },
  progressStep: { alignItems: 'center', width: 72 },
  progressDot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' },
  progressDotOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  progressLine: { flex: 1, height: 2, backgroundColor: 'rgba(255,255,255,0.2)', marginTop: 9, marginHorizontal: -26 },
  progressLineOn: { backgroundColor: COLORS.primary },
  progressLabel: { fontFamily: FONTS.medium, fontSize: 11, color: 'rgba(255,255,255,0.5)', marginTop: 6 },
  progressLabelOn: { color: COLORS.white },
  doneCard: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, backgroundColor: COLORS.green[50], borderRadius: RADIUS.lg, padding: SPACING.md },
  doneIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.success, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.green[700] },
  doneSub: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight, marginTop: 2 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 4 },
  ratingComment: { flex: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.textLight, marginLeft: 6 },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.gray[100], ...SHADOWS.sm },
  cardEyebrow: { fontFamily: FONTS.semibold, fontSize: 11, letterSpacing: 1, color: COLORS.textMuted, marginBottom: SPACING.sm },
  stopTitle: { fontFamily: FONTS.semibold, fontSize: FONTS.size.lg, color: COLORS.text },
  mapWrap: { marginTop: SPACING.sm, borderRadius: RADIUS.md, overflow: 'hidden' },
  stopActions: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md },
  muted: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight, marginTop: 2 },
  routeRow: { flexDirection: 'row', gap: SPACING.md },
  routeRail: { alignItems: 'center', paddingTop: 4 },
  routeDot: { width: 12, height: 12, borderRadius: 6 },
  routeLine: { width: 2, flex: 1, minHeight: 28, backgroundColor: COLORS.gray[200], marginVertical: 4 },
  routeLabel: { fontFamily: FONTS.medium, fontSize: FONTS.size.xs, color: COLORS.textMuted },
  routeValue: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text, marginTop: 1 },
  cargoRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  cargoThumb: { width: 56, height: 56, borderRadius: RADIUS.md, overflow: 'hidden', backgroundColor: COLORS.gray[100] },
  cargoTitle: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  personName: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  roundBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.primarySurface, alignItems: 'center', justifyContent: 'center' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  linkIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFF7E6', alignItems: 'center', justifyContent: 'center' },
  costRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  costInputRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginTop: SPACING.sm },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    ...SHADOWS.md,
  },
  footerActions: { flexDirection: 'row', gap: SPACING.sm },
  sheetBody: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.md, gap: SPACING.sm },
  inspectNotice: { flexDirection: 'row', gap: SPACING.sm, backgroundColor: COLORS.teal[50], borderRadius: RADIUS.md, padding: SPACING.sm + 2 },
  inspectText: { flex: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.text, lineHeight: 18 },
  codeInput: {
    ...FIELD,
    height: 64,
    fontFamily: FONTS.bold,
    fontSize: 28,
    letterSpacing: 10,
    textAlign: 'center',
    color: COLORS.text,
    ...(FIELD.outlineStyle ? { outlineStyle: 'none' } : null),
  } as any,
  codeHint: { fontSize: FONTS.size.xs, color: COLORS.textMuted, marginTop: 4, fontFamily: FONTS.regular },
  infoLabel: { fontSize: FONTS.size.sm, color: COLORS.textLight, fontFamily: FONTS.medium },
  // The wrapper carries the login-style pill; the field inside is bare.
  inputLike: { ...FIELD, paddingVertical: 2, justifyContent: 'center' },
  textInput: { fontFamily: FONTS.regular, fontSize: FONTS.size.md, color: COLORS.text, minHeight: 44, paddingVertical: 8, ...(FIELD.outlineStyle ? { outlineStyle: 'none' } : null) } as any,
});
