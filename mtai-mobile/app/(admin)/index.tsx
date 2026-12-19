import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FontAwesome5 } from '@expo/vector-icons';
import { router } from 'expo-router';
import ProfileCover from '../../src/components/ProfileCover';
import Button from '../../src/components/Button';
import Card from '../../src/components/Card';
import { COLORS, FONTS, RADIUS, SPACING } from '../../src/constants/theme';
import { useAuthStore } from '../../src/store/authStore';

const WEB_ADMIN_URL = 'https://mtai.co.tz/admin/dashboard';

export default function AdminWebOnlyScreen() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ProfileCover
        name={user?.name || 'Admin'}
        role="Administrator"
        contact={user?.email}
        eyebrow="M-TAI ADMIN • WEB DASHBOARD"
        icon="admin-panel-settings"
        style={styles.cover}
      />

      <View style={styles.content}>
        <Card style={styles.card}>
          <View style={styles.iconWrap}>
            <FontAwesome5 name="user-shield" size={30} color={COLORS.primaryDark} />
          </View>
          <Text style={styles.cardTitle}>Admin uses web</Text>
          <Text style={styles.cardText}>
            The admin dashboard is managed on the web for full controls and reports.
            Please sign in on the web to manage businesses, users, orders, and platform settings.
          </Text>

          <Button
            title="Open Web Admin"
            onPress={() => Linking.openURL(WEB_ADMIN_URL)}
            style={styles.button}
          />
          <Button
            title="Open My Profile"
            variant="outline"
            onPress={() => router.push('/(admin)/profile')}
            style={styles.button}
          />
          <Button
            title="Logout"
            variant="danger"
            onPress={handleLogout}
            style={styles.button}
          />
        </Card>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  cover: { marginHorizontal: SPACING.lg, marginTop: SPACING.md },
  header: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyebrow: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: COLORS.primaryDark,
    letterSpacing: 1,
  },
  title: {
    marginTop: 4,
    fontSize: 24,
    fontFamily: FONTS.bold,
    color: COLORS.gray[900],
  },
  content: {
    flex: 1,
    paddingHorizontal: SPACING.lg,
    justifyContent: 'center',
  },
  card: {
    padding: SPACING.xl,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  cardTitle: {
    fontSize: 20,
    fontFamily: FONTS.bold,
    color: COLORS.gray[900],
    marginBottom: SPACING.sm,
    textAlign: 'center',
  },
  cardText: {
    fontSize: 14,
    fontFamily: FONTS.regular,
    color: COLORS.gray[600],
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: SPACING.lg,
  },
  button: {
    width: '100%',
    marginTop: SPACING.sm,
  },
});
