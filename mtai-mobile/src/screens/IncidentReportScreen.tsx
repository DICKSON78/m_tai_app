import React, { useEffect, useMemo, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import api from '../api/client';
import { appendAsset, postMultipart } from '../api/upload';
import Button from '../components/Button';
import ChipGroup from '../components/ChipGroup';
import Header from '../components/Header';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { useAuthStore } from '../store/authStore';
import { showMessage } from '../utils/dialog';
import { CARGO_DAMAGE, CARGO_STATUSES, INCIDENT_TYPES, VEHICLE_CONDITIONS, extractErrorMessage } from '../utils/transport';
import { FIELD, FIELD_MULTILINE } from '../constants/inputStyle';

type IncidentType = (typeof INCIDENT_TYPES)[number]['key'];
type CargoStatus = (typeof CARGO_STATUSES)[number]['key'];

/**
 * Transport spec §3/§9: one dynamic incident form for drivers, customers and
 * witnesses. Submitting records the report only; nothing is shifted, charged
 * or decided automatically.
 */
export default function IncidentReportScreen() {
  const params = useLocalSearchParams<{ deliveryId?: string }>();
  const deliveryId = params.deliveryId ? String(params.deliveryId) : '';
  const role = useAuthStore((s) => s.user?.role);

  const [reference, setReference] = useState(deliveryId);
  const [type, setType] = useState<IncidentType>('breakdown');
  const [vehicleCondition, setVehicleCondition] = useState<number | null>(null);
  const [cargoDamage, setCargoDamage] = useState<number | null>(null);
  const [cargoStatus, setCargoStatus] = useState<CargoStatus>('unknown');
  const [vehicleId, setVehicleId] = useState('');
  const [location, setLocation] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [description, setDescription] = useState('');
  const [policeRef, setPoliceRef] = useState('');
  const [photos, setPhotos] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const showVehicle = type === 'accident' || type === 'breakdown';
  const showPolice = type === 'theft' || type === 'accident';

  useEffect(() => {
    // Default the vehicle identifier to the driver's registered plate.
    if (role !== 'transporter') return;
    api.get('/transporter/profile')
      .then((res) => {
        const plate = res.data?.plate_number ?? res.data?.vehicle_plate;
        if (plate) setVehicleId((v) => v || String(plate));
      })
      .catch(() => undefined);
  }, [role]);

  const captureLocation = async () => {
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        showMessage('Location unavailable', 'Type the location description instead.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
    } catch {
      showMessage('Location unavailable', 'Type the location description instead.');
    } finally {
      setLocating(false);
    }
  };

  const pickPhotos = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 10 - photos.length,
      quality: 0.7,
    });
    if (!result.canceled) setPhotos((p) => [...p, ...result.assets].slice(0, 10));
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!deliveryId && !reference.trim()) next.reference = 'Enter the delivery number or order code.';
    if (!location.trim() && !coords) next.location = 'Add a location description or use GPS.';
    if (type === 'other' && !description.trim()) next.description = 'Describe what happened.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    if (submitting || !validate()) return;
    setSubmitting(true);
    try {
      const form = new FormData();
      if (!deliveryId) form.append('delivery_reference', reference.trim());
      form.append('incident_type', type);
      form.append('cargo_status', cargoStatus);
      if (cargoDamage !== null) form.append('cargo_condition_percent', String(cargoDamage));
      if (showVehicle && vehicleCondition !== null) form.append('vehicle_condition_percent', String(vehicleCondition));
      if (vehicleId.trim()) form.append('vehicle_identifier', vehicleId.trim());
      if (location.trim()) form.append('location', location.trim());
      if (coords) {
        form.append('latitude', String(coords.latitude));
        form.append('longitude', String(coords.longitude));
      }
      if (description.trim()) form.append('description', description.trim());
      if (showPolice && policeRef.trim()) form.append('police_reference', policeRef.trim());
      for (let i = 0; i < photos.length; i++) await appendAsset(form, 'evidence[]', photos[i], i);

      const path = deliveryId ? `/deliveries/${deliveryId}/incidents` : '/incidents';
      const res = await postMultipart<{ incident?: { id: number; reference_no?: string } }>(path, form);
      const ref = res.data?.incident?.reference_no ?? '';
      showMessage('Report received', `${ref ? ref + ' — ' : ''}M TAI will review it. No automatic action was taken.`, () => {
        if (res.data?.incident?.id) {
          router.replace({ pathname: './incident-detail', params: { id: String(res.data.incident.id) } });
        } else {
          router.back();
        }
      });
    } catch (error) {
      showMessage('Could not submit report', extractErrorMessage(error, 'Please check the form and try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const typeOptions = useMemo(
    () => INCIDENT_TYPES.map((t) => ({ key: t.key, label: t.label, icon: t.icon as keyof typeof MaterialIcons.glyphMap })),
    [],
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title="Report an incident" subtitle={deliveryId ? `Delivery #${deliveryId}` : 'Incident Reporting'} onBack={() => router.back()} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.notice}>
            <MaterialIcons name="info-outline" size={18} color={COLORS.primaryDark} />
            <Text style={styles.noticeText}>
              This is an initial report. You don't need to know the cause or who is responsible. M TAI reviews every report before any action.
            </Text>
          </View>

          {!deliveryId ? (
            <Section title="Delivery">
              <Field label="Delivery number or order code" error={errors.reference}>
                <TextInput testID="incident-reference" style={styles.input} value={reference} onChangeText={setReference} placeholder="e.g. 1024 or TXN-…" placeholderTextColor={COLORS.gray[400]} autoCapitalize="characters" />
              </Field>
            </Section>
          ) : null}

          <Section title="What happened?">
            <ChipGroup options={typeOptions} value={type} onChange={setType} testIDPrefix="incident-type" />
          </Section>

          {showVehicle ? (
            <Section title="Vehicle condition" hint="Select the condition as a percentage (100% = good, lower = more damage).">
              <ChipGroup
                options={[
                  { key: 100, label: '100% Good' },
                  { key: 75, label: '75% Minor damage' },
                  { key: 50, label: '50% Damaged' },
                  { key: 25, label: '25% Severe damage' },
                  { key: -1, label: 'Not yet known' },
                ]}
                value={vehicleCondition === null ? -1 : vehicleCondition}
                onChange={(v) => setVehicleCondition(v === -1 ? null : (v as number))}
                testIDPrefix="vehicle"
              />
            </Section>
          ) : null}

          <Section title="Cargo">
            <Text style={styles.label}>Cargo status</Text>
            <ChipGroup options={CARGO_STATUSES} value={cargoStatus} onChange={setCargoStatus} testIDPrefix="cargo-status" />
            <Text style={[styles.label, { marginTop: SPACING.md }]}>Cargo damage</Text>
            <ChipGroup
              options={[
                { key: 0, label: '0% No damage' },
                { key: 25, label: '25% Light' },
                { key: 50, label: '50% Half damaged' },
                { key: 75, label: '75% Heavy damage' },
                { key: 100, label: '100% Total loss' },
                { key: -1, label: 'Not yet known' },
              ]}
              value={cargoDamage === null ? -1 : cargoDamage}
              onChange={(v) => setCargoDamage(v === -1 ? null : (v as number))}
              testIDPrefix="cargo-damage"
            />
          </Section>

          <Section title="Where">
            <TouchableOpacity testID="incident-gps" style={styles.gpsButton} onPress={captureLocation} activeOpacity={0.8}>
              <MaterialIcons name={coords ? 'my-location' : 'location-searching'} size={18} color={COLORS.primaryDark} />
              <Text style={styles.gpsText}>
                {locating ? 'Getting location…' : coords ? `GPS pinned (${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)})` : 'Use my GPS location'}
              </Text>
            </TouchableOpacity>
            <Field label="Location description" error={errors.location}>
              <TextInput testID="incident-location" style={styles.input} value={location} onChangeText={setLocation} placeholder="Road, town or landmark" placeholderTextColor={COLORS.gray[400]} />
            </Field>
            <Field label="Vehicle number / identifier">
              <TextInput testID="incident-vehicle" style={styles.input} value={vehicleId} onChangeText={setVehicleId} placeholder="e.g. T123 ABC, or 'not available'" placeholderTextColor={COLORS.gray[400]} autoCapitalize="characters" />
            </Field>
          </Section>

          <Section title="Details">
            <Field label={type === 'other' ? 'Description (required)' : 'Description'} error={errors.description}>
              <TextInput testID="incident-description" style={[styles.input, styles.textArea]} value={description} onChangeText={setDescription} placeholder="Describe what happened" placeholderTextColor={COLORS.gray[400]} multiline />
            </Field>
            {showPolice ? (
              <Field label="Police reference (if any)">
                <TextInput style={styles.input} value={policeRef} onChangeText={setPoliceRef} placeholder="Optional" placeholderTextColor={COLORS.gray[400]} />
              </Field>
            ) : null}
          </Section>

          <Section title="Evidence" hint="Photos of the vehicle, cargo or documents (up to 10).">
            <View style={styles.photoRow}>
              {photos.map((p, i) => (
                <TouchableOpacity key={`${p.uri}-${i}`} onPress={() => setPhotos((all) => all.filter((_, j) => j !== i))}>
                  <Image source={{ uri: p.uri }} style={styles.photo} />
                  <View style={styles.photoRemove}>
                    <MaterialIcons name="close" size={12} color={COLORS.white} />
                  </View>
                </TouchableOpacity>
              ))}
              {photos.length < 10 ? (
                <TouchableOpacity testID="incident-add-photo" style={styles.addPhoto} onPress={pickPhotos} activeOpacity={0.8}>
                  <MaterialIcons name="add-a-photo" size={22} color={COLORS.primaryDark} />
                </TouchableOpacity>
              ) : null}
            </View>
          </Section>

          <Button testID="incident-submit" title="Submit report" onPress={submit} loading={submitting} size="lg" style={styles.submit} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <View style={{ marginTop: SPACING.sm }}>{children}</View>
    </View>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: SPACING.sm }}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: SPACING.md, paddingBottom: SPACING.xxl },
  notice: {
    flexDirection: 'row', gap: SPACING.sm, padding: SPACING.md, borderRadius: RADIUS.lg,
    backgroundColor: COLORS.teal[50], marginBottom: SPACING.md,
  },
  noticeText: { flex: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.text, lineHeight: 18 },
  section: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: SPACING.md, marginBottom: SPACING.md, ...SHADOWS.sm },
  sectionTitle: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.text },
  hint: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.textLight, marginTop: 2 },
  label: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.textLight, marginBottom: 6 },
  input: { ...FIELD },
  textArea: { ...FIELD_MULTILINE, minHeight: 90, textAlignVertical: 'top' },
  error: { color: COLORS.error, fontFamily: FONTS.medium, fontSize: FONTS.size.xs, marginTop: 4 },
  gpsButton: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, padding: SPACING.sm + 2,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.teal[100], backgroundColor: COLORS.teal[50],
  },
  gpsText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.primaryDark, flexShrink: 1 },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  photo: { width: 72, height: 72, borderRadius: RADIUS.md, backgroundColor: COLORS.gray[100] },
  photoRemove: {
    position: 'absolute', top: 4, right: 4, width: 18, height: 18, borderRadius: 9,
    backgroundColor: 'rgba(15,23,42,0.7)', alignItems: 'center', justifyContent: 'center',
  },
  addPhoto: {
    width: 72, height: 72, borderRadius: RADIUS.md, borderWidth: 1.5, borderStyle: 'dashed',
    borderColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.teal[50],
  },
  submit: { marginTop: SPACING.sm },
});
