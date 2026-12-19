import React, { useState } from 'react';
import { View, TextInput, StyleSheet, ViewStyle, TouchableOpacity, Platform, type TextStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADIUS, FONTS } from '../constants/theme';

interface Props {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  style?: ViewStyle;
  onSubmitEditing?: () => void;
}

/** Search field in the same style as the app's inputs (login): green pill, icon in a circle. */
export default function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search',
  style,
  onSubmitEditing,
}: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.container, focused && styles.focused, style]}>
      <View style={[styles.icon, (focused || !!value) && styles.iconActive]}>
        <MaterialIcons name="search" size={18} color={COLORS.primaryDark} />
      </View>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.gray[400]}
        returnKeyType="search"
        onSubmitEditing={onSubmitEditing}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, WEB_NO_OUTLINE]}
      />
      {value ? (
        <TouchableOpacity
          onPress={() => onChangeText('')}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.clear}
          accessibilityLabel="Clear search"
        >
          <MaterialIcons name="close" size={16} color={COLORS.gray[500]} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const WEB_NO_OUTLINE = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderWidth: 1.5,
    borderColor: '#A7EBDC',
    borderRadius: RADIUS.full,
    paddingLeft: 6,
    paddingRight: 6,
    minHeight: 50,
    overflow: 'hidden',
  },
  focused: {
    borderColor: COLORS.primary,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 2,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginRight: 8,
    backgroundColor: COLORS.teal[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconActive: { backgroundColor: '#C9F5EA' },
  input: {
    flex: 1,
    minWidth: 0,
    width: 0,
    fontSize: FONTS.size.md,
    fontFamily: FONTS.regular,
    color: COLORS.text,
    paddingVertical: 10,
  },
  clear: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.gray[100],
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
