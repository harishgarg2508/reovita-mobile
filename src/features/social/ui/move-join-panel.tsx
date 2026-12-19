import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tapConfirm, tapSelection } from '@shared/lib';
import { usePalette } from '@shared/ui/theme';

import { useAcceptMoveTerms, useJoinMove, useMoveTerms, type MoveMe } from '../model/use-move';

// Move's own join. Shown only on Move. It shows Move's terms and nothing about Social. A person who already has a username keeps it: they only agree.
// A person with no username chooses one here, and it is the same username Social uses.
export function MoveJoinPanel({ me }: { me: MoveMe }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const terms = useMoveTerms();
  const join = useJoinMove();
  const accept = useAcceptMoveTerms();
  const hasHandle = !!me.handle;
  const [handle, setHandle] = useState('');
  const [name, setName] = useState('');
  const [agreed, setAgreed] = useState(false);

  const clean = handle.trim().replace(/^@+/, '').toLowerCase();
  const validHandle = /^[a-z0-9_]{3,24}$/.test(clean) && !clean.startsWith('_') && !clean.endsWith('_');
  const pending = join.isPending || accept.isPending;
  const canSubmit = !!terms.data && agreed && (hasHandle || validHandle) && !pending;
  const failure = (hasHandle ? accept.error : join.error) as Error | null;

  function submit() {
    if (!canSubmit || !terms.data) return;
    tapConfirm();
    if (hasHandle) accept.mutate(terms.data.version);
    else join.mutate({ handle: clean, displayName: name.trim(), termsVersion: terms.data.version });
  }

  return (
    <View style={styles.wrap}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={[styles.title, { color: p.text }]}>{terms.data?.title ?? 'Before you use Move'}</Text>

        {terms.isPending ? (
          <ActivityIndicator color={p.accent} style={{ marginVertical: 24 }} />
        ) : terms.isError || !terms.data ? (
          <Text style={[styles.text, { color: p.red }]}>Could not load the Move terms. Check your connection and open Move again.</Text>
        ) : (
          <>
            <Text style={[styles.text, { color: p.muted }]}>{terms.data.intro}</Text>
            {hasHandle ? (
              <Text style={[styles.text, { color: p.muted }]}>You will use your username @{me.handle?.handle}.</Text>
            ) : null}
            {terms.data.points.map((point) => (
              <View key={point.title} style={[styles.point, { backgroundColor: p.surface }]}>
                <Text style={[styles.pointTitle, { color: p.text }]}>{point.title}</Text>
                <Text style={[styles.text, { color: p.muted }]}>{point.body}</Text>
              </View>
            ))}
            <Text style={[styles.text, { color: p.muted }]}>{terms.data.withdrawal}</Text>

            {hasHandle ? null : (
              <>
                <Text style={[styles.label, { color: p.text }]}>Username</Text>
                <View style={[styles.field, { borderColor: join.isError ? p.red : p.border, backgroundColor: p.input }]}>
                  <Text style={[styles.at, { color: p.muted }]}>@</Text>
                  <TextInput
                    value={handle}
                    onChangeText={(v) => {
                      join.reset();
                      setHandle(v.replace(/[^A-Za-z0-9_@]/g, '').slice(0, 25));
                    }}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={25}
                    placeholder="fitness_mover"
                    placeholderTextColor={p.muted}
                    style={[styles.input, { color: p.text }]}
                    accessibilityLabel="Username"
                  />
                  <Text style={[styles.counter, { color: clean.length > 24 ? p.red : p.muted }]} accessibilityLabel="Username length">{clean.length}/24</Text>
                </View>
                <Text style={[styles.hint, { color: p.muted }]}>3 to 24 letters, numbers or underscores. Do not use your real name.</Text>

                <Text style={[styles.label, { color: p.text }]}>Display name (optional)</Text>
                <View style={[styles.field, { borderColor: p.border, backgroundColor: p.input }]}>
                  <TextInput value={name} onChangeText={(v) => setName(v.replace(/ {2,}/g, " "))} maxLength={40} placeholder="Display name" placeholderTextColor={p.muted} style={[styles.input, { color: p.text }]} accessibilityLabel="Display name" />
                  <Text style={[styles.counter, { color: p.muted }]} accessibilityLabel="Display name length">{name.length}/40</Text>
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>

      {terms.data ? (
        <View style={[styles.footer, { borderTopColor: p.border, backgroundColor: p.bg, paddingBottom: Math.max(insets.bottom, 12) + 4 }]}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: agreed }}
            onPress={() => {
              tapSelection();
              setAgreed((v) => !v);
            }}
            style={styles.agreeRow}>
            <View style={[styles.box, { borderColor: agreed ? p.accent : p.border, backgroundColor: agreed ? p.accent : 'transparent' }]}>
              {agreed ? <Ionicons name="checkmark" size={16} color="#FFFFFF" /> : null}
            </View>
            <Text style={[styles.agreeText, { color: p.text }]}>{terms.data.agree_label}</Text>
          </Pressable>

          {failure ? <Text style={[styles.hint, { color: p.red }]}>{failure.message}</Text> : null}

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSubmit, busy: pending }}
            disabled={!canSubmit}
            onPress={submit}
            style={[styles.button, { backgroundColor: p.accent }, !canSubmit && { opacity: 0.5 }]}>
            {pending ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>{hasHandle ? 'Agree and continue' : 'Join Move'}</Text>}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  scroll: { flex: 1 },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, gap: 12 },
  title: { fontFamily: 'Poppins_600SemiBold', fontSize: 24, lineHeight: 30, letterSpacing: -0.4 },
  text: { fontSize: 14, lineHeight: 20 },
  point: { borderRadius: 14, padding: 14, gap: 4 },
  pointTitle: { fontFamily: 'Poppins_600SemiBold', fontSize: 14 },
  label: { fontFamily: 'Poppins_600SemiBold', fontSize: 14, marginTop: 4 },
  field: { flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14, height: 48 },
  at: { fontSize: 16, marginRight: 2 },
  counter: { fontSize: 12, marginLeft: 8, fontVariant: ['tabular-nums'] },
  input: { flex: 1, fontSize: 16, paddingVertical: 0 },
  hint: { fontSize: 12, lineHeight: 17 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 20, paddingTop: 12, gap: 10 },
  agreeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  agreeText: { flex: 1, fontSize: 14, lineHeight: 20 },
  button: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#FFFFFF', fontFamily: 'Poppins_600SemiBold', fontSize: 15 },
});
