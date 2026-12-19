import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { REOVITA_APP_NAME, REOVITA_LOGO_URL, shareHealthCode, tapConfirm, type QrSvgRef } from '@shared/lib';

// Shows the subject's codename as a QR code, with the code text, a copy button and a share button.
export function SubjectQr({ codename }: { codename: string }) {
  const [copied, setCopied] = useState(false);
  const qrRef = useRef<QrSvgRef | null>(null);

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

  function shareCode() {
    tapConfirm();
    void shareHealthCode(codename, qrRef.current);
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

      <Pressable accessibilityRole="button" onPress={shareCode} style={styles.shareBtn}>
        <Ionicons name="share-outline" size={18} color="#FFFFFF" />
        <Text style={styles.shareText}>Share code</Text>
      </Pressable>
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
  shareText: {
    fontSize: 14,
    fontFamily: 'Poppins_600SemiBold',
    color: '#FFFFFF',
  },
});
