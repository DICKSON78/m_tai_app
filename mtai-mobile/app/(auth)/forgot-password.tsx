import { useEffect, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import AlertModal from '../../src/components/AlertModal';
import Input from '../../src/components/Input';
import Button from '../../src/components/Button';
import { COLORS, SPACING, FONTS, RADIUS } from '../../src/constants/theme';
import api from '../../src/api/client';
import PhotoHeader from '../../src/components/auth/PhotoHeader';
import OtpCodeInput from '../../src/components/auth/OtpCodeInput';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [masked, setMasked] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [wait, setWait] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [alert, setAlert] = useState<{ type: 'error' | 'success'; message: string; done?: boolean } | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const sendCode = async () => {
    if (!email.trim()) {
      setAlert({ type: 'error', message: 'Please enter your email address' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/forgot-password', { email: email.trim() });
      setMasked(res.data?.email || email.trim());
      setWait(Number(res.data?.resend_in ?? 60));
      setStep('code');
    } catch (e: any) {
      setAlert({ type: 'error', message: e?.response?.data?.errors?.email?.[0] || e?.response?.data?.message || 'Could not send the code. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    if (step === 'email') return sendCode();
    if (code.length !== 6) return setAlert({ type: 'error', message: 'Enter the 6-digit code from your email.' });
    if (password.length < 6) return setAlert({ type: 'error', message: 'Your new password needs at least 6 characters.' });
    if (password !== confirm) return setAlert({ type: 'error', message: 'The passwords do not match.' });
    setSubmitting(true);
    try {
      await api.post('/reset-password', { email: email.trim(), code, password, password_confirmation: confirm });
      setAlert({ type: 'success', message: 'Your password has been changed. You can now sign in.', done: true });
    } catch (e: any) {
      const errs = e?.response?.data?.errors;
      setAlert({ type: 'error', message: errs?.code?.[0] || errs?.password?.[0] || e?.response?.data?.message || 'Could not reset your password.' });
    } finally {
      setSubmitting(false);
    }
  };

  const confirmSent = () => {
    const done = alert?.done;
    setAlert(null);
    if (done) router.replace('/(auth)/login');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <PhotoHeader
            image="service"
            height={260}
            eyebrow="ACCOUNT HELP"
            title="Reset Password"
            subtitle="Enter your email address and we will send you a 6-digit code to reset your password."
            onBack={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/login'))}
          />
          <View style={styles.content}>
            {step === 'email' ? (
              <Input
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder="Enter your email"
                keyboardType="email-address"
                icon={<Text style={styles.inputIcon}>@</Text>}
              />
            ) : (
              <>
                <Text style={styles.subtitle}>Enter the 6-digit code we sent to {masked}, then choose a new password.</Text>
                <OtpCodeInput value={code} onChange={setCode} testID="reset-code" />
                <View style={{ height: SPACING.md }} />
                <Input label="New password" value={password} onChangeText={setPassword} placeholder="At least 6 characters" secureTextEntry />
                <Input label="Confirm new password" value={confirm} onChangeText={setConfirm} placeholder="Type it again" secureTextEntry />
                <View style={styles.resendRow}>
                  {wait > 0 ? (
                    <Text style={styles.subtitle}>Resend code in {wait}s</Text>
                  ) : (
                    <TouchableOpacity onPress={sendCode} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}>
                      <Text style={styles.backText}>Resend code</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </>
            )}

            <Button
              testID="reset-submit"
              title={step === 'email' ? 'Send Code' : 'Reset Password'}
              onPress={handleSubmit}
              loading={submitting}
              size="lg"
              style={styles.submitButton}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <AlertModal
        visible={alert !== null}
        type={alert?.type === 'success' ? 'success' : 'error'}
        title={alert?.type === 'success' ? 'Password changed' : 'Error'}
        message={alert?.message ?? ''}
        confirmText="OK"
        onConfirm={confirmSent}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  content: { flex: 1, padding: SPACING.lg, paddingTop: SPACING.xl, marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: COLORS.background },
  backButton: { marginBottom: SPACING.xl },
  backText: { color: COLORS.primary, fontSize: FONTS.size.sm, fontFamily: FONTS.semibold },
  headerSection: { marginBottom: SPACING.xl },
  title: {
    fontSize: FONTS.size.xl,
    fontFamily: FONTS.bold,
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  subtitle: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
    lineHeight: 20,
    marginBottom: SPACING.md,
    textAlign: 'center',
  },
  inputIcon: { fontSize: 16 },
  resendRow: { alignItems: 'center', marginTop: SPACING.sm },
  submitButton: { marginTop: SPACING.lg },
});