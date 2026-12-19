import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import api from '../api/client';
import Header from '../components/Header';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { confirmAction, showMessage } from '../utils/dialog';
import { formatDateTime } from '../utils/transport';

interface Session {
  id: number;
  device: string;
  guest_device: boolean;
  ip_address?: string | null;
  created_at: string;
  last_used_at?: string | null;
  expires_at?: string | null;
  current: boolean;
}

/** Req §4: see where you are signed in and sign out remotely (e.g. a shop tablet). */
export default function DevicesScreen() {
  const [rows, setRows] = useState<Session[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/sessions');
      setRows(res.data?.data ?? []);
    } catch {
      setRows([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const revoke = (s: Session) =>
    confirmAction('Sign out this device?', `${s.device} will need to sign in again.`, async () => {
      try {
        await api.delete(`/sessions/${s.id}`);
        await load();
      } catch (e: any) {
        showMessage('Could not sign out device', e?.response?.data?.message || 'Please try again.', undefined, { tone: 'error' });
      }
    }, 'Sign out', true, { icon: 'devices' });

  const revokeOthers = () =>
    confirmAction('Sign out all other devices?', 'Only this device stays signed in.', async () => {
      const res = await api.delete('/sessions/others');
      showMessage('Done', res.data?.message, undefined, { tone: 'success' });
      await load();
    }, 'Sign out others', true, { icon: 'devices' });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title="Devices" subtitle="Where your account is signed in" onBack={() => router.back()} />
      <FlatList
        data={rows}
        keyExtractor={(s) => String(s.id)}
        contentContainerStyle={{ padding: SPACING.md }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        ListFooterComponent={
          rows.filter((r) => !r.current).length > 0 ? (
            <TouchableOpacity style={styles.allBtn} onPress={revokeOthers} testID="sign-out-others">
              <Text style={styles.allText}>Sign out all other devices</Text>
            </TouchableOpacity>
          ) : null
        }
        renderItem={({ item }) => (
          <View style={styles.card} testID="session-row">
            <View style={styles.icon}>
              <MaterialIcons name={item.guest_device ? 'tablet-android' : 'smartphone'} size={20} color={COLORS.primaryDark} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>{item.device}</Text>
              <Text style={styles.meta}>
                {item.current ? 'This device · ' : ''}
                {item.guest_device ? 'Guest device · ' : ''}
                {item.last_used_at ? `Active ${formatDateTime(item.last_used_at)}` : `Signed in ${formatDateTime(item.created_at)}`}
              </Text>
            </View>
            {!item.current ? (
              <TouchableOpacity onPress={() => revoke(item)} accessibilityLabel="Sign out device">
                <Text style={styles.revoke}>Sign out</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.white, borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.sm, ...SHADOWS.sm },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: FONTS.semibold, fontSize: 14, color: COLORS.secondary },
  meta: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.gray[500], marginTop: 2 },
  revoke: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.error },
  allBtn: { alignItems: 'center', paddingVertical: SPACING.md },
  allText: { fontFamily: FONTS.semibold, color: COLORS.error },
});
