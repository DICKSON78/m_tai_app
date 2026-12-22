import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { googleIdToken, GoogleSignInCancelled } from '../auth/googleSignIn';
import { useAuthStore } from '../store/authStore';
import { showMessage } from '../utils/dialog';
import { COLORS, FONTS, RADIUS, SPACING } from '../constants/theme';

function GoogleLogo({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <Path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </Svg>
  );
}

/** "Continue with Google" (Web: Firebase popup · Android: native account picker). */
/** Name/email from a Google ID token, to prefill a sign-up form (the server verifies the token itself). */
function profileFrom(idToken: string): { name?: string; email?: string } {
  try {
    const part = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '='))
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join(''),
    );
    const claims = JSON.parse(json);
    return { name: claims.name, email: claims.email };
  } catch {
    return {};
  }
}

export default function GoogleButton({
  label = 'Continue with Google',
  onToken,
}: {
  label?: string;
  /** Sign-up forms: hand back the Google token + profile instead of signing in. */
  onToken?: (idToken: string, profile: { name?: string; email?: string }) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle);
  const [busy, setBusy] = useState(false);

  const onPress = async () => {
    setBusy(true);
    try {
      const idToken = await googleIdToken();
      if (onToken) {
        onToken(idToken, profileFrom(idToken));
        return;
      }
      await loginWithGoogle(idToken);
      router.replace('/');
    } catch (e: any) {
      if (e instanceof GoogleSignInCancelled) return;
      const msg = e?.response?.data?.errors?.id_token?.[0] || e?.response?.data?.message || e?.message || 'Please try again.';
      showMessage('Google sign-in failed', msg, undefined, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <View style={styles.dividerRow}>
        <View style={styles.line} />
        <Text style={styles.or}>{t('or')}</Text>
        <View style={styles.line} />
      </View>
      <TouchableOpacity testID="google-signin" style={styles.button} onPress={onPress} disabled={busy} activeOpacity={0.85} accessibilityRole="button">
        {busy ? <ActivityIndicator color={COLORS.secondary} /> : <GoogleLogo />}
        <Text style={styles.text}>{t(label)}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: SPACING.md },
  line: { flex: 1, height: 1, backgroundColor: COLORS.gray[200] },
  or: { marginHorizontal: SPACING.sm, color: COLORS.gray[400], fontFamily: FONTS.medium, fontSize: 13 },
  button: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    height: 52, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.gray[200], backgroundColor: COLORS.white,
  },
  text: { fontFamily: FONTS.semibold, fontSize: 15, color: COLORS.secondary },
});
