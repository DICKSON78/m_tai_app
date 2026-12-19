import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS } from '../../src/constants/theme';
import NotchTabBar from '../../src/components/NotchTabBar';

const TAB_COLOR_ACTIVE = COLORS.primaryDark;
const TAB_COLOR_INACTIVE = '#9CA3AF';
const TAB_BAR_HEIGHT = 62;

function TabIcon({
  icon,
  focused,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  focused: boolean;
}) {
  return (
    <MaterialIcons
      name={icon}
      size={22}
      color={focused ? TAB_COLOR_ACTIVE : TAB_COLOR_INACTIVE}
    />
  );
}

function useTabBarStyle() {
  const insets = useSafeAreaInsets();
  return {
    height: TAB_BAR_HEIGHT + insets.bottom,
    paddingBottom: Math.max(8, insets.bottom),
    paddingTop: 6,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray[200],
  };
}

export default function EmployeeLayout() {
  const { t } = useTranslation();
  const tabBarStyle = useTabBarStyle();
  return (
    <Tabs
      tabBar={(props) => <NotchTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: TAB_COLOR_ACTIVE,
        tabBarInactiveTintColor: TAB_COLOR_INACTIVE,
        tabBarLabelStyle: {
          fontSize: 11,
          fontFamily: FONTS.medium,
        },
        tabBarStyle,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('POS'),
          tabBarIcon: ({ focused }) => <TabIcon icon="point-of-sale" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="inventory"
        options={{
          title: t('Inventory'),
          tabBarIcon: ({ focused }) => <TabIcon icon="inventory-2" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="attendance"
        options={{
          title: t('Attendance'),
          tabBarIcon: ({ focused }) => <TabIcon icon="schedule" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('Profile'),
          tabBarIcon: ({ focused }) => <TabIcon icon="person-outline" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="expense"
        options={{
          title: t('Expenses'),
          href: null,
        }}
      />
      <Tabs.Screen name="du4me-assist" options={{ title: t('Du4Me'), href: null }} />
      <Tabs.Screen name="devices" options={{ title: t('Devices'), href: null }} />
    </Tabs>
  );
}
