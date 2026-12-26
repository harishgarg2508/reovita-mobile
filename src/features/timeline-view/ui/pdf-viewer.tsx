import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Pdf from 'react-native-pdf';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePalette } from '@shared/ui/theme';

// Shows a PDF inside the app, full screen. The file is the local copy made by fetchReportFileUri. Details and the close button stay in the header.
export function PdfViewer({ visible, uri, title, onClose, onDetails }: { visible: boolean; uri: string | null; title: string; onClose: () => void; onDetails: () => void }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: p.bg, paddingTop: Math.max(insets.top, 20) + 6 }]}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close the report" onPress={onClose} hitSlop={8} style={styles.iconBtn}>
            <Ionicons name="chevron-back" size={24} color={p.text} />
          </Pressable>
          <Text numberOfLines={1} style={[styles.title, { color: p.text }]}>
            {title}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Show the details of this record" onPress={onDetails} hitSlop={8} style={styles.iconBtn}>
            <Ionicons name="information-circle-outline" size={24} color={p.text} />
          </Pressable>
        </View>
        {uri ? <Pdf source={{ uri }} style={styles.pdf} /> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, gap: 8 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 16, fontWeight: '700' },
  pdf: { flex: 1, width: '100%' },
});
