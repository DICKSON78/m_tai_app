import { Stack } from 'expo-router';

export default function OwnerRootLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="notifications" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen
        name="order-detail"
        options={{
          // Bottom sheet over the screen below; the sheet animates itself.
          presentation: 'transparentModal',
          animation: 'none',
          contentStyle: { backgroundColor: 'transparent' },
        }}
      />
      <Stack.Screen
        name="product-detail"
        options={{
          presentation: 'transparentModal',
          animation: 'none',
          contentStyle: { backgroundColor: 'transparent' },
        }}
      />
      <Stack.Screen name="devices" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="du4me-assist" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="assist-requests" options={{ animation: 'slide_from_right' }} />
    </Stack>
  );
}
