import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import api from '../api/client';
import type { Delivery } from '../api/types';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { confirmAction, showMessage } from '../utils/dialog';
import { extractErrorMessage, formatDateTime, formatMoney } from '../utils/transport';
import Badge from './Badge';
import Button from './Button';
import LiveTrackingCard from './LiveTrackingCard';
import RequestStatusCard from './delivery/RequestStatusCard';
import { FIELD } from '../constants/inputStyle';

interface TransporterOption {
  id: number;
  full_name: string;
  vehicle_type?: string | null;
  plate_number?: string | null;
  rating?: number | null;
  is_online: boolean;
  distance_km?: number | null;
  suggested?: boolean;
}

/**
 * Receiver-side delivery actions (customer / shop):
 *  - D-09: choose the transporter; M-TAI only suggests.
 *  - Transport spec §7: inspect first, then give the Delivery Completion Code.
 *  - §6: verify or dispute the initial loading cost.
 *  - §3: report an incident.
 */
export default function ReceiverDeliveryPanel({ delivery, onChanged }: { delivery: Delivery; onChanged: () => Promise<void> | void }) {
  const [options, setOptions] = useState<TransporterOption[] | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [selectingId, setSelectingId] = useState<number | null>(null);
  const [issuing, setIssuing] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [costBusy, setCostBusy] = useState(false);
  // Requests made Uber-style (vehicle + fare) look for the driver themselves; choosing one by hand stays optional.
  const uberStyle = Boolean((delivery as Delivery & { vehicle_type?: string | null }).vehicle_type);
  const [chooseOwn, setChooseOwn] = useState(false);

  const status = delivery.status;
  const code = delivery.completion_code ?? null;

  const loadOptions = useCallback(async () => {
    setLoadingOptions(true);
    try {
      const res = await api.get(`/deliveries/${delivery.id}/transporters`);
      setOptions(res.data?.data ?? []);
    } catch (e) {
      setOptions([]);
      showMessage('Could not load transporters', extractErrorMessage(e, 'Please try again.'));
    } finally {
      setLoadingOptions(false);
    }
  }, [delivery.id]);

  useEffect(() => {
    if (status === 'pending' && (!uberStyle || chooseOwn)) void loadOptions();
  }, [status, loadOptions, uberStyle, chooseOwn]);

  const select = (t: TransporterOption) => {
    confirmAction('Choose this transporter?', 'They will be asked to accept your load.', async () => {
      setSelectingId(t.id);
      try {
        await api.post(`/deliveries/${delivery.id}/select-transporter`, { transporter_id: t.id });
        await onChanged();
        showMessage('Transporter chosen', 'Waiting for the transporter to accept.');
      } catch (e) {
        showMessage('Could not choose transporter', extractErrorMessage(e, 'Please try again.'));
      } finally {
        setSelectingId(null);
      }
    }, 'Choose', false, {
      icon: 'local-shipping',
      details: [
        { icon: 'person', label: 'Transporter', value: t.full_name },
        ...(t.vehicle_type || t.plate_number ? [{ icon: 'directions-car' as const, label: 'Vehicle', value: [t.vehicle_type, t.plate_number].filter(Boolean).join(' · ') }] : []),
        ...(t.distance_km != null ? [{ icon: 'near-me' as const, label: 'Distance', value: `${t.distance_km} km away` }] : []),
      ],
    });
  };

  const issueCode = () => {
    confirmAction(
      'Have you inspected the goods?',
      'Only share the Delivery Completion Code after you have checked the goods. Giving the code confirms you received them.',
      async () => {
        setIssuing(true);
        try {
          await api.post(`/deliveries/${delivery.id}/completion-code`);
          setRevealed(true);
          await onChanged();
        } catch (e) {
          showMessage('Could not create code', extractErrorMessage(e, 'Please try again.'));
        } finally {
          setIssuing(false);
        }
      },
      'Yes, show code',
    );
  };

  const decideCost = async (verify: boolean) => {
    setCostBusy(true);
    try {
      await api.post(`/deliveries/${delivery.id}/loading-cost/${verify ? 'verify' : 'dispute'}`, verify ? {} : { reason: disputeReason.trim() });
      setDisputeReason('');
      await onChanged();
      showMessage(verify ? 'Loading cost verified' : 'Dispute recorded', verify ? 'Thank you.' : 'M TAI will review the amount.');
    } catch (e) {
      showMessage('Could not save', extractErrorMessage(e, 'Please try again.'));
    } finally {
      setCostBusy(false);
    }
  };

  const cards: React.ReactNode[] = [];

  if (uberStyle) {
    cards.push(<RequestStatusCard key="request" deliveryId={delivery.id} onChanged={onChanged} />);
    if (status === 'pending' && !chooseOwn) {
      cards.push(
        <TouchableOpacity key="own" onPress={() => setChooseOwn(true)} style={styles.ownLink} testID="choose-own-driver">
          <Text style={styles.ownText}>Prefer to choose a driver yourself?</Text>
        </TouchableOpacity>,
      );
    }
  }

  if (status === 'pending' && (!uberStyle || chooseOwn)) {
    cards.push(
      <View key="choose" style={styles.card}>
        <Text style={styles.title}>Choose your transporter</Text>
        <Text style={styles.helper}>You choose. M-TAI only suggests the closest available transporters; nobody is reassigned without you.</Text>
        {delivery.transporter_id ? (
          <View style={styles.waiting}>
            <MaterialIcons name="hourglass-top" size={16} color={COLORS.warning} />
            <Text style={styles.waitingText}>Waiting for the offered transporter to accept. You can choose another below.</Text>
          </View>
        ) : null}
        {loadingOptions && !options ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: SPACING.md }} /> : null}
        {options && options.length === 0 ? <Text style={styles.helper}>No transporters available right now. Pull to refresh later.</Text> : null}
        {(options ?? []).slice(0, 8).map((t) => {
          const current = delivery.transporter_id === t.id;
          return (
            <View key={t.id} style={[styles.option, current && styles.optionCurrent]}>
              <View style={styles.optionAvatar}>
                <MaterialIcons name="local-shipping" size={18} color={COLORS.primaryDark} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.optionTop}>
                  <Text style={styles.optionName} numberOfLines={1}>{t.full_name}</Text>
                  {t.suggested ? <Badge label="Suggested" color={COLORS.primaryDark} size="sm" /> : null}
                </View>
                <Text style={styles.optionMeta} numberOfLines={1}>
                  {[t.vehicle_type, t.plate_number, t.distance_km != null ? `${t.distance_km} km away` : null, t.is_online ? 'Online' : 'Offline']
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              {current ? (
                <Text style={styles.currentText}>Offered</Text>
              ) : (
                <Button testID={`choose-transporter-${t.id}`} title="Choose" size="sm" variant="outline" onPress={() => select(t)} loading={selectingId === t.id} disabled={selectingId !== null} />
              )}
            </View>
          );
        })}
      </View>,
    );
  }

  if ((status === 'accepted' || status === 'in_transit') && delivery.transporter_id) {
    cards.push(<LiveTrackingCard key="track" deliveryId={delivery.id} />);
    cards.push(
      <View key="code" style={styles.card}>
        <Text style={styles.title}>Delivery Completion Code</Text>
        <View style={styles.inspect}>
          <MaterialIcons name="fact-check" size={18} color={COLORS.primaryDark} />
          <Text style={styles.inspectText}>Please inspect your goods before sharing the Delivery Completion Code. If something is wrong, report an incident instead.</Text>
        </View>
        {code && revealed ? (
          <View style={styles.codeBox}>
            <Text style={styles.codeLabel}>Give this code to the transporter</Text>
            <Text testID="receiver-code" style={styles.codeValue}>{code}</Text>
            {delivery.completion_code_expires_at ? <Text style={styles.helper}>Valid until {formatDateTime(delivery.completion_code_expires_at)} · single use</Text> : null}
          </View>
        ) : code ? (
          <Button testID="reveal-code" title="I have inspected — show my code" onPress={() => setRevealed(true)} />
        ) : (
          <Button testID="issue-code" title="I have inspected — create code" onPress={issueCode} loading={issuing} />
        )}
      </View>,
    );
  }

  if (delivery.completion_code_used_at) {
    cards.push(
      <View key="done" style={[styles.card, styles.doneCard]}>
        <MaterialIcons name="verified" size={22} color={COLORS.success} />
        <Text style={styles.doneText}>Delivered and confirmed with your code · {formatDateTime(delivery.completion_code_used_at)}</Text>
      </View>,
    );
  }

  if (delivery.loading_cost != null && !delivery.loading_cost_verified_at) {
    cards.push(
      <View key="cost" style={styles.card}>
        <Text style={styles.title}>Verify initial loading cost</Text>
        <Text style={styles.amount}>{formatMoney(delivery.loading_cost)}</Text>
        {delivery.loading_cost_disputed ? <Badge label="You disputed this amount" color={COLORS.red[500]} size="sm" /> : null}
        <View style={styles.costButtons}>
          <Button title="Verify amount" onPress={() => decideCost(true)} loading={costBusy} style={{ flex: 1 }} />
        </View>
        <TextInput style={styles.input} value={disputeReason} onChangeText={setDisputeReason} placeholder="Reason, if the amount is wrong" placeholderTextColor={COLORS.gray[400]} />
        <Button title="Dispute amount" variant="outline" onPress={() => decideCost(false)} disabled={!disputeReason.trim() || costBusy} />
      </View>,
    );
  }

  if (status !== 'cancelled') {
    cards.push(
      <TouchableOpacity
        key="incident"
        testID="customer-report-incident"
        style={[styles.card, styles.incidentRow]}
        onPress={() => router.push({ pathname: '/(customer)/report-incident', params: { deliveryId: String(delivery.id) } })}
      >
        <View style={styles.incidentIcon}>
          <MaterialIcons name="assignment" size={20} color={COLORS.primaryDark} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Report an incident</Text>
          <Text style={styles.helper}>Damage, missing goods, accident or theft. M TAI reviews it.</Text>
        </View>
        <MaterialIcons name="chevron-right" size={22} color={COLORS.gray[400]} />
      </TouchableOpacity>,
    );
  }

  return <View style={{ gap: SPACING.md }}>{cards}</View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: SPACING.md, gap: SPACING.sm, ...SHADOWS.sm },
  title: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.text },
  helper: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight, lineHeight: 18 },
  waiting: { flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: '#FFF7E6', borderRadius: RADIUS.md, padding: SPACING.sm },
  waitingText: { flex: 1, fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: '#92400E' },
  option: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, padding: SPACING.sm, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.gray[200] },
  optionCurrent: { borderColor: COLORS.primary, backgroundColor: COLORS.teal[50] },
  optionAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  optionTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  optionName: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text, flexShrink: 1 },
  optionMeta: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.textLight },
  currentText: { fontFamily: FONTS.bold, fontSize: FONTS.size.sm, color: COLORS.primaryDark },
  inspect: { flexDirection: 'row', gap: SPACING.sm, backgroundColor: COLORS.teal[50], borderRadius: RADIUS.md, padding: SPACING.sm + 2 },
  inspectText: { flex: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.text, lineHeight: 18 },
  codeBox: { alignItems: 'center', backgroundColor: COLORS.primaryDark, borderRadius: RADIUS.lg, padding: SPACING.lg },
  codeLabel: { fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: 'rgba(255,255,255,0.9)' },
  codeValue: { fontFamily: FONTS.bold, fontSize: 36, letterSpacing: 8, color: COLORS.white, marginVertical: SPACING.sm },
  doneCard: { flexDirection: 'row', alignItems: 'center' },
  doneText: { flex: 1, fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.green[700] },
  amount: { fontFamily: FONTS.bold, fontSize: FONTS.size.xl, color: COLORS.primaryDark },
  costButtons: { flexDirection: 'row', gap: SPACING.sm },
  input: { ...FIELD },
  ownLink: { alignSelf: 'center', paddingVertical: SPACING.xs },
  ownText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.primary },
  incidentRow: { flexDirection: 'row', alignItems: 'center' },
  incidentIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
});
