import React, { useId } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/** Vertical/diagonal gradient overlay drawn with react-native-svg (no extra native module). */
export default function Gradient({
  colors,
  stops,
  angle = 'vertical',
  style,
}: {
  colors: string[];
  stops?: number[];
  angle?: 'vertical' | 'diagonal';
  style?: StyleProp<ViewStyle>;
}) {
  const id = `g${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const end = angle === 'vertical' ? { x2: '0', y2: '1' } : { x2: '1', y2: '1' };
  return (
    <Svg width="100%" height="100%" style={[StyleSheet.absoluteFill, style]} pointerEvents="none" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" {...end}>
          {colors.map((c, i) => (
            <Stop key={i} offset={String(stops?.[i] ?? i / Math.max(1, colors.length - 1))} stopColor={c} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}
