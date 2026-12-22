import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS } from '../../../src/constants/theme';
import NotchTabBar from '../../../src/components/NotchTabBar';
import FabHost from '../../../src/components/fab/FabHost';
import { View } from 'react-native';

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

export default function OwnerTabsLayout() {
  const { t } = useTranslation();
  const tabBarStyle = useTabBarStyle();
  return (
    <View style={{ flex: 1 }}>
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
          title: t('Home'),
          tabBarIcon: ({ focused }) => <TabIcon icon="home" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="manage"
        options={{
          title: t('Manage'),
          tabBarIcon: ({ focused }) => <TabIcon icon="grid-view" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: t('Order'),
          tabBarIcon: ({ focused }) => <TabIcon icon="receipt-long" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: t('Report'),
          tabBarIcon: ({ focused }) => <TabIcon icon="bar-chart" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('Profile'),
          tabBarIcon: ({ focused }) => <TabIcon icon="person-outline" focused={focused} />,
        }}
      />
    </Tabs>
    {/* The screens' "+" button, drawn over screen and bar so it can sit 2px above the bar. */}
    <FabHost />
    </View>
  );
}
