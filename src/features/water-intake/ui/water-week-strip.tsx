import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tapSelection } from '@shared/lib';
import { Font, usePalette } from '@shared/ui/theme';

import { WEEK_LETTERS } from '../model/week-days';

export interface WaterWeekDay {
  key: string;
  count: number;
  total: number;
}

// The week of water days, like the diet chart's week. Tap a day to see its marks. Days after today cannot be opened.
export function WaterWeekStrip({
  days,
  today,
  selected,
  onSelect,
}: {
  days: WaterWeekDay[];
  today: string;
  selected: string;
  onSelect: (key: string) => void;
}) {
  const p = usePalette();
  return (
    <View style={styles.row}>
      {days.map((item, index) => {
        const future = item.key > today;
        const isSelected = item.key === selected;
        const dayNumber = Number(item.key.slice(8, 10));
        return (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityState={{ disabled: future, selected: isSelected }}
            accessibilityLabel={`${item.key}, ${item.count} of ${item.total} taken${future ? ', not yet' : ''}`}
            disabled={future}
            onPress={() => {
              tapSelection();
              onSelect(item.key);
            }}
            style={({ pressed }) => [
              styles.day,
              {
                backgroundColor: isSelected ? p.accent : p.card,
                borderColor: item.key === today ? p.accent : p.border,
                opacity: future ? 0.4 : pressed ? 0.85 : 1,
              },
            ]}>
            <Text style={[styles.letter, { color: isSelected ? p.onAccent : p.muted }]}>{WEEK_LETTERS[index]}</Text>
            <Text style={[styles.number, { color: isSelected ? p.onAccent : p.text }]}>{dayNumber}</Text>
            <Text style={[styles.count, { color: isSelected ? p.onAccent : p.muted }]}>
              {item.count}/{item.total}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, minHeight: 64, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, gap: 2 },
  letter: { fontFamily: Font.semibold, fontSize: 11 },
  number: { fontFamily: Font.bold, fontSize: 15 },
  count: { fontFamily: Font.regular, fontSize: 10 },
});
