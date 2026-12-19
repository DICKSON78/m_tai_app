import i18n from '../i18n';
import React, { useEffect, useRef } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { useDialogStore, type DialogTone } from '../store/dialogStore';

const TONES: Record<DialogTone, { icon: keyof typeof MaterialIcons.glyphMap; bg: string; color: string; button: string }> = {
  info: { icon: 'info-outline', bg: COLORS.teal[50], color: COLORS.primaryDark, button: COLORS.primaryDark },
  success: { icon: 'check-circle', bg: COLORS.teal[50], color: COLORS.primaryDark, button: COLORS.primaryDark },
  warning: { icon: 'warning-amber', bg: '#FFF4E5', color: '#B45309', button: COLORS.primaryDark },
  error: { icon: 'error-outline', bg: COLORS.red[50], color: COLORS.red[700], button: COLORS.primaryDark },
  confirm: { icon: 'help-outline', bg: COLORS.teal[50], color: COLORS.primaryDark, button: COLORS.primaryDark },
  danger: { icon: 'delete-outline', bg: COLORS.red[50], color: COLORS.red[700], button: COLORS.red[500] },
};

/** Renders queued dialogs from useDialogStore. Mount once at the app root. */
export default function DialogHost() {
  const current = useDialogStore((s) => s.queue[0]);
  const resolve = useDialogStore((s) => s.resolve);
  const scale = useRef(new Animated.Value(0.92)).current;

  useEffect(() => {
    if (!current) return;
    scale.setValue(0.92);
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, friction: 7, tension: 90 }).start();
  }, [current?.id, scale]);

  if (!current) return null;
  const tone = TONES[current.tone];
  const isConfirm = !!current.cancelText;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => resolve(false)}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => resolve(false)} accessibilityLabel="Close dialog" />
        <Animated.View style={[styles.card, { transform: [{ scale }] }]} testID="app-dialog">
          <View style={[styles.iconCircle, { backgroundColor: tone.bg }]}>
            <MaterialIcons name={current.icon ?? tone.icon} size={30} color={tone.color} />
          </View>
          <Text style={styles.title}>{i18n.t(current.title)}</Text>
          {current.message ? <Text style={styles.message}>{i18n.t(current.message)}</Text> : null}
          {current.details?.length ? (
            <View style={styles.details}>
              {current.details.map((d, i) => (
                <View key={i} style={[styles.detailRow, i > 0 && styles.detailDivider]}>
                  {d.icon ? <MaterialIcons name={d.icon} size={18} color={COLORS.primaryDark} /> : null}
                  <View style={{ flex: 1 }}>
                    {d.label ? <Text style={styles.detailLabel}>{d.label}</Text> : null}
                    <Text style={styles.detailValue}>{d.value}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          <View style={styles.actions}>
            {isConfirm ? (
              <TouchableOpacity testID="dialog-cancel" style={styles.cancel} onPress={() => resolve(false)} activeOpacity={0.8}>
                <Text style={styles.cancelText}>{i18n.t(current.cancelText ?? '')}</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              testID="dialog-confirm"
              style={[styles.confirm, { backgroundColor: tone.button }]}
              onPress={() => resolve(true)}
              activeOpacity={0.85}
              accessibilityRole="button"
            >
              <Text style={styles.confirmText}>{i18n.t(current.confirmText)}</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', alignItems: 'center', padding: SPACING.xl },
  card: { width: '100%', maxWidth: 380, backgroundColor: COLORS.white, borderRadius: 20, padding: SPACING.lg, alignItems: 'center', ...SHADOWS.lg },
  iconCircle: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginBottom: SPACING.md },
  title: { fontFamily: FONTS.bold, fontSize: FONTS.size.xl, color: COLORS.text, textAlign: 'center' },
  message: { fontFamily: FONTS.regular, fontSize: FONTS.size.md, color: COLORS.textLight, textAlign: 'center', lineHeight: 21, marginTop: SPACING.xs },
  details: { alignSelf: 'stretch', backgroundColor: COLORS.gray[50], borderRadius: RADIUS.md, paddingHorizontal: SPACING.md, marginTop: SPACING.md },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingVertical: SPACING.sm + 2 },
  detailDivider: { borderTopWidth: 1, borderTopColor: COLORS.gray[200] },
  detailLabel: { fontFamily: FONTS.medium, fontSize: FONTS.size.xs, color: COLORS.textLight },
  detailValue: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  actions: { flexDirection: 'row', alignSelf: 'stretch', gap: SPACING.sm, marginTop: SPACING.lg },
  cancel: { flex: 1, height: 48, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.gray[300], alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  confirm: { flex: 1, height: 48, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  confirmText: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.white },
});
