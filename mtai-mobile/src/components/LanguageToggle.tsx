import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import api from '../api/client';
import { setLanguage, type Lang } from '../i18n';
import { useAuthStore } from '../store/authStore';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';

const LANGS: { code: Lang; label: string; native: string }[] = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'sw', label: 'Swahili', native: 'Kiswahili' },
];

function useLanguage() {
  const { i18n } = useTranslation();
  const current: Lang = i18n.language === 'sw' ? 'sw' : 'en';
  const signedIn = useAuthStore((s) => !!s.user);
  const choose = async (lng: Lang) => {
    if (lng === current) return;
    await setLanguage(lng);
    if (signedIn) api.post('/language/switch', { locale: lng }).catch(() => {});
  };
  return { current, choose };
}

/** Sheet listing the languages; the current one is ticked. */
function LanguageSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { current, choose } = useLanguage();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={sheet.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={sheet.card} testID="language-sheet">
          <View style={sheet.head}>
            <View style={sheet.headIcon}>
              <MaterialIcons name="translate" size={22} color={COLORS.primaryDark} />
            </View>
            <Text style={sheet.title}>{t('Language')}</Text>
          </View>
          {LANGS.map((l) => {
            const on = l.code === current;
            return (
              <TouchableOpacity
                key={l.code}
                testID={`language-${l.code}`}
                style={[sheet.row, on && sheet.rowOn]}
                activeOpacity={0.8}
                onPress={async () => {
                  await choose(l.code);
                  onClose();
                }}
              >
                <View style={[sheet.code, on && sheet.codeOn]}>
                  <Text style={[sheet.codeText, on && sheet.codeTextOn]}>{l.code.toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={sheet.native}>{l.native}</Text>
                  <Text style={sheet.label}>{l.label}</Text>
                </View>
                <MaterialIcons
                  name={on ? 'radio-button-checked' : 'radio-button-unchecked'}
                  size={22}
                  color={on ? COLORS.primary : COLORS.gray[300]}
                />
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </Modal>
  );
}

/**
 * Language button: a translate icon (with the current code) that opens a small
 * sheet to pick English or Kiswahili. The choice is also saved on the account
 * so API messages follow it on every device.
 * `compact` is the round icon button used over photos (onboarding, sign-in).
 */
export default function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { current } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <TouchableOpacity
        testID="language-toggle"
        accessibilityLabel="Change language"
        activeOpacity={0.8}
        onPress={() => setOpen(true)}
        style={compact ? styles.glass : styles.pill}
      >
        <MaterialIcons name="translate" size={compact ? 18 : 16} color={compact ? COLORS.white : COLORS.primaryDark} />
        <Text style={compact ? styles.glassText : styles.pillText}>
          {compact ? current.toUpperCase() : current === 'sw' ? 'Kiswahili' : 'English'}
        </Text>
        {!compact ? <MaterialIcons name="expand-more" size={18} color={COLORS.gray[400]} /> : null}
      </TouchableOpacity>
      <LanguageSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  glass: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  glassText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.white, letterSpacing: 0.5 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 10,
    paddingRight: 6,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.teal[50],
  },
  pillText: { fontFamily: FONTS.semibold, fontSize: 12, color: COLORS.primaryDark },
});

const sheet = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(5,8,20,0.5)', justifyContent: 'center', padding: SPACING.xl },
  card: { backgroundColor: COLORS.white, borderRadius: 24, padding: SPACING.lg, ...SHADOWS.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.md },
  headIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.text },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.sm + 4,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: COLORS.gray[100],
    marginTop: SPACING.sm,
  },
  rowOn: { borderColor: COLORS.primary, backgroundColor: COLORS.teal[50] },
  code: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.gray[100], alignItems: 'center', justifyContent: 'center' },
  codeOn: { backgroundColor: COLORS.primary },
  codeText: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.gray[500] },
  codeTextOn: { color: COLORS.white },
  native: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  label: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.textLight },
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
