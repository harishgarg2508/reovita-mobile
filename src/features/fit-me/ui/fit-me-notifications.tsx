import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMarkNotificationRead, useNotifications, type NotificationItem } from '@entities/notification';
import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { Font, Type, usePalette } from '@shared/ui/theme';

// The notifications about fitness: the timetable ones (ready or failed).
export const FITNESS_NOTIFICATION_PREFIX = 'TIMETABLE_';

export function fitnessNotifications(items: NotificationItem[]): NotificationItem[] {
  return items.filter((item) => item.type.startsWith(FITNESS_NOTIFICATION_PREFIX));
}

// The fitness notifications, on their own screen from the Fit me screen. The list loads page by page: "Show more" asks for the next
// page. Tapping a ready timetable marks it read and opens the week.
export function FitMeNotificationsScreen() {
  const p = usePalette();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const notes = useNotifications();
  const markRead = useMarkNotificationRead();
  const items = fitnessNotifications(notes.data?.pages.flatMap((page) => page.items) ?? []);

  function open(item: NotificationItem) {
    if (item.read_at === null) markRead.mutate(item.id);
    if (item.type === 'TIMETABLE_READY') router.push('/(app)/fit-me/week' as Href);
  }

  return (
    <View style={[styles.screen, { backgroundColor: p.bg, paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          onPress={() => goBackOr(router, '/(app)/fit-me' as Href)}
          style={({ pressed }) => [styles.round, { borderColor: p.border, backgroundColor: p.card }, pressed && styles.pressed]}>
          <Ionicons name="chevron-back" size={20} color={p.text} />
        </Pressable>
        <Text style={[styles.title, { color: p.textStrong }]}>Fit me notifications</Text>
      </View>

      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        {notes.isPending ? <ActivityIndicator color={'#F54B64'} /> : null}
        {!notes.isPending && items.length === 0 ? (
          <Text style={[Type.small, { color: p.muted }]}>No fitness notifications yet.</Text>
        ) : null}

        {items.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            onPress={() => open(item)}
            style={[styles.row, { borderColor: p.border, backgroundColor: p.card }]}>
            <View style={[styles.dot, { backgroundColor: item.read_at === null ? '#F54B64' : p.border }]} />
            <View style={styles.text}>
              <Text style={[Type.bodyStrong, { color: p.textStrong }]}>{item.title}</Text>
              {item.body ? <Text style={[Type.small, { color: p.muted }]}>{item.body}</Text> : null}
              <Text style={[Type.small, { color: p.muted }]}>{new Date(item.created_at).toLocaleString()}</Text>
            </View>
          </Pressable>
        ))}

        {notes.hasNextPage ? (
          <Pressable
            accessibilityRole="button"
            disabled={notes.isFetchingNextPage}
            onPress={() => void notes.fetchNextPage()}
            style={[styles.more, { borderColor: p.border }]}>
            {notes.isFetchingNextPage ? <ActivityIndicator color={'#F54B64'} /> : <Text style={[Type.label, { color: '#F54B64' }]}>Show more</Text>}
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  title: { fontFamily: Font.bold, fontSize: 22, lineHeight: 28 },
  body: { paddingHorizontal: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  text: { flex: 1, gap: 4 },
  more: { alignItems: 'center', justifyContent: 'center', height: 44, borderRadius: 22, borderWidth: 1, marginTop: 8 },
  pressed: { opacity: 0.8 },
});
