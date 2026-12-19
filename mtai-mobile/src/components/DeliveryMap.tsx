import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SPACING } from '../constants/theme';
import LiveMap from './LiveMap';
import useMyPosition from '../hooks/useMyPosition';

type Coord = { latitude: number | string; longitude: number | string };

export interface DeliveryMapProps {
  /** Pickup point */
  coordinate: Coord;
  address: string;
  /** Optional drop-off point */
  destination?: Coord | null;
  destinationAddress?: string;
  /** Show the device's live position and route to the next stop */
  showMe?: boolean;
  /** Which stop the route leads to from the device position */
  headingTo?: 'pickup' | 'destination';
  height?: number;
  onNavigate: () => void;
}

const toPoint = (c?: Coord | null) => {
  if (!c) return null;
  const lat = Number(c.latitude);
  const lng = Number(c.longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
};

/** Live OpenStreetMap trip view for transporters (P9 W2). */
export default function DeliveryMap({
  coordinate, address, destination, destinationAddress, showMe = true, headingTo = 'pickup', height = 220, onNavigate,
}: DeliveryMapProps) {
  const me = useMyPosition(showMe);
  const pickup = toPoint(coordinate);
  const drop = toPoint(destination);

  return (
    <View style={styles.wrapper}>
      <LiveMap
        height={height}
        pickup={pickup ? { ...pickup, label: address } : null}
        destination={drop ? { ...drop, label: destinationAddress } : null}
        vehicle={me ? { lat: me.lat, lng: me.lng, label: 'You' } : null}
        headingTo={headingTo === 'destination' && drop ? 'destination' : 'pickup'}
      />
      <TouchableOpacity
        style={styles.directionsBadge}
        onPress={onNavigate}
        activeOpacity={0.85}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      >
        <MaterialIcons name="directions" size={16} color={COLORS.white} />
        <Text style={styles.directionsText}>Directions</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { borderRadius: RADIUS.md, overflow: 'hidden', position: 'relative' },
  directionsBadge: {
    position: 'absolute', left: SPACING.sm, bottom: SPACING.sm,
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: COLORS.primaryDark, paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.full,
  },
  directionsText: { color: COLORS.white, fontFamily: FONTS.semibold, fontSize: 12 },
});
