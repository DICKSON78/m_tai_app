import React, { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../../src/api/client';
import AlertModal from '../../src/components/AlertModal';
import Button from '../../src/components/Button';
import Input from '../../src/components/Input';
import PhotoHeader from '../../src/components/auth/PhotoHeader';
import LocationSelect, { type Place } from '../../src/components/auth/LocationSelect';
import GoogleButton from '../../src/components/GoogleButton';
import { useAuthStore } from '../../src/store/authStore';
import { COLORS, FONTS, RADIUS, SPACING } from '../../src/constants/theme';

const VEHICLES = [
  { value: 'motorcycle', label: 'Boda boda', hint: 'Small parcels', icon: 'two-wheeler' as const },
  { value: 'tuktuk', label: 'Bajaji', hint: 'Light loads', icon: 'electric-rickshaw' as const },
  { value: 'car', label: 'Car', hint: 'Boxes and bags', icon: 'directions-car' as const },
  { value: 'pickup', label: 'Pickup', hint: 'Medium cargo', icon: 'airport-shuttle' as const },
  { value: 'truck', label: 'Truck (Lori)', hint: 'Heavy cargo', icon: 'local-shipping' as const },
  { value: 'bicycle', label: 'Bicycle', hint: 'Short trips', icon: 'directions-bike' as const },
];

const STEPS = [
  { title: 'Your account', subtitle: 'The details you will sign in with.', icon: 'person' as const },
  { title: 'Your vehicle', subtitle: 'So shops send you cargo that fits.', icon: 'local-shipping' as const },
  { title: 'Where you work', subtitle: 'You get load offers in this region first.', icon: 'place' as const },
];

export default function RegisterTransporterScreen() {
  const router = useRouter();
  const registerTransporter = useAuthStore((s) => s.registerTransporter);
  const addRole = useAuthStore((s) => s.addRole);
  const me = useAuthStore((s) => s.user);
  // mode=add: a signed-in customer/shop owner starts delivering on the same account (no account step).
  const adding = useLocalSearchParams<{ mode?: string }>().mode === 'add' && !!me;
  const first = adding ? 1 : 0;
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(first);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+255');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  // Signed up with Google: verified email, no password needed.
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [vehicle, setVehicle] = useState<string | null>(null);
  const [plate, setPlate] = useState('');
  const [region, setRegion] = useState<Place | null>(null);

  const clear = (k: string) => errors[k] && setErrors((e) => ({ ...e, [k]: '' }));

  const loadRegions = useCallback(async () => {
    const res = await api.get('/locations/regions');
    const rows = res.data?.data ?? res.data;
    return (Array.isArray(rows) ? rows : []).map((r: any) => ({ id: Number(r.id), name: String(r.name) }));
  }, []);

  const validate = (s: number) => {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (!name.trim()) e.name = 'Full name is required';
      if (!email.trim()) e.email = 'Email is required';
      if (!phone.trim() || phone.trim() === '+255') e.phone = 'Phone number is required';
      if (!googleToken && password.length < 8) e.password = 'Password must be at least 8 characters';
      if (!googleToken && password !== confirm) e.confirm = 'Passwords do not match';
    } else if (s === 1) {
      if (!vehicle) e.vehicle = 'Choose your vehicle';
    } else if (!region) {
      e.region = 'Choose your region';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = () => {
    if (!validate(step)) return;
    if (step < 2) setStep(step + 1);
    else void submit();
  };

  const back = () => {
    if (step > first) setStep(step - 1);
    else if (router.canGoBack()) router.back();
    else router.replace('/(auth)/register');
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      if (adding) {
        await addRole('transporter', { vehicle_type: vehicle ?? 'motorcycle', plate_number: plate.trim() || undefined, region: region?.name });
        router.replace('/(transporter)');
        return;
      }
      const otp = await registerTransporter({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password: googleToken ? undefined : password,
        password_confirmation: googleToken ? undefined : confirm,
        google_id_token: googleToken ?? undefined,
        vehicle_type: vehicle ?? 'motorcycle',
        plate_number: plate.trim() || undefined,
        region: region?.name,
      });
      if (otp) router.push('/(auth)/verify-otp');
      else router.replace('/(transporter)');
    } catch (err: any) {
      const data = err?.response?.data;
      const first = data?.errors ? (Object.values(data.errors)[0] as string[])?.[0] : null;
      setAlert(first || data?.message || 'Unable to connect. Please check your connection and try again.');
      const fields = data?.errors ? Object.keys(data.errors) : [];
      if (fields.some((f) => ['name', 'email', 'phone', 'password'].includes(f))) setStep(0);
    } finally {
      setSubmitting(false);
    }
  };

  const meta = STEPS[step];
  const icon = (n: keyof typeof MaterialIcons.glyphMap) => <MaterialIcons name={n} size={20} color={COLORS.gray[400]} />;
  const chosen = VEHICLES.find((v) => v.value === vehicle);

  return (
    <View style={styles.root}>
      <StatusBar hidden />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
          <PhotoHeader
            image="driver"
            height={250}
            eyebrow={adding ? `START DELIVERING · STEP ${step} OF 2` : `TRANSPORTER · STEP ${step + 1} OF 3`}
            title={meta.title}
            subtitle={meta.subtitle}
            onBack={back}
          />

          <View style={[styles.sheet, { paddingBottom: SPACING.xl + insets.bottom }]}>
            <View style={styles.stepper}>
              {STEPS.map((s, i) => (i < first ? null :
                <React.Fragment key={s.title}>
                  <View style={[styles.stepDot, i <= step && styles.stepDotOn]}>
                    <MaterialIcons name={i < step ? 'check' : s.icon} size={16} color={i <= step ? COLORS.white : COLORS.gray[400]} />
                  </View>
                  {i < STEPS.length - 1 ? <View style={[styles.stepLine, i < step && styles.stepLineOn]} /> : null}
                </React.Fragment>
              ))}
            </View>

            {step === 0 ? (
              <>
                <Input label="Fullname" value={name} onChangeText={(v) => { setName(v); clear('name'); }} placeholder="Your full name" error={errors.name} icon={icon('person-outline')} style={styles.field} />
                <Input label="Email" value={email} onChangeText={(v) => { setEmail(v); clear('email'); }} placeholder="you@example.com" keyboardType="email-address" error={errors.email} icon={icon('alternate-email')} editable={!googleToken} style={styles.field} />
                <Input label="Phone" value={phone} onChangeText={(v) => { setPhone(v); clear('phone'); }} placeholder="+255 7XX XXX XXX" keyboardType="phone-pad" error={errors.phone} icon={icon('phone')} style={styles.field} />
                {googleToken ? (
                  <View style={styles.googleLinked}>
                    <MaterialIcons name="verified" size={18} color={COLORS.primaryDark} />
                    <Text style={styles.googleLinkedText}>Signing up with Google · {email}</Text>
                    <TouchableOpacity onPress={() => setGoogleToken(null)} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}>
                      <Text style={styles.googleLinkedLink}>Use password</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <>
                  <Input label="Password" value={password} onChangeText={(v) => { setPassword(v); clear('password'); }} placeholder="Minimum 8 characters" secureTextEntry error={errors.password} icon={icon('lock')} style={styles.field} />
                  <Input label="Confirm Password" value={confirm} onChangeText={(v) => { setConfirm(v); clear('confirm'); }} placeholder="Re-enter your password" secureTextEntry error={errors.confirm} icon={icon('verified-user')} style={styles.field} />
                    <GoogleButton
                      label="Sign up with Google"
                      onToken={(t, p) => {
                        setGoogleToken(t);
                        if (p.email) setEmail(p.email);
                        if (p.name && !name.trim()) setName(p.name);
                        clear('email');
                        clear('password');
                        clear('confirm');
                      }}
                    />
                  </>
                )}
              </>
            ) : null}

            {step === 1 ? (
              <>
                <Text style={styles.label}>What do you drive?</Text>
                <View style={styles.vehicleGrid}>
                  {VEHICLES.map((v) => {
                    const on = vehicle === v.value;
                    return (
                      <TouchableOpacity
                        key={v.value}
                        testID={`vehicle-${v.value}`}
                        activeOpacity={0.85}
                        onPress={() => { setVehicle(v.value); clear('vehicle'); }}
                        style={[styles.vehicleCard, on && styles.vehicleCardOn]}
                      >
                        <View style={[styles.vehicleIcon, on && styles.vehicleIconOn]}>
                          <MaterialIcons name={v.icon} size={24} color={on ? COLORS.white : COLORS.primaryDark} />
                        </View>
                        <Text style={styles.vehicleLabel}>{v.label}</Text>
                        <Text style={styles.vehicleHint}>{v.hint}</Text>
                        {on ? (
                          <View style={styles.vehicleCheck}>
                            <MaterialIcons name="check" size={12} color={COLORS.white} />
                          </View>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {errors.vehicle ? <Text style={styles.error}>{errors.vehicle}</Text> : null}
                <Input
                  label="Plate number (optional)"
                  value={plate}
                  onChangeText={(v) => setPlate(v.toUpperCase())}
                  placeholder="e.g. T 123 ABC / MC 456 DEF"
                  icon={icon('pin')}
                  style={{ marginBottom: SPACING.md, marginTop: SPACING.md }}
                />
              </>
            ) : null}

            {step === 2 ? (
              <>
                <LocationSelect
                  testID="pick-region"
                  label="Region (Mkoa)"
                  icon="map"
                  placeholder="Choose the region you work in"
                  value={region}
                  load={loadRegions}
                  error={errors.region}
                  onChange={(p) => { setRegion(p); clear('region'); }}
                />
                <View style={styles.summary}>
                  <Text style={styles.summaryTitle}>Your transporter profile</Text>
                  <SummaryRow icon="person" text={name || '—'} />
                  <SummaryRow icon="phone" text={phone} />
                  <SummaryRow icon={chosen?.icon ?? 'local-shipping'} text={[chosen?.label, plate].filter(Boolean).join(' · ') || '—'} />
                  <SummaryRow icon="place" text={region?.name ?? 'Region not chosen yet'} />
                </View>
              </>
            ) : null}

            <Button
              title={step < 2 ? 'Continue' : 'Create transporter account'}
              onPress={next}
              loading={submitting}
              size="lg"
              style={{ marginTop: SPACING.lg }}
            />

            {adding ? null : (
              <View style={styles.footerRow}>
                <Text style={styles.footerText}>Already have an account? </Text>
                <TouchableOpacity onPress={() => router.replace('/(auth)/login')}>
                  <Text style={styles.footerLink}>Sign In</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <AlertModal
        visible={alert !== null}
        type="error"
        title="Registration Failed"
        message={alert ?? ''}
        confirmText="Try Again"
        onConfirm={() => setAlert(null)}
      />
    </View>
  );
}

function SummaryRow({ icon, text }: { icon: keyof typeof MaterialIcons.glyphMap; text: string }) {
  return (
    <View style={styles.summaryRow}>
      <MaterialIcons name={icon} size={16} color={COLORS.primaryDark} />
      <Text style={styles.summaryText} numberOfLines={1}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  googleLinked: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: COLORS.primary + '14', borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.md },
  googleLinkedText: { flex: 1, fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.text },
  googleLinkedLink: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.primary },
  root: { flex: 1, backgroundColor: COLORS.background },
  sheet: {
    flex: 1,
    marginTop: -28,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: COLORS.background,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xl,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.lg, paddingHorizontal: SPACING.md },
  stepDot: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.gray[100], alignItems: 'center', justifyContent: 'center' },
  stepDotOn: { backgroundColor: COLORS.primary },
  stepLine: { flex: 1, height: 3, borderRadius: 2, backgroundColor: COLORS.gray[200], marginHorizontal: 6 },
  stepLineOn: { backgroundColor: COLORS.primary },
  field: { marginBottom: SPACING.md },
  label: { fontSize: FONTS.size.sm, fontFamily: FONTS.semibold, color: COLORS.text, marginBottom: SPACING.sm },
  error: { marginTop: 6, fontSize: FONTS.size.xs, color: COLORS.red[500], fontFamily: FONTS.regular },
  vehicleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  vehicleCard: {
    width: '31.5%',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    paddingHorizontal: 6,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: COLORS.gray[200],
    backgroundColor: COLORS.white,
  },
  vehicleCardOn: { borderColor: COLORS.primary, backgroundColor: COLORS.teal[50] },
  vehicleIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  vehicleIconOn: { backgroundColor: COLORS.primary },
  vehicleLabel: { fontSize: FONTS.size.sm, fontFamily: FONTS.bold, color: COLORS.text, textAlign: 'center' },
  vehicleHint: { fontSize: 11, fontFamily: FONTS.regular, color: COLORS.textLight, textAlign: 'center', marginTop: 1 },
  vehicleCheck: { position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: 9, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  summary: { padding: SPACING.md, borderRadius: RADIUS.lg, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.gray[100], gap: 8 },
  summaryTitle: { fontSize: FONTS.size.sm, fontFamily: FONTS.bold, color: COLORS.text, marginBottom: 2 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  summaryText: { flex: 1, fontSize: FONTS.size.sm, fontFamily: FONTS.medium, color: COLORS.textLight },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: SPACING.lg },
  footerText: { fontSize: FONTS.size.md, fontFamily: FONTS.regular, color: COLORS.textLight },
  footerLink: { fontSize: FONTS.size.md, fontFamily: FONTS.semibold, color: COLORS.primary },
});
