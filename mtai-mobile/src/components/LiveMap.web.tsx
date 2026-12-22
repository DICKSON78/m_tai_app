import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LIVE_MAP_HTML } from './liveMapHtml';
import { COLORS, RADIUS } from '../constants/theme';
import type { LiveMapProps } from './LiveMap.native';

export type { LiveMapProps, LiveMapState, LatLng, MapPin, RouteStep } from './LiveMap.native';

export default function LiveMap({ height = 240, style, onPinPress, onRoute, ...state }: LiveMapProps) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);
  const payload = JSON.stringify({ type: 'state', state });

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data?.__liveMap) return;
      const msg = e.data.data;
      if (msg.type === 'ready') setReady(true);
      else if (msg.type === 'pin') onPinPress?.(msg.id);
      else if (msg.type === 'route') onRoute?.(msg);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onPinPress, onRoute]);

  useEffect(() => {
    if (ready) frame.current?.contentWindow?.postMessage(payload, '*');
  }, [ready, payload]);

  return (
    <View style={[styles.wrap, height != null ? { height } : null, style]} testID="live-map">
      {React.createElement('iframe', {
        ref: frame,
        srcDoc: LIVE_MAP_HTML,
        title: 'Live map',
        style: { border: 0, width: '100%', height: '100%' },
        sandbox: 'allow-scripts allow-same-origin allow-popups',
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: RADIUS.md, overflow: 'hidden', backgroundColor: COLORS.gray[100] },
});
