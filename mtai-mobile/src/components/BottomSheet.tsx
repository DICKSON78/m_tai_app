import React, { useCallback, useEffect, useRef } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, FONTS, SPACING } from '../constants/theme';

interface Props {
  /** Modal mode only: whether the sheet is shown. */
  visible?: boolean;
  /**
   * 'modal' (default) wraps the sheet in an RN Modal; 'route' draws it as the
   * whole screen of a transparent-modal route, over the screen below it.
   */
  mode?: 'modal' | 'route';
  onClose: () => void;
  title: string;
  subtitle?: string;
  /** Left of the title, e.g. a shop avatar. */
  leading?: React.ReactNode;
  /** Pinned under the scroll area (actions). */
  footer?: React.ReactNode;
  children: React.ReactNode;
  testID?: string;
  /** testID of the round close button (default "sheet-close"). */
  closeTestID?: string;
  contentStyle?: ViewStyle;
}

const SCREEN_H = Dimensions.get('window').height;

/** Slide-up sheet: dimmed backdrop (tap to close), handle, header, body, footer. */
export default function BottomSheet({
  visible = true,
  mode = 'modal',
  onClose,
  title,
  subtitle,
  leading,
  footer,
  children,
  testID,
  closeTestID = 'sheet-close',
}: Props) {
  const insets = useSafeAreaInsets();
  const slide = useRef(new Animated.Value(SCREEN_H)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);

  useEffect(() => {
    if (!visible) return;
    closing.current = false;
    slide.setValue(SCREEN_H);
    fade.setValue(0);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.spring(slide, { toValue: 0, damping: 22, stiffness: 220, mass: 0.9, useNativeDriver: true }),
    ]).start();
  }, [visible, slide, fade]);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    Animated.parallel([
      Animated.timing(fade, { toValue: 0, duration: 180, useNativeDriver: true }),
      Animated.timing(slide, { toValue: SCREEN_H, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]).start(() => onClose());
  }, [fade, slide, onClose]);

  const sheet = (
    <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined} testID={testID}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: fade }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        style={[styles.sheet, { maxHeight: SCREEN_H - insets.top - 24, transform: [{ translateY: slide }] }]}
      >
        <View style={styles.handle} />
        <View style={styles.head}>
          {leading}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={styles.subtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          <TouchableOpacity onPress={close} style={styles.close} hitSlop={8} testID={closeTestID} accessibilityLabel="Close">
            <MaterialIcons name="close" size={20} color={COLORS.gray[600]} />
          </TouchableOpacity>
        </View>
        <View style={styles.body}>{children}</View>
        {footer ? (
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, SPACING.md) }]}>{footer}</View>
        ) : (
          <View style={{ height: insets.bottom }} />
        )}
      </Animated.View>
    </KeyboardAvoidingView>
  );

  if (mode === 'route') return sheet;
  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      {sheet}
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(5,8,20,0.5)' },
  sheet: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 5,
    borderRadius: 3,
    backgroundColor: COLORS.gray[300],
    marginTop: 10,
    marginBottom: 4,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.sm,
  },
  title: { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.text },
  subtitle: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.gray[500], marginTop: 1 },
  close: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.gray[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flexShrink: 1 },
  footer: {
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.gray[200],
    backgroundColor: COLORS.white,
  },
});
