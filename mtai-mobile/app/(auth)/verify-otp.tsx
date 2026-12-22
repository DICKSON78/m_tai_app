import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import Button from '../../src/components/Button';
import PhotoHeader from '../../src/components/auth/PhotoHeader';
import OtpCodeInput from '../../src/components/auth/OtpCodeInput';
import { useAuthStore } from '../../src/store/authStore';
import { COLORS, FONTS, RADIUS, SPACING } from '../../src/constants/theme';

/** 6-digit email code: confirms a new account's email, or a sign-in on a new/shared device. */
export default function VerifyOtpScreen() {
  const router = useRouter();
  const pending = useAuthStore((s) => s.pendingOtp);
  const verifyOtp = useAuthStore((s) => s.verifyOtp);
  const resendOtp = useAuthStore((s) => s.resendOtp);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [wait, setWait] = useState(pending?.resend_in ?? 60);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  if (!pending) return <Redirect href="/(auth)/login" />;

  const isNewAccount = pending.purpose === 'verify';

  const submit = async (value = code) => {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError('');
    try {
      const home = pending.home ?? '/';
      await verifyOtp(value);
      router.replace(home as any);
    } catch (e: any) {
      setError(e?.response?.data?.errors?.code?.[0] || e?.response?.data?.message || e?.message || 'That code is not correct.');
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError('');
    setNotice('');
    try {
      setWait(await resendOtp());
      setNotice('A new code is on its way.');
    } catch (e: any) {
      setError(e?.response?.data?.errors?.code?.[0] || e?.response?.data?.message || 'Could not send a new code.');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <PhotoHeader
            image="service"
            height={260}
            eyebrow={isNewAccount ? 'CONFIRM YOUR EMAIL' : 'TWO-STEP SIGN IN'}
            title="Enter your code"
            subtitle={`We sent a 6-digit code to ${pending.email}. It expires in ${Math.round(pending.expires_in / 60)} minutes.`}
            onBack={() => router.replace('/(auth)/login')}
          />
          <View style={styles.content}>
            <View style={styles.hint}>
              <MaterialIcons name={isNewAccount ? 'mark-email-read' : 'verified-user'} size={20} color={COLORS.primaryDark} />
              <Text style={styles.hintText}>
                {isNewAccount
                  ? 'Confirm your email to finish creating your account.'
                  : 'This is a new device for your account. Enter the code to keep your account safe.'}
              </Text>
            </View>

            <OtpCodeInput value={code} onChange={(v) => { setCode(v); setError(''); }} onComplete={submit} error={!!error} />
            {error ? <Text style={styles.error}>{error}</Text> : notice ? <Text style={styles.notice}>{notice}</Text> : null}

            <Button testID="otp-verify" title="Verify" onPress={() => submit()} loading={busy} disabled={code.length !== 6} size="lg" style={styles.submit} />

            <View style={styles.resendRow}>
              <Text style={styles.muted}>Didn't get it? Check spam, or </Text>
              {wait > 0 ? (
                <Text style={styles.muted}>resend in {wait}s</Text>
              ) : (
                <TouchableOpacity testID="otp-resend" onPress={resend} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}>
                  <Text style={styles.link}>resend code</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  content: { flex: 1, padding: SPACING.lg, paddingTop: SPACING.xl, marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: COLORS.background, gap: SPACING.md },
  hint: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'center', backgroundColor: COLORS.primary + '14', borderRadius: RADIUS.md, padding: SPACING.md },
  hintText: { flex: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.text, lineHeight: 20 },
  error: { fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.error, textAlign: 'center' },
  notice: { fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.primaryDark, textAlign: 'center' },
  submit: { marginTop: SPACING.sm },
  resendRow: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' },
  muted: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.textLight },
  link: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.primary },
});
