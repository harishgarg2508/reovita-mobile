import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MedicalHistoryCalendar, MedicalHistoryList } from '@entities/medical-history';
import { BottomSheet } from '@shared/ui/bottom-sheet';
import { usePalette, type Palette } from '@shared/ui/theme';
import { useScrollToTopOnFocus } from '@shared/lib';

// The health log: the visits, medicines and reports the person keeps, as a list or on a calendar. Entries load only while this screen is open.
export function MedicalHistoryScreen() {
  // Back at the top each time the screen is opened again.
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTopOnFocus(scrollRef);
  const p = usePalette();
  const styles = useMemo(() => makeStyles(p), [p]);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [infoOpen, setInfoOpen] = useState(false);
  const openAdd = () => router.push({ pathname: '/(app)/medical-history-entry', params: { date: todayIsoDate() } });

  return (
    <ScrollView ref={scrollRef}
      style={styles.scroll}
      stickyHeaderIndices={[0]}
      contentContainerStyle={[styles.container, { paddingTop: 0, paddingBottom: insets.bottom + 24 }]}>
      <View style={[styles.header, { backgroundColor: p.bg, paddingTop: Math.max(insets.top, 20) + 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => goBackOr(router, '/dashboard')} hitSlop={8} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={18} color={p.accent} />
        </Pressable>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.title, styles.flex]}>Health log</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="What the health log is for" hitSlop={10} onPress={() => setInfoOpen(true)} style={styles.infoBtn}>
          <Ionicons name="information-circle-outline" size={20} color={p.accent} />
        </Pressable>
      </View>

      <View style={styles.toggle}>
        <Pressable accessibilityRole="button" onPress={() => setView('list')} style={[styles.toggleBtn, view === 'list' && styles.toggleOn]}>
          <Ionicons name="list-outline" size={16} color={view === 'list' ? p.onAccent : p.accent} />
          <Text style={[styles.toggleText, view === 'list' && styles.toggleTextOn]}>List</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setView('calendar')} style={[styles.toggleBtn, view === 'calendar' && styles.toggleOn]}>
          <Ionicons name="calendar-outline" size={16} color={view === 'calendar' ? p.onAccent : p.accent} />
          <Text style={[styles.toggleText, view === 'calendar' && styles.toggleTextOn]}>Calendar</Text>
        </Pressable>
      </View>

      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Health log entries</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Add health log entry" onPress={openAdd} style={({ pressed }) => [styles.addEntryBtn, pressed && { opacity: 0.86 }]}>
          <Ionicons name="add" size={16} color={p.onAccent} />
          <Text style={styles.addEntryText}>Add entry</Text>
        </Pressable>
      </View>

      {view === 'list' ? <MedicalHistoryList /> : <MedicalHistoryCalendar />}

      <BottomSheet visible={infoOpen} onClose={() => setInfoOpen(false)}>
        <View style={styles.info}>
          <Text style={styles.infoTitle}>What the health log is for</Text>
          <Text style={styles.infoBody}>
            Keep a record of the things that happen to your health: a doctor visit, a procedure or an injury, the medicines you take, and the reports or prescriptions that go with them.
          </Text>
          <Text style={styles.infoHead}>How to use it</Text>
          <Text style={styles.infoBody}>1. Tap Add health log entry.</Text>
          <Text style={styles.infoBody}>2. Give it a title and the date, and add any medicines and files.</Text>
          <Text style={styles.infoBody}>3. Switch between List and Calendar to find an entry. Tap an entry to edit it.</Text>
          <Text style={styles.infoNote}>This is your own record. It does not give medical advice, and the entries are not shared unless you choose to.</Text>
        </View>
      </BottomSheet>
    </ScrollView>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    scroll: { flex: 1, backgroundColor: p.bg },
    container: { paddingHorizontal: 24, gap: 18 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
    backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: p.accentSoft, alignItems: 'center', justifyContent: 'center' },
    infoBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    title: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.6, color: p.textStrong },
    flex: { flex: 1 },
    info: { gap: 10, paddingBottom: 8 },
    infoTitle: { fontSize: 18, fontFamily: 'Poppins_600SemiBold', color: p.textStrong },
    infoHead: { fontSize: 14, fontFamily: 'Poppins_600SemiBold', color: p.textStrong, marginTop: 6 },
    infoBody: { fontSize: 14, lineHeight: 21, color: p.text },
    infoNote: { fontSize: 12.5, lineHeight: 18, color: p.muted, marginTop: 6 },
    sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    sectionTitle: { flex: 1, fontSize: 20, lineHeight: 27, fontWeight: '700', color: p.textStrong },
    addEntryBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, backgroundColor: p.accent },
    addEntryText: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: p.onAccent },
    toggle: { flexDirection: 'row', gap: 4, backgroundColor: p.surface, borderRadius: 16, borderWidth: 1, borderColor: p.border, padding: 4 },
    toggleBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 40, borderRadius: 12 },
    toggleOn: { backgroundColor: p.accent },
    toggleText: { fontSize: 14, fontWeight: '600', color: p.accent },
    toggleTextOn: { color: p.onAccent },
  });
}

// Today's date in the device's local time, as YYYY-MM-DD.
function todayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
