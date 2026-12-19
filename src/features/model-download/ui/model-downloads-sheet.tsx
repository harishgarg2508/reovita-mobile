import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@shared/ui/bottom-sheet';
import { Font, usePalette, type Palette } from '@shared/ui/theme';

import { MODEL_CATALOG, type ModelSpec } from '../model/model-catalog';
import {
  cancelModelDownload,
  pauseModelDownload,
  refreshModelStatuses,
  removeModel,
  selectModel,
  startModelDownload,
  useModelStatuses,
  useSelectedModelId,
  type ModelStatus,
} from '../model/model-store';

// Percent, bytes done, and bytes left, so the person can see how much of the download is still pending.
function progressText(bytes: number, total: number | null) {
  // Shown from the tap until the server answers with the size and the first chunk arrives, so the row never looks stuck.
  if (!total && bytes === 0) return 'Starting download…';
  if (!total) return `${formatBytes(bytes)} downloaded`;
  const percent = Math.floor(Math.min(100, (bytes / total) * 100));
  return `${percent}% · ${formatBytes(bytes)} of ${formatBytes(total)} · ${formatBytes(Math.max(0, total - bytes))} left`;
}

function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

// Lists the on-device models with download, pause, resume, cancel and remove. Downloads keep going when this sheet is closed.
export function ModelDownloadsSheet({ onUseModel }: { onUseModel?: (spec: ModelSpec) => void } = {}) {
  const p = usePalette();
  const styles = useMemo(() => makeStyles(p), [p]);
  const statuses = useModelStatuses();
  const selectedId = useSelectedModelId();

  useEffect(() => {
    void refreshModelStatuses();
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
      {MODEL_CATALOG.map((spec) => (
        <ModelRow
          key={spec.id}
          spec={spec}
          status={statuses[spec.id]}
          selected={selectedId === spec.id}
          onUseModel={onUseModel}
          p={p}
          styles={styles}
        />
      ))}
    </ScrollView>
  );
}

function ModelRow({
  spec,
  status,
  selected,
  onUseModel,
  p,
  styles,
}: {
  spec: ModelSpec;
  status: ModelStatus;
  selected: boolean;
  onUseModel?: (spec: ModelSpec) => void;
  p: Palette;
  styles: ReturnType<typeof makeStyles>;
}) {
  const [infoOpen, setInfoOpen] = useState(false);
  const router = useRouter();
  // The on-device runtime only exists on the phone. "Use" selects this model and opens Ask AI once installed.
  const canUse = Platform.OS !== 'web' && status.kind === 'installed';

  function handleUse() {
    selectModel(spec.id);
    if (onUseModel) {
      onUseModel(spec);
    } else {
      router.push('/(app)/ask-ai' as never);
    }
  }

  function confirmRemove() {
    Alert.alert('Remove this model?', `${spec.name} will be deleted from this phone. You can download it again later.`, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void removeModel(spec) },
    ]);
  }

  return (
    <>
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.iconWrap, { backgroundColor: p.accentSoft }]}>
          <Ionicons name="hardware-chip-outline" size={22} color={p.accent} />
        </View>
        <View style={styles.titleCol}>
          <Text style={styles.name}>{spec.name}</Text>
          <Text style={styles.size}>{spec.sizeLabel}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`About ${spec.name}`} onPress={() => setInfoOpen(true)} style={styles.infoBtn}>
          <Ionicons name="information-circle-outline" size={24} color={p.accent} />
        </Pressable>
      </View>

      {status.kind === 'unavailable' ? <Text style={styles.note}>Downloads are available in the phone app.</Text> : null}

      {status.kind === 'missing' ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Download ${spec.name}`} onPress={() => void startModelDownload(spec)} style={styles.solidBtn}>
          <Ionicons name="cloud-download-outline" size={18} color={p.onAccent} />
          <Text style={styles.solidBtnText}>Download</Text>
        </Pressable>
      ) : null}

      {status.kind === 'downloading' ? (
        <View style={styles.progressBlock}>
          <Bar p={p} styles={styles} bytes={status.bytes} total={status.total} />
          <View style={styles.progressRow}>
            <Text style={styles.size}>
              {progressText(status.bytes, status.total)}
            </Text>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Pause download of ${spec.name}`} onPress={() => pauseModelDownload(spec)} style={styles.linkBtn}>
                <Text style={[styles.linkText, { color: p.accent }]}>Pause</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Cancel download of ${spec.name}`} onPress={() => void cancelModelDownload(spec)} style={styles.linkBtn}>
                <Text style={[styles.linkText, { color: p.red }]}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {status.kind === 'paused' ? (
        <View style={styles.progressBlock}>
          {status.message ? <Text style={styles.error}>{status.message}</Text> : null}
          <Bar p={p} styles={styles} bytes={status.bytes} total={status.total} />
          <View style={styles.progressRow}>
            <Text style={styles.size}>
              {`Paused · ${progressText(status.bytes, status.total)}`}
            </Text>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Resume download of ${spec.name}`} onPress={() => void startModelDownload(spec)} style={styles.linkBtn}>
                <Text style={[styles.linkText, { color: p.accent }]}>Resume</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Cancel download of ${spec.name}`} onPress={() => void cancelModelDownload(spec)} style={styles.linkBtn}>
                <Text style={[styles.linkText, { color: p.red }]}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {status.kind === 'installed' ? (
        <View style={styles.progressRow}>
          <View style={styles.installed}>
            <Ionicons name="checkmark-circle" size={18} color={p.accent} />
            <Text style={[styles.size, { color: p.accent }]}>{selected ? 'In use' : 'Installed'} · {formatBytes(status.bytes)}</Text>
          </View>
          <View style={styles.actions}>
            {canUse ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Use ${spec.name} in Ask AI`} onPress={handleUse} style={styles.linkBtn}>
                <Text style={[styles.linkText, { color: p.accent }]}>{selected ? 'Open Ask AI' : 'Use in Ask AI'}</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${spec.name}`} onPress={confirmRemove} style={styles.linkBtn}>
              <Text style={[styles.linkText, { color: p.red }]}>Remove</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>

    <BottomSheet visible={infoOpen} onClose={() => setInfoOpen(false)}>
      <Text style={styles.infoTitle}>{spec.name}</Text>
      <Text style={styles.infoBody}>{spec.summary}</Text>
      <Text style={styles.note}>{spec.accessNote}</Text>
    </BottomSheet>
    </>
  );
}

function Bar({ p, styles, bytes, total }: { p: Palette; styles: ReturnType<typeof makeStyles>; bytes: number; total: number | null }) {
  const fraction = total ? Math.min(1, bytes / total) : 0;
  return (
    <View style={[styles.progressTrack, { backgroundColor: p.border }]}>
      <View style={[styles.progressFill, { backgroundColor: p.accent, width: `${Math.round(fraction * 100)}%` }]} />
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    list: { gap: 12, paddingBottom: 8 },
    card: { borderWidth: 1, borderColor: p.border, borderRadius: 18, padding: 16, gap: 10, backgroundColor: p.card },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconWrap: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    titleCol: { flex: 1, minWidth: 0, gap: 2 },
    infoBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    name: { fontFamily: Font.semibold, fontSize: 16, color: p.textStrong },
    infoTitle: { fontFamily: Font.semibold, fontSize: 18, color: p.textStrong },
    infoBody: { fontFamily: Font.regular, fontSize: 14, lineHeight: 21, color: p.text },
    size: { fontFamily: Font.regular, fontSize: 13, color: p.muted, flexShrink: 1 },
    note: { fontFamily: Font.regular, fontSize: 13, lineHeight: 18, color: p.muted },
    error: { fontFamily: Font.medium, fontSize: 13, lineHeight: 18, color: p.red },
    solidBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 44, borderRadius: 22, backgroundColor: p.accent },
    solidBtnText: { fontFamily: Font.semibold, fontSize: 15, color: p.onAccent },
    progressBlock: { gap: 8 },
    progressTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
    progressFill: { height: 6, borderRadius: 3 },
    progressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: 8 },
    actions: { flexDirection: 'row', alignItems: 'center' },
    installed: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    linkBtn: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
    linkText: { fontFamily: Font.semibold, fontSize: 15 },
  });
}
