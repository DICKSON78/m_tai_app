import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS, RADIUS, SPACING } from '../../constants/theme';
import { useLightStatusBarWhen } from '../../hooks/useLightStatusBar';

interface Props {
  visible: boolean;
  title?: string;
  hint?: string;
  onClose: () => void;
  onScanned: (code: string) => void;
}

const TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'code93', 'itf14', 'codabar', 'qr'] as const;

/** Full-screen barcode scanner (camera + torch), with typing the code as a fallback. */
export default function BarcodeScanner({ visible, title = 'Scan barcode', hint, onClose, onScanned }: Props) {
  const insets = useSafeAreaInsets();
  useLightStatusBarWhen(visible);
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [manual, setManual] = useState('');
  const done = useRef(false);

  // Fresh state each time the scanner opens.
  useEffect(() => {
    if (!visible) return;
    done.current = false;
    setManual('');
    setTorch(false);
  }, [visible]);

  // Ask for the camera once per opening (not on every permission update).
  const asked = useRef(false);
  useEffect(() => {
    if (!visible) {
      asked.current = false;
      return;
    }
    if (!asked.current && permission && !permission.granted && permission.canAskAgain) {
      asked.current = true;
      void requestPermission();
    }
  }, [visible, permission, requestPermission]);

  const finish = (code: string) => {
    const c = code.trim();
    if (!c || done.current) return;
    done.current = true;
    onScanned(c);
  };

  const cameraReady = permission?.granted;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root} testID="barcode-scanner">
        {cameraReady ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torch}
            barcodeScannerSettings={{ barcodeTypes: [...TYPES] }}
            onBarcodeScanned={({ data }) => finish(String(data ?? ''))}
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.noCam]}>
            <MaterialIcons name="no-photography" size={40} color="rgba(255,255,255,0.7)" />
            <Text style={styles.noCamText}>
              {permission && !permission.canAskAgain
                ? 'Camera access is off. Allow it in Settings, or type the barcode below.'
                : Platform.OS === 'web'
                  ? 'Camera scanning may not work in this browser. Type the barcode below.'
                  : 'Allow camera access to scan barcodes.'}
            </Text>
            {permission && !permission.granted && permission.canAskAgain ? (
              <TouchableOpacity style={styles.allowBtn} onPress={() => void requestPermission()}>
                <Text style={styles.allowText}>Allow camera</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        )}

        {/* Top bar */}
        <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity style={styles.roundBtn} onPress={onClose} testID="scanner-close" accessibilityLabel="Close">
            <MaterialIcons name="close" size={22} color={COLORS.white} />
          </TouchableOpacity>
          <Text style={styles.title}>{title}</Text>
          {cameraReady ? (
            <TouchableOpacity style={styles.roundBtn} onPress={() => setTorch((t) => !t)} accessibilityLabel="Torch">
              <MaterialIcons name={torch ? 'flash-on' : 'flash-off'} size={22} color={COLORS.white} />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 42 }} />
          )}
        </View>

        {/* Aiming frame */}
        {cameraReady ? (
          <View pointerEvents="none" style={styles.frameWrap}>
            <View style={styles.frame}>
              <View style={[styles.corner, styles.tl]} />
              <View style={[styles.corner, styles.tr]} />
              <View style={[styles.corner, styles.bl]} />
              <View style={[styles.corner, styles.br]} />
            </View>
            <Text style={styles.hint}>{hint ?? 'Point the camera at the barcode'}</Text>
          </View>
        ) : null}

        {/* Manual entry */}
        <View style={[styles.bottom, { paddingBottom: insets.bottom + SPACING.md }]}>
          <Text style={styles.manualLabel}>Or type the barcode</Text>
          <View style={styles.manualRow}>
            <TextInput
              value={manual}
              onChangeText={setManual}
              placeholder="e.g. 6201234567890"
              placeholderTextColor={COLORS.gray[400]}
              style={styles.manualInput}
              autoCapitalize="characters"
              returnKeyType="search"
              onSubmitEditing={() => finish(manual)}
              testID="scanner-manual"
            />
            <TouchableOpacity
              style={[styles.goBtn, !manual.trim() && { opacity: 0.5 }]}
              disabled={!manual.trim()}
              onPress={() => finish(manual)}
              testID="scanner-manual-go"
            >
              <MaterialIcons name="arrow-forward" size={22} color={COLORS.white} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const C = 26;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  noCam: { alignItems: 'center', justifyContent: 'center', padding: SPACING.xl, gap: SPACING.md },
  noCamText: { fontFamily: FONTS.regular, fontSize: FONTS.size.md, color: 'rgba(255,255,255,0.85)', textAlign: 'center' },
  allowBtn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.lg, paddingHorizontal: 20, paddingVertical: 10 },
  allowText: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: '#062C26' },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
  },
  roundBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: FONTS.semibold, fontSize: FONTS.size.lg, color: COLORS.white },
  frameWrap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  frame: { width: 270, height: 170 },
  corner: { position: 'absolute', width: C, height: C, borderColor: COLORS.primary },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 12 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 12 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 12 },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 12 },
  hint: { marginTop: SPACING.lg, fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.white },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    gap: 8,
  },
  manualLabel: { fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: 'rgba(255,255,255,0.8)' },
  manualRow: { flexDirection: 'row', gap: 8 },
  manualInput: {
    flex: 1,
    minWidth: 0,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 14,
    height: 48,
    fontFamily: FONTS.medium,
    fontSize: FONTS.size.md,
    color: COLORS.text,
    letterSpacing: 1,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  goBtn: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
