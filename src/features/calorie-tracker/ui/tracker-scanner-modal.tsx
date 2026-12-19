import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useActiveConsent, useGrantConsentType } from '@entities/consent';
import type { ScanPhoto } from '@entities/food-scan';
import { tapConfirm, tapSelection } from '@shared/lib';
import { Font } from '@shared/ui/theme';

import type { useMealScanner } from '../model/use-meal-scanner';

type MealScanner = ReturnType<typeof useMealScanner>;

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const FAILURES: Record<string, string> = {
  no_food_found: 'I could not find food in that photo. Try again with the food in view and good light.',
  llm_unavailable: 'The scanning service is busy right now. Try again in a moment.',
  rate_limited: 'You have scanned a lot today. Try again tomorrow.',
  unsupported_file: 'Only JPEG and PNG photos can be scanned.',
  photo_too_large: 'That photo is too big. Choose one under 5 MB.',
  food_image_consent_required: 'Allow food photos first, then try again.',
  llm_consent_required: 'Allow food photos first, then try again.',
};

export function TrackerScannerModal({
  visible,
  scanner,
  onSubmitted,
  onClose,
}: {
  visible: boolean;
  scanner: MealScanner;
  onSubmitted: (uri: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const foodConsent = useActiveConsent('food_image');
  const llmConsent = useActiveConsent('llm_processing');
  const grant = useGrantConsentType();
  const [flashOn, setFlashOn] = useState(false);
  const [captured, setCaptured] = useState<ScanPhoto | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const consented = foodConsent.granted && llmConsent.granted;

  // Automatically request camera permission when the scanner opens so the live viewfinder appears right away.
  useEffect(() => {
    if (visible && permission && !permission.granted && permission.canAskAgain) {
      void requestPermission();
    }
  }, [visible, permission, requestPermission]);

  // A scan that is working goes on in the dashboard after the scanner closes.
  function handleClose() {
    if (scanner.phase !== 'working') scanner.reset();
    setCaptured(null);
    setLocalError(null);
    onClose();
  }

  async function ensureConsent(): Promise<boolean> {
    if (consented) return true;
    try {
      if (!foodConsent.granted) await grant.mutateAsync('food_image');
      if (!llmConsent.granted) await grant.mutateAsync('llm_processing');
      return true;
    } catch {
      setLocalError('Could not save your scanning permission. Try again.');
      return false;
    }
  }

  async function submitPhoto(photo: ScanPhoto) {
    setLocalError(null);
    setCaptured(photo);
    const ok = await ensureConsent();
    if (!ok) return;
    onSubmitted(photo.uri);
    scanner.scan(photo);
    // The analysis carries on in the dashboard, so the scanner closes as soon as it starts.
    setCaptured(null);
    setLocalError(null);
    onClose();
  }

  async function handleSnap() {
    if (!cameraRef.current || scanner.phase === 'working') return;
    tapConfirm();
    setLocalError(null);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.8, skipProcessing: false });
      if (photo?.uri) {
        await submitPhoto({ uri: photo.uri, name: 'meal-scan.jpg', type: 'image/jpeg' });
      }
    } catch {
      setLocalError('Could not take the photo. Try again.');
    }
  }

  async function handleLibrary() {
    if (scanner.phase === 'working') return;
    tapSelection();
    setLocalError(null);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['image/jpeg', 'image/png'],
        multiple: false,
        copyToCacheDirectory: true,
      });
      if (picked.canceled) return;
      const asset = picked.assets[0];
      if (asset.size && asset.size > MAX_PHOTO_BYTES) {
        setLocalError('Choose a photo under 5 MB.');
        return;
      }
      await submitPhoto({
        uri: asset.uri,
        name: asset.name,
        type: asset.mimeType ?? 'image/jpeg',
      });
    } catch {
      setLocalError('Could not open your photo library.');
    }
  }

  function handleRetry() {
    scanner.reset();
    setCaptured(null);
    setLocalError(null);
  }

  const errorText = localError ?? (scanner.failure ? (FAILURES[scanner.failure] ?? 'Could not scan that photo. Try again.') : null);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={handleClose}>
      <View style={styles.root}>
        {/* Viewfinder or captured photo preview */}
        {captured ? (
          <Image source={{ uri: captured.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : permission?.granted ? (
          <CameraView ref={cameraRef} facing="back" enableTorch={flashOn} style={StyleSheet.absoluteFill} />
        ) : (
          <View style={styles.permissionBox}>
            <Ionicons name="camera-outline" size={44} color="#FFFFFF" />
            <Text style={styles.permissionTitle}>Camera access needed</Text>
            <Text style={styles.permissionBody}>
              Allow camera access to scan your meal directly, or pick a photo from your library.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void requestPermission()}
              style={({ pressed }) => [styles.permissionBtn, pressed && styles.pressed]}>
              <Text style={styles.permissionBtnText}>Allow camera</Text>
            </Pressable>
          </View>
        )}

        {/* Top overlay bar: Back, "Scanner" title, More info */}
        <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close scanner"
            hitSlop={10}
            onPress={handleClose}
            style={({ pressed }) => [styles.glassCircle, pressed && styles.pressed]}>
            <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
          </Pressable>

          <Text style={styles.topTitle}>Scanner</Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={flashOn ? 'Turn flash off' : 'Turn flash on'}
            hitSlop={10}
            onPress={() => {
              tapSelection();
              setFlashOn((f) => !f);
            }}
            style={({ pressed }) => [styles.glassCircle, flashOn && styles.flashActive, pressed && styles.pressed]}>
            <Ionicons name={flashOn ? 'flash' : 'flash-off'} size={20} color={flashOn ? '#14121C' : '#FFFFFF'} />
          </Pressable>
        </View>

        {/* Center framing reticle when live camera is active */}
        {!captured && permission?.granted ? (
          <View style={styles.reticleWrap} pointerEvents="none">
            <View style={styles.reticle}>
              <View style={[styles.corner, styles.cornerTL]} />
              <View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} />
              <View style={[styles.corner, styles.cornerBR]} />
            </View>
          </View>
        ) : null}

        {/* Working / Error status overlay */}
        {scanner.phase === 'working' || errorText ? (
          <View style={styles.statusOverlay}>
            <View style={styles.statusCard}>
              {scanner.phase === 'working' ? (
                <>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={styles.statusTitle}>Looking at your meal...</Text>
                </>
              ) : (
                <>
                  <Text style={styles.statusTitle}>{errorText}</Text>
                  <Pressable accessibilityRole="button" onPress={handleRetry} style={styles.retryBtn}>
                    <Text style={styles.retryText}>Try again</Text>
                  </Pressable>
                </>
              )}
            </View>
          </View>
        ) : null}

        {/* Bottom controls: mode pills + flash & shutter */}
        <View style={[styles.bottomControls, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
          <View style={styles.shutterRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Choose a photo from your library"
              onPress={() => void handleLibrary()}
              style={({ pressed }) => [styles.glassCircle, pressed && styles.pressed]}>
              <Ionicons name="image-outline" size={20} color="#FFFFFF" />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Take meal photo"
              disabled={!permission?.granted || scanner.phase === 'working'}
              onPress={() => void handleSnap()}
              style={({ pressed }) => [
                styles.shutterOuter,
                (!permission?.granted || scanner.phase === 'working') && styles.shutterDisabled,
                pressed && styles.pressed,
              ]}>
              <View style={styles.shutterInner} />
            </Pressable>

            <View style={styles.shutterSpacer} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const CORNER_SIZE = 28;
const CORNER_THICK = 3.5;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0D0C12',
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    zIndex: 10,
  },
  glassCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(20, 18, 28, 0.52)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flashActive: {
    backgroundColor: '#FFFFFF',
  },
  topTitle: {
    fontFamily: Font.semibold,
    fontSize: 17,
    lineHeight: 22,
    color: '#FFFFFF',
  },
  infoBanner: {
    marginHorizontal: 20,
    marginTop: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(20, 18, 28, 0.78)',
  },
  infoText: {
    fontFamily: Font.regular,
    fontSize: 13,
    lineHeight: 19,
    color: '#FFFFFF',
  },
  permissionBox: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  permissionTitle: {
    fontFamily: Font.bold,
    fontSize: 20,
    lineHeight: 26,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  permissionBody: {
    fontFamily: Font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255, 255, 255, 0.78)',
    textAlign: 'center',
  },
  permissionBtn: {
    marginTop: 6,
    height: 46,
    paddingHorizontal: 22,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionBtnText: {
    fontFamily: Font.semibold,
    fontSize: 15,
    color: '#14121C',
  },
  reticleWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticle: {
    width: 236,
    height: 236,
  },
  corner: {
    position: 'absolute',
    width: CORNER_SIZE,
    height: CORNER_SIZE,
    borderColor: '#FFFFFF',
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: CORNER_THICK,
    borderLeftWidth: CORNER_THICK,
    borderTopLeftRadius: 14,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: CORNER_THICK,
    borderRightWidth: CORNER_THICK,
    borderTopRightRadius: 14,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: CORNER_THICK,
    borderLeftWidth: CORNER_THICK,
    borderBottomLeftRadius: 14,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: CORNER_THICK,
    borderRightWidth: CORNER_THICK,
    borderBottomRightRadius: 14,
  },
  statusOverlay: {
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: 'rgba(20, 18, 28, 0.86)',
  },
  statusTitle: {
    flexShrink: 1,
    fontFamily: Font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: '#FFFFFF',
  },
  retryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
  },
  retryText: {
    fontFamily: Font.semibold,
    fontSize: 13,
    color: '#14121C',
  },
  bottomControls: {
    paddingHorizontal: 18,
    gap: 20,
  },
  modeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
  },
  modePillActive: {
    flex: 1,
    maxWidth: 112,
    height: 62,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  modePill: {
    flex: 1,
    maxWidth: 112,
    height: 62,
    borderRadius: 16,
    backgroundColor: 'rgba(20, 18, 28, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  modeTextActive: {
    fontFamily: Font.semibold,
    fontSize: 12,
    lineHeight: 16,
    color: '#14121C',
  },
  modeText: {
    fontFamily: Font.medium,
    fontSize: 12,
    lineHeight: 16,
    color: '#FFFFFF',
  },
  shutterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
  },
  shutterDisabled: {
    opacity: 0.45,
  },
  shutterSpacer: {
    width: 44,
    height: 44,
  },
  pressed: {
    opacity: 0.78,
  },
});
