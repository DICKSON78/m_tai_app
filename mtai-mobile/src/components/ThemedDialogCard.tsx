import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, FONTS, SPACING } from '../constants/theme';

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
      <View style={styles.top}>
        <View style={[styles.iconTile, { backgroundColor: `${t.accent}14`, borderColor: `${t.accent}26` }]}>
          <MaterialIcons name={iconName} size={26} color={t.accent} />
        </View>
        {onCancel ? (
          <TouchableOpacity testID="dialog-close" style={styles.close} onPress={onCancel} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <MaterialIcons name="close" size={18} color={COLORS.gray[500]} />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.body}>
        <Text style={styles.title}>{title}</Text>
        {message ? <Text style={styles.message}>{message}</Text> : null}
        {children}
      </View>

      <View style={styles.actions}>
        {cancelText && onCancel ? (
          <TouchableOpacity testID="dialog-cancel" style={styles.cancel} onPress={onCancel} activeOpacity={0.7} accessibilityRole="button">
            <Text style={styles.cancelText}>{cancelText}</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          testID="dialog-confirm"
          style={[styles.confirm, { backgroundColor: t.button, shadowColor: t.button }]}
          onPress={onConfirm}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <Text style={styles.confirmText}>{confirmText}</Text>
          {isExit ? <MaterialIcons name="arrow-forward" size={18} color={COLORS.white} style={{ marginLeft: 6 }} /> : null}
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.white,
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.22,
    shadowRadius: 30,
    elevation: 16,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
  },
  iconTile: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.gray[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.md },
  title: { fontFamily: FONTS.bold, fontSize: 19, color: COLORS.text },
  message: {
    fontFamily: FONTS.regular,
    fontSize: FONTS.size.md,
    color: COLORS.textLight,
    lineHeight: 21,
    marginTop: 6,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.sm + 2,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.lg,
  },
  cancel: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.gray[200],
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.secondary },
  confirm: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 4,
  },
  confirmText: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.white, letterSpacing: 0.2 },
});
