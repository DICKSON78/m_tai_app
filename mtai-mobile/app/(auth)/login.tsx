import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import AlertModal from '../../src/components/AlertModal';
import Input from '../../src/components/Input';
import Button from '../../src/components/Button';
import GoogleButton from '../../src/components/GoogleButton';
import LanguageToggle from '../../src/components/LanguageToggle';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../src/store/authStore';
import { COLORS, SPACING, FONTS, RADIUS } from '../../src/constants/theme';
import PhotoHeader from '../../src/components/auth/PhotoHeader';

export default function LoginScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const login = useAuthStore((state) => state.login);

  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // Unticked = Guest Device: nothing persisted, auto sign-out after 10 min idle.
  const [rememberDevice, setRememberDevice] = useState(true);
  const [alertError, setAlertError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ login?: string; password?: string }>({});

  const handleLogin = async () => {
    const nextErrors: { login?: string; password?: string } = {};
    if (!loginId.trim()) nextErrors.login = 'Email or phone number is required';
    if (!password) nextErrors.password = 'Password is required';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});

    setSubmitting(true);
    try {
      const otp = await login(loginId.trim(), password, { guestDevice: !rememberDevice });
      if (otp) router.push('/(auth)/verify-otp');
      else router.replace('/');
    } catch (err: any) {
      const message =
        err?.response?.data?.message ||
        (err?.response?.status === 401 || err?.response?.status === 422
          ? 'Invalid credentials. Please try again.'
          : 'Unable to connect. Please check your connection and try again.');
      setAlertError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = () => {
    router.push('/(auth)/forgot-password');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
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
            image="shop"
            height={290}
            eyebrow={t('Marketplace at your fingertips').toUpperCase()}
            title={t('Welcome back')}
            subtitle={t('Sign in to continue shopping and tracking your orders')}
            onBack={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/onboarding'))}
            right={<LanguageToggle compact />}
          />

          {/* Form */}
          <View style={styles.formSection}>
            <Input
              label={t('Email or Phone')}
              value={loginId}
              onChangeText={(text) => {
                setLoginId(text);
                if (errors.login) setErrors((prev) => ({ ...prev, login: undefined }));
              }}
              placeholder="you@example.com or 07XX XXX XXX"
              keyboardType="email-address"
              error={errors.login}
              icon={<MaterialIcons name="alternate-email" size={20} color={COLORS.gray[400]} />}
              style={styles.fieldSpacing}
            />

            <Input
              label={t('Password')}
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              }}
              placeholder={t('Enter your password')}
              secureTextEntry
              error={errors.password}
              icon={<MaterialIcons name="lock-outline" size={20} color={COLORS.gray[400]} />}
              style={styles.fieldSpacing}
            />

            <View style={styles.optionsRow}>
              <TouchableOpacity
                testID="remember-device-toggle"
                style={styles.rememberRow}
                onPress={() => setRememberDevice((v) => !v)}
                activeOpacity={0.8}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: rememberDevice }}
              >
                <View style={[styles.checkBox, rememberDevice && styles.checkBoxOn]}>
                  {rememberDevice ? <MaterialIcons name="check" size={14} color={COLORS.white} /> : null}
                </View>
                <Text style={styles.rememberText}>{t('Remember device')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleForgotPassword} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={styles.forgotText}>{t('Forgot Password?')}</Text>
              </TouchableOpacity>
            </View>

            <Button
              title={t('Sign In')}
              onPress={handleLogin}
              loading={submitting}
              size="lg"
              style={styles.submitButton}
            />

            <GoogleButton />

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>{t('New to M-TAI?')} </Text>
              <TouchableOpacity hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }} onPress={() => router.push('/(auth)/register')}>
                <Text style={styles.registerText}>{t('Create an account')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <AlertModal
        visible={alertError !== null}
        type="error"
        title={t('Login Failed')}
        message={alertError ?? ''}
        confirmText={t('Try Again')}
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
  forgotWrap: {
    alignSelf: 'flex-end',
    marginTop: -SPACING.xs,
  },
  forgotText: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.semibold,
    color: COLORS.primaryDark,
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
  optionsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACING.xs, marginBottom: SPACING.lg },
  rememberRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkBox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: '#A7EBDC', backgroundColor: COLORS.white, justifyContent: 'center', alignItems: 'center' },
  checkBoxOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  rememberText: { fontFamily: FONTS.medium, fontSize: 14, color: COLORS.secondary },
  registerText: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.semibold,
    color: COLORS.primary,
  },
});
