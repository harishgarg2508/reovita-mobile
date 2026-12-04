import { useRouter, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useMarkNotificationRead, useNotifications, type NotificationItem } from '@entities/notification';
import { BottomSheet } from '@shared/ui/bottom-sheet';
import { Type, usePalette } from '@shared/ui/theme';

// The notifications about fitness: the timetable ones (ready or failed).
export const FITNESS_NOTIFICATION_PREFIX = 'TIMETABLE_';

export function fitnessNotifications(items: NotificationItem[]): NotificationItem[] {
  return items.filter((item) => item.type.startsWith(FITNESS_NOTIFICATION_PREFIX));
}

// The fitness notifications, in a sheet from the Fit me screen. The list loads page by page: "Show more" asks for the next page. Tapping a ready
// timetable marks it read and opens the week.
export function FitMeNotificationsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const p = usePalette();
  const router = useRouter();
  const notes = useNotifications();
  const markRead = useMarkNotificationRead();
  const items = fitnessNotifications(notes.data?.pages.flatMap((page) => page.items) ?? []);

  function open(item: NotificationItem) {
    if (item.read_at === null) markRead.mutate(item.id);
    onClose();
    if (item.type === 'TIMETABLE_READY') router.push('/(app)/fit-me/week' as Href);
  }

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.wrap}>
        <Text style={[Type.heading, { color: p.textStrong }]}>Fit me notifications</Text>

        {notes.isPending ? <ActivityIndicator color={'#F54B64'} /> : null}
        {!notes.isPending && items.length === 0 ? (
          <Text style={[Type.small, { color: p.muted }]}>No fitness notifications yet.</Text>
        ) : null}

        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          <View style={styles.items}>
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
          </View>

          {notes.hasNextPage ? (
            <Pressable
              accessibilityRole="button"
              disabled={notes.isFetchingNextPage}
              onPress={() => void notes.fetchNextPage()}
              style={[styles.more, { borderColor: p.border }]}>
              {notes.isFetchingNextPage ? (
                <ActivityIndicator color={'#F54B64'} />
              ) : (
                <Text style={[Type.label, { color: '#F54B64' }]}>Show more</Text>
              )}
            </Pressable>
          ) : null}
        </ScrollView>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, gap: 12 },
  list: { maxHeight: 420 },
  items: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  text: { flex: 1, gap: 4 },
  more: { alignItems: 'center', justifyContent: 'center', height: 44, borderRadius: 22, borderWidth: 1, marginTop: 12 },
});
