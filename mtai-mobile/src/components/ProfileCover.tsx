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
  const initial = (name.trim().charAt(0) || 'M').toUpperCase();
  return (
    <View style={[styles.cover, style]} testID="profile-cover">
      <Gradient colors={['#00D4AA', '#0E7C66', '#073B35']} angle="diagonal" />
      <View style={styles.road}>
        {[0, 1, 2, 3, 4, 5].map((i) => <View key={i} style={styles.stripe} />)}
      </View>
      <MaterialIcons name={icon} size={96} color="rgba(255,255,255,0.14)" style={styles.bgIcon} />
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <View style={styles.row}>
        {avatarUri ? (
          <View style={styles.avatarRing}><Avatar uri={avatarUri} name={name} size={60} /></View>
        ) : (
          <View style={[styles.avatarRing, styles.avatarCircle]}>
            <Text style={styles.initial}>{initial}</Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>{name}</Text>
            {verified ? <MaterialIcons name="verified" size={18} color="#FFFFFF" /> : null}
          </View>
          <View style={styles.rolePill}><Text style={styles.roleText}>{role}</Text></View>
          {contact ? <Text style={styles.contact} numberOfLines={1}>{contact}</Text> : null}
        </View>
      </View>
      {children ? <View style={{ marginTop: SPACING.md }}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { borderRadius: RADIUS.lg, overflow: 'hidden', padding: SPACING.md, paddingBottom: SPACING.lg },
  road: { position: 'absolute', left: 0, right: 0, bottom: 18, flexDirection: 'row', justifyContent: 'space-around', opacity: 0.2 },
  stripe: { width: 28, height: 4, borderRadius: 2, backgroundColor: '#fff' },
  bgIcon: { position: 'absolute', right: 14, top: 12 },
  eyebrow: { fontFamily: FONTS.bold, fontSize: 11, letterSpacing: 1.5, color: 'rgba(255,255,255,0.9)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, marginTop: SPACING.lg },
  avatarRing: { borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)', borderRadius: 40 },
  avatarCircle: { width: 66, height: 66, borderRadius: 33, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: FONTS.bold, fontSize: 28, color: '#FFFFFF' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, fontFamily: FONTS.bold, fontSize: 22, color: '#FFFFFF' },
  rolePill: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, marginTop: 4 },
  roleText: { fontFamily: FONTS.semibold, fontSize: 12, color: '#FFFFFF' },
  contact: { fontFamily: FONTS.regular, fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 4 },
});
