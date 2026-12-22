import { useCallback, useRef, useSyncExternalStore } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

/**
 * One "+" button for the tab screens. Screens register what it does while
 * they are focused (AddFab); the tabs layout draws it (FabHost) 2px above the
 * bottom bar, over both the screen and the bar, so it stays tappable there.
 * It hides while a list scrolls and comes back when scrolling stops.
 */
export interface FabConfig {
  id: number;
  label: string;
  testID?: string;
  icon?: string;
  onPress: () => void;
}

interface State {
  fab: FabConfig | null;
  hidden: boolean;
}

let state: State = { fab: null, hidden: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function set(next: Partial<State>) {
  state = { ...state, ...next };
  emit();
}

export const fabStore = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  get: () => state,
  register(fab: FabConfig) {
    set({ fab, hidden: false });
  },
  /** Keeps the latest onPress/label without re-showing the button. */
  update(fab: FabConfig) {
    if (state.fab?.id === fab.id) {
      state = { ...state, fab };
      emit();
    }
  },
  unregister(id: number) {
    if (state.fab?.id === id) set({ fab: null, hidden: false });
  },
  setHidden(hidden: boolean) {
    if (state.hidden !== hidden) set({ hidden });
  },
};

export function useFabState(): State {
  return useSyncExternalStore(fabStore.subscribe, fabStore.get, fabStore.get);
}

const SHOW_AFTER_MS = 350;

/**
 * Spread on a FlatList/ScrollView: the "+" hides while it scrolls and shows
 * again once the list has been still for a moment.
 */
export function useFabScroll() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastY = useRef(0);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    if (Math.abs(y - lastY.current) < 2) return;
    lastY.current = y;
    fabStore.setHidden(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => fabStore.setHidden(false), SHOW_AFTER_MS);
  }, []);
  return { onScroll, scrollEventThrottle: 16 };
}
