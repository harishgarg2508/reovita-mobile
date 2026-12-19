import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

export const REOVITA_APP_NAME = 'Reovita';
export const REOVITA_LOGO_URL = 'https://reovita.vercel.app/reovita-logo.png';

export interface QrSvgRef {
  toDataURL?: (callback: (data: string) => void) => void;
}

export function buildHealthCodeShareMessage(codename: string): string {
  return [
    `${REOVITA_APP_NAME} — Health Code`,
    '',
    'This is my code for health on Reovita:',
    codename,
    '',
    `Open ${REOVITA_APP_NAME} and enter this code or scan the QR to link health records.`,
    REOVITA_LOGO_URL,
  ].join('\n');
}

function getQrBase64(qrRef?: QrSvgRef | null): Promise<string | null> {
  if (!qrRef?.toDataURL) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 1500);
    try {
      qrRef.toDataURL?.((data: string) => {
        clearTimeout(timer);
        resolve(data || null);
      });
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

async function buildWebShareCardFile(codename: string, qrBase64: string): Promise<globalThis.File | null> {
  if (typeof document === 'undefined' || typeof globalThis.File === 'undefined') return null;

  const width = 640;
  const height = 760;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Card background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Subtle top accent bar
  ctx.fillStyle = '#73D28B';
  ctx.fillRect(0, 0, width, 10);

  // Load logo (optional; skip if CORS blocks)
  const loadImage = (src: string, crossOrigin?: string) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new window.Image();
      if (crossOrigin) img.crossOrigin = crossOrigin;
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  const [logoImg, qrImg] = await Promise.all([
    loadImage(REOVITA_LOGO_URL, 'anonymous'),
    loadImage(`data:image/png;base64,${qrBase64}`),
  ]);

  // Header: Logo + App Name
  let headerY = 56;
  if (logoImg) {
    const logoSize = 44;
    const totalW = logoSize + 14 + 130;
    const startX = (width - totalW) / 2;
    ctx.drawImage(logoImg, startX, headerY, logoSize, logoSize);
    ctx.fillStyle = '#171717';
    ctx.font = '700 30px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(REOVITA_APP_NAME, startX + logoSize + 14, headerY + logoSize / 2);
  } else {
    ctx.fillStyle = '#171717';
    ctx.font = '700 30px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(REOVITA_APP_NAME, width / 2, headerY + 22);
  }

  headerY += 72;
  ctx.fillStyle = '#52525B';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('This is my code for health', width / 2, headerY);

  // QR Code
  if (qrImg) {
    const qrSize = 360;
    const qrX = (width - qrSize) / 2;
    const qrY = headerY + 42;
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 2;
    ctx.strokeRect(qrX - 20, qrY - 20, qrSize + 40, qrSize + 40);
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
  }

  // Code value
  ctx.fillStyle = '#71717A';
  ctx.font = '600 16px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HEALTH CODE', width / 2, 608);

  ctx.fillStyle = '#171717';
  ctx.font = '700 38px monospace';
  ctx.fillText(codename, width / 2, 656);

  ctx.fillStyle = '#71717A';
  ctx.font = '400 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('Scan QR or enter this code in Reovita', width / 2, 710);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return null;
  return new globalThis.File([blob], `reovita-health-code-${codename}.png`, { type: 'image/png' });
}

export async function shareHealthCode(codename: string, qrRef?: QrSvgRef | null): Promise<void> {
  const message = buildHealthCodeShareMessage(codename);
  const title = `${REOVITA_APP_NAME} — Health Code`;
  const qrBase64 = await getQrBase64(qrRef);

  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      if (qrBase64) {
        try {
          const cardFile = await buildWebShareCardFile(codename, qrBase64);
          if (cardFile && navigator.canShare?.({ files: [cardFile] })) {
            await navigator.share({ title, text: message, files: [cardFile] });
            return;
          }
        } catch {
          // Fall through to text share if user didn't cancel or file share unsupported.
        }
      }
      try {
        await navigator.share({ title, text: message });
        return;
      } catch {
        return;
      }
    }
    await Share.share({ title, message });
    return;
  }

  if (qrBase64) {
    const fileUri = `${FileSystem.cacheDirectory ?? ''}reovita-health-code-${codename}.png`;
    await FileSystem.writeAsStringAsync(fileUri, qrBase64, { encoding: FileSystem.EncodingType.Base64 });

    if (Platform.OS === 'ios') {
      await Share.share({ title, message, url: fileUri });
      return;
    }

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'image/png',
        dialogTitle: `${REOVITA_APP_NAME} Health Code (${codename})`,
      });
      return;
    }
  }

  await Share.share({ title, message });
}
