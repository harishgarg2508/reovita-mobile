import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheet } from '@shared/ui/bottom-sheet';
import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Disclaimer } from '@shared/ui/disclaimer';
import { KeyboardAvoid } from '@shared/ui/keyboard-avoid';
import { Font, usePalette, type Palette } from '@shared/ui/theme';

import { MODEL_CATALOG } from '../model/model-catalog';
import { askMedGemma, unloadMedGemma, type ChatTurn } from '../model/medgemma-runtime';
import { refreshModelStatuses, useModelStatuses, useSelectedModelId } from '../model/model-store';
import { ModelDownloadsSheet } from './model-downloads-sheet';

const MAX_QUESTION_CHARS = 500;

// Offline chat with the selected on-device model. Questions and answers stay on this phone; nothing is sent to the server.
export function AskAiScreen() {
  const p = usePalette();
  const styles = useMemo(() => makeStyles(p), [p]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const statuses = useModelStatuses();
  const selectedId = useSelectedModelId();
  const installedSpec = MODEL_CATALOG.find((m) => statuses[m.id]?.kind === 'installed');
  const activeSpec =
    (selectedId ? MODEL_CATALOG.find((m) => m.id === selectedId && statuses[m.id]?.kind === 'installed') : undefined) ??
    installedSpec ??
    MODEL_CATALOG[0];
  const modelReady = Platform.OS !== 'web' && statuses[activeSpec.id]?.kind === 'installed';
  const [modelsOpen, setModelsOpen] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<FlatList<ChatTurn>>(null);

  useEffect(() => {
    void refreshModelStatuses();
    return () => {
      void unloadMedGemma();
    };
  }, []);

  async function send() {
    const question = draft.trim();
    if (!question || busy || !modelReady) return;
    const next: ChatTurn[] = [...turns, { role: 'user', content: question }];
    setTurns(next);
    setDraft('');
    setBusy(true);
    setError(null);
    try {
      const answer = await askMedGemma(next, activeSpec.id);
      setTurns((current) => [...current, { role: 'assistant', content: answer }]);
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : 'The model could not answer. Try again.';
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoid always>
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: Math.max(insets.top, 20) + 6 }]}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={() => goBackOr(router, '/(app)/(tabs)/dashboard' as Href)} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={24} color={p.text} />
        </Pressable>
        <Text style={[styles.title, { color: p.textStrong }]}>Ask AI</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Select AI model"
          onPress={() => setModelsOpen(true)}
          style={[styles.modelChip, { backgroundColor: p.accentSoft, borderColor: p.border }]}>
          <Ionicons name="hardware-chip-outline" size={14} color={p.accent} />
          <Text numberOfLines={1} style={[styles.modelChipText, { color: p.accent }]}>
            {modelReady ? activeSpec.name : 'Select model'}
          </Text>
        </Pressable>
      </View>

      <Text style={[styles.note, { color: p.muted }]}>
        {Platform.OS === 'web'
          ? 'Ask AI runs on the phone app, not in the browser.'
          : modelReady
            ? `Offline: ${activeSpec.name} runs on this phone. Your questions stay here.`
            : `Tap "Select model" above to download ${activeSpec.name} and ask questions offline.`}
      </Text>

      <FlatList
        ref={listRef}
        data={turns}
        keyExtractor={(_, index) => String(index)}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListFooterComponent={
          <View style={styles.footer}>
            {busy ? (
              <View style={[styles.bubble, styles.assistant, { backgroundColor: p.card, borderColor: p.border }]}>
                <ActivityIndicator color={p.accent} />
              </View>
            ) : null}
            {error ? <Text style={[styles.error, { color: p.red }]}>{error}</Text> : null}
            <Disclaimer />
          </View>
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.bubble,
              item.role === 'user' ? [styles.user, { backgroundColor: p.accent }] : [styles.assistant, { backgroundColor: p.card, borderColor: p.border }],
            ]}>
            <Text style={[styles.bubbleText, { color: item.role === 'user' ? p.onAccent : p.text }]}>{item.content}</Text>
          </View>
        )}
      />

      <View style={[styles.inputRow, { borderColor: p.border, paddingBottom: Math.max(insets.bottom, 12) }]}>
        <TextInput
          accessibilityLabel="Your question"
          value={draft}
          onChangeText={(text) => setDraft(text.slice(0, MAX_QUESTION_CHARS))}
          placeholder={modelReady ? 'Ask a health question' : 'Select & download a model to ask'}
          placeholderTextColor={p.muted}
          editable={modelReady && !busy}
          multiline
          style={[styles.input, { borderColor: p.border, color: p.text, backgroundColor: p.card }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send question"
          disabled={!modelReady || busy || !draft.trim()}
          onPress={() => void send()}
          style={[styles.send, { backgroundColor: p.accent }, (!modelReady || busy || !draft.trim()) && styles.disabled]}>
          <Ionicons name="arrow-up" size={20} color={p.onAccent} />
        </Pressable>
      </View>

      <BottomSheet visible={modelsOpen} onClose={() => setModelsOpen(false)}>
        <Text style={[styles.sheetTitle, { color: p.textStrong }]}>AI Models</Text>
        <Text style={[styles.note, { color: p.muted, paddingHorizontal: 0, paddingBottom: 0 }]}>
          Download a model to this phone, then tap Use to ask questions offline.
        </Text>
        <ModelDownloadsSheet onUseModel={() => setModelsOpen(false)} />
      </BottomSheet>
    </View>
    </KeyboardAvoid>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    screen: { flex: 1 },
    bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, minHeight: 52, gap: 8 },
    iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    title: { fontFamily: Font.semibold, fontSize: 18 },
    modelChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, height: 34, borderRadius: 17, borderWidth: 1, maxWidth: 150 },
    modelChipText: { fontFamily: Font.semibold, fontSize: 12.5 },
    sheetTitle: { fontFamily: Font.semibold, fontSize: 18 },
    note: { fontFamily: Font.regular, fontSize: 13, lineHeight: 18, paddingHorizontal: 16, paddingBottom: 8 },
    list: { paddingHorizontal: 16, paddingVertical: 8, gap: 10 },
    footer: { gap: 10, paddingTop: 6 },
    bubble: { maxWidth: '86%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 10 },
    user: { alignSelf: 'flex-end' },
    assistant: { alignSelf: 'flex-start', borderWidth: 1 },
    bubbleText: { fontFamily: Font.regular, fontSize: 15, lineHeight: 22 },
    error: { fontFamily: Font.medium, fontSize: 13, lineHeight: 18 },
    inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, borderTopWidth: 1, paddingHorizontal: 12, paddingTop: 10 },
    input: { flex: 1, minHeight: 44, maxHeight: 120, borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 10, fontFamily: Font.regular, fontSize: 15 },
    send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    disabled: { opacity: 0.45 },
  });
}
