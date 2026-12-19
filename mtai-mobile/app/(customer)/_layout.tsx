import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { MaterialIcons } from '@expo/vector-icons';
import { usePathname } from 'expo-router';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS } from '../../src/constants/theme';
import NotchTabBar from '../../src/components/NotchTabBar';

const TAB_COLOR_ACTIVE = COLORS.primaryDark;
const TAB_COLOR_INACTIVE = '#9CA3AF';
const TAB_BAR_HEIGHT = 62;

const ACTIVE_MAP: Record<string, string[]> = {
  '/': ['/', '/product-detail', '/wishlist', '/shops', '/shop-detail'],
  '/orders': ['/orders', '/order-detail', '/deliveries', '/delivery-detail'],
  '/cart': ['/cart', '/checkout'],
  '/profile': [
    '/profile',
    '/settings',
    '/edit-profile',
    '/change-password',
    '/help-center',
    '/contact-support',
    '/faq',
    '/privacy-policy',
    '/terms',
    '/delete-account',
    '/about',
    '/my-reports',
    '/report-incident',
    '/incident-detail',
    '/du4me',
  ],
};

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

function TabLabel({ label, focused }: { label: string; focused: boolean }) {
  return (
    <Text
      style={[
        {
          fontSize: 11,
          fontFamily: FONTS.medium,
          color: focused ? TAB_COLOR_ACTIVE : TAB_COLOR_INACTIVE,
        },
      ]}
    >
      {label}
    </Text>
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

export default function CustomerLayout() {
  const { t } = useTranslation();
  const tabBarStyle = useTabBarStyle();
  const pathname = usePathname();

  const isTabActive = (route: string) => {
    const keys = Object.keys(ACTIVE_MAP);
    const current = keys.find((k) => (ACTIVE_MAP[k] ?? []).includes(pathname));
    return current === route;
  };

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
          title: t('Shop'),
          tabBarIcon: ({ focused }) => (
            <TabIcon icon="storefront" focused={focused || isTabActive('/')} />
          ),
          tabBarLabel: ({ focused }) => (
            <TabLabel label={t('Shop')} focused={focused || isTabActive('/')} />
          ),
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: t('Orders'),
          tabBarIcon: ({ focused }) => (
            <TabIcon icon="receipt-long" focused={focused || isTabActive('/orders')} />
          ),
          tabBarLabel: ({ focused }) => (
            <TabLabel label={t('Orders')} focused={focused || isTabActive('/orders')} />
          ),
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: t('Cart'),
          tabBarIcon: ({ focused }) => (
            <TabIcon icon="shopping-cart" focused={focused || isTabActive('/cart')} />
          ),
          tabBarLabel: ({ focused }) => (
            <TabLabel label={t('Cart')} focused={focused || isTabActive('/cart')} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('Profile'),
          tabBarIcon: ({ focused }) => (
            <TabIcon icon="person-outline" focused={focused || isTabActive('/profile')} />
          ),
          tabBarLabel: ({ focused }) => (
            <TabLabel label={t('Profile')} focused={focused || isTabActive('/profile')} />
          ),
        }}
      />
      <Tabs.Screen name="deliveries" options={{ title: t('Deliveries'), href: null }} />
      <Tabs.Screen name="delivery-detail" options={{ title: t('Delivery Detail'), href: null }} />
      <Tabs.Screen name="wishlist" options={{ title: t('Wishlist'), href: null }} />
      <Tabs.Screen name="order-detail" options={{ title: t('Order Detail'), href: null }} />
      <Tabs.Screen name="product-detail" options={{ title: t('Product Detail'), href: null }} />
      <Tabs.Screen name="shops" options={{ title: t('Shops'), href: null }} />
      <Tabs.Screen name="shop-detail" options={{ title: t('Shop Detail'), href: null }} />
      <Tabs.Screen name="checkout" options={{ title: t('Checkout'), href: null }} />
      <Tabs.Screen name="settings" options={{ title: t('Settings'), href: null }} />
      <Tabs.Screen name="edit-profile" options={{ title: t('Edit Profile'), href: null }} />
      <Tabs.Screen name="change-password" options={{ title: t('Change Password'), href: null }} />
      <Tabs.Screen name="help-center" options={{ title: t('Help Center'), href: null }} />
      <Tabs.Screen name="contact-support" options={{ title: t('Contact Support'), href: null }} />
      <Tabs.Screen name="faq" options={{ title: t('FAQ'), href: null }} />
      <Tabs.Screen name="privacy-policy" options={{ title: t('Privacy Policy'), href: null }} />
      <Tabs.Screen name="terms" options={{ title: t('Terms & Conditions'), href: null }} />
      <Tabs.Screen name="delete-account" options={{ title: t('Delete Account'), href: null }} />
      <Tabs.Screen name="about" options={{ title: t('About'), href: null }} />
      <Tabs.Screen name="my-reports" options={{ title: t('My Reports'), href: null }} />
      <Tabs.Screen name="report-incident" options={{ title: t('Report Incident'), href: null }} />
      <Tabs.Screen name="incident-detail" options={{ title: t('Incident'), href: null }} />
      <Tabs.Screen name="du4me" options={{ title: t('Du4Me'), href: null }} />
      <Tabs.Screen name="transport-services" options={{ title: t('Transport services'), href: null }} />
      <Tabs.Screen name="devices" options={{ title: t('Devices'), href: null }} />
      <Tabs.Screen name="assist-requests" options={{ title: t('Du4Me requests'), href: null }} />
    </Tabs>
  );
}
