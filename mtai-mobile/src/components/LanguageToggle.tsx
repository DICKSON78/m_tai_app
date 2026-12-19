import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import api from '../api/client';
import { setLanguage, type Lang } from '../i18n';
import { useAuthStore } from '../store/authStore';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';

/** EN | SW switch. Also saved on the account so API messages follow it on every device. */
export default function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { i18n } = useTranslation();
  const current: Lang = i18n.language === 'sw' ? 'sw' : 'en';
  const signedIn = useAuthStore((s) => !!s.user);

  const choose = async (lng: Lang) => {
    if (lng === current) return;
    await setLanguage(lng);
    if (signedIn) api.post('/language/switch', { locale: lng }).catch(() => {});
  };

  return (
    <View style={[styles.wrap, compact && styles.compact]} testID="language-toggle">
      {(['en', 'sw'] as Lang[]).map((l) => (
        <TouchableOpacity key={l} onPress={() => choose(l)} style={[styles.opt, current === l && styles.on]} accessibilityLabel={l === 'en' ? 'English' : 'Kiswahili'}>
          <Text style={[styles.text, current === l && styles.textOn]}>{compact ? l.toUpperCase() : l === 'en' ? 'English' : 'Kiswahili'}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', backgroundColor: COLORS.gray[100], borderRadius: RADIUS.full, padding: 3, alignSelf: 'flex-start' },
  compact: { alignSelf: 'flex-end' },
  opt: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: RADIUS.full },
  on: { backgroundColor: COLORS.white },
  text: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.gray[500] },
  textOn: { color: COLORS.secondary, fontFamily: FONTS.semibold },
});

/** A settings row: "Language  [English | Kiswahili]". */
export function LanguageRow({ style }: { style?: StyleProp<ViewStyle> }) {
  const { t } = useTranslation();
  return (
    <View style={[rowStyles.row, style]} testID="language-row">
      <View style={rowStyles.icon}>
        <MaterialIcons name="translate" size={20} color={COLORS.primaryDark} />
      </View>
      <Text style={rowStyles.label}>{t('Language')}</Text>
      <LanguageToggle />
    </View>
  );
}

const rowStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.white, borderRadius: RADIUS.lg, paddingHorizontal: 14, paddingVertical: 12, marginHorizontal: SPACING.lg, marginTop: SPACING.md, ...SHADOWS.sm },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, fontFamily: FONTS.medium, fontSize: 14, color: COLORS.secondary },
});
