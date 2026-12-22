import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, ViewStyle, StyleProp } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { LIVE_MAP_HTML, LiveMapState, RouteStep } from './liveMapHtml';
import { COLORS, RADIUS } from '../constants/theme';

export type { LiveMapState, LatLng, MapPin, RouteStep } from './liveMapHtml';

export interface LiveMapProps extends LiveMapState {
  /** Fixed height; null lets `style` size the map (e.g. absoluteFill) */
  height?: number | null;
  style?: StyleProp<ViewStyle>;
  onPinPress?: (id: string | number) => void;
  /** OSRM road route result, when available */
  onRoute?: (info: { distance_km: number; duration_min: number; steps?: RouteStep[] }) => void;
}

export default function LiveMap({ height = 240, style, onPinPress, onRoute, ...state }: LiveMapProps) {
  const ref = useRef<WebView>(null);
  const [ready, setReady] = useState(false);
  const payload = JSON.stringify({ type: 'state', state });

  useEffect(() => {
    if (ready) ref.current?.postMessage(payload);
  }, [ready, payload]);

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data);
      if (msg.type === 'ready') setReady(true);
      else if (msg.type === 'pin') onPinPress?.(msg.id);
      else if (msg.type === 'route') onRoute?.(msg);
    } catch {
      /* ignore */
    }
  };

  return (
    <View style={[styles.wrap, height != null ? { height } : null, style]}>
      <WebView
        ref={ref}
        originWhitelist={['*']}
        source={{ html: LIVE_MAP_HTML, baseUrl: 'https://m-tai.app/' }}
        onMessage={onMessage}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        nestedScrollEnabled
        style={styles.web}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: RADIUS.md, overflow: 'hidden', backgroundColor: COLORS.gray[100] },
  web: { flex: 1, backgroundColor: 'transparent' },
});
