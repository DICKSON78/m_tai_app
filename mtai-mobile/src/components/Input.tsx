import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ViewStyle,
  TextStyle,
  KeyboardTypeOptions,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, SPACING, RADIUS, FONTS } from '../constants/theme';

interface Props {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  error?: string;
  icon?: React.ReactNode;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  editable?: boolean;
  style?: ViewStyle;
}

export default function Input({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  error,
  icon,
  multiline,
  keyboardType,
  autoCapitalize,
  editable = true,
  style,
}: Props) {
  const [focused, setFocused] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);

  return (
    <View style={style}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.field,
          multiline && styles.fieldMultiline,
          focused && !error && styles.fieldFocused,
          error ? styles.fieldError : null,
        ]}
      >
        {icon ? (
          <View style={[styles.icon, (focused || !!value) && !error ? styles.iconActive : null, error ? styles.iconError : null]}>
            {React.isValidElement(icon)
              ? React.cloneElement(icon as React.ReactElement<{ color?: string; size?: number }>, {
                  color: error ? COLORS.error : COLORS.primaryDark,
                  size: 18,
                })
              : icon}
          </View>
        ) : null}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={COLORS.gray[400]}
          secureTextEntry={secureTextEntry && !passwordVisible}
          multiline={multiline}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          editable={editable}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, multiline && styles.inputMultiline, WEB_NO_OUTLINE]}
        />
        {secureTextEntry ? (
          <TouchableOpacity
            onPress={() => setPasswordVisible((prev) => !prev)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={styles.eyeButton}
          >
            <MaterialIcons
              name={passwordVisible ? 'visibility-off' : 'visibility'}
              size={20}
              color={passwordVisible ? COLORS.primaryDark : COLORS.gray[400]}
            />
          </TouchableOpacity>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

// RN Web draws the browser focus outline inside the pill; the border already shows focus.
const WEB_NO_OUTLINE = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

const styles = StyleSheet.create({
  label: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
    marginBottom: SPACING.xs + 2,
    marginLeft: 4,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderWidth: 1.5,
    borderColor: '#A7EBDC',
    borderRadius: RADIUS.full,
    paddingLeft: 7,
    paddingRight: 7,
    minHeight: 54,
    overflow: 'hidden',
  },
  fieldMultiline: {
    alignItems: 'flex-start',
    borderRadius: 22,
    paddingVertical: SPACING.sm + 2,
    minHeight: 110,
  },
  fieldFocused: {
    borderColor: COLORS.primary,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 2,
  },
  fieldError: {
    borderColor: COLORS.error,
  },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    marginRight: SPACING.sm + 2,
    backgroundColor: COLORS.teal[50],
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconActive: { backgroundColor: '#C9F5EA' },
  iconError: { backgroundColor: COLORS.red[50] },
  eyeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    marginLeft: SPACING.xs,
    flexShrink: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.gray[50],
  },
  input: {
    flex: 1,
    minWidth: 0,
    width: 0,
    fontSize: FONTS.size.md,
    fontFamily: FONTS.regular,
    color: COLORS.text,
    paddingVertical: SPACING.sm + 2,
    paddingLeft: 2,
    paddingRight: SPACING.sm,
  } as TextStyle,
  inputMultiline: {
    textAlignVertical: 'top',
  },
  error: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.regular,
    color: COLORS.error,
    marginTop: SPACING.xs + 2,
    marginLeft: 6,
  },
});
