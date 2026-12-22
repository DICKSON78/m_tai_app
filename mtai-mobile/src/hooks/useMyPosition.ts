import { useEffect, useState } from 'react';
import * as Location from 'expo-location';

export interface Position {
  lat: number;
  lng: number;
  accuracy?: number | null;
  heading?: number | null;
}

/**
 * Live device position (Uber-style blue dot). Uses watchPositionAsync on
 * native and the browser geolocation API on web via expo-location.
 */
/** expo-location's web build throws when a watch is removed; leaving a screen must never crash. */
function stop(sub: Location.LocationSubscription | null) {
  try {
    sub?.remove();
  } catch {
    /* already gone */
  }
}

export default function useMyPosition(enabled = true): Position | null {
  const [pos, setPos] = useState<Position | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted' || cancelled) return;
        const first = await Location.getLastKnownPositionAsync().catch(() => null);
        if (first && !cancelled) setPos({ lat: first.coords.latitude, lng: first.coords.longitude });
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 15 },
          (l) => setPos({ lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy, heading: l.coords.heading }),
        );
        if (cancelled) stop(sub);
      } catch {
        /* location unavailable: the map still shows the stops */
      }
    })();
    return () => {
      cancelled = true;
      stop(sub);
    };
  }, [enabled]);

  return pos;
}
