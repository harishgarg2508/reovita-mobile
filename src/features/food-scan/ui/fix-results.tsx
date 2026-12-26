import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@shared/ui/bottom-sheet';
import { usePalette } from '@shared/ui/theme';

import { useFixFoodScan } from '../model/use-fix-food-scan';

const MIN_LENGTH = 3;
const MAX_LENGTH = 300;

const FAILURES: Record<string, string> = {
  rate_limited: 'You have fixed a lot of results today. Try again tomorrow.',
  food_image_consent_required: 'Allow food photos first, then try again.',
  llm_consent_required: 'Allow food photos first, then try again.',
  fix_not_supported: 'Only a meal result can be fixed.',
};

// Fix Results: the person says what the estimate got wrong, in a few words, and the meal is worked out again from the same photo and their note.
// The sheet hides itself when the new estimate is ready, and the result on the screen is read again.
export function FixResults({ id }: { id: string }) {
  const p = usePalette();
  const fix = useFixFoodScan(id);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const working = fix.phase === 'working';
  const ready = text.trim().length >= MIN_LENGTH && !working;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Fix these results"
        onPress={() => {
          fix.reset();
          setText('');
          setOpen(true);
        }}
        style={({ pressed }) => [styles.button, { borderColor: p.accent, opacity: pressed ? 0.7 : 1 }]}>
        <Ionicons name="sparkles-outline" size={18} color={p.accent} />
        <Text style={[styles.buttonText, { color: p.accent }]}>Fix results</Text>
      </Pressable>

      <BottomSheet visible={open && fix.phase !== 'done'} onClose={() => { if (!working) setOpen(false); }}>
        <View style={styles.sheet}>
          <Text style={[styles.title, { color: p.text }]}>Fix these results</Text>
          <Text style={[styles.body, { color: p.muted }]}>
            Say what the estimate got wrong, in a few words. The meal is worked out again from your photo and your note.
          </Text>
          <TextInput
            value={text}
            onChangeText={setText}
            editable={!working}
            multiline
            maxLength={MAX_LENGTH}
            placeholder="For example: it was two rotis, not one, and no ghee"
            placeholderTextColor={p.muted}
            accessibilityLabel="Your correction"
            style={[styles.input, { color: p.text, borderColor: p.border, backgroundColor: p.surface }]}
          />
          <Text style={[styles.hint, { color: p.muted }]}>
            {text.length}/{MAX_LENGTH}
          </Text>
          {fix.failure ? <Text style={[styles.error, { color: p.red }]}>{FAILURES[fix.failure] ?? 'Could not fix this result. Try again in a moment.'}</Text> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !ready }}
            disabled={!ready}
            onPress={() => fix.fix(text.trim())}
            style={[styles.primary, { backgroundColor: p.accent, opacity: ready ? 1 : 0.5 }]}>
            {working ? <ActivityIndicator color={p.onAccent} /> : <Text style={[styles.primaryText, { color: p.onAccent }]}>Update estimate</Text>}
          </Pressable>
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  button: { height: 46, borderRadius: 23, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonText: { fontSize: 14.5, fontWeight: '700' },
  sheet: { gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28 },
  title: { fontFamily: 'Poppins_600SemiBold', fontSize: 17 },
  body: { fontSize: 14, lineHeight: 20 },
  input: { minHeight: 96, borderWidth: 1, borderRadius: 14, padding: 12, fontSize: 15, textAlignVertical: 'top' },
  hint: { fontSize: 12.5, textAlign: 'right' },
  error: { fontSize: 13, lineHeight: 18 },
  primary: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 15, fontWeight: '700' },
});
