import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SPACING } from '../constants/theme';

export interface ClosureNotice {
  dormant_at: string;
  dormant_at_display: string;
  message: string;
  message_sw?: string;
}

/** Requirements §10: warn shoppers in the last 3 days before a shop goes dormant. */
export default function ClosureNoticeBanner({ notice }: { notice?: ClosureNotice | null }) {
  if (!notice) return null;
  return (
    <View style={styles.box} testID="closure-notice">
      <MaterialIcons name="schedule" size={20} color="#92400E" />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>Shop may close soon</Text>
        <Text style={styles.text}>{notice.message}</Text>
        {notice.message_sw ? <Text style={[styles.text, styles.sw]}>{notice.message_sw}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', gap: SPACING.sm, backgroundColor: '#FFF7E6', borderColor: '#FCD34D', borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACING.md, marginBottom: SPACING.md },
  title: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: '#92400E', marginBottom: 2 },
  text: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: '#78350F', lineHeight: 18 },
  sw: { marginTop: 4, fontStyle: 'italic' },
});
