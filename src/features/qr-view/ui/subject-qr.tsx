import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import QRCode from 'react-native-qrcode-svg';

import { REOVITA_APP_NAME, REOVITA_LOGO_URL, shareHealthCode, tapConfirm, type QrSvgRef } from '@shared/lib';

// Shows the subject's codename as a QR code, with the code text, a copy button and a share button.
// Share sends one picture: the Reovita card with the logo, the QR, the code and what to do with it.
export function SubjectQr({ codename }: { codename: string }) {
  const [copied, setCopied] = useState(false);
  const qrRef = useRef<QrSvgRef | null>(null);
  const shareCardRef = useRef<ComponentRef<typeof View> | null>(null);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copyCode() {
    tapConfirm();
    await Clipboard.setStringAsync(codename);
    setCopied(true);
  }

  async function shareCode() {
    if (sharing) return;
    tapConfirm();
    setSharing(true);
    try {
      // The web keeps its own card, drawn on a canvas. The phone captures the card below as one picture.
      const card = shareCardRef.current;
      if (Platform.OS === 'web' || !card) {
        await shareHealthCode(codename, qrRef.current);
        return;
      }
      try {
        const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `${REOVITA_APP_NAME} health code` });
      } catch {
        await shareHealthCode(codename, qrRef.current);
      }
    } finally {
      setSharing(false);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.brandRow}>
        <Image source={{ uri: REOVITA_LOGO_URL }} style={styles.brandLogo} />
        <Text style={styles.brandName}>{REOVITA_APP_NAME}</Text>
      </View>

      <View style={styles.qrWrap}>
        <QRCode
          value={codename}
          size={184}
          color="#171717"
          backgroundColor="#FFFFFF"
          logo={{ uri: REOVITA_LOGO_URL }}
          logoSize={36}
          logoBackgroundColor="#FFFFFF"
          logoMargin={4}
          logoBorderRadius={8}
          getRef={(ref: unknown) => {
            qrRef.current = (ref as QrSvgRef | null) ?? null;
          }}
        />
      </View>

      <View style={styles.codeRow}>
        <Text selectable style={styles.code}>
          {codename}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Copy code"
          onPress={copyCode}
          style={styles.iconBtn}>
          <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={18} color="#1F6F3F" />
        </Pressable>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: sharing, disabled: sharing }}
        disabled={sharing}
        onPress={shareCode}
        style={[styles.shareBtn, sharing && styles.shareBtnBusy]}>
        {sharing ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="share-outline" size={18} color="#FFFFFF" />}
        <Text style={styles.shareText}>{sharing ? 'Preparing...' : 'Share code'}</Text>
      </Pressable>

      {/* The card that is shared on the phone. It sits off screen and is captured as one picture. */}
      <View ref={shareCardRef} collapsable={false} style={styles.shareCard} pointerEvents="none">
        <View style={styles.shareBrandRow}>
          <Image source={{ uri: REOVITA_LOGO_URL }} style={styles.shareLogo} />
          <Text style={styles.shareBrand}>{REOVITA_APP_NAME}</Text>
        </View>
        <Text style={styles.shareTitle}>My health code</Text>
        <View style={styles.shareQr}>
          <QRCode value={codename} size={240} color="#171717" backgroundColor="#FFFFFF" logo={{ uri: REOVITA_LOGO_URL }} logoSize={44} logoBackgroundColor="#FFFFFF" logoMargin={4} logoBorderRadius={8} />
        </View>
        <Text style={styles.shareLabel}>Health code</Text>
        <Text style={styles.shareCode}>{codename}</Text>
        <Text style={styles.shareNote}>Scan this QR or enter my health code in {REOVITA_APP_NAME} to link my health records.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#ECEAEF',
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandLogo: {
    width: 24,
    height: 24,
    borderRadius: 6,
  },
  brandName: {
    fontSize: 15,
    fontFamily: 'Poppins_600SemiBold',
    color: '#171717',
  },
  qrWrap: {
    padding: 12,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  code: {
    fontSize: 22,
    fontFamily: 'Poppins_600SemiBold',
    letterSpacing: 0,
    color: '#171717',
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1EDF7',
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    paddingHorizontal: 22,
    borderRadius: 999,
    backgroundColor: '#1F6F3F',
  },
  shareBtnBusy: {
    opacity: 0.75,
  },
  shareText: {
    fontSize: 14,
    fontFamily: 'Poppins_600SemiBold',
    color: '#FFFFFF',
  },
  shareCard: {
    position: 'absolute',
    left: -10000,
    top: 0,
    width: 360,
    padding: 28,
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#FFFFFF',
  },
  shareBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  shareLogo: {
    width: 32,
    height: 32,
    borderRadius: 8,
  },
  shareBrand: {
    fontSize: 20,
    fontFamily: 'Poppins_600SemiBold',
    color: '#171717',
  },
  shareTitle: {
    fontSize: 18,
    fontFamily: 'Poppins_600SemiBold',
    color: '#171717',
  },
  shareQr: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#FFFFFF',
  },
  shareLabel: {
    fontSize: 13,
    fontFamily: 'Poppins_600SemiBold',
    color: '#71717A',
  },
  shareCode: {
    fontSize: 28,
    fontFamily: 'Poppins_600SemiBold',
    color: '#171717',
  },
  shareNote: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    color: '#52525B',
  },
});
