import { Platform, type TextStyle } from 'react-native';
import { COLORS, FONTS, RADIUS } from './theme';

/**
 * The look of every text field in the app, taken from the login inputs
 * (src/components/Input.tsx): white pill, 1.5px light-green border.
 * Spread it first in a style so a screen can still set margins or width.
 */
export const FIELD: TextStyle = {
  backgroundColor: COLORS.white,
  borderWidth: 1.5,
  borderColor: '#A7EBDC',
  borderRadius: RADIUS.full,
  paddingHorizontal: 18,
  paddingVertical: 12,
  minHeight: 50,
  fontFamily: FONTS.regular,
  fontSize: FONTS.size.md,
  color: COLORS.text,
  ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null),
};

/** Same field for multi-line text: rounded box instead of a pill. */
export const FIELD_MULTILINE: TextStyle = {
  borderRadius: 22,
  minHeight: 110,
  paddingTop: 14,
  textAlignVertical: 'top',
};

/** Small inline field (quantities, prices in a row). */
export const FIELD_COMPACT: TextStyle = {
  ...FIELD,
  paddingHorizontal: 12,
  paddingVertical: 6,
  minHeight: 40,
};
