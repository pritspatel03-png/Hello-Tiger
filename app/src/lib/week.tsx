import { Pressable, Text, View } from 'react-native';
import { TIMES } from './quiz';
import { c, font, Icon, P, type IconName } from './ui';

export type Slot = { day: string; part: number; free: boolean; label: string | null; marked?: boolean };
export const at = (day: string, hour: number) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`);
export const dayName = (day: string, long = false) => at(day, 12).toLocaleDateString('en-CA', { weekday: long ? 'long' : 'short' });
export const HOURS = [[10, 12, 14, 16], [17, 18, 19, 20], [21, 22]];

// Seven days by three parts. `look` decides the words and colours of each box.
export function Week({ slots, look, onPress }: { slots: Slot[]; look: (s: Slot) => { text: string; icon?: IconName; bg: string; ink: string; tap?: boolean; on?: boolean }; onPress?: (s: Slot) => void }) {
  const days = [...new Set(slots.map((s) => s.day))];
  return (
    <View style={{ gap: 7 }}>
      <View style={{ flexDirection: 'row', gap: 7 }}><View style={{ width: 46 }} />{TIMES.map((t) => <View key={t} style={{ flex: 1 }}><P dim small bold center>{t[0]!.toUpperCase() + t.slice(1)}</P></View>)}</View>
      {days.map((day) => (
        <View key={day} style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }}>
          <View style={{ width: 46 }}><P bold>{dayName(day)}</P></View>
          {slots.filter((s) => s.day === day).map((s) => {
            const l = look(s);
            return (
              <Pressable key={s.part} disabled={!l.tap} accessibilityRole="button" accessibilityLabel={`${dayName(day, true)} ${TIMES[s.part]}${l.text ? `: ${l.text}` : ''}`} onPress={() => onPress?.(s)}
                style={{ flex: 1, height: 50, borderRadius: 16, backgroundColor: l.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 3, borderColor: l.on ? c.cream : l.bg }}>
                {l.icon ? <Icon name={l.icon} size={20} color={l.ink} on /> : <Text numberOfLines={1} style={{ fontFamily: font.bold, fontSize: 13, color: l.ink }}>{l.text}</Text>}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
