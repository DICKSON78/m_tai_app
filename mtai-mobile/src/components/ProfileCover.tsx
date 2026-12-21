import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Avatar from './Avatar';
import Gradient from './transport/Gradient';
import { FONTS, RADIUS, SPACING } from '../constants/theme';

/**
 * Teal cover card with the person's details on it (shared by every role's profile).
 * The faint background icon hints at the role: truck, storefront, badge, bag.
 */
export default function ProfileCover({
  name,
  role,
  contact,
  eyebrow = 'M-TAI',
  icon = 'storefront',
  avatarUri,
  verified = true,
  children,
  style,
}: {
  name: string;
  role: string;
  contact?: string | null;
  eyebrow?: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
  avatarUri?: string | null;
  verified?: boolean;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const contactIcon = contact && contact.includes('@') ? 'mail-outline' : 'phone';
  return (
    <View style={[styles.cover, style]} testID="profile-cover">
      <Gradient colors={['#00D4AA', '#0E7C66', '#073B35']} angle="diagonal" />
      <View style={[styles.ring, styles.ringBig]} />
      <View style={[styles.ring, styles.ringSmall]} />
      <MaterialIcons name={icon} size={120} color="rgba(255,255,255,0.08)" style={styles.bgIcon} />

      <View style={styles.topRow}>
        <Text style={styles.eyebrow} numberOfLines={1} ellipsizeMode="tail">{eyebrow}</Text>
        <View style={styles.rolePill}>
          <MaterialIcons name={icon} size={13} color="#FFFFFF" />
          <Text style={styles.roleText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{role}</Text>
        </View>
      </View>

      <View style={styles.row}>
        <View style={styles.avatarRing}>
          {avatarUri ? (
            <Avatar uri={avatarUri} name={name} size={64} />
          ) : (
            <View style={styles.avatarCircle} testID="profile-avatar">
              <MaterialIcons name="person" size={38} color="#0E7C66" />
            </View>
          )}
          {verified ? (
            <View style={styles.verifiedDot}>
              <MaterialIcons name="verified" size={16} color="#00D4AA" />
            </View>
          ) : null}
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1} ellipsizeMode="tail" adjustsFontSizeToFit minimumFontScale={0.75}>{name}</Text>
          {contact ? (
            <View style={styles.contactRow}>
              <MaterialIcons name={contactIcon} size={14} color="rgba(255,255,255,0.85)" style={{ marginTop: 1 }} />
              <Text style={styles.contact} numberOfLines={1} ellipsizeMode="tail">{contact}</Text>
            </View>
          ) : null}
        </View>
      </View>
      {children ? <View style={{ marginTop: SPACING.md }}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { borderRadius: RADIUS.lg, overflow: 'hidden', paddingHorizontal: 16, paddingVertical: 20, minHeight: 140 },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 18, borderColor: 'rgba(255,255,255,0.06)' },
  ringBig: { width: 220, height: 220, right: -80, top: -90 },
  ringSmall: { width: 120, height: 120, left: -50, bottom: -60 },
  bgIcon: { position: 'absolute', right: -10, bottom: -22 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  eyebrow: { flex: 1, minWidth: 0, fontFamily: FONTS.bold, fontSize: 11, letterSpacing: 1.5, color: 'rgba(255,255,255,0.9)' },
  rolePill: {
    flexShrink: 0,
    maxWidth: '52%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  roleText: { fontFamily: FONTS.semibold, fontSize: 12, color: '#FFFFFF', flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  avatarRing: { padding: 3, borderRadius: 40, backgroundColor: 'rgba(255,255,255,0.35)', flexShrink: 0 },
  avatarCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  verifiedDot: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1, minWidth: 0 },
  name: { fontFamily: FONTS.bold, fontSize: 20, color: '#FFFFFF' },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, minWidth: 0 },
  contact: { flex: 1, minWidth: 0, fontFamily: FONTS.regular, fontSize: 13, color: 'rgba(255,255,255,0.9)' },
});
