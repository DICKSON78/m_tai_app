import React, { useCallback, useEffect, useRef } from 'react';
import { AppState, View } from 'react-native';
import { router } from 'expo-router';
import { useAuthStore } from '../store/authStore';
import { setUnauthorizedHandler } from '../api/client';
import { showMessage } from '../utils/dialog';

export const GUEST_IDLE_MS = 10 * 60 * 1000;

/**
 * Req §4: on a Guest Device the session ends after 10 minutes without a
 * touch, when the app comes back after that long, or when the server says
 * so. Local personal data is cleared by logout().
 */
export default function GuestSessionWatcher({ children }: { children: React.ReactNode }) {
  const guestDevice = useAuthStore((s) => s.guestDevice);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const logout = useAuthStore((s) => s.logout);
  const lastActive = useRef(Date.now());
  const ending = useRef(false);

  const end = useCallback(
    async (message?: string) => {
      if (ending.current) return;
      ending.current = true;
      await logout();
      router.replace('/(auth)/login');
      showMessage('Signed out', message || 'You were signed out after 10 minutes of inactivity on this shared device.', undefined, { tone: 'info', icon: 'lock' });
      ending.current = false;
    },
    [logout]
  );

  useEffect(() => {
    setUnauthorizedHandler((reason, message) => {
      if (reason === 'guest_idle_timeout') void end(message);
    });
    return () => setUnauthorizedHandler(null);
  }, [end]);

  useEffect(() => {
    if (!guestDevice || !isAuthenticated) return;
    lastActive.current = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - lastActive.current >= GUEST_IDLE_MS) void end();
    }, 15000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastActive.current >= GUEST_IDLE_MS) void end();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [guestDevice, isAuthenticated, end]);

  return (
    <View
      style={{ flex: 1 }}
      onStartShouldSetResponderCapture={() => {
        lastActive.current = Date.now();
        return false;
      }}
    >
      {children}
    </View>
  );
}
