import React, { forwardRef, useImperativeHandle, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import LiveMap from './LiveMap';
import useMyPosition from '../hooks/useMyPosition';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';

export interface Region {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface TransporterMapHandle {
  animateToRegion: (region: Region, duration?: number) => void;
}

interface DeliveryItem {
  id: number;
  latitude: number;
  longitude: number;
  status: string;
  order?: { total?: number; order_number?: string } | undefined;
  delivery_address?: string;
}

export interface TransporterMapProps {
  initialRegion: Region;
  userCoords: { latitude: number; longitude: number } | null;
  deliveries: DeliveryItem[];
  selectedId: number | null;
  onSelectId: (id: number) => void;
  loading: boolean;
  statusColor: (status: string) => string;
  onNavigate: (latitude: number, longitude: number) => void;
}

const STATUS_META: Record<string, { label: string; color: string }> = {
  accepted: { label: 'Going to pickup', color: COLORS.info },
  assigned: { label: 'Assigned', color: COLORS.info },
  picked_up: { label: 'Picked Up', color: COLORS.primaryDark },
  in_transit: { label: 'In Transit', color: COLORS.warning },
};

export function statusMeta(status: string): { label: string; color: string } {
  return (
    STATUS_META[status] ?? {
      label: status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, ' '),
      color: COLORS.gray[400],
    }
  );
}

function orderLabel(delivery: { order?: { order_number?: string }; id: number }): string {
  const number = delivery.order?.order_number;
  if (number) return number.startsWith('#') ? number : `#${number}`;
  return `#${delivery.id}`;
}

export default forwardRef<TransporterMapHandle, TransporterMapProps>(function TransporterMap(
  props,
  ref
) {
  const { userCoords, deliveries, selectedId, onSelectId, onNavigate } = props;
  const live = useMyPosition(true);
  const [fitKey, setFitKey] = useState(0);

  // The Leaflet map fits itself to the stops; "recenter" re-triggers that.
  useImperativeHandle(ref, () => ({
    animateToRegion: () => setFitKey((k) => k + 1),
  }), []);

  const selected =
    deliveries.find((d) => d.id === selectedId) ?? deliveries[0] ?? null;
  const me = live ?? (userCoords ? { lat: userCoords.latitude, lng: userCoords.longitude } : null);

  return (
    <View style={styles.container}>
      <LiveMap
        key={fitKey}
        height={null}
        style={StyleSheet.absoluteFill}
        vehicle={me ? { lat: me.lat, lng: me.lng, label: 'You' } : null}
        destination={selected ? { lat: selected.latitude, lng: selected.longitude, label: selected.delivery_address } : null}
        headingTo={selected ? 'destination' : null}
        fitPadding={{ top: 120, bottom: 320 }}
        pins={deliveries
          .filter((d) => d.id !== selected?.id)
          .map((d) => ({ id: d.id, lat: d.latitude, lng: d.longitude, label: orderLabel(d), sub: d.delivery_address }))}
        onPinPress={(id) => onSelectId(Number(id))}
      />

      {selected && (
        <View style={styles.infoBadge}>
          <Text style={styles.infoLabel}>{orderLabel(selected)} · {statusMeta(selected.status).label}</Text>
          <Text style={styles.infoAddress} numberOfLines={1}>
            {selected.delivery_address}
          </Text>
          <TouchableOpacity
            style={styles.navButton}
            onPress={() => onNavigate(selected.latitude, selected.longitude)}
            activeOpacity={0.8}
          >
            <Text style={styles.navButtonText}>Navigate</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
  infoBadge: {
    position: 'absolute',
    bottom: 60,
    left: 12,
    right: 12,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    ...SHADOWS.md,
  },
  infoLabel: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  infoAddress: {
    fontSize: FONTS.size.sm,
    color: COLORS.textLight,
    marginTop: 2,
  },
  navButton: {
    marginTop: SPACING.xs,
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  navButtonText: {
    color: COLORS.white,
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.bold,
  },
});