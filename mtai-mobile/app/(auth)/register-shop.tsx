import React, { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../../src/api/client';
import BottomSheet from '../../src/components/BottomSheet';
import { SheetIcon } from '../../src/components/details/DetailKit';
import AlertModal from '../../src/components/AlertModal';
import Button from '../../src/components/Button';
import ChipGroup from '../../src/components/ChipGroup';
import Input from '../../src/components/Input';
import PhotoHeader from '../../src/components/auth/PhotoHeader';
import LocationSelect, { type Place } from '../../src/components/auth/LocationSelect';
import GoogleButton from '../../src/components/GoogleButton';
import { useAuthStore } from '../../src/store/authStore';
import { COLORS, FONTS, RADIUS, SPACING } from '../../src/constants/theme';

const CATEGORIES = [
  'Groceries & Retail',
  'Fashion & Clothing',
  'Electronics',
  'Hardware & Building',
  'Pharmacy & Health',
  'Beauty & Cosmetics',
  'Food & Restaurant',
  'Agriculture',
  'Wholesale',
  'Other',
].map((c) => ({ key: c, label: c }));

const BUSINESS_TYPES = [
  { key: 'sole_proprietor', label: 'Sole proprietor' },
  { key: 'partnership', label: 'Partnership' },
  { key: 'limited_company', label: 'Limited company' },
  { key: 'corporation', label: 'Corporation' },
  { key: 'other', label: 'Other' },
];

// Same two seller types as the web sign-up (Individual Seller / Business Seller).
type SellerType = 'individual' | 'business';
const SELLER_TYPES: { key: SellerType; title: string; text: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { key: 'individual', title: 'Individual Seller', text: 'Sell as a person without a registered business entity.', icon: 'person' },
  { key: 'business', title: 'Business Seller', text: 'Sell under a registered business entity (company, partnership).', icon: 'business' },
];

const STEPS = [
  { title: 'Your account', subtitle: 'The owner who signs in to manage the shop.', icon: 'person' as const },
  { title: 'Your shop', subtitle: 'How customers will see your shop on M-TAI.', icon: 'storefront' as const },
  { title: 'Shop location', subtitle: 'Customers nearby find you by region, district and street.', icon: 'place' as const },
];

const toPlaces = (rows: unknown): Place[] =>
  (Array.isArray(rows) ? rows : []).map((r: any) => ({ id: Number(r.id), name: String(r.name) }));

export default function RegisterShopScreen() {
  const router = useRouter();
  const registerSeller = useAuthStore((s) => s.registerSeller);
  const addRole = useAuthStore((s) => s.addRole);
  const me = useAuthStore((s) => s.user);
  // mode=add: a signed-in customer/driver opens a shop on the same account (no account step).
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

  const [sellerType, setSellerType] = useState<SellerType | null>(null);
  const [typeSheet, setTypeSheet] = useState(true);
  const [shopName, setShopName] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [businessType, setBusinessType] = useState<string | null>('sole_proprietor');

  const [region, setRegion] = useState<Place | null>(null);
  const [district, setDistrict] = useState<Place | null>(null);
  const [ward, setWard] = useState<Place | null>(null);
  const [street, setStreet] = useState<Place | null>(null);
  const [landmark, setLandmark] = useState('');

  const clear = (k: string) => errors[k] && setErrors((e) => ({ ...e, [k]: '' }));

  const loadRegions = useCallback(async () => toPlaces((await api.get('/locations/regions')).data), []);
  const loadDistricts = useCallback(
    async () => toPlaces((await api.get('/locations/districts', { params: { region_id: region?.id } })).data),
    [region?.id]
  );
  const loadWards = useCallback(
    async () => toPlaces((await api.get('/locations/wards', { params: { district_id: district?.id } })).data),
    [district?.id]
  );
  const loadStreets = useCallback(
    async () => (ward?.id ? toPlaces((await api.get('/locations/streets', { params: { ward_id: ward.id } })).data) : []),
    [ward?.id]
  );

  const validate = (s: number) => {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (!name.trim()) e.name = 'Full name is required';
      if (!email.trim()) e.email = 'Email is required';
      if (!phone.trim() || phone.trim() === '+255') e.phone = 'Phone number is required';
      if (!googleToken && password.length < 8) e.password = 'Password must be at least 8 characters';
      if (!googleToken && password !== confirm) e.confirm = 'Passwords do not match';
    } else if (s === 1) {
      if (sellerType === 'business' && !shopName.trim()) e.shopName = 'Business name is required';
      if (!category) e.category = 'Choose what you sell';
    } else {
      if (!region) e.region = 'Choose a region';
      if (!district) e.district = 'Choose a district';
      if (!ward) e.ward = 'Choose a ward';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = () => {
    if (!sellerType) return setTypeSheet(true);
    if (!validate(step)) return;
    if (step < 2) setStep(step + 1);
    else void submit();
  };

  const pickType = (t: SellerType) => {
    setSellerType(t);
    if (t === 'individual') setBusinessType('sole_proprietor');
    clear('shopName');
    setTypeSheet(false);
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
        await addRole('business_owner', {
          business_name: shopName.trim() || `${me?.name ?? ''}'s Business`.trim(),
          business_type: sellerType === 'individual' ? 'sole_proprietor' : businessType ?? 'sole_proprietor',
          business_category: category,
          region: region?.name,
          district: district?.name,
          ward: ward?.name,
          street: street?.name || undefined,
          road: landmark.trim() || undefined,
        });
        router.replace('/(owner)');
        return;
      }
      const otp = await registerSeller({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password: googleToken ? undefined : password,
        password_confirmation: googleToken ? undefined : confirm,
        google_id_token: googleToken ?? undefined,
        // Same defaults as the web: an individual's shop is "<name>'s Business", sole proprietor.
        business_name: shopName.trim() || `${name.trim()}'s Business`,
        business_type: sellerType === 'individual' ? 'sole_proprietor' : businessType ?? 'sole_proprietor',
        business_category: category,
        region: region?.name,
        district: district?.name,
        ward: ward?.name,
        street: street?.name || undefined,
        road: landmark.trim() || undefined,
      });
      if (otp) router.push('/(auth)/verify-otp');
      else router.replace('/');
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

  return (
    <View style={styles.root}>
      <StatusBar hidden />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
          <PhotoHeader
            image="stock"
            height={250}
            eyebrow={adding ? `OPEN A SHOP · STEP ${step} OF 2` : `SHOP OWNER · STEP ${step + 1} OF 3`}
            title={meta.title}
            subtitle={meta.subtitle}
            onBack={back}
          />

          <View style={[styles.sheet, { paddingBottom: SPACING.xl + insets.bottom }]}>
            <View style={styles.stepper}>
              {STEPS.map((s, i) => (i < first ? null :
                <React.Fragment key={s.title}>
                  <View style={[styles.stepDot, i <= step && styles.stepDotOn]}>
                    {i < step ? (
                      <MaterialIcons name="check" size={16} color={COLORS.white} />
                    ) : (
                      <MaterialIcons name={s.icon} size={16} color={i === step ? COLORS.white : COLORS.gray[400]} />
                    )}
                  </View>
                  {i < STEPS.length - 1 ? <View style={[styles.stepLine, i < step && styles.stepLineOn]} /> : null}
                </React.Fragment>
              ))}
            </View>

            {sellerType ? (
              <TouchableOpacity style={styles.typeChip} onPress={() => setTypeSheet(true)} testID="seller-type-change">
                <MaterialIcons name={sellerType === 'business' ? 'business' : 'person'} size={18} color={COLORS.primaryDark} />
                <Text style={styles.typeChipText}>
                  Selling as <Text style={styles.typeChipStrong}>{sellerType === 'business' ? 'Business Seller' : 'Individual Seller'}</Text>
                </Text>
                <Text style={styles.googleLinkedLink}>Change</Text>
              </TouchableOpacity>
            ) : null}

            {step === 0 ? (
              <>
                <Input label="Fullname" value={name} onChangeText={(v) => { setName(v); clear('name'); }} placeholder="Owner's full name" error={errors.name} icon={icon('person-outline')} style={styles.field} />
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
                <Input
                  label={sellerType === 'business' ? 'Business name' : 'Shop name (optional)'}
                  value={shopName}
                  onChangeText={(v) => { setShopName(v); clear('shopName'); }}
                  placeholder={sellerType === 'business' ? 'e.g. Mama Asha Supermarket Ltd' : `e.g. ${(name.trim() || me?.name || 'Asha').split(' ')[0]}'s Business`}
                  error={errors.shopName}
                  icon={icon(sellerType === 'business' ? 'business' : 'storefront')}
                  style={styles.field}
                />
                <Text style={styles.label}>What do you sell?</Text>
                <ChipGroup options={CATEGORIES} value={category} onChange={(v) => { setCategory(v); clear('category'); }} testIDPrefix="shop-category" />
                {errors.category ? <Text style={styles.error}>{errors.category}</Text> : null}
                {sellerType === 'business' ? (
                  <>
                    <Text style={[styles.label, { marginTop: SPACING.lg }]}>Business type</Text>
                    <ChipGroup options={BUSINESS_TYPES} value={businessType} onChange={setBusinessType} testIDPrefix="business-type" />
                  </>
                ) : null}
              </>
            ) : null}

            {step === 2 ? (
              <>
                <LocationSelect
                  testID="pick-region"
                  label="Region (Mkoa)"
                  icon="map"
                  placeholder="Choose region"
                  value={region}
                  load={loadRegions}
                  error={errors.region}
                  onChange={(p) => { setRegion(p); setDistrict(null); setWard(null); setStreet(null); clear('region'); }}
                />
                <LocationSelect
                  testID="pick-district"
                  label="District (Wilaya)"
                  icon="location-city"
                  placeholder={region ? 'Choose district' : 'Choose a region first'}
                  disabled={!region}
                  value={district}
                  load={loadDistricts}
                  error={errors.district}
                  onChange={(p) => { setDistrict(p); setWard(null); setStreet(null); clear('district'); }}
                />
                <LocationSelect
                  testID="pick-ward"
                  label="Ward (Kata)"
                  icon="holiday-village"
                  placeholder={district ? 'Choose ward' : 'Choose a district first'}
                  disabled={!district}
                  value={ward}
                  load={loadWards}
                  error={errors.ward}
                  onChange={(p) => { setWard(p); setStreet(null); clear('ward'); }}
                />
                <LocationSelect
                  testID="pick-street"
                  label="Street (Mtaa)"
                  icon="signpost"
                  placeholder={ward ? 'Choose or type your street' : 'Choose a ward first'}
                  disabled={!ward}
                  value={street}
                  load={loadStreets}
                  allowCustom
                  onChange={setStreet}
                />
                <Input label="Landmark or road (optional)" value={landmark} onChangeText={setLandmark} placeholder="e.g. Opposite the bus stand" icon={icon('near-me')} style={styles.field} />

                {region && district && ward ? (
                  <View style={styles.preview}>
                    <MaterialIcons name="visibility" size={18} color={COLORS.primaryDark} />
                    <Text style={styles.previewText}>
                      Customers will see: {[street?.name, ward.name, district.name, region.name].filter(Boolean).join(', ')}
                    </Text>
                  </View>
                ) : null}
              </>
            ) : null}

            <Button
              title={step < 2 ? 'Continue' : 'Create shop account'}
              onPress={next}
              loading={submitting}
              size="lg"
              style={{ marginTop: SPACING.lg }}
            />

            {adding ? null : <View style={styles.footerRow}>
              <Text style={styles.footerText}>Already have an account? </Text>
              <TouchableOpacity onPress={() => router.replace('/(auth)/login')}>
                <Text style={styles.footerLink}>Sign In</Text>
              </TouchableOpacity>
            </View>}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <BottomSheet
        visible={typeSheet}
        onClose={() => {
          setTypeSheet(false);
          if (!sellerType) back();
        }}
        title="How do you sell?"
        subtitle="Choose your seller type to get started"
        leading={<SheetIcon icon="storefront" />}
        testID="seller-type-sheet"
      >
        <View style={styles.typeBody}>
        {SELLER_TYPES.map((t) => {
          const on = sellerType === t.key;
          return (
            <TouchableOpacity key={t.key} style={[styles.typeCard, on && styles.typeCardOn]} onPress={() => pickType(t.key)} activeOpacity={0.85} testID={`seller-type-${t.key}`}>
              <View style={styles.typeIcon}>
                <MaterialIcons name={t.icon} size={24} color={COLORS.primaryDark} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.typeTitle}>{t.title}</Text>
                <Text style={styles.typeText}>{t.text}</Text>
              </View>
              <MaterialIcons name={on ? 'check-circle' : 'chevron-right'} size={22} color={on ? COLORS.primary : COLORS.gray[400]} />
            </TouchableOpacity>
          );
        })}
        </View>
      </BottomSheet>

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

const styles = StyleSheet.create({
  googleLinked: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: COLORS.primary + '14', borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.md },
  googleLinkedText: { flex: 1, fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.text },
  googleLinkedLink: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.primary },
  root: { flex: 1, backgroundColor: COLORS.background },
  typeChip: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: COLORS.teal[50], borderRadius: RADIUS.md, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, marginBottom: SPACING.md },
  typeChipText: { flex: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.text },
  typeChipStrong: { fontFamily: FONTS.semibold, color: COLORS.primaryDark },
  typeBody: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm },
  typeCard: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, padding: SPACING.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.gray[200], backgroundColor: COLORS.white, marginBottom: SPACING.md },
  typeCardOn: { borderColor: COLORS.primary, backgroundColor: COLORS.teal[50] },
  typeIcon: { width: 48, height: 48, borderRadius: RADIUS.md, backgroundColor: COLORS.primary + '1A', alignItems: 'center', justifyContent: 'center' },
  typeTitle: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  typeText: { marginTop: 2, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, lineHeight: 18, color: COLORS.textLight },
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
  preview: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.teal[50],
  },
  previewText: { flex: 1, fontSize: FONTS.size.sm, lineHeight: 19, fontFamily: FONTS.medium, color: COLORS.primaryDark },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: SPACING.lg },
  footerText: { fontSize: FONTS.size.md, fontFamily: FONTS.regular, color: COLORS.textLight },
  footerLink: { fontSize: FONTS.size.md, fontFamily: FONTS.semibold, color: COLORS.primary },
});
