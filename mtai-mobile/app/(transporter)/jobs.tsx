import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import api from '../../src/api/client';
import { Delivery } from '../../src/api/types';
import EmptyState from '../../src/components/EmptyState';
import Header from '../../src/components/Header';
import JobCard from '../../src/components/JobCard';
import { COLORS, FONTS, RADIUS, SPACING } from '../../src/constants/theme';
import { normalizeList } from '../../src/utils/transport';

const SEGMENTS = [
  { key: 'active', label: 'Active', statuses: ['pending', 'accepted', 'in_transit'] },
  { key: 'history', label: 'History', statuses: ['delivered', 'transferred', 'cancelled'] },
] as const;
type SegmentKey = (typeof SEGMENTS)[number]['key'];

export default function TransporterJobs() {
  const [segment, setSegment] = useState<SegmentKey>('active');
  const [items, setItems] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/transporter/deliveries');
      setItems(normalizeList<Delivery>(res.data));
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const visible = useMemo(() => {
    const allowed = SEGMENTS.find((s) => s.key === segment)!.statuses as readonly string[];
    return items.filter((d) => allowed.includes(d.status)).sort((a, b) => b.id - a.id);
  }, [items, segment]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title="My Jobs" subtitle={`${items.filter((d) => d.status === 'accepted' || d.status === 'in_transit').length} in progress`} />
      <View style={styles.segment}>
        {SEGMENTS.map((s) => (
          <TouchableOpacity
            key={s.key}
            testID={`segment-${s.key}`}
            style={[styles.segmentButton, segment === s.key && styles.segmentActive]}
            onPress={() => setSegment(s.key)}
          >
            <Text style={[styles.segmentText, segment === s.key && styles.segmentTextActive]}>{s.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <FlatList
        data={visible}
        keyExtractor={(d) => String(d.id)}
        renderItem={({ item }) => (
          <JobCard delivery={item} onPress={() => router.push({ pathname: '/(transporter)/delivery-detail', params: { id: String(item.id) } })} />
        )}
        contentContainerStyle={visible.length ? styles.list : styles.listEmpty}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={COLORS.primary} colors={[COLORS.primary]} />}
        ListEmptyComponent={
          loading ? null : (
            <EmptyState
              icon={<MaterialIcons name="local-shipping" size={40} color={COLORS.primary} />}
              title={segment === 'active' ? 'No active jobs' : 'No completed jobs yet'}
              subtitle={segment === 'active' ? 'Accept a load from Home to get started.' : 'Delivered and transferred jobs appear here.'}
              actionTitle={segment === 'active' ? 'Find loads' : undefined}
              onAction={segment === 'active' ? () => router.push('/') : undefined}
            />
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  segment: { flexDirection: 'row', marginHorizontal: SPACING.md, marginBottom: SPACING.sm, backgroundColor: COLORS.gray[100], borderRadius: RADIUS.full, padding: 4 },
  segmentButton: { flex: 1, paddingVertical: SPACING.sm, borderRadius: RADIUS.full, alignItems: 'center' },
  segmentActive: { backgroundColor: COLORS.white },
  segmentText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.textLight },
  segmentTextActive: { color: COLORS.primaryDark },
  list: { padding: SPACING.md },
  listEmpty: { flexGrow: 1, justifyContent: 'center', padding: SPACING.lg },
});
