import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import Gradient from '../../../../src/components/transport/Gradient';
import { COLORS, FONTS, SPACING } from '../../../../src/constants/theme';
import Header from '../../../../src/components/Header';

interface ManageItem {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  subtitle: string;
  route: string;
  color: string;
}

const FEATURED: ManageItem = {
  icon: 'inventory',
  label: 'Inventory',
  subtitle: 'Stock levels, products, prices and low-stock alerts',
  route: '/manage/inventory',
  color: '#00D4AA',
};

const SECTIONS: { title: string; items: ManageItem[] }[] = [
  {
    title: 'Stock & supply',
    items: [
      { icon: 'shopping-cart', label: 'Purchases', subtitle: 'Suppliers and purchase orders', route: '/manage/purchases', color: '#F59E0B' },
      { icon: 'warehouse', label: 'Warehouse', subtitle: 'Stores and stock transfers', route: '/manage/warehouse', color: '#0EA5E9' },
    ],
  },
  {
    title: 'People',
    items: [
      { icon: 'people', label: 'CRM', subtitle: 'Leads, deals and activities', route: '/manage/crm', color: '#EC4899' },
      { icon: 'badge', label: 'HR', subtitle: 'Employees and attendance', route: '/manage/hr', color: '#8B5CF6' },
    ],
  },
  {
    title: 'Money & production',
    items: [
      { icon: 'account-balance', label: 'Finance', subtitle: 'Accounts, journal and invoices', route: '/manage/finance', color: '#3B82F6' },
      { icon: 'factory', label: 'Manufacturing', subtitle: 'Bills of materials and work orders', route: '/manage/manufacturing', color: '#EF4444' },
    ],
  },
];

export default function ManageHubScreen() {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title="Manage" subtitle="Everything for your business" icon="dashboard-customize" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <TouchableOpacity
          testID="manage-featured"
          activeOpacity={0.9}
          style={styles.featured}
          onPress={() => router.push(FEATURED.route)}
        >
          <Gradient colors={['#00D4AA', '#0E7C66', '#073B35']} angle="diagonal" />
          <View style={[styles.ring, { right: -60, top: -70 }]} />
          <MaterialIcons name="inventory-2" size={120} color="rgba(255,255,255,0.10)" style={styles.featuredBgIcon} />
          <View style={styles.featuredIcon}>
            <MaterialIcons name={FEATURED.icon} size={26} color="#0E7C66" />
          </View>
          <Text style={styles.featuredEyebrow}>MOST USED</Text>
          <Text style={styles.featuredTitle}>{FEATURED.label}</Text>
          <Text style={styles.featuredSub}>{FEATURED.subtitle}</Text>
          <View style={styles.featuredCta}>
            <Text style={styles.featuredCtaText}>Open inventory</Text>
            <MaterialIcons name="arrow-forward" size={16} color="#0E7C66" />
          </View>
        </TouchableOpacity>

        {SECTIONS.map((section) => (
          <View key={section.title}>
            <Text style={styles.sectionTitle}>{section.title.toUpperCase()}</Text>
            <View style={styles.grid}>
              {section.items.map((item) => (
                <TouchableOpacity
                  key={item.route}
                  testID={`manage-${item.label.toLowerCase()}`}
                  activeOpacity={0.85}
                  style={styles.tile}
                  onPress={() => router.push(item.route)}
                >
                  <View style={styles.tileTop}>
                    <View style={styles.tileIcon}>
                      <MaterialIcons name={item.icon} size={20} color={COLORS.primaryDark} />
                    </View>
                    <View style={styles.tileArrow}>
                      <MaterialIcons name="north-east" size={14} color={COLORS.gray[500]} />
                    </View>
                  </View>
                  <Text style={styles.tileLabel} numberOfLines={1}>{item.label}</Text>
                  <Text style={styles.tileSub} numberOfLines={2}>{item.subtitle}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.md, paddingBottom: 130 },
  featured: { borderRadius: 24, overflow: 'hidden', padding: SPACING.lg, marginTop: SPACING.sm },
  ring: { position: 'absolute', width: 200, height: 200, borderRadius: 999, borderWidth: 24, borderColor: 'rgba(255,255,255,0.07)' },
  featuredBgIcon: { position: 'absolute', right: -14, bottom: -24 },
  featuredIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  featuredEyebrow: { fontFamily: FONTS.bold, fontSize: 10, letterSpacing: 1.4, color: 'rgba(255,255,255,0.8)', marginTop: SPACING.md },
  featuredTitle: { fontFamily: FONTS.bold, fontSize: 22, color: '#FFFFFF' },
  featuredSub: { fontFamily: FONTS.regular, fontSize: 13, color: 'rgba(255,255,255,0.88)', marginTop: 2, maxWidth: '80%' },
  featuredCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: SPACING.md,
  },
  featuredCtaText: { fontFamily: FONTS.semibold, fontSize: 13, color: '#0E7C66' },
  sectionTitle: { fontFamily: FONTS.bold, fontSize: 11, letterSpacing: 1.2, color: COLORS.gray[500], marginTop: SPACING.lg, marginBottom: SPACING.sm, marginLeft: 4 },
  grid: { flexDirection: 'row', gap: SPACING.sm + 4 },
  tile: {
    flex: 1,
    minWidth: 0,
    borderRadius: 20,
    padding: SPACING.md,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.gray[100],
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  tileIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.teal[50] },
  tileArrow: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.gray[50] },
  tileLabel: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.text, marginTop: SPACING.md },
  tileSub: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.gray[600], marginTop: 2, lineHeight: 17, minHeight: 34 },
});
