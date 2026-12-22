import React, { useCallback, useEffect, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import api from '../api/client';
import type { DeliveryIncident } from '../api/types';
import Badge from '../components/Badge';
import Button from '../components/Button';
import ChipGroup from '../components/ChipGroup';
import Header from '../components/Header';
import LoadingScreen from '../components/LoadingScreen';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { useAuthStore } from '../store/authStore';
import { showMessage } from '../utils/dialog';
import { extractErrorMessage, formatDateTime, humanize, incidentStatusMeta } from '../utils/transport';
import { Banner, DetailCard, FeedbackStrip, InfoRow, SheetError, StatusHeader, Stepper } from '../components/details/DetailKit';
import { FIELD, FIELD_MULTILINE } from '../constants/inputStyle';

const DISPUTE_SUBJECTS = [
  { key: 'assessment', label: 'Assessment' },
  { key: 'cargo_condition', label: 'Cargo condition' },
  { key: 'cost', label: 'Cost' },
  { key: 'responsibility', label: 'Responsibility' },
] as const;
type DisputeSubject = (typeof DISPUTE_SUBJECTS)[number]['key'];

function incidentStep(status?: string | null): number {
  switch (status) {
    case 'submitted':
      return 0;
    case 'under_review':
    case 'more_info_required':
    case 'disputed':
      return 1;
    case 'approved_for_shifting':
    case 'in_progress':
      return 2;
    case 'resolved':
      return 4;
    default:
      return 0;
  }
}

export default function IncidentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useAuthStore((s) => s.user?.id);
  const [incident, setIncident] = useState<DeliveryIncident | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeSubject, setDisputeSubject] = useState<DisputeSubject>('assessment');
  const [disputeReason, setDisputeReason] = useState('');

  const load = useCallback(async () => {
    if (!id) {
      // Opened without a report (e.g. a stale link): nothing to fetch.
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const res = await api.get(`/incidents/${id}`);
      setIncident(res.data?.data ?? res.data);
    } catch (error) {
      showMessage('Could not load report', extractErrorMessage(error, 'Please try again.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const respond = async () => {
    if (!note.trim()) return;
    setSending(true);
    try {
      const res = await api.post(`/incidents/${id}/respond`, { note: note.trim() });
      setIncident(res.data?.data);
      setNote('');
      showMessage('Information added', 'Your update was added to the report.');
    } catch (error) {
      showMessage('Could not send', extractErrorMessage(error, 'Please try again.'));
    } finally {
      setSending(false);
    }
  };

  const dispute = async () => {
    if (!disputeReason.trim()) return;
    setSending(true);
    try {
      const res = await api.post(`/incidents/${id}/dispute`, { subject: disputeSubject, reason: disputeReason.trim() });
      setIncident(res.data?.data);
      setDisputeOpen(false);
      setDisputeReason('');
      showMessage('Dispute recorded', 'M TAI will review it. Nothing is finalised while a dispute is open.');
    } catch (error) {
      showMessage('Could not record dispute', extractErrorMessage(error, 'Please try again.'));
    } finally {
      setSending(false);
    }
  };

  if (loading) return <LoadingScreen />;
  if (!incident) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="Incident" onBack={() => router.back()} />
        <SheetError message={id ? 'Could not load this report.' : 'No report selected.'} onRetry={id ? () => { setLoading(true); void load(); } : undefined} />
      </SafeAreaView>
    );
  }

  const meta = incidentStatusMeta(incident.status);
  const isReporter = incident.reported_by === userId;
  const closed = incident.status === 'resolved';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title={incident.reference_no ?? 'Incident'} subtitle={humanize(String(incident.incident_type))} onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        <DetailCard>
          <StatusHeader label={meta.label} color={meta.color} amount={humanize(String(incident.incident_type))} />
          {incident.status === 'not_approved' ? (
            <Banner text="This report was not approved. You can raise a dispute below." />
          ) : (
            <Stepper steps={['Submitted', 'Review', 'Action', 'Resolved']} current={incidentStep(incident.status)} testID="incident-stepper" />
          )}
          <FeedbackStrip
            icon="place"
            label={formatDateTime(incident.created_at) ?? 'Reported'}
            value={incident.location ?? 'Pinned by GPS'}
            color={COLORS.primaryDark}
          />
        </DetailCard>

        <DetailCard title="Assessment">
          <InfoRow icon="inventory-2" label="Cargo" value={humanize(String(incident.cargo_status ?? 'unknown'))} />
          <InfoRow icon="percent" label="Cargo damage" value={incident.cargo_condition_percent != null ? `${incident.cargo_condition_percent}%` : '—'} />
          <InfoRow icon="local-shipping" label="Vehicle" value={incident.vehicle_condition_percent != null ? `${incident.vehicle_condition_percent}%` : '—'} />
          <InfoRow icon="pin" label="Vehicle ID" value={incident.vehicle_identifier ?? '—'} />
          {incident.description ? <Text style={styles.description}>{incident.description}</Text> : null}
          {incident.resolution_notes ? <Banner icon="check-circle" tone="info" text={`Outcome: ${incident.resolution_notes}`} /> : null}
        </DetailCard>

        {incident.evidence && incident.evidence.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Evidence</Text>
            <View style={styles.photoRow}>
              {incident.evidence.map((e) =>
                e.mime_type?.startsWith('image') ? (
                  <Image key={e.id} source={{ uri: e.url }} style={styles.photo} />
                ) : (
                  <View key={e.id} style={[styles.photo, styles.fileTile]}>
                    <MaterialIcons name="description" size={24} color={COLORS.primaryDark} />
                  </View>
                ),
              )}
            </View>
          </View>
        ) : null}

        {isReporter && !closed ? (
          <View style={[styles.card, incident.status === 'more_info_required' && styles.cardAttention]}>
            <Text style={styles.cardTitle}>
              {incident.status === 'more_info_required' ? 'M TAI needs more information' : 'Add information'}
            </Text>
            <TextInput testID="incident-note" style={styles.input} multiline value={note} onChangeText={setNote} placeholder="Write an update for the reviewer" placeholderTextColor={COLORS.gray[400]} />
            <Button testID="incident-send-note" title="Send update" onPress={respond} loading={sending} disabled={!note.trim()} />
          </View>
        ) : null}

        {!closed ? (
          <View style={styles.card}>
            {disputeOpen ? (
              <>
                <Text style={styles.cardTitle}>Raise a dispute</Text>
                <ChipGroup options={DISPUTE_SUBJECTS} value={disputeSubject} onChange={setDisputeSubject} />
                <TextInput style={[styles.input, { marginTop: SPACING.sm }]} multiline value={disputeReason} onChangeText={setDisputeReason} placeholder="Explain what you disagree with" placeholderTextColor={COLORS.gray[400]} />
                <Button title="Submit dispute" variant="danger" onPress={dispute} loading={sending} disabled={!disputeReason.trim()} />
                <Button title="Cancel" variant="ghost" onPress={() => setDisputeOpen(false)} />
              </>
            ) : (
              <Button testID="incident-dispute" title="Dispute assessment, cost or responsibility" variant="outline" onPress={() => setDisputeOpen(true)} />
            )}
          </View>
        ) : null}

        <DetailCard title="History" right={`${(incident.updates ?? []).length}`}>
          {(incident.updates ?? []).map((u, i, all) => (
            <View key={u.id} style={styles.timelineRow}>
              <View style={styles.timelineRail}>
                <View style={styles.timelineDot} />
                {i < all.length - 1 ? <View style={styles.timelineLine} /> : null}
              </View>
              <View style={{ flex: 1, paddingBottom: SPACING.md }}>
                <Text style={styles.timelineTitle}>{humanize(u.action)}</Text>
                <Text style={styles.timelineMeta}>
                  {u.user?.name ?? 'System'} · {formatDateTime(u.created_at) ?? ''}
                </Text>
                {u.note ? <Text style={styles.timelineNote}>{u.note}</Text> : null}
              </View>
            </View>
          ))}
        </DetailCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: SPACING.md, paddingBottom: SPACING.xxl, gap: SPACING.md },
  hero: { overflow: 'hidden', backgroundColor: COLORS.primaryDark, borderRadius: RADIUS.lg, padding: SPACING.lg, ...SHADOWS.md },
  heroBadge: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.18)' },
  heroTitle: { fontFamily: FONTS.bold, fontSize: FONTS.size.xl, color: COLORS.white, marginTop: SPACING.sm },
  heroSub: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: 'rgba(255,255,255,0.9)', marginTop: 2 },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg + 4, padding: SPACING.md, gap: SPACING.sm + 2, ...SHADOWS.sm },
  cardAttention: { borderWidth: 1.5, borderColor: COLORS.red[300] },
  cardTitle: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  rowLabel: { flex: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight },
  rowValue: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.text },
  description: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.text, lineHeight: 20 },
  resolution: { backgroundColor: COLORS.green[50], borderRadius: RADIUS.md, padding: SPACING.sm },
  resolutionTitle: { fontFamily: FONTS.bold, fontSize: FONTS.size.sm, color: COLORS.green[700] },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  photo: { width: 80, height: 80, borderRadius: RADIUS.md, backgroundColor: COLORS.gray[100] },
  fileTile: { alignItems: 'center', justifyContent: 'center' },
  input: { ...FIELD, ...FIELD_MULTILINE, minHeight: 70, textAlignVertical: 'top' },
  sectionTitle: { fontFamily: FONTS.bold, fontSize: FONTS.size.xs, color: COLORS.textLight, textTransform: 'uppercase', letterSpacing: 1, marginTop: SPACING.sm },
  timelineRow: { flexDirection: 'row', gap: SPACING.sm },
  timelineRail: { width: 14, alignItems: 'center' },
  timelineDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.primary, marginTop: 5 },
  timelineLine: { flex: 1, width: 2, backgroundColor: COLORS.teal[100], marginTop: 2 },
  timelineTitle: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.text },
  timelineMeta: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.textLight },
  timelineNote: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.text, marginTop: 2 },
});
