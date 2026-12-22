import React, { useId, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/**
 * SVG gradient stops do not honour the alpha channel inside `stop-color`
 * (SVG 1.1 <color> has no alpha). Passing `rgba(...)` straight to `stopColor`
 * therefore renders the stop fully opaque and hides whatever is underneath —
 * which is exactly what covered the onboarding photos with solid green.
 * Split the colour and its alpha into `stopColor` + `stopOpacity` instead.
 */
function stopParts(colour: string): { color: string; opacity: number } {
  const match = /^rgba?\(\s*([\d.]+)\s*[,\s]+\s*([\d.]+)\s*[,\s]+\s*([\d.]+)\s*(?:[,\s/]+\s*([\d.]+)\s*)?\)$/i.exec(
    colour.trim(),
  );
  if (!match) {
    return { color: colour, opacity: 1 };
  }
  return {
    color: `rgb(${match[1]}, ${match[2]}, ${match[3]})`,
    opacity: match[4] === undefined ? 1 : Math.max(0, Math.min(1, Number(match[4]))),
  };
}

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
  // Android resolves a percentage-sized <Svg> against the first layout only, so a card
  // that grows afterwards showed a gradient cut short. Size it in pixels from onLayout.
  const [size, setSize] = useState({ width: 0, height: 0 });
  const end = angle === 'vertical' ? { x2: '0', y2: '1' } : { x2: '1', y2: '1' };
  return (
    <View
      style={[StyleSheet.absoluteFill, style]}
      pointerEvents="none"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
      }}
    >
      {size.width > 0 && size.height > 0 ? (
        <Svg width={size.width} height={size.height}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" {...end}>
              {colors.map((c, i) => {
                const { color, opacity } = stopParts(c);
                return (
                  <Stop
                    key={i}
                    offset={String(stops?.[i] ?? i / Math.max(1, colors.length - 1))}
                    stopColor={color}
                    stopOpacity={opacity}
                  />
                );
              })}
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={size.width} height={size.height} fill={`url(#${id})`} />
        </Svg>
      ) : null}
    </View>
  );
}
