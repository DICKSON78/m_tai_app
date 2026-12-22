import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../../api/client';
import { COLORS, FONTS, RADIUS, SPACING } from '../../constants/theme';
import { FIELD } from '../../constants/inputStyle';
import { currentPoint, geocodeAddress, type Point } from '../../utils/geo';
import { extractErrorMessage } from '../../utils/transport';
import BottomSheet from '../BottomSheet';
import Button from '../Button';
import { SheetIcon } from '../details/DetailKit';
import VehicleQuoteList, { type Quote, tzs } from './VehicleQuoteList';
import LoadSizePicker from './LoadSizePicker';

interface Props {
  visible: boolean;
  onClose: () => void;
  order: { id: number; business_id?: number; delivery_address?: string | null; delivery_latitude?: number | null; delivery_longitude?: number | null; delivery_vehicle_type?: string | null; delivery_load_size?: string | null };
  onRequested: () => void;
}

/**
 * Shop side, like booking a ride: where the goods go (the customer's pin, or an address),
 * the price for each vehicle, then "Request driver".
 */
export default function RequestDriverSheet({ visible, onClose, order, onRequested }: Props) {
  const pinned = order.delivery_latitude != null && order.delivery_longitude != null;
  const [dest, setDest] = useState<Point | null>(pinned ? { lat: Number(order.delivery_latitude), lng: Number(order.delivery_longitude) } : null);
  const [address, setAddress] = useState(order.delivery_address ?? '');
  const [pickup, setPickup] = useState<Point | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [needPickup, setNeedPickup] = useState(false);
  const [loading, setLoading] = useState(false);
  const [vehicle, setVehicle] = useState<string | null>(order.delivery_vehicle_type ?? null);
  // The customer's load size when they gave one; otherwise the shop says it.
  const [loadSize, setLoadSize] = useState<string | null>(order.delivery_load_size ?? null);
  const [finding, setFinding] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQuote = useCallback(async () => {
    if (!dest) return;
    setLoading(true);
    setQuoteError(null);
    try {
      const res = await api.post('/deliveries/quote', {
        ...(pickup ? { pickup_latitude: pickup.lat, pickup_longitude: pickup.lng } : { business_id: order.business_id }),
        destination_latitude: dest.lat,
        destination_longitude: dest.lng,
        load_size: loadSize ?? undefined,
      });
      setQuote(res.data);
      setNeedPickup(false);
      setVehicle((v) => (v && res.data.options?.some((o: any) => o.vehicle_type === v && o.fits !== false) ? v : null));
    } catch (e: any) {
      setQuote(null);
      if (e?.response?.status === 422 && !pickup) setNeedPickup(true);
      setQuoteError(extractErrorMessage(e, 'Could not work out the price.'));
    } finally {
      setLoading(false);
    }
  }, [dest, pickup, order.business_id, loadSize]);

  useEffect(() => {
    if (visible) void loadQuote();
  }, [visible, loadQuote]);

  const findAddress = async () => {
    setFinding(true);
    setError(null);
    const p = await geocodeAddress(address);
    setFinding(false);
    if (p) setDest(p);
    else setError('That address was not found on the map. Add the area or ward, e.g. "Sinza Mori, Ubungo".');
  };

  const useHereAsPickup = async () => {
    const p = await currentPoint();
    if (p) setPickup(p);
    else setError('Allow location so we know where the driver collects the goods.');
  };

  const request = async () => {
    if (!vehicle || !dest || !loadSize) return;
    setSending(true);
    setError(null);
    try {
      await api.post(`/orders/${order.id}/request-driver`, {
        vehicle_type: vehicle,
        load_size: loadSize,
        ...(pickup ? { pickup_latitude: pickup.lat, pickup_longitude: pickup.lng } : {}),
        destination: address.trim() || undefined,
        destination_latitude: dest.lat,
        destination_longitude: dest.lng,
      });
      onRequested();
      onClose();
    } catch (e) {
      setError(extractErrorMessage(e, 'Could not request a driver.'));
    } finally {
      setSending(false);
    }
  };

  const chosen = quote?.options.find((o) => o.vehicle_type === vehicle);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Request a driver"
      subtitle="The nearest driver of the type you pick gets the job"
      leading={<SheetIcon icon="local-shipping" />}
      testID="request-driver-sheet"
      footer={
        <View style={{ flex: 1 }}>
          <Button
            title={chosen ? `Request ${chosen.label} · ${tzs(chosen.fare)}` : 'Request driver'}
            size="lg"
            onPress={request}
            loading={sending}
            disabled={!chosen || !dest || !loadSize || chosen.fits === false}
            testID="request-driver-submit"
          />
        </View>
      }
    >
      <View style={styles.body}>
        <Text style={styles.label}>Deliver to</Text>
        {pinned && dest ? (
          <View style={styles.pinRow}>
            <MaterialIcons name="place" size={18} color={COLORS.primaryDark} />
            <Text style={styles.pinText} numberOfLines={2}>{order.delivery_address || 'Customer pinned location'}</Text>
          </View>
        ) : (
          <>
            <TextInput
              style={styles.input}
              value={address}
              onChangeText={(t) => { setAddress(t); setDest(null); setQuote(null); }}
              placeholder="Street, area, ward — e.g. Sinza Mori, Ubungo"
              placeholderTextColor={COLORS.gray[400]}
              testID="request-destination"
            />
            {!dest ? (
              <Button title="Find on map" variant="outline" size="md" onPress={findAddress} loading={finding} disabled={address.trim().length < 3} />
            ) : (
              <View style={styles.pinRow}>
                <MaterialIcons name="check-circle" size={18} color={COLORS.primaryDark} />
                <Text style={styles.pinText}>Found on the map</Text>
              </View>
            )}
          </>
        )}

        {needPickup ? (
          <TouchableOpacity style={styles.pickupBox} onPress={useHereAsPickup} testID="use-here-pickup">
            <MaterialIcons name="my-location" size={20} color={COLORS.primaryDark} />
            <Text style={styles.pickupText}>Your shop has no location yet. Tap here at the shop to use where you are as the pickup point.</Text>
          </TouchableOpacity>
        ) : null}

        {dest ? (
          <>
            <Text style={[styles.label, { marginTop: SPACING.md }]}>How big is the load?</Text>
            <LoadSizePicker value={loadSize} onChange={setLoadSize} />
            {loadSize ? (
              <>
                <Text style={[styles.label, { marginTop: SPACING.md }]}>Vehicle</Text>
                <VehicleQuoteList quote={quote} loading={loading} error={needPickup ? null : quoteError} value={vehicle} onChange={setVehicle} />
              </>
            ) : null}
          </>
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.note}>The customer pays the driver the delivery fee when the goods arrive.</Text>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.md, gap: SPACING.sm },
  label: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.text },
  input: { ...FIELD },
  pinRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: COLORS.teal[50], borderRadius: RADIUS.md, padding: SPACING.md },
  pinText: { flex: 1, fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.text },
  pickupBox: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'center', borderWidth: 1, borderColor: COLORS.primary, borderRadius: RADIUS.md, padding: SPACING.md },
  pickupText: { flex: 1, fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.primaryDark, lineHeight: 18 },
  error: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.red[500] },
  note: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.textLight, marginTop: SPACING.sm },
});
