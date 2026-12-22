import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { copyShopCode, qrSvg, shareShopCode, shareShopPoster, shopLink, type PosterShop } from '../utils/shopCode';

/** Shop Code chip with copy + share icons beside it. */
export function ShopCodeChip({ code, shopName, compact }: { code: string; shopName?: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const copy = async () => {
    await copyShopCode(code);
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  };

  return (
    <View style={[styles.chip, compact && styles.chipCompact]}>
      <Text style={[styles.chipCode, compact && styles.chipCodeCompact]} selectable testID="shop-code-value">
        {code}
      </Text>
      <TouchableOpacity onPress={copy} hitSlop={8} style={styles.chipBtn} testID="shop-code-copy" accessibilityLabel="Copy Shop Code">
        <MaterialIcons name={copied ? 'check' : 'content-copy'} size={compact ? 16 : 18} color={COLORS.primaryDark} />
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => shareShopCode(code, shopName)}
        hitSlop={8}
        style={styles.chipBtn}
        testID="shop-code-share"
        accessibilityLabel="Share Shop Code"
      >
        <MaterialIcons name="share" size={compact ? 16 : 18} color={COLORS.primaryDark} />
      </TouchableOpacity>
    </View>
  );
}

/** Owner card: Shop Code (copy/share), the shop's QR code and a printable A4 poster. */
export default function ShopCodeCard({ shop }: { shop: PosterShop }) {
  const [xml, setXml] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    qrSvg(shopLink(shop.code), 200)
      .then((s) => alive && setXml(s))
      .catch(() => alive && setXml(null));
    return () => {
      alive = false;
    };
  }, [shop.code]);

  const printPoster = async () => {
    setError(null);
    setPrinting(true);
    try {
      await shareShopPoster(shop);
    } catch {
      setError('Could not create the poster. Try again.');
    } finally {
      setPrinting(false);
    }
  };

  return (
    <View style={styles.card} testID="shop-code-card">
      <View style={styles.headRow}>
        <View style={styles.headIcon}>
          <MaterialIcons name="qr-code-2" size={20} color={COLORS.primaryDark} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Shop Code & QR</Text>
          <Text style={styles.hint}>Customers scan or search it to open your shop and order.</Text>
        </View>
      </View>

      <View style={styles.qrWrap}>
        {xml ? <SvgXml xml={xml} width={168} height={168} /> : <ActivityIndicator color={COLORS.primary} />}
      </View>

      <View style={{ alignItems: 'center' }}>
        <ShopCodeChip code={shop.code} shopName={shop.name} />
      </View>

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={printPoster}
        disabled={printing}
        style={styles.printBtn}
        testID="shop-qr-print"
      >
        {printing ? (
          <ActivityIndicator color={COLORS.white} size="small" />
        ) : (
          <MaterialIcons name="print" size={18} color={COLORS.white} />
        )}
        <Text style={styles.printText}>Print QR poster</Text>
      </TouchableOpacity>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.xl,
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.lg,
    padding: SPACING.md,
    gap: SPACING.md,
    ...SHADOWS.sm,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  headIcon: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.gray[900] },
  hint: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.gray[500], marginTop: 1 },
  qrWrap: {
    alignSelf: 'center',
    width: 188,
    height: 188,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.gray[200],
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primarySurface,
    borderRadius: RADIUS.full,
    paddingLeft: SPACING.md,
    paddingRight: 6,
    paddingVertical: 4,
  },
  chipCompact: { paddingLeft: 10, paddingRight: 4, paddingVertical: 2 },
  chipCode: {
    fontFamily: FONTS.bold,
    fontSize: FONTS.size.lg,
    letterSpacing: 2,
    color: COLORS.gray[900],
    marginRight: 4,
  },
  chipCodeCompact: { fontSize: FONTS.size.sm, letterSpacing: 1 },
  chipBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },
  printBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.primaryDark,
    borderRadius: RADIUS.lg,
    paddingVertical: 12,
  },
  printText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.white },
  error: { fontFamily: FONTS.regular, fontSize: FONTS.size.xs, color: COLORS.red[700], textAlign: 'center' },
});
