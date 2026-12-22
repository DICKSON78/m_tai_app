import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import AlertModal from '../../src/components/AlertModal';
import Input from '../../src/components/Input';
import Button from '../../src/components/Button';
import GoogleButton from '../../src/components/GoogleButton';
import { useAuthStore } from '../../src/store/authStore';
import { COLORS, SPACING, FONTS, RADIUS } from '../../src/constants/theme';
import PhotoHeader from '../../src/components/auth/PhotoHeader';

type RoleOption = {
  key: 'customer' | 'owner' | 'driver';
  icon: keyof typeof MaterialIcons.glyphMap;
  title: string;
  text: string;
};

const ROLES: RoleOption[] = [
  { key: 'customer', icon: 'shopping-bag', title: 'Customer', text: 'Buy from shops near you and track your orders.' },
  { key: 'owner', icon: 'storefront', title: 'Business Owner', text: 'List your business so customers in your area find you.' },
  { key: 'driver', icon: 'local-shipping', title: 'Transporter', text: 'Carry cargo, get nearby loads and see your earnings.' },
];

function RoleChooser({ onCustomer }: { onCustomer: () => void }) {
  const router = useRouter();
  const pick = (key: RoleOption['key']) => {
    if (key === 'customer') onCustomer();
    else if (key === 'owner') router.push('/(auth)/register-shop');
    else router.push('/(auth)/register-transporter');
  };
  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <StatusBar hidden />
      <ScrollView contentContainerStyle={styles.scrollContent} bounces={false}>
        <PhotoHeader
          image="service"
          height={270}
          eyebrow="JOIN M-TAI"
          title="How will you use M-TAI?"
          subtitle="Pick an account type. You can sign in to the same account later."
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/onboarding'))}
        />
        <View style={styles.formSection}>
          {ROLES.map((r) => (
            <TouchableOpacity
              key={r.key}
              testID={`role-${r.key}`}
              activeOpacity={0.88}
              onPress={() => pick(r.key)}
              style={styles.roleCard}
            >
              <View style={styles.roleIconTile}>
                <MaterialIcons name={r.icon} size={28} color={COLORS.primaryDark} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.roleTitle}>{r.title}</Text>
                <Text style={styles.roleText}>{r.text}</Text>
              </View>
              <View style={styles.roleGo}>
                <MaterialIcons name="arrow-forward" size={18} color={COLORS.primaryDark} />
              </View>
            </TouchableOpacity>
          ))}

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <TouchableOpacity hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }} onPress={() => router.replace('/(auth)/login')}>
              <Text style={styles.loginText}>Sign In</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export default function RegisterScreen() {
  const router = useRouter();
  const register = useAuthStore((state) => state.register);

  const [role, setRole] = useState<null | 'customer'>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+255');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [alertError, setAlertError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const clearError = (field: string) => {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const handleRegister = async () => {
    const nextErrors: Record<string, string> = {};
    if (!name.trim()) nextErrors.name = 'Full name is required';
    if (!email.trim()) nextErrors.email = 'Email is required';
    if (!phone.trim() || phone.trim() === '+255') nextErrors.phone = 'Phone number is required';
    if (!password) nextErrors.password = 'Password is required';
    else if (password.length < 8) nextErrors.password = 'Password must be at least 8 characters';
    if (!confirmPassword) nextErrors.confirmPassword = 'Please confirm your password';
    else if (password !== confirmPassword) nextErrors.confirmPassword = 'Passwords do not match';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});

    setSubmitting(true);
    try {
      const otp = await register({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        password_confirmation: confirmPassword,
      });
      if (otp) router.push('/(auth)/verify-otp');
      else router.replace('/');
    } catch (err: any) {
      const message =
        err?.response?.data?.message ||
        (err?.response?.status === 422
          ? 'Validation failed. Please check your input.'
          : 'Unable to connect. Please check your connection and try again.');
      setAlertError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const iconColor = COLORS.gray[400];

  if (role === null) {
    return <RoleChooser onCustomer={() => setRole('customer')} />;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <StatusBar hidden />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          <PhotoHeader
            image="checkout"
            height={260}
            eyebrow="CUSTOMER ACCOUNT"
            title="Create your account"
            subtitle="Shop from trusted stores and track every order."
            onBack={() => setRole(null)}
          />

          <View style={styles.formSection}>
            <Input
              label="Fullname"
              value={name}
              onChangeText={(text) => {
                setName(text);
                clearError('name');
              }}
              placeholder="John Doe"
              error={errors.name}
              icon={<MaterialIcons name="person-outline" size={20} color={iconColor} />}
              style={styles.fieldSpacing}
            />

            <Input
              label="Email"
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                clearError('email');
              }}
              placeholder="you@example.com"
              keyboardType="email-address"
              error={errors.email}
              icon={<MaterialIcons name="alternate-email" size={20} color={iconColor} />}
              style={styles.fieldSpacing}
            />

            <Input
              label="Phone"
              value={phone}
              onChangeText={(text) => {
                setPhone(text);
                clearError('phone');
              }}
              placeholder="+255 7XX XXX XXX"
              keyboardType="phone-pad"
              error={errors.phone}
              icon={<MaterialIcons name="phone" size={20} color={iconColor} />}
              style={styles.fieldSpacing}
            />

            <Input
              label="Password"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                clearError('password');
              }}
              placeholder="Minimum 8 characters"
              secureTextEntry
              error={errors.password}
              icon={<MaterialIcons name="lock" size={20} color={iconColor} />}
              style={styles.fieldSpacing}
            />

            <Input
              label="Confirm Password"
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                clearError('confirmPassword');
              }}
              placeholder="Re-enter your password"
              secureTextEntry
              error={errors.confirmPassword}
              icon={<MaterialIcons name="verified-user" size={20} color={iconColor} />}
              style={styles.fieldSpacing}
            />

            <Button
              title="Create Account"
              onPress={handleRegister}
              loading={submitting}
              size="lg"
              style={styles.submitButton}
            />

            <GoogleButton />

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Already have an account? </Text>
              <TouchableOpacity
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                onPress={() => router.back()}
              >
                <Text style={styles.loginText}>Sign In</Text>
              </TouchableOpacity>
            </View>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <AlertModal
        visible={alertError !== null}
        type="error"
        title="Registration Failed"
        message={alertError ?? ''}
        confirmText="Try Again"
        onConfirm={() => setAlertError(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  brandSection: {
    alignItems: 'center',
    paddingTop: SPACING.xl + SPACING.lg,
    paddingBottom: SPACING.lg,
  },
  logoBadge: {
    width: 64,
    height: 64,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.teal[50],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  logoTextRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logo: {
    fontSize: FONTS.size.xxl + 4,
    fontFamily: FONTS.bold,
    letterSpacing: 2,
    color: COLORS.text,
  },
  logoAccent: {
    color: COLORS.primary,
  },
  tagline: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
    marginTop: SPACING.xs + 2,
  },
  formSection: {
    flex: 1,
    marginTop: -28,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: COLORS.background,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.xl,
  },
  welcomeTitle: {
    textAlign: 'center',
    fontSize: FONTS.size.xxl - 2,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  welcomeSubtitle: {
    textAlign: 'center',
    fontSize: FONTS.size.md,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
    marginTop: SPACING.xs + 2,
    marginBottom: SPACING.xl,
  },
  fieldSpacing: {
    marginBottom: SPACING.md,
  },
  submitButton: {
    marginTop: SPACING.lg,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: SPACING.lg,
  },
  footerText: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
  },
  loginText: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.semibold,
    color: COLORS.primary,
  },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.gray[100],
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  roleIconTile: {
    width: 60,
    height: 60,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.teal[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleTitle: { fontSize: FONTS.size.lg, fontFamily: FONTS.bold, color: COLORS.text },
  roleText: { marginTop: 2, fontSize: FONTS.size.sm, lineHeight: 19, fontFamily: FONTS.regular, color: COLORS.textLight },
  roleGo: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
  },
  driverText: {
    color: COLORS.primaryDark,
    fontSize: FONTS.size.md,
    fontFamily: FONTS.semibold,
  },
});
