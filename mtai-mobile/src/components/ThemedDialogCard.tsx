import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Gradient from './transport/Gradient';
import { COLORS, FONTS, RADIUS, SPACING } from '../constants/theme';

export type DialogCardTone = 'info' | 'success' | 'warning' | 'error' | 'confirm' | 'danger';

const TONES: Record<DialogCardTone, { colors: string[]; icon: keyof typeof MaterialIcons.glyphMap; accent: string; button: string }> = {
  info: { colors: ['#00D4AA', '#0E7C66', '#073B35'], icon: 'info-outline', accent: COLORS.primaryDark, button: COLORS.primary },
  success: { colors: ['#00D4AA', '#0E7C66', '#073B35'], icon: 'check-circle', accent: COLORS.primaryDark, button: COLORS.primary },
  confirm: { colors: ['#00D4AA', '#0E7C66', '#073B35'], icon: 'help-outline', accent: COLORS.primaryDark, button: COLORS.primary },
  warning: { colors: ['#FCD34D', '#F59E0B', '#B45309'], icon: 'priority-high', accent: '#B45309', button: COLORS.primary },
  error: { colors: ['#FCA5A5', '#EF4444', '#991B1B'], icon: 'error-outline', accent: COLORS.red[700], button: COLORS.primary },
  danger: { colors: ['#FCA5A5', '#EF4444', '#991B1B'], icon: 'delete-outline', accent: COLORS.red[700], button: COLORS.red[500] },
};

/** Sign-out / exit prompts get the teal look and a logout icon whatever tone the caller passed. */
const EXIT_RE = /exit|log ?out|sign ?out|toka/i;

/**
 * The app's dialog: gradient band with the icon in a white medallion, centred
 * title and message, then a full-width pill action with a quiet cancel below.
 */
export default function ThemedDialogCard({
  tone = 'info',
  icon,
  title,
  message,
  children,
  confirmText,
  cancelText,
  onConfirm,
  onCancel,
  testID,
}: {
  tone?: DialogCardTone;
  icon?: keyof typeof MaterialIcons.glyphMap;
  title: string;
  message?: string;
  children?: React.ReactNode;
  confirmText: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel?: () => void;
  testID?: string;
}) {
  const isExit = EXIT_RE.test(title);
  const t = TONES[isExit ? 'confirm' : tone] ?? TONES.info;
  const iconName = icon ?? (isExit ? 'logout' : t.icon);

  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    enter.setValue(0);
    Animated.spring(enter, { toValue: 1, useNativeDriver: true, friction: 7, tension: 80 }).start();
  }, [title, enter]);

  return (
    <Animated.View
      testID={testID}
      style={[
        styles.card,
        {
          opacity: enter,
          transform: [
            { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
            { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
          ],
        },
      ]}
    >
      <View style={styles.band}>
        <Gradient colors={t.colors} angle="diagonal" />
        <View style={[styles.bubble, styles.bubbleOne]} />
        <View style={[styles.bubble, styles.bubbleTwo]} />
      </View>
      <View style={styles.medallion}>
        <View style={[styles.medallionInner, { backgroundColor: `${t.accent}14` }]}>
          <MaterialIcons name={iconName} size={32} color={t.accent} />
        </View>
      </View>

      <View style={styles.body}>
        <Text style={styles.title}>{title}</Text>
        {message ? <Text style={styles.message}>{message}</Text> : null}
        {children}

        <TouchableOpacity
          testID="dialog-confirm"
          style={[styles.confirm, { backgroundColor: t.button }]}
          onPress={onConfirm}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <Text style={styles.confirmText}>{confirmText}</Text>
        </TouchableOpacity>
        {cancelText && onCancel ? (
          <TouchableOpacity testID="dialog-cancel" style={styles.cancel} onPress={onCancel} activeOpacity={0.7}>
            <Text style={styles.cancelText}>{cancelText}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </Animated.View>
  );
}

const BAND = 92;
const MEDALLION = 78;

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.white,
    borderRadius: 28,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.25,
    shadowRadius: 30,
    elevation: 16,
  },
  band: { height: BAND, overflow: 'hidden' },
  bubble: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)' },
  bubbleOne: { width: 150, height: 150, right: -40, top: -70 },
  bubbleTwo: { width: 90, height: 90, left: -25, bottom: -45 },
  medallion: {
    alignSelf: 'center',
    marginTop: -MEDALLION / 2,
    width: MEDALLION,
    height: MEDALLION,
    borderRadius: MEDALLION / 2,
    backgroundColor: COLORS.white,
    padding: 6,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 6,
  },
  medallionInner: { flex: 1, borderRadius: MEDALLION / 2, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, paddingBottom: SPACING.md, alignItems: 'center' },
  title: { fontFamily: FONTS.bold, fontSize: 20, color: COLORS.text, textAlign: 'center' },
  message: {
    fontFamily: FONTS.regular,
    fontSize: FONTS.size.md,
    color: COLORS.textLight,
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 6,
  },
  confirm: {
    alignSelf: 'stretch',
    height: 52,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.lg,
  },
  confirmText: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.white, letterSpacing: 0.3 },
  cancel: { alignSelf: 'stretch', height: 46, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  cancelText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.gray[500] },
});
