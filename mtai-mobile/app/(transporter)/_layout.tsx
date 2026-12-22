import { Tabs, usePathname } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS } from '../../src/constants/theme';
import NotchTabBar from '../../src/components/NotchTabBar';

// Same tab language as the customer app: teal active state, MaterialIcons,
// custom labels and nested screens keeping their parent tab highlighted.
const TAB_COLOR_ACTIVE = COLORS.primaryDark;
const TAB_COLOR_INACTIVE = '#9CA3AF';
const TAB_BAR_HEIGHT = 62;

const ACTIVE_MAP: Record<string, string[]> = {
  '/': ['/', '/delivery-request', '/map', '/notifications', '/wallet'],
  '/jobs': ['/jobs', '/delivery-detail', '/navigate'],
  '/reports': ['/reports', '/report-incident', '/incident-detail'],
  '/profile': ['/profile'],
};

function TabIcon({ icon, focused }: { icon: keyof typeof MaterialIcons.glyphMap; focused: boolean }) {
  return <MaterialIcons name={icon} size={22} color={focused ? TAB_COLOR_ACTIVE : TAB_COLOR_INACTIVE} />;
}

function TabLabel({ label, focused }: { label: string; focused: boolean }) {
  return (
    <Text style={{ fontSize: 11, fontFamily: FONTS.medium, color: focused ? TAB_COLOR_ACTIVE : TAB_COLOR_INACTIVE }}>
      {label}
    </Text>
  );
}

export default function TransporterLayout() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const isTabActive = (route: string) =>
    Object.keys(ACTIVE_MAP).find((k) => (ACTIVE_MAP[k] ?? []).includes(pathname)) === route;

  const tab = (name: string, route: string, label: string, icon: keyof typeof MaterialIcons.glyphMap) => (
    <Tabs.Screen
      name={name}
      options={{
        title: t(label),
        tabBarButtonTestID: `tab-${name}`,
        tabBarIcon: ({ focused }) => <TabIcon icon={icon} focused={focused || isTabActive(route)} />,
        tabBarLabel: ({ focused }) => <TabLabel label={t(label)} focused={focused || isTabActive(route)} />,
      }}
    />
  );

  return (
    <Tabs
      tabBar={(props) => <NotchTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: TAB_COLOR_ACTIVE,
        tabBarInactiveTintColor: TAB_COLOR_INACTIVE,
        tabBarStyle: {
          height: TAB_BAR_HEIGHT + insets.bottom,
          paddingBottom: Math.max(8, insets.bottom),
          paddingTop: 6,
          backgroundColor: COLORS.white,
          borderTopWidth: 1,
          borderTopColor: COLORS.gray[200],
        },
      }}
    >
      {tab('index', '/', 'Home', 'home')}
      {tab('jobs', '/jobs', 'Jobs', 'local-shipping')}
      {tab('reports', '/reports', 'Reports', 'assignment')}
      {tab('profile', '/profile', 'Profile', 'person-outline')}
      <Tabs.Screen name="delivery-detail" options={{ href: null }} />
      <Tabs.Screen name="delivery-request" options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
      <Tabs.Screen name="map" options={{ href: null }} />
      <Tabs.Screen name="navigate" options={{ href: null, tabBarStyle: { display: 'none' } }} />
      <Tabs.Screen name="report-incident" options={{ href: null }} />
      <Tabs.Screen name="incident-detail" options={{ href: null }} />
      <Tabs.Screen name="transport-services" options={{ href: null }} />
      <Tabs.Screen name="devices" options={{ href: null }} />
      <Tabs.Screen name="wallet" options={{ href: null }} />
    </Tabs>
  );
}
