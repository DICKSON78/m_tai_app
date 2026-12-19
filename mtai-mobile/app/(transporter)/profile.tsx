import { LanguageRow } from '../../src/components/LanguageToggle';
import Gradient from '../../src/components/transport/Gradient';
import WalletCard, { type Wallet } from '../../src/components/transport/WalletCard';
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { confirmAction, showMessage } from '../../src/utils/dialog';
import api from '../../src/api/client';
import { useAuthStore } from '../../src/store/authStore';
import { usePersonalModeStore } from '../../src/store/personalModeStore';
import Avatar from '../../src/components/Avatar';
import Badge from '../../src/components/Badge';
import Button from '../../src/components/Button';
import Card from '../../src/components/Card';
import Header from '../../src/components/Header';
import Input from '../../src/components/Input';
import LoadingScreen from '../../src/components/LoadingScreen';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../src/constants/theme';

interface TransporterProfileResponse {
  name?: string;
  email?: string;
  phone?: string;
  avatar?: string;
  vehicle_type?: string | null;
  vehicle_plate?: string | null;
  is_available?: boolean;
}

interface TransporterStatsResponse {
  total_deliveries?: number;
  active_deliveries?: number;
  completed?: number;
  in_transit?: number;
  completion_rate?: number;
}

function normalizeObject<T extends object>(payload: unknown): T {
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const data = (payload as { data?: unknown }).data;
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      return data as T;
    }
    return payload as T;
  }
  return {} as T;
}

