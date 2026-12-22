import { useCallback, useEffect } from 'react';
import { StatusBar } from 'react-native';
import { useFocusEffect } from 'expo-router';

type Entry = ReturnType<typeof StatusBar.pushStackEntry>;

// Web has no status bar (and no push/pop stack).
const supported = typeof StatusBar.pushStackEntry === 'function';

function pushLight(): Entry | null {
  return supported ? StatusBar.pushStackEntry({ barStyle: 'light-content', animated: true }) : null;
}

function pop(entry: Entry | null) {
  if (entry) StatusBar.popStackEntry(entry);
}

/**
 * White status-bar icons while this screen is in front: for screens whose
 * photo or dark cover runs under the status bar. Leaving the screen gives
 * the app's dark icons back.
 */
export function useLightStatusBar(enabled = true): void {
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return undefined;
      const entry = pushLight();
      return () => pop(entry);
    }, [enabled])
  );
}

/** Same, for something shown on demand (a full-screen modal) instead of a screen. */
export function useLightStatusBarWhen(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const entry = pushLight();
    return () => pop(entry);
  }, [active]);
}
