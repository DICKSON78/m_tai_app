import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import LoadingScreen from '../src/components/LoadingScreen';
import { useAuthStore } from '../src/store/authStore';
import {
    PERSONAL_HOME,
    roleHomePath,
    usePersonalModeStore,
} from '../src/store/personalModeStore';

export default function RoleRouter() {
  const router = useRouter();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLoading = useAuthStore((state) => state.isLoading);
  const user = useAuthStore((state) => state.user);
  const isPersonal = usePersonalModeStore((state) => state.isPersonal);

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      router.replace('/(auth)/onboarding');
      return;
    }

    const route = isPersonal ? PERSONAL_HOME : roleHomePath(user?.role);
    router.replace(route);
  }, [isAuthenticated, isLoading, user, isPersonal, router]);

  return <LoadingScreen />;
}
