import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Header from '../components/Header';
import { TRANSPORT_CONTENT as C } from '../content/transport';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import Gradient from '../components/transport/Gradient';
import { THEME_GRADIENT } from '../components/Header';

type Icon = keyof typeof MaterialIcons.glyphMap;
const MODE_ICONS: Icon[] = ['two-wheeler', 'airport-shuttle', 'local-shipping', 'rv-hookup', 'train', 'directions-boat', 'flight', 'markunread-mailbox'];
const SERVICE_ICONS: Icon[] = ['bolt', 'schedule', 'savings', 'home'];
const CATEGORIES: { icon: Icon; label: string }[] = [
  { icon: 'local-shipping', label: 'Road' },
  { icon: 'mail', label: 'Mail' },
  { icon: 'flight', label: 'Air' },
  { icon: 'directions-boat', label: 'Sea' },
  { icon: 'train', label: 'Rail' },
];

/** Transport spec §2/§9: categories, delivery options and the inspection notice (mirrors the web page). */
export default function TransportServicesScreen() {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title="Transport services" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Gradient colors={THEME_GRADIENT} angle="diagonal" />
          <Text style={styles.eyebrow}>M-TAI • TRANSPORT</Text>
          <Text style={styles.heroTitle}>{C.heroTitle}</Text>
          <Text style={styles.heroText}>{C.heroSubtitle}</Text>
          <View style={styles.catRow}>
            {CATEGORIES.map((c) => (
              <View key={c.label} style={styles.cat}>
                <MaterialIcons name={c.icon} size={18} color={COLORS.white} />
                <Text style={styles.catText}>{c.label}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.notice} testID="transport-notice">
          <MaterialIcons name="fact-check" size={20} color={COLORS.primaryDark} />
          <Text style={styles.noticeText}>{C.note}</Text>
        </View>

        <Text style={styles.section}>Delivery options</Text>
        {C.services.map((s, i) => (
          <View key={s.title} style={styles.card}>
            <View style={styles.iconCircle}>
              <MaterialIcons name={SERVICE_ICONS[i] ?? 'local-shipping'} size={20} color={COLORS.primaryDark} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{s.title}</Text>
              <Text style={styles.tagline}>{s.tagline}</Text>
              <Text style={styles.cardText}>{s.desc}</Text>
            </View>
          </View>
        ))}

        <Text style={styles.section}>{C.modesTitle}</Text>
        <Text style={styles.intro}>{C.modesIntro}</Text>
        <View style={styles.grid}>
          {C.modes.map((m, i) => (
            <View key={m.title} style={styles.mode}>
              <MaterialIcons name={MODE_ICONS[i] ?? 'local-shipping'} size={22} color={COLORS.primaryDark} />
              <Text style={styles.modeTitle}>{m.title}</Text>
              <Text style={styles.modeText}>{m.desc}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.section}>{C.howTitle}</Text>
        {C.steps.map((s, i) => (
          <View key={s.title} style={styles.step}>
            <View style={styles.stepNum}><Text style={styles.stepNumText}>{i + 1}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{s.title}</Text>
              <Text style={styles.cardText}>{s.desc}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.md, paddingBottom: SPACING.xl * 2 },
  hero: { overflow: 'hidden', backgroundColor: COLORS.primaryDark, borderRadius: RADIUS.lg, padding: SPACING.lg, marginBottom: SPACING.md },
  eyebrow: { color: 'rgba(255,255,255,0.8)', fontFamily: FONTS.bold, fontSize: 11, letterSpacing: 1.5 },
  heroTitle: { color: COLORS.white, fontFamily: FONTS.bold, fontSize: 22, marginTop: 6, lineHeight: 28 },
  heroText: { color: 'rgba(255,255,255,0.9)', fontFamily: FONTS.regular, fontSize: 13, marginTop: 8, lineHeight: 19 },
  catRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: SPACING.md },
  cat: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.full },
  catText: { color: COLORS.white, fontFamily: FONTS.semibold, fontSize: 12 },
  notice: { flexDirection: 'row', gap: 10, backgroundColor: COLORS.teal[50], borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.md },
  noticeText: { flex: 1, color: COLORS.secondary, fontFamily: FONTS.regular, fontSize: 13, lineHeight: 19 },
  section: { fontFamily: FONTS.bold, fontSize: 17, color: COLORS.secondary, marginTop: SPACING.md, marginBottom: SPACING.sm },
  intro: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.gray[500], marginBottom: SPACING.sm },
  card: { flexDirection: 'row', gap: 12, backgroundColor: COLORS.white, borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.sm, ...SHADOWS.sm },
  iconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.secondary },
  tagline: { fontFamily: FONTS.semibold, fontSize: 12, color: COLORS.primaryDark, marginTop: 2 },
  cardText: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.gray[600], marginTop: 4, lineHeight: 19 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  mode: { width: '48%', flexGrow: 1, backgroundColor: COLORS.white, borderRadius: RADIUS.md, padding: SPACING.md, ...SHADOWS.sm },
  modeTitle: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.secondary, marginTop: 6 },
  modeText: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.gray[500], marginTop: 2, lineHeight: 17 },
  step: { flexDirection: 'row', gap: 12, backgroundColor: COLORS.white, borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.sm, ...SHADOWS.sm },
  stepNum: { width: 28, height: 28, borderRadius: 14, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { color: COLORS.white, fontFamily: FONTS.bold, fontSize: 13 },
});
