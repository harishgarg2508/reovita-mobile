import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@shared/ui/bottom-sheet';
import { Disclaimer } from '@shared/ui/disclaimer';
import { Font, usePalette, type Palette } from '@shared/ui/theme';

import { askMedGemma, unloadMedGemma } from '../model/medgemma-runtime';

const MAX_QUESTION_CHARS = 500;

// A test screen for the on-device MedGemma 4B. The question and the answer stay on this phone.
export function AskMedGemmaSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const p = usePalette();
  const styles = useMemo(() => makeStyles(p), [p]);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Free the model from memory when the sheet closes.
  useEffect(() => {
    if (!visible) void unloadMedGemma();
  }, [visible]);

  async function ask() {
    const trimmed = question.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    setAnswer(null);
    try {
      setAnswer(await askMedGemma([{ role: 'user', content: trimmed }]));
    } catch {
      setError('The model could not answer. Check that the download finished, then try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text style={styles.title}>Ask MedGemma 4B</Text>
      <Text style={styles.body}>Runs on this phone. The first answer can take a while because the model loads into memory.</Text>
      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <TextInput
          accessibilityLabel="Your question"
          value={question}
          onChangeText={(text) => setQuestion(text.slice(0, MAX_QUESTION_CHARS))}
          placeholder="Type a health question"
          placeholderTextColor={p.muted}
          multiline
          style={[styles.input, { borderColor: p.border, color: p.text }]}
        />
        <Pressable
          accessibilityRole="button"
          disabled={busy || !question.trim()}
          onPress={() => void ask()}
          style={[styles.solidBtn, { backgroundColor: p.accent }, (busy || !question.trim()) && styles.disabled]}>
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.solidBtnText}>Ask</Text>}
        </Pressable>
        {error ? <Text style={[styles.error, { color: p.red }]}>{error}</Text> : null}
        {answer ? (
          <View style={[styles.answerBox, { borderColor: p.border }]}>
            <Text style={[styles.answer, { color: p.text }]}>{answer}</Text>
          </View>
        ) : null}
        <Disclaimer />
      </ScrollView>
    </BottomSheet>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    title: { fontFamily: Font.semibold, fontSize: 18, color: p.textStrong },
    body: { fontFamily: Font.regular, fontSize: 13, lineHeight: 19, color: p.muted },
    scroll: { maxHeight: 520 },
    input: { minHeight: 90, borderWidth: 1, borderRadius: 14, padding: 12, fontFamily: Font.regular, fontSize: 15, textAlignVertical: 'top' },
    solidBtn: { height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
    disabled: { opacity: 0.5 },
    solidBtnText: { fontFamily: Font.semibold, fontSize: 15, color: '#FFFFFF' },
    error: { fontFamily: Font.medium, fontSize: 13, lineHeight: 18, marginTop: 10 },
    answerBox: { borderWidth: 1, borderRadius: 14, padding: 12, marginTop: 12 },
    answer: { fontFamily: Font.regular, fontSize: 15, lineHeight: 22 },
  });
}
