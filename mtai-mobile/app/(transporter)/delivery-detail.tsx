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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../../src/api/client';
import { Delivery } from '../../src/api/types';
import Avatar from '../../src/components/Avatar';
import Badge from '../../src/components/Badge';
import Button from '../../src/components/Button';
import Card from '../../src/components/Card';
import DeliveryMap from '../../src/components/DeliveryMap';
import EmptyState from '../../src/components/EmptyState';
import Header from '../../src/components/Header';
import LoadingScreen from '../../src/components/LoadingScreen';
import PriceTag from '../../src/components/PriceTag';
import ChipGroup from '../../src/components/ChipGroup';
import CargoPoster from '../../src/components/transport/CargoPoster';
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

function InfoRow({ label, value }: { label: string; value?: string | number | null }) {
  if (value == null || value === '') return null;
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{String(value)}</Text>
    </View>
  );
}

function AddressBlock({
  tag,
  tagColor,
  address,
}: {
  tag: string;
  tagColor: string;
  address: string;
}) {
  return (
    <View style={styles.addressBlock}>
      <View style={[styles.addressTag, { backgroundColor: tagColor }]}>
        <Text style={styles.addressTagText}>{tag}</Text>
      </View>
      <Text style={styles.addressText}>{address}</Text>
    </View>
  );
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

  const openDirections = useCallback((latitude: number, longitude: number) => {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}&travelmode=driving`;
    Linking.openURL(url).catch(() =>
      showMessage('Navigation unavailable', 'Could not open maps on this device.')
    );
  }, []);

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
  const eta = formatDateTime(delivery.accepted_at ?? delivery.estimated_delivery);
  const customer = delivery.customer ?? delivery.order?.customer;
  const order = delivery.order;
  const flowIndex = (STATUS_FLOW as readonly string[]).indexOf(delivery.status);
  const isCompleted = delivery.status === 'delivered';
  const isCancelled = delivery.status === 'cancelled' || delivery.status === 'transferred';
  const isPendingLike = delivery.status === 'pending';
  const nextAction =
    flowIndex >= 0 && flowIndex < STATUS_FLOW.length - 1
      ? NEXT_ACTION[delivery.status as Exclude<FlowStatus, 'delivered'>]
      : null;
  const destinationCoords =
    delivery.pickup_latitude != null && delivery.pickup_longitude != null
      ? { latitude: delivery.pickup_latitude, longitude: delivery.pickup_longitude }
      : delivery.latitude != null && delivery.longitude != null
        ? { latitude: delivery.latitude, longitude: delivery.longitude }
        : null;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <Header title="Delivery Detail" subtitle={meta.label} onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        <View style={styles.poster}>
          <CargoPoster delivery={delivery} style={StyleSheet.absoluteFill} iconSize={72} />
          <View style={styles.posterTop}>
            <View style={[styles.posterStatus, { backgroundColor: meta.color }]}>
              <Text style={styles.posterStatusText}>{meta.label.toUpperCase()}</Text>
            </View>
            <Text style={styles.posterFare}>TZS {Number(delivery.offered_price ?? order?.total ?? 0).toLocaleString()}</Text>
          </View>
          <View style={styles.posterBottom}>
            <Text style={styles.posterTitle}>{orderLabel(delivery)}</Text>
            {delivery.item_description ? <Text style={styles.posterSub} numberOfLines={2}>{delivery.item_description}</Text> : null}
            {eta ? <Text style={styles.posterSub}>Accepted · {eta}</Text> : null}
          </View>
        </View>

        {flowIndex >= 0 ? (
          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>Delivery Progress</Text>
            <View style={styles.stepsRow}>
              {STATUS_FLOW.map((step, index) => (
                <React.Fragment key={step}>
                  {index > 0 ? (
                    <View style={[styles.stepLine, index <= flowIndex && styles.stepLineDone]} />
                  ) : null}
                  <View style={styles.stepItem}>
                    <View
                      style={[
                        styles.stepDot,
                        index < flowIndex && styles.stepDotDone,
                        index === flowIndex && styles.stepDotCurrent,
                      ]}
                    >
                      {index === flowIndex ? <View style={styles.stepDotInner} /> : null}
                    </View>
                    <Text style={[styles.stepLabel, index <= flowIndex && styles.stepLabelActive]}>
                      {STEP_LABELS[index]}
                    </Text>
                  </View>
                </React.Fragment>
              ))}
            </View>
          </Card>
        ) : null}

        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Pickup Location</Text>
          {destinationCoords ? (
            <>
              <DeliveryMap
                coordinate={destinationCoords}
                address={pickupAddress(delivery)}
                destination={
                  delivery.destination_latitude != null && delivery.destination_longitude != null
                    ? { latitude: delivery.destination_latitude, longitude: delivery.destination_longitude }
                    : null
                }
                destinationAddress={delivery.destination}
                headingTo={delivery.status === 'in_transit' ? 'destination' : 'pickup'}
                height={260}
                onNavigate={() =>
                  openDirections(destinationCoords.latitude, destinationCoords.longitude)
                }
              />
              <View style={styles.mapAddressBlock}>
                <Text style={styles.mapAddressText} numberOfLines={2}>
                  {pickupAddress(delivery)}
                </Text>
                <Text style={styles.mapAddressCoords}>
                  {destinationCoords.latitude.toFixed(5)}, {destinationCoords.longitude.toFixed(5)}
                </Text>
              </View>
            </>
          ) : (
            <View style={styles.mapPreview}>
              <View style={styles.mapPin}>
                <View style={styles.mapPinInner} />
              </View>
              <Text style={styles.mapPreviewAddress} numberOfLines={2}>
                {pickupAddress(delivery)}
              </Text>
              <Text style={styles.mapPreviewHint}>
                No coordinates were captured for this pickup point.
              </Text>
            </View>
          )}
        </Card>

        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Addresses</Text>
          <AddressBlock tag="PICKUP" tagColor={COLORS.green[500]} address={pickupAddress(delivery)} />
          <AddressBlock tag="DROP-OFF" tagColor={COLORS.red[500]} address={dropoffAddress(delivery)} />
        </Card>

        {order ? (
          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>Order Details</Text>
            <InfoRow label="Order number" value={order.order_number} />
            <InfoRow label="Store" value={order.business?.name} />
            <InfoRow label="Items" value={order.items_count} />
            <InfoRow label="Placed" value={formatDateTime(order.created_at)} />
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Order Total</Text>
              <PriceTag price={order.total} size="lg" />
            </View>
          </Card>
        ) : null}

        {customer ? (
          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>Customer</Text>
            <View style={styles.customerRow}>
              <Avatar
                uri={customer.avatar}
                name={customer.name ?? customer.full_name ?? 'Customer'}
                size={48}
              />
              <View style={styles.customerInfo}>
                <Text style={styles.customerName} numberOfLines={1}>
                  {customer.name ?? customer.full_name ?? 'Customer'}
                </Text>
                {customer.phone ? (
                  <Text style={styles.customerPhone}>{customer.phone}</Text>
                ) : null}
              </View>
              {customer.phone ? (
                <Button title="Call" variant="outline" size="sm" onPress={callCustomer} />
              ) : null}
            </View>
          </Card>
        ) : null}

        {delivery.status === 'in_transit' ? (
          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>Complete delivery</Text>
            <View style={styles.inspectNotice}>
              <MaterialIcons name="fact-check" size={18} color={COLORS.primaryDark} />
              <Text style={styles.inspectText}>
                Let the receiver inspect the goods first. They then give you their Delivery Completion Code.
              </Text>
            </View>
            {delivery.has_active_completion_code === false ? (
              <Text style={styles.codeHint}>The receiver has not generated a code yet. Ask them to open the delivery in their M-TAI app.</Text>
            ) : null}
            <View style={styles.inputLike}>
              <TextInput
                testID="completion-code-input"
                value={code}
                onChangeText={(v) => setCode(v.replace(/[^0-9]/g, '').slice(0, 6))}
                placeholder="6-digit code from the receiver"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="number-pad"
                style={[styles.textInput, styles.codeInput]}
              />
            </View>
            <Button
              testID="completion-submit"
              title="Confirm delivery"
              onPress={handleComplete}
              loading={completing}
              disabled={code.length !== 6}
              style={{ marginTop: SPACING.sm }}
            />
          </Card>
        ) : null}

        {delivery.completion_code_used_at ? (
          <Card style={styles.section}>
            <View style={styles.doneRow}>
              <MaterialIcons name="verified" size={22} color={COLORS.success} />
              <Text style={styles.completedNoteText}>Receiver confirmed with their completion code · {formatDateTime(delivery.completion_code_used_at)}</Text>
            </View>
          </Card>
        ) : null}

        {(delivery.leg_number ?? 1) > 1 && (delivery.status === 'accepted' || delivery.status === 'in_transit') && !handoverSent ? (
          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>Handover report (leg {delivery.leg_number})</Text>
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
          </Card>
        ) : null}

        {(delivery.status === 'accepted' || delivery.status === 'in_transit') ? (
          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>Initial loading cost</Text>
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
              <Text style={styles.codeHint}>If loading cost applies, record it for the customer to verify.</Text>
            )}
            {!delivery.loading_cost_verified_at ? (
              <View style={styles.costInputRow}>
                <View style={[styles.inputLike, { flex: 1 }]}>
                  <TextInput value={loadingCost} onChangeText={(v) => setLoadingCost(v.replace(/[^0-9]/g, ''))} placeholder="Amount (TZS)" placeholderTextColor={COLORS.textMuted} keyboardType="number-pad" style={styles.textInput} />
                </View>
                <Button title="Send" size="sm" onPress={handleLoadingCost} loading={sendingCost} disabled={!loadingCost} />
              </View>
            ) : null}
          </Card>
        ) : null}

        {!isCancelled && delivery.status !== 'pending' ? (
          <Card style={styles.section} onPress={() => router.push({ pathname: '/(transporter)/report-incident', params: { deliveryId: String(delivery.id) } })}>
            <View style={styles.incidentRow}>
              <View style={styles.incidentIcon}>
                <MaterialIcons name="assignment" size={20} color={COLORS.primaryDark} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.customerName}>Report an incident</Text>
                <Text style={styles.codeHint}>Accident, breakdown, theft or other. M TAI reviews before any action.</Text>
              </View>
              <MaterialIcons name="chevron-right" size={22} color={COLORS.gray[400]} />
            </View>
          </Card>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + SPACING.md }]}>
        {isCancelled ? (
          <Text style={styles.footerNoteCancelled}>This delivery was cancelled.</Text>
        ) : delivery.status === 'transferred' ? (
          <Text style={styles.footerNoteCancelled}>Transferred to another transporter after an approved incident. Not completed by this leg.</Text>
        ) : delivery.status === 'in_transit' ? (
          <Text style={styles.footerHint}>Enter the receiver's completion code above to finish.</Text>
        ) : isCompleted ? (
          <View style={styles.completedNote}>
            <Text style={styles.completedNoteText}>Delivery complete — nothing more to do.</Text>
          </View>
        ) : isPendingLike ? (
          <View style={styles.footerActions}>
            <Button
              title="Reject"
              variant="outline"
              size="lg"
              style={styles.footerActionHalf}
              loading={rejecting}
              onPress={handleReject}
            />
            <Button
              title="Accept Delivery"
              size="lg"
              style={styles.footerActionHalf}
              onPress={handleAccept}
              loading={accepting}
            />
          </View>
        ) : nextAction ? (
          <Button
            title={nextAction.label}
            size="lg"
            onPress={() => {
              if (!nextAction) return;
              void applyStatusUpdate(nextAction.next, 'Status updated');
            }}
            loading={updating}
          />
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  poster: { height: 210, borderRadius: RADIUS.lg, overflow: 'hidden', justifyContent: 'space-between', marginBottom: SPACING.md, ...SHADOWS.md },
  posterTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: SPACING.sm + 4 },
  posterStatus: { borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 4 },
  posterStatusText: { fontFamily: FONTS.bold, fontSize: 10, letterSpacing: 0.8, color: COLORS.white },
  posterFare: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.white, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  posterBottom: { padding: SPACING.md },
  posterTitle: { fontFamily: FONTS.bold, fontSize: 22, color: COLORS.white },
  posterSub: { fontFamily: FONTS.regular, fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  inspectNotice: { flexDirection: 'row', gap: SPACING.sm, backgroundColor: COLORS.teal[50], borderRadius: RADIUS.md, padding: SPACING.sm + 2, marginBottom: SPACING.sm },
  inspectText: { flex: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.text, lineHeight: 18 },
  codeInput: { fontFamily: FONTS.bold, fontSize: FONTS.size.xl, letterSpacing: 6, textAlign: 'center' },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  costRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  costInputRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginTop: SPACING.sm },
  incidentRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  incidentIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  footerHint: { textAlign: 'center', fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.primaryDark },
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xxl * 2,
  },
  section: {
    marginBottom: SPACING.md,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  orderNumber: {
    fontSize: FONTS.size.xl,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  etaText: {
    fontSize: FONTS.size.sm,
    color: COLORS.textLight,
    marginTop: SPACING.xs + 2,
  },
  sectionTitle: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.bold,
    color: COLORS.textLight,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: SPACING.md,
  },
  stepsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  stepItem: {
    alignItems: 'center',
    width: 64,
  },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.gray[300],
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepDotDone: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  stepDotCurrent: {
    borderColor: COLORS.primary,
  },
  stepDotInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },
  stepLine: {
    flex: 1,
    height: 2,
    backgroundColor: COLORS.gray[200],
    marginTop: 9,
    marginHorizontal: -18,
  },
  stepLineDone: {
    backgroundColor: COLORS.primary,
  },
  stepLabel: {
    fontSize: FONTS.size.xs,
    color: COLORS.textLight,
    marginTop: SPACING.sm,
    textAlign: 'center',
  },
   stepLabelActive: {
     color: COLORS.primaryDark,
     fontFamily: FONTS.bold,
   },
   mapAddressBlock: {
    marginTop: SPACING.sm,
    gap: 2,
  },
  mapAddressText: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
  },
  mapAddressCoords: {
    fontSize: FONTS.size.sm,
    color: COLORS.textLight,
    fontVariant: ['tabular-nums'],
  },
  mapPreview: {
    alignItems: 'center',
    backgroundColor: COLORS.gray[50],
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.gray[300],
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.md,
  },
  mapPin: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  mapPinInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.white,
  },
  mapPreviewAddress: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
    textAlign: 'center',
  },
  mapPreviewCoords: {
    fontSize: FONTS.size.sm,
    color: COLORS.textLight,
    marginTop: SPACING.xs,
  },
  mapPreviewHint: {
    fontSize: FONTS.size.xs,
    color: COLORS.gray[400],
    marginTop: SPACING.sm,
  },
  addressBlock: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  addressTag: {
    borderRadius: RADIUS.sm,
    paddingVertical: 3,
    paddingHorizontal: SPACING.sm,
    marginTop: 1,
  },
  addressTagText: {
    color: COLORS.white,
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.bold,
    letterSpacing: 0.5,
  },
  addressText: {
    flex: 1,
    fontSize: FONTS.size.md,
    color: COLORS.gray[700],
    lineHeight: 21,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.gray[200],
  },
  infoLabel: {
    fontSize: FONTS.size.md,
    color: COLORS.textLight,
  },
  infoValue: {
    flex: 1,
    fontSize: FONTS.size.md,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
    textAlign: 'right',
    marginLeft: SPACING.lg,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: SPACING.md,
  },
  totalLabel: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  customerInfo: {
    flex: 1,
  },
  customerName: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  customerPhone: {
    fontSize: FONTS.size.sm,
    color: COLORS.textLight,
    marginTop: 2,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.white,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.gray[200],
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
  },
  footerActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  footerActionHalf: {
    flex: 1,
  },
  completedNote: {
    backgroundColor: COLORS.green[100],
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  completedNoteText: {
    color: COLORS.green[700],
    fontFamily: FONTS.semibold,
    fontSize: FONTS.size.md,
  },
  footerNoteCancelled: {
    color: COLORS.red[700],
    fontFamily: FONTS.semibold,
    textAlign: 'center',
    paddingVertical: SPACING.sm,
  },
  codeBox: { backgroundColor: COLORS.green[50], borderRadius: RADIUS.md, padding: SPACING.md, marginTop: SPACING.xs },
  codeLabel: { fontSize: FONTS.size.xs, color: COLORS.textLight, fontFamily: FONTS.medium },
  codeValue: { fontSize: FONTS.size.xxl, fontFamily: FONTS.bold, color: COLORS.primaryDark, letterSpacing: 4, marginTop: 4 },
  codeHint: { fontSize: FONTS.size.xs, color: COLORS.textMuted, marginTop: 4 },
  incidentTypeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: COLORS.gray[100] },
  typeChipActive: { backgroundColor: COLORS.primary },
  typeChipText: { fontSize: FONTS.size.xs, color: COLORS.textLight, fontFamily: FONTS.medium, textTransform: 'capitalize' },
  typeChipTextActive: { color: '#fff' },
  // The wrapper carries the login-style pill; the field inside is bare.
  inputLike: { ...FIELD, paddingVertical: 2, justifyContent: 'center' },
  textInput: { fontFamily: FONTS.regular, fontSize: FONTS.size.md, color: COLORS.text, minHeight: 44, paddingVertical: 8, ...(FIELD.outlineStyle ? { outlineStyle: 'none' } : null) } as any,
});
