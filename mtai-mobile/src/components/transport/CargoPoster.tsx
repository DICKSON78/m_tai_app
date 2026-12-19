import React, { useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { Delivery } from '../../api/types';
import Gradient from './Gradient';

/** Poster art for a delivery: the cargo photo, or a category-coloured illustration. */
const ART: Record<string, { colors: [string, string]; icon: keyof typeof MaterialIcons.glyphMap }> = {
  sealed: { colors: ['#0EA5E9', '#1E3A8A'], icon: 'inventory-2' },
  perishable: { colors: ['#22C55E', '#065F46'], icon: 'eco' },
  fragile: { colors: ['#F59E0B', '#9A3412'], icon: 'wine-bar' },
  electronics: { colors: ['#8B5CF6', '#312E81'], icon: 'devices' },
  documents: { colors: ['#64748B', '#1E293B'], icon: 'description' },
  furniture: { colors: ['#D97706', '#78350F'], icon: 'chair' },
  default: { colors: ['#00D4AA', '#0B4F45'], icon: 'local-shipping' },
};

export function artFor(d?: Pick<Delivery, 'goods_category' | 'id'> | null) {
  const key = (d?.goods_category || '').toLowerCase();
  return ART[key] ?? ART.default;
}

export default function CargoPoster({
  delivery,
  style,
  iconSize = 64,
  shade = true,
}: {
  delivery?: Delivery | null;
  style?: StyleProp<ViewStyle>;
  iconSize?: number;
  shade?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const art = artFor(delivery);
  const uri = !failed ? delivery?.cover_image : null;

  return (
    <View style={[styles.wrap, style]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFailed(true)} />
      ) : (
        <>
          <Gradient colors={art.colors} angle="diagonal" />
          {/* road stripes */}
          <View style={styles.road}>
            {[0, 1, 2, 3, 4].map((i) => <View key={i} style={styles.stripe} />)}
          </View>
          <View style={styles.iconWrap}>
            <MaterialIcons name={art.icon} size={iconSize} color="rgba(255,255,255,0.9)" />
          </View>
        </>
      )}
      {shade ? <Gradient colors={['rgba(5,8,20,0)', 'rgba(5,8,20,0.25)', 'rgba(5,8,20,0.95)']} stops={[0.25, 0.55, 1]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden', backgroundColor: '#111827' },
  iconWrap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingBottom: '18%' },
  road: { position: 'absolute', left: 0, right: 0, bottom: '38%', flexDirection: 'row', justifyContent: 'space-around', opacity: 0.25 },
  stripe: { width: 26, height: 4, borderRadius: 2, backgroundColor: '#fff' },
});
