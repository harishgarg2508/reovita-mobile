import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Disclaimer } from '@shared/ui/disclaimer';
import { Font, usePalette, type Palette } from '@shared/ui/theme';

import { MODEL_CATALOG } from '../model/model-catalog';
import { askMedGemma, unloadMedGemma, type ChatTurn } from '../model/medgemma-runtime';
import { refreshModelStatuses, useModelStatuses } from '../model/model-store';

const MAX_QUESTION_CHARS = 500;
const MODEL_ID = 'medgemma-4b';

// Offline chat with the on-device MedGemma 4B. Questions and answers stay on this phone; nothing is sent to the server.
export function AskAiScreen() {
  const p = usePalette();
  const styles = useMemo(() => makeStyles(p), [p]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const statuses = useModelStatuses();
  const modelReady = statuses[MODEL_ID]?.kind === 'installed';
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<FlatList<ChatTurn>>(null);
  const spec = MODEL_CATALOG.find((m) => m.id === MODEL_ID);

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
      const answer = await askMedGemma(next);
      setTurns((current) => [...current, { role: 'assistant', content: answer }]);
    } catch {
      setError('The model could not answer. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: insets.top }]}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={() => goBackOr(router, '/(app)/(tabs)/dashboard' as Href)} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={24} color={p.text} />
        </Pressable>
        <Text style={[styles.title, { color: p.textStrong }]}>Ask AI</Text>
        <View style={styles.iconBtn} />
      </View>

      <Text style={[styles.note, { color: p.muted }]}>
        {Platform.OS === 'web'
          ? 'Ask AI runs on the phone app, not in the browser.'
          : modelReady
            ? `Offline: ${spec?.name ?? 'MedGemma 4B'} runs on this phone. Your questions stay here.`
            : `Download ${spec?.name ?? 'MedGemma 4B'} in Profile, then AI Models, to ask questions offline.`}
      </Text>

      <FlatList
        ref={listRef}
        data={turns}
        keyExtractor={(_, index) => String(index)}
        contentContainerStyle={styles.list}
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
            <Text style={[styles.bubbleText, { color: item.role === 'user' ? '#FFFFFF' : p.text }]}>{item.content}</Text>
          </View>
        )}
      />

      <View style={[styles.inputRow, { borderColor: p.border, paddingBottom: Math.max(insets.bottom, 12) }]}>
        <TextInput
          accessibilityLabel="Your question"
          value={draft}
          onChangeText={(text) => setDraft(text.slice(0, MAX_QUESTION_CHARS))}
          placeholder={modelReady ? 'Ask a health question' : 'Download the model to ask'}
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
          <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    screen: { flex: 1 },
    bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, minHeight: 52 },
    iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    title: { fontFamily: Font.semibold, fontSize: 18 },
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
