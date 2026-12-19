import React, { createContext, useContext } from 'react';
import { StyleSheet, type TextStyle } from 'react-native';
import { FONT } from '../constants/theme';

/**
 * Makes every Text and TextInput render in Poppins unless a style names a
 * fontFamily itself. `defaultProps` no longer works for function components
 * (React 19), so the components are wrapped instead:
 *  - web (react-native-web): Text/TextInput are forwardRef objects -> wrap `render`;
 *  - native: Text is a plain function -> replace the `react-native` export getter.
 * A fontWeight without a family picks the matching Poppins file (no faux bold).
 * Nested Text keeps inheriting its parent's family unless it sets a weight.
 */

const InsideText = createContext(false);

function familyForWeight(weight: TextStyle['fontWeight']): string {
  switch (String(weight ?? '')) {
    case '500':
      return FONT.medium;
    case '600':
      return FONT.semibold;
    case '700':
    case '800':
    case '900':
    case 'bold':
      return FONT.bold;
    default:
      return FONT.regular;
  }
}

function withPoppins(style: unknown, nested: boolean): unknown {
  const flat = (StyleSheet.flatten(style as TextStyle) || {}) as TextStyle;
  if (flat.fontFamily) return style;
  if (flat.fontWeight != null) {
    // Poppins files carry their own weight; drop fontWeight so Android does not fall back.
    return [style, { fontFamily: familyForWeight(flat.fontWeight), fontWeight: undefined }];
  }
  if (nested) return style; // inherit the parent Text's family
  return [{ fontFamily: FONT.regular }, style];
}

type AnyComponent = React.ComponentType<any> & { render?: (props: any, ref: any) => React.ReactNode };

let applied = false;

export function applyDefaultFont(): void {
  if (applied) return;
  applied = true;
  // The real module object (not an interop copy), so the getter swap is seen everywhere.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const RN = require('react-native') as Record<string, AnyComponent>;

  (['Text', 'TextInput'] as const).forEach((name) => {
    const isText = name === 'Text';
    const Original = RN[name];
    if (!Original) return;

    if (typeof Original.render === 'function') {
      const render = Original.render;
      Original.render = function patchedRender(props: any, ref: any) {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        const nested = isText ? useContext(InsideText) : false;
        const out = render.call(this, { ...props, style: withPoppins(props.style, nested) }, ref);
        return isText && !nested ? React.createElement(InsideText.Provider, { value: true }, out) : out;
      };
      return;
    }

    const Wrapped = React.forwardRef<unknown, any>((props, ref) => {
      const nested = isText ? useContext(InsideText) : false;
      const el = React.createElement(Original, { ...props, ref, style: withPoppins(props.style, nested) });
      return isText && !nested ? React.createElement(InsideText.Provider, { value: true }, el) : el;
    });
    Object.assign(Wrapped, Original);
    Wrapped.displayName = name;
    try {
      Object.defineProperty(RN, name, { configurable: true, enumerable: true, get: () => Wrapped });
    } catch {
      // leave the original in place; explicit FONTS.* styles still apply
    }
  });
}
