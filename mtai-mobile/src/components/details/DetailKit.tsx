/**
 * Building blocks of the order-details bottom sheet, shared by every detail
 * sheet (orders, purchase orders, suppliers, deliveries, products, incidents,
 * journal entries, transfers) so they all look and read the same.
 */
import React from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Button from '../Button';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';

type IconName = keyof typeof MaterialIcons.glyphMap;

/** Scrollable body of a detail sheet: cards stacked with even gaps. */
export function DetailBody({ children, testID }: { children: React.ReactNode; testID?: string }) {
  return (
    <ScrollView contentContainerStyle={kit.body} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" testID={testID}>
      {children}
    </ScrollView>
  );
}

/** White rounded card; give it a title (and an optional right-hand note). */
export function DetailCard({
  title,
  right,
  children,
  style,
  testID,
}: {
  title?: string;
  right?: React.ReactNode;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <View style={[kit.card, style]} testID={testID}>
      {title || right ? (
        <View style={kit.rowBetween}>
          {title ? <Text style={kit.cardTitle}>{title}</Text> : <View />}
          {typeof right === 'string' ? <Text style={kit.note}>{right}</Text> : right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Coloured status pill with a dot. */
export function StatusPill({ label, color, dot = true }: { label: string; color: string; dot?: boolean }) {
  return (
    <View style={[kit.pill, { backgroundColor: `${color}1A` }]}>
      {dot ? <View style={[kit.dot, { backgroundColor: color }]} /> : null}
      <Text style={[kit.pillText, { color }]}>{label}</Text>
    </View>
  );
}

/** The first row of a status card: pill on the left, big amount on the right. */
export function StatusHeader({ label, color, amount }: { label: string; color: string; amount?: string }) {
  return (
    <View style={kit.rowBetween}>
      <StatusPill label={label} color={color} />
      {amount ? <Text style={kit.total}>{amount}</Text> : null}
    </View>
  );
}

/** Horizontal progress: done steps ticked, the current one ringed. */
export function Stepper({ steps, current, testID }: { steps: string[]; current: number; testID?: string }) {
  return (
    <View style={kit.stepper} testID={testID}>
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <View key={label} style={kit.step}>
            <View style={kit.stepTrack}>
              <View style={[kit.stepLine, i === 0 && kit.hidden, i <= current && kit.stepLineOn]} />
              <View style={[kit.stepDot, (done || active) && kit.stepDotOn, active && kit.stepDotActive]}>
                {done ? <MaterialIcons name="check" size={12} color={COLORS.white} /> : null}
              </View>
              <View style={[kit.stepLine, i === steps.length - 1 && kit.hidden, i < current && kit.stepLineOn]} />
            </View>
            <Text style={[kit.stepLabel, (done || active) && kit.stepLabelOn]} numberOfLines={2}>
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** Red (or other) notice inside a card, e.g. "This order was cancelled". */
export function Banner({ icon = 'block', text, tone = 'danger' }: { icon?: IconName; text: string; tone?: 'danger' | 'info' | 'warning' }) {
  const c = tone === 'danger' ? { bg: COLORS.red[50], fg: COLORS.red[700] } : tone === 'warning' ? { bg: '#FFF7E6', fg: '#B45309' } : { bg: COLORS.primarySurface, fg: COLORS.primaryDark };
  return (
    <View style={[kit.banner, { backgroundColor: c.bg }]}>
      <MaterialIcons name={icon} size={16} color={c.fg} />
      <Text style={[kit.bannerText, { color: c.fg }]}>{text}</Text>
    </View>
  );
}

/** Grey strip with an icon, a label and a coloured value ("Store feedback · Available"). */
export function FeedbackStrip({ icon, label, value, color }: { icon: IconName; label: string; value: string; color: string }) {
  return (
    <View style={kit.feedback}>
      <MaterialIcons name={icon} size={16} color={color} />
      <Text style={kit.feedbackLabel}>{label}</Text>
      <Text style={[kit.feedbackValue, { color }]}>{value}</Text>
    </View>
  );
}

/** A line item: thumbnail (or initial), name, sub line, optional coloured note, amount. */
export function ItemLine({
  name,
  sub,
  amount,
  imageUri,
  note,
  noteColor,
  first,
  testID,
}: {
  name: string;
  sub?: string;
  amount?: string;
  imageUri?: string | null;
  note?: string | null;
  noteColor?: string;
  first?: boolean;
  testID?: string;
}) {
  return (
    <View style={[kit.item, !first && kit.itemBorder]} testID={testID}>
      {imageUri ? (
        <Image source={{ uri: imageUri }} style={kit.thumb} />
      ) : (
        <View style={[kit.thumb, kit.thumbEmpty]}>
          <Text style={kit.thumbInitial}>{(name || '?').charAt(0).toUpperCase()}</Text>
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={kit.itemName} numberOfLines={2}>
          {name}
        </Text>
        {sub ? <Text style={kit.itemSub}>{sub}</Text> : null}
        {note ? <Text style={[kit.itemNote, { color: noteColor ?? COLORS.gray[500] }]}>{note}</Text> : null}
      </View>
      {amount ? <Text style={kit.itemTotal}>{amount}</Text> : null}
    </View>
  );
}

/** Dashed-top money summary: rows then a bold total. */
export function Ledger({ rows, totalLabel = 'Total', total }: { rows: [string, string | null | undefined][]; totalLabel?: string; total: string }) {
  return (
    <View style={kit.ledger}>
      {rows
        .filter(([, v]) => v != null && v !== '')
        .map(([k, v]) => (
          <View key={k} style={kit.rowBetween}>
            <Text style={kit.ledK}>{k}</Text>
            <Text style={kit.ledV}>{v}</Text>
          </View>
        ))}
      <View style={[kit.rowBetween, kit.grand]}>
        <Text style={kit.grandK}>{totalLabel}</Text>
        <Text style={kit.grandV}>{total}</Text>
      </View>
    </View>
  );
}

/** Icon tile + label on the left, value on the right. Hidden when there is no value. */
export function InfoRow({ icon, label, value, testID }: { icon: IconName; label: string; value?: string | number | null; testID?: string }) {
  if (value === null || value === undefined || value === '') return null;
  return (
    <View style={kit.info} testID={testID}>
      <View style={kit.infoIcon}>
        <MaterialIcons name={icon} size={15} color={COLORS.primaryDark} />
      </View>
      <Text style={kit.infoK}>{label}</Text>
      <Text style={kit.infoV} numberOfLines={3}>
        {String(value)}
      </Text>
    </View>
  );
}

/** Two or three big numbers side by side inside a card. */
export function StatGrid({ stats }: { stats: { label: string; value: string; color?: string }[] }) {
  return (
    <View style={kit.stats}>
      {stats.map((s) => (
        <View key={s.label} style={kit.stat}>
          <Text style={[kit.statValue, s.color ? { color: s.color } : null]} numberOfLines={1} adjustsFontSizeToFit>
            {s.value}
          </Text>
          <Text style={kit.statLabel} numberOfLines={1}>
            {s.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function SheetLoading() {
  return (
    <View style={kit.center}>
      <ActivityIndicator color={COLORS.primary} />
    </View>
  );
}

export function SheetError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={kit.center}>
      <MaterialIcons name="error-outline" size={28} color={COLORS.gray[400]} />
      <Text style={kit.muted}>{message}</Text>
      {onRetry ? <Button title="Retry" variant="outline" size="sm" onPress={onRetry} /> : null}
    </View>
  );
}

/** Square tile used as the sheet's leading visual when there is no avatar. */
export function SheetIcon({ icon, color = COLORS.primaryDark }: { icon: IconName; color?: string }) {
  return (
    <View style={[kit.headIcon, { backgroundColor: `${color}1A` }]}>
      <MaterialIcons name={icon} size={20} color={color} />
    </View>
  );
}

/** Round icon button for a sheet footer (edit, delete, cancel), beside the main button. */
export function SheetIconButton({
  icon,
  onPress,
  tone = 'neutral',
  label,
  testID,
  disabled,
}: {
  icon: IconName;
  onPress: () => void;
  tone?: 'neutral' | 'danger';
  label: string;
  testID?: string;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[kit.iconBtn, tone === 'danger' ? kit.iconDanger : kit.iconNeutral, disabled && { opacity: 0.5 }]}
      testID={testID}
      accessibilityLabel={label}
      hitSlop={4}
    >
      <MaterialIcons name={icon} size={20} color={tone === 'danger' ? COLORS.red[700] : COLORS.primaryDark} />
    </TouchableOpacity>
  );
}

export const kit = StyleSheet.create({
  iconBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  iconNeutral: { backgroundColor: COLORS.teal[50] },
  iconDanger: { backgroundColor: COLORS.red[50] },
  center: { padding: SPACING.xl, alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, minHeight: 220 },
  body: { paddingHorizontal: SPACING.md, paddingTop: SPACING.xs, paddingBottom: SPACING.lg, gap: SPACING.md },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg + 4, padding: SPACING.md, gap: SPACING.sm + 2, ...SHADOWS.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  cardTitle: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text },
  note: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.gray[500] },
  muted: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.gray[500], textAlign: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.xs },
  total: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.text },
  banner: { flexDirection: 'row', gap: 8, alignItems: 'center', borderRadius: 12, padding: 10 },
  bannerText: { flex: 1, fontFamily: FONTS.medium, fontSize: FONTS.size.sm },
  stepper: { flexDirection: 'row', marginTop: 4 },
  step: { flex: 1, alignItems: 'center' },
  stepTrack: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  stepLine: { flex: 1, height: 3, backgroundColor: COLORS.gray[200] },
  stepLineOn: { backgroundColor: COLORS.primary },
  hidden: { opacity: 0 },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.gray[300],
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  stepDotActive: { backgroundColor: COLORS.white, borderWidth: 6 },
  stepLabel: { fontFamily: FONTS.medium, fontSize: 10, color: COLORS.gray[400], marginTop: 6, textAlign: 'center', paddingHorizontal: 2 },
  stepLabelOn: { color: COLORS.text, fontFamily: FONTS.semibold },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.gray[50], borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  feedbackLabel: { flex: 1, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.gray[600] },
  feedbackValue: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm + 2, paddingVertical: SPACING.sm },
  itemBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.gray[200] },
  thumb: { width: 48, height: 48, borderRadius: 12, backgroundColor: COLORS.gray[100] },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primarySurface },
  thumbInitial: { fontFamily: FONTS.bold, fontSize: 18, color: COLORS.primaryDark },
  itemName: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm + 1, color: COLORS.text },
  itemSub: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs + 1, color: COLORS.gray[500], marginTop: 1 },
  itemNote: { fontFamily: FONTS.medium, fontSize: FONTS.size.xs, marginTop: 2 },
  itemTotal: { fontFamily: FONTS.semibold, fontSize: FONTS.size.sm, color: COLORS.text },
  ledger: { borderTopWidth: 1, borderTopColor: COLORS.gray[200], borderStyle: 'dashed', paddingTop: SPACING.sm, gap: 6 },
  ledK: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.gray[500] },
  ledV: { fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.text },
  grand: { marginTop: 4, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.gray[200] },
  grandK: { fontFamily: FONTS.bold, fontSize: FONTS.size.md, color: COLORS.text },
  grandV: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.primaryDark },
  info: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm },
  infoIcon: { width: 26, height: 26, borderRadius: 8, backgroundColor: COLORS.primarySurface, alignItems: 'center', justifyContent: 'center' },
  infoK: { width: 84, fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.gray[500], paddingTop: 4 },
  infoV: { flex: 1, fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.text, textAlign: 'right', paddingTop: 4 },
  stats: { flexDirection: 'row', gap: SPACING.sm },
  stat: { flex: 1, backgroundColor: COLORS.gray[50], borderRadius: 12, paddingVertical: 10, paddingHorizontal: 8, alignItems: 'center' },
  statValue: { fontFamily: FONTS.bold, fontSize: FONTS.size.lg, color: COLORS.text },
  statLabel: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.gray[500], marginTop: 2 },
  headIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
