import React, { useRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { COLORS, FONTS, RADIUS } from '../../constants/theme';

/** Six boxes over one hidden numeric field (paste and SMS/email autofill work). */
export default function OtpCodeInput({
  value,
  onChange,
  onComplete,
  length = 6,
  error,
  testID = 'otp-input',
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  length?: number;
  error?: boolean;
  testID?: string;
}) {
  const ref = useRef<TextInput>(null);
  const digits = value.split('');

  return (
    <Pressable onPress={() => ref.current?.focus()} style={styles.row}>
      {Array.from({ length }).map((_, i) => {
        const active = i === Math.min(value.length, length - 1);
        return (
          <View key={i} style={[styles.box, digits[i] ? styles.filled : null, active ? styles.active : null, error ? styles.error : null]}>
            <Text style={styles.digit}>{digits[i] ?? ''}</Text>
          </View>
        );
      })}
      <TextInput
        ref={ref}
        testID={testID}
        value={value}
        onChangeText={(t) => {
          const v = t.replace(/\D/g, '').slice(0, length);
          onChange(v);
          if (v.length === length) onComplete?.(v);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={length}
        autoFocus
        style={styles.hidden}
        caretHidden
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  box: {
    flex: 1,
    maxWidth: 52,
    aspectRatio: 0.85,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.gray[200],
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filled: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '0D' },
  active: { borderColor: COLORS.primary },
  error: { borderColor: COLORS.error },
  digit: { fontFamily: FONTS.bold, fontSize: FONTS.size.xl, color: COLORS.text },
  hidden: { position: 'absolute', width: '100%', height: '100%', opacity: 0.02, color: 'transparent' },
});
