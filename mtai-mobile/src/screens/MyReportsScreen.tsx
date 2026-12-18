import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import api from '../api/client';
import type { DeliveryIncident } from '../api/types';
import Badge from '../components/Badge';
import EmptyState from '../components/EmptyState';
import Header from '../components/Header';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { formatDateTime, humanize, incidentStatusMeta, normalizeList } from '../utils/transport';

/** Transport spec §3/§9: My Reports — reference, date, type, status, latest update. */
export default function MyReportsScreen({ showBack = true }: { showBack?: boolean }) {
  const [items, setItems] = useState<DeliveryIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await api.get('/incidents/mine');
      setItems(normalizeList<DeliveryIncident>(res.data));
    } catch {
      setError('Could not load your reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const renderItem = ({ item }: { item: DeliveryIncident }) => {
    const meta = incidentStatusMeta(item.status);
    const latest = item.latest_update;
    return (
      <TouchableOpacity
        testID={`report-${item.id}`}
        activeOpacity={0.85}
        style={styles.card}
        onPress={() => router.push({ pathname: './incident-detail', params: { id: String(item.id) } })}
      >
        <View style={styles.cardTop}>
          <View style={styles.iconWrap}>
            <MaterialIcons name="report-problem" size={20} color={COLORS.primaryDark} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.ref}>{item.reference_no ?? `#${item.id}`}</Text>
            <Text style={styles.meta}>
              {humanize(String(item.incident_type))} · {formatDateTime(item.created_at) ?? ''}
            </Text>
          </View>
          <Badge label={meta.label} color={meta.color} size="sm" />
        </View>
        {item.delivery ? (
          <Text style={styles.route} numberOfLines={1}>
            {item.delivery.pickup_location} → {item.delivery.destination}
          </Text>
        ) : null}
        {latest ? (
          <Text style={styles.latest} numberOfLines={2}>
            Latest: {humanize(latest.action)}{latest.note ? ` — ${latest.note}` : ''}
          </Text>
        ) : null}
        {item.status === 'more_info_required' ? (
          <View style={styles.actionHint}>
            <MaterialIcons name="reply" size={14} color={COLORS.red[700]} />
            <Text style={styles.actionHintText}>M TAI needs more information from you</Text>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header
        title="My Reports"
        subtitle="Incident reports you submitted"
        onBack={showBack ? () => router.back() : undefined}
        rightAction={
          <TouchableOpacity testID="new-report" onPress={() => router.push('./report-incident')} style={styles.newButton}>
            <MaterialIcons name="add" size={22} color={COLORS.white} />
          </TouchableOpacity>
        }
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <FlatList
        data={items}
        keyExtractor={(i) => String(i.id)}
        renderItem={renderItem}
        contentContainerStyle={items.length ? styles.list : styles.listEmpty}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} colors={[COLORS.primary]} />}
        ListEmptyComponent={
          loading ? null : (
            <EmptyState
              icon={<MaterialIcons name="verified-user" size={40} color={COLORS.primary} />}
              title="No reports yet"
              subtitle="If an accident, breakdown, theft or other incident happens, report it here."
              actionTitle="Report an incident"
              onAction={() => router.push('./report-incident')}
            />
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  list: { padding: SPACING.md, gap: SPACING.md },
  listEmpty: { flexGrow: 1, justifyContent: 'center', padding: SPACING.lg },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: SPACING.md, ...SHADOWS.sm },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  iconWrap: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  ref: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.text },
  meta: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight },
  route: { marginTop: SPACING.sm, fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.text },
  latest: { marginTop: 4, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight },
  actionHint: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: SPACING.sm },
  actionHintText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.xs, color: COLORS.red[700] },
  newButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  error: { color: COLORS.error, textAlign: 'center', marginTop: SPACING.sm, fontFamily: FONTS.medium },
});
