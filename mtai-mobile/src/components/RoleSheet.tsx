import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import BottomSheet from './BottomSheet';
import { SheetIcon } from './details/DetailKit';
import { useAuthStore, type RoleKey } from '../store/authStore';
import { roleHomePath } from '../store/personalModeStore';
import { COLORS, FONTS, RADIUS, SPACING } from '../constants/theme';

const ROLES: { key: RoleKey; title: string; text: string; join: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { key: 'customer', title: 'Customer', text: 'Shop from stores near you', join: 'Start shopping on this account', icon: 'shopping-bag' },
  { key: 'business_owner', title: 'Business Owner', text: 'Run your shop, stock and sales', join: 'Open a shop on this account', icon: 'storefront' },
  { key: 'transporter', title: 'Driver', text: 'Deliver orders and earn', join: 'Deliver with your vehicle', icon: 'local-shipping' },
];

/** Roles this account holds, for a profile row subtitle. */
export function rolesSummary(roles?: string[] | null, current?: string) {
  const held = roles?.length ? roles : current ? [current] : [];
  return ROLES.filter((r) => held.includes(r.key)).map((r) => r.title).join(' · ');
}

/**
 * One account, several roles: switch to a role the account holds, or add one.
 * Business owner / driver need shop or vehicle details, so those open the sign-up
 * screens in "add" mode (no new account, no password).
 */
export default function RoleSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const addRole = useAuthStore((s) => s.addRole);
  const switchRole = useAuthStore((s) => s.switchRole);
  const [busy, setBusy] = useState<RoleKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  const held = user?.available_roles?.length ? user.available_roles : user?.role ? [user.role] : [];

  const pick = async (role: RoleKey) => {
    setError(null);
    if (role === user?.role) return onClose();
    if (!held.includes(role) && role !== 'customer') {
      onClose();
      router.push(role === 'business_owner' ? '/(auth)/register-shop?mode=add' : '/(auth)/register-transporter?mode=add');
      return;
    }
    setBusy(role);
    try {
      const next = held.includes(role) ? await switchRole(role) : await addRole(role);
      onClose();
      router.replace(roleHomePath(next.role));
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Could not switch. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Your roles"
      subtitle="One account — switch or add a role"
      leading={<SheetIcon icon="swap-horiz" />}
      testID="role-sheet"
    >
      <View style={styles.body}>
        {ROLES.map((r) => {
          const current = user?.role === r.key;
          const has = held.includes(r.key);
          return (
            <TouchableOpacity
              key={r.key}
              style={[styles.card, current && styles.cardOn]}
              onPress={() => pick(r.key)}
              activeOpacity={0.85}
              disabled={busy !== null}
              testID={`role-${r.key}`}
            >
              <View style={styles.icon}>
                <MaterialIcons name={r.icon} size={22} color={COLORS.primaryDark} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{r.title}</Text>
                <Text style={styles.text}>{has ? r.text : r.join}</Text>
              </View>
              {busy === r.key ? (
                <ActivityIndicator color={COLORS.primary} />
              ) : current ? (
                <View style={styles.badge}><Text style={styles.badgeText}>In use</Text></View>
              ) : has ? (
                <Text style={styles.link}>Switch</Text>
              ) : (
                <View style={styles.addRow}>
                  <MaterialIcons name="add" size={16} color={COLORS.primary} />
                  <Text style={styles.link}>Add</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm },
  card: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, padding: SPACING.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.gray[200], backgroundColor: COLORS.white, marginBottom: SPACING.md },
  cardOn: { borderColor: COLORS.primary, backgroundColor: COLORS.teal[50] },
  icon: { width: 44, height: 44, borderRadius: RADIUS.md, backgroundColor: COLORS.primary + '1A', alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  text: { marginTop: 2, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight },
  badge: { paddingHorizontal: SPACING.sm, paddingVertical: 4, borderRadius: RADIUS.full ?? 999, backgroundColor: COLORS.primary },
  badgeText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.xs, color: COLORS.white },
  link: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.primary },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  error: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.red[500], marginBottom: SPACING.md },
});