export default function TransporterProfileScreen() {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const enterPersonalMode = usePersonalModeStore((state) => state.enterPersonalMode);

  const [profile, setProfile] = useState<TransporterProfileResponse>({});
  const [stats, setStats] = useState<TransporterStatsResponse>({});
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAvailable, setIsAvailable] = useState(false);
  const [savingAvailability, setSavingAvailability] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editVehicleType, setEditVehicleType] = useState('');
  const [editVehiclePlate, setEditVehiclePlate] = useState('');
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [savingProfile, setSavingProfile] = useState(false);

  const [wallet, setWallet] = useState<Wallet | null>(null);

  const loadData = useCallback(async () => {
    api.get('/transporter/wallet').then((r) => setWallet(r.data as Wallet)).catch(() => {});
    setLoadError(null);
    const [profileRes, statsRes] = await Promise.allSettled([
      api.get('/transporter/profile'),
      api.get('/transporter/stats'),
    ]);
    if (profileRes.status === 'fulfilled') {
      const nextProfile = normalizeObject<TransporterProfileResponse>(profileRes.value.data);
      setProfile(nextProfile);
      setIsAvailable(Boolean(nextProfile.is_available));
    }
    if (statsRes.status === 'fulfilled') {
      setStats(normalizeObject<TransporterStatsResponse>(statsRes.value.data));
    }
    if (profileRes.status === 'rejected' && statsRes.status === 'rejected') {
      setLoadError('Could not load your profile. Pull down to retry.');
    }
  }, []);

  useEffect(() => {
    loadData().finally(() => setInitialLoading(false));
  }, [loadData]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadData(), useAuthStore.getState().refreshUser()]);
    setRefreshing(false);
  }, [loadData]);

  const toggleAvailability = useCallback(
    (value: boolean) => {
      const previous = isAvailable;
      setIsAvailable(value);
      setSavingAvailability(true);
      api
        .put('/transporter/availability', { is_available: value })
        .catch(() => {
          setIsAvailable(previous);
          showMessage('Could not update availability', 'Your online status was not saved. Please try again.');
        })
        .finally(() => setSavingAvailability(false));
    },
    [isAvailable]
  );

  const handleLogout = useCallback(() => {
    confirmAction('Log out', 'Are you sure you want to log out of M-TAI?', async () => {
      await logout();
      try {
        router.replace('/(auth)/login');
      } catch {
        router.replace('/');
      }
    }, 'Log Out', true);
  }, [logout]);

  const openEditModal = useCallback(() => {
    setEditName(profile.name ?? user?.name ?? '');
    setEditPhone(profile.phone ?? user?.phone ?? '');
    setEditVehicleType(profile.vehicle_type ?? '');
    setEditVehiclePlate(profile.vehicle_plate ?? '');
    setEditErrors({});
    setEditVisible(true);
  }, [profile, user]);

  const handleSaveProfile = useCallback(async () => {
    const nextErrors: Record<string, string> = {};
    if (!editName.trim()) nextErrors.name = 'Name is required';
    if (!editPhone.trim()) nextErrors.phone = 'Phone is required';
    if (Object.keys(nextErrors).length > 0) {
      setEditErrors(nextErrors);
      return;
    }
    setEditErrors({});
    setSavingProfile(true);
    try {
      await api.put('/transporter/profile', {
        name: editName.trim(),
        phone: editPhone.trim(),
        vehicle_type: editVehicleType.trim() || null,
        vehicle_plate: editVehiclePlate.trim() || null,
      });
      setEditVisible(false);
      showMessage('Profile updated', 'Your profile has been saved successfully.');
      loadData();
    } catch (err: any) {
      showMessage('Update failed', err?.response?.data?.message || err?.message || 'Could not update profile. Please try again.');
    } finally {
      setSavingProfile(false);
    }
  }, [editName, editPhone, editVehicleType, editVehiclePlate, loadData]);

  if (initialLoading) {
    return <LoadingScreen />;
  }

  const name = profile.name ?? user?.name ?? 'Transporter';
  const email = profile.email ?? user?.email ?? '';
  const phone = profile.phone ?? user?.phone ?? '';
  const avatarUri = profile.avatar ?? user?.avatar;

  const totalDeliveries = stats.total_deliveries ?? 0;
  const activeDeliveries = stats.active_deliveries ?? stats.in_transit ?? 0;
  const completedDeliveries = stats.completed ?? 0;
  const rawRate = stats.completion_rate ?? (totalDeliveries > 0 ? completedDeliveries / totalDeliveries : 0);
  const completionRate = Math.max(0, Math.min(100, rawRate <= 1 ? rawRate * 100 : rawRate));

  type MenuItem = { icon: keyof typeof MaterialIcons.glyphMap; label: string; subtitle?: string; onPress: () => void; danger?: boolean; testID?: string };
  const menu: MenuItem[] = [
    { icon: 'account-balance-wallet', label: t('Wallet'), subtitle: t('What you have earned'), onPress: () => router.push('/(transporter)/wallet'), testID: 'menu-wallet' },
    { icon: 'local-shipping', label: t('My Jobs'), subtitle: t('Active and completed deliveries'), onPress: () => router.push('/jobs'), testID: 'menu-jobs' },
    { icon: 'map', label: t('Deliveries map'), subtitle: t('Pickup points around you'), onPress: () => router.push('/map') },
    { icon: 'report-problem', label: t('My Reports'), subtitle: t('Incident reports and their status'), onPress: () => router.push('/(transporter)/reports') },
    { icon: 'add-alert', label: t('Report an incident'), subtitle: t('Accident, breakdown, theft or other'), onPress: () => router.push('/(transporter)/report-incident'), testID: 'menu-report' },
    { icon: 'info-outline', label: t('Transport services'), subtitle: t('Delivery options and the inspection rule'), onPress: () => router.push('/(transporter)/transport-services') },
    { icon: 'shopping-bag', label: t('Personal Shop'), subtitle: t('Buy for yourself'), onPress: () => { enterPersonalMode(); router.replace('/(customer)'); } },
  ];
  const account: MenuItem[] = [
    { icon: 'directions-car', label: t('Vehicle & profile'), subtitle: [profile.vehicle_type, profile.vehicle_plate].filter(Boolean).join(' · ') || 'Add your vehicle details', onPress: openEditModal, testID: 'menu-edit-profile' },
    { icon: 'devices', label: t('Devices'), subtitle: t('Where you are signed in'), onPress: () => router.push('/(transporter)/devices') },
    { icon: 'logout', label: t('Log out'), onPress: handleLogout, danger: true, testID: 'menu-logout' },
  ];

  const renderRow = (item: MenuItem, last: boolean) => (
    <TouchableOpacity key={item.label} testID={item.testID} activeOpacity={0.7} onPress={item.onPress} style={[styles.row, !last && styles.rowBorder]}>
      <View style={[styles.rowIcon, item.danger && { backgroundColor: COLORS.red[50] }]}>
        <MaterialIcons name={item.icon} size={20} color={item.danger ? COLORS.red[700] : COLORS.primaryDark} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, item.danger && { color: COLORS.red[700] }]}>{item.label}</Text>
        {item.subtitle ? <Text style={styles.rowSubtitle}>{item.subtitle}</Text> : null}
      </View>
      {!item.danger ? <MaterialIcons name="chevron-right" size={22} color={COLORS.gray[400]} /> : null}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <Header title="Profile" />
      {loadError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{loadError}</Text>
        </View>
      ) : null}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={COLORS.primary} colors={[COLORS.primary]} />}
      >
        <View style={styles.cover}>
          <Gradient colors={['#00D4AA', '#0E7C66', '#073B35']} angle="diagonal" />
          <View style={styles.coverRoad}>
            {[0, 1, 2, 3, 4, 5].map((i) => <View key={i} style={styles.coverStripe} />)}
          </View>
          <MaterialIcons name="local-shipping" size={92} color="rgba(255,255,255,0.18)" style={styles.coverTruck} />
          <Text style={styles.coverEyebrow}>M-TAI • TRANSPORT</Text>
        </View>
        <View style={styles.userCard}>
          {avatarUri ? (
            <Avatar uri={avatarUri} name={name} size={60} />
          ) : (
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarInitial}>{name.trim().charAt(0).toUpperCase()}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <View style={styles.nameRow}>
              <Text style={styles.name} numberOfLines={1}>{name}</Text>
              <MaterialIcons name="verified" size={16} color="#1D9BF0" />
            </View>
            <Text style={styles.roleText}>Transporter</Text>
            {phone || email ? <Text style={styles.contactLine} numberOfLines={1}>{phone || email}</Text> : null}
          </View>
        </View>

        <View style={styles.statsCard}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{totalDeliveries}</Text>
            <Text style={styles.statLabel}>Total</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{activeDeliveries}</Text>
            <Text style={styles.statLabel}>Active</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{completionRate.toFixed(0)}%</Text>
            <Text style={styles.statLabel}>Completion</Text>
          </View>
        </View>

        <View style={{ marginTop: SPACING.md }}>
          <WalletCard wallet={wallet} onPress={() => router.push('/(transporter)/wallet')} />
        </View>

        <Text style={styles.groupTitle}>Availability</Text>
        <View style={styles.group}>
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <MaterialIcons name={isAvailable ? 'wifi-tethering' : 'portable-wifi-off'} size={20} color={COLORS.primaryDark} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>{isAvailable ? 'Online' : 'Offline'}</Text>
              <Text style={styles.rowSubtitle}>{isAvailable ? 'Receiving new load offers' : 'Go online to receive offers'}</Text>
            </View>
            <Switch
              testID="profile-online-switch"
              value={isAvailable}
              onValueChange={toggleAvailability}
              disabled={savingAvailability}
              trackColor={{ false: COLORS.gray[300], true: COLORS.primary }}
              thumbColor={COLORS.white}
              ios_backgroundColor={COLORS.gray[300]}
            />
          </View>
        </View>

        <Text style={styles.groupTitle}>Menu</Text>
        <View style={styles.group}>{menu.map((m, i) => renderRow(m, i === menu.length - 1))}</View>
        <LanguageRow style={{ marginHorizontal: 0 }} />

        <Text style={styles.groupTitle}>Account</Text>
        <View style={styles.group}>{account.map((m, i) => renderRow(m, i === account.length - 1))}</View>

        <Text style={styles.version}>M-TAI v1.0.0</Text>
      </ScrollView>

      <Modal visible={editVisible} transparent animationType="fade" onRequestClose={() => setEditVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setEditVisible(false)}>
          <TouchableOpacity activeOpacity={1} style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Edit Profile</Text>
            <Text style={styles.modalSubtitle}>Update your personal and vehicle information.</Text>

            <Input
              label="Name"
              value={editName}
              onChangeText={(t) => { setEditName(t); if (editErrors.name) setEditErrors((p) => ({ ...p, name: '' })); }}
              placeholder="Your full name"
              error={editErrors.name}
              style={styles.fieldSpacing}
            />
            <Input
              label="Phone"
              value={editPhone}
              onChangeText={(t) => { setEditPhone(t); if (editErrors.phone) setEditErrors((p) => ({ ...p, phone: '' })); }}
              placeholder="+255 7XX XXX XXX"
              keyboardType="phone-pad"
              error={editErrors.phone}
              style={styles.fieldSpacing}
            />
            <Input
              label="Vehicle Type"
              value={editVehicleType}
              onChangeText={setEditVehicleType}
              placeholder="e.g. Motorcycle, Van"
              style={styles.fieldSpacing}
            />
            <Input
              label="Vehicle Plate"
              value={editVehiclePlate}
              onChangeText={setEditVehiclePlate}
              placeholder="e.g. T123ABC"
              autoCapitalize="characters"
              style={styles.fieldSpacing}
            />

            <View style={styles.modalActions}>
              <Button title="Cancel" variant="secondary" onPress={() => setEditVisible(false)} style={styles.modalActionBtn} />
              <Button title="Save" onPress={handleSaveProfile} loading={savingProfile} style={styles.modalActionBtn} />
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  cover: { height: 140, borderRadius: RADIUS.lg, overflow: 'hidden', justifyContent: 'flex-start', padding: SPACING.md },
  coverRoad: { position: 'absolute', left: 0, right: 0, bottom: 34, flexDirection: 'row', justifyContent: 'space-around', opacity: 0.3 },
  coverStripe: { width: 28, height: 4, borderRadius: 2, backgroundColor: '#fff' },
  coverTruck: { position: 'absolute', right: 18, top: 14 },
  coverEyebrow: { fontFamily: FONTS.bold, fontSize: 11, letterSpacing: 1.5, color: 'rgba(255,255,255,0.9)' },
  userCard: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, padding: SPACING.lg, backgroundColor: COLORS.white, borderRadius: RADIUS.lg, marginTop: -48, marginHorizontal: SPACING.md, ...SHADOWS.md },
  avatarCircle: { width: 60, height: 60, borderRadius: 30, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  avatarInitial: { fontSize: FONTS.size.xxl, fontFamily: FONTS.bold, color: COLORS.primaryDark },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  roleText: { fontSize: FONTS.size.sm, fontFamily: FONTS.semibold, color: COLORS.primaryDark, marginTop: 2 },
  statsCard: { flexDirection: 'row', marginTop: SPACING.md, paddingVertical: SPACING.md, backgroundColor: COLORS.primaryDark, borderRadius: RADIUS.lg, ...SHADOWS.md },
  groupTitle: { fontSize: FONTS.size.xs, fontFamily: FONTS.bold, color: COLORS.textLight, marginTop: SPACING.lg, marginBottom: SPACING.sm, textTransform: 'uppercase', letterSpacing: 1 },
  group: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, overflow: 'hidden', ...SHADOWS.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, paddingHorizontal: SPACING.md, paddingVertical: SPACING.md },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.gray[200] },
  rowIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontSize: FONTS.size.md, fontFamily: FONTS.semibold, color: COLORS.text },
  rowSubtitle: { fontSize: FONTS.size.sm, fontFamily: FONTS.regular, color: COLORS.textLight, marginTop: 2 },
  version: { textAlign: 'center', fontSize: FONTS.size.sm, fontFamily: FONTS.regular, color: COLORS.textLight, marginTop: SPACING.lg },
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  errorBanner: {
    backgroundColor: COLORS.red[100],
    marginHorizontal: SPACING.md,
    marginTop: SPACING.sm,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  errorText: {
    color: COLORS.red[700],
    fontSize: FONTS.size.sm,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xxl + SPACING.lg,
  },
  section: {
    marginBottom: SPACING.md,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  identityInfo: {
    flex: 1,
  },
  name: {
    fontSize: FONTS.size.xl,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  contactLine: {
    fontSize: FONTS.size.sm,
    color: COLORS.textLight,
    marginTop: 2,
  },
  availabilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  availabilityInfo: {
    flex: 1,
  },
  availabilityTitle: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  availabilitySubtitle: {
    fontSize: FONTS.size.sm,
    color: COLORS.textLight,
    marginTop: 4,
    lineHeight: 19,
  },
  sectionTitle: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.bold,
    color: COLORS.textLight,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: SPACING.md,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: FONTS.size.xxl,
    fontFamily: FONTS.bold,
    color: COLORS.white,
  },
  statLabel: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.semibold,
    color: 'rgba(255,255,255,0.88)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: SPACING.xs,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 40,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.gray[200],
  },
  detailLabel: {
    fontSize: FONTS.size.md,
    color: COLORS.textLight,
  },
  detailValue: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
  },
  linksCard: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.md,
  },
  linkText: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
  },
  linkChevron: {
    fontSize: FONTS.size.xl,
    color: COLORS.gray[400],
  },
  linkDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.gray[200],
  },
  logoutButton: {
    marginTop: SPACING.sm,
  },
  editButton: {
    marginBottom: SPACING.md,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  modalCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
  },
  modalTitle: {
    fontSize: FONTS.size.xl,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  modalSubtitle: {
    fontSize: FONTS.size.sm,
    color: COLORS.textLight,
    marginTop: SPACING.xs + 2,
    marginBottom: SPACING.md,
    lineHeight: 19,
  },
  fieldSpacing: {
    marginBottom: SPACING.md,
  },
  modalActions: {
    flexDirection: 'row',
    gap: SPACING.sm + 2,
    marginTop: SPACING.sm,
  },
  modalActionBtn: {
    flex: 1,
  },
});
