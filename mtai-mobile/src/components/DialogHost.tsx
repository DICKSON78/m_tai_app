import i18n from '../i18n';
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SPACING } from '../constants/theme';
import { useDialogStore } from '../store/dialogStore';
import ThemedDialogCard from './ThemedDialogCard';

/** Renders queued dialogs from useDialogStore. Mount once at the app root. */
export default function DialogHost() {
  const current = useDialogStore((s) => s.queue[0]);
  const resolve = useDialogStore((s) => s.resolve);
  if (!current) return null;
  const isConfirm = !!current.cancelText;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => resolve(false)}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => resolve(false)} accessibilityLabel="Close dialog" />
        <ThemedDialogCard
          testID="app-dialog"
          tone={current.tone}
          icon={current.icon}
          title={i18n.t(current.title)}
          message={current.message ? i18n.t(current.message) : undefined}
          confirmText={i18n.t(current.confirmText)}
          cancelText={isConfirm ? i18n.t(current.cancelText ?? '') : undefined}
          onConfirm={() => resolve(true)}
          onCancel={isConfirm ? () => resolve(false) : undefined}
        >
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
        </ThemedDialogCard>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(5,8,20,0.55)', justifyContent: 'center', alignItems: 'center', padding: SPACING.xl },
  details: { alignSelf: 'stretch', backgroundColor: COLORS.background, borderRadius: RADIUS.lg, paddingHorizontal: SPACING.md, marginTop: SPACING.md },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingVertical: SPACING.sm + 2 },
  detailDivider: { borderTopWidth: 1, borderTopColor: COLORS.gray[200] },
  detailLabel: { fontFamily: FONTS.medium, fontSize: FONTS.size.xs, color: COLORS.textLight },
  detailValue: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
});
