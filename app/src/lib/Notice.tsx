import { useSyncExternalStore } from 'react';
import { Pressable, Text } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { c, font } from './theme';

type Note = { text: string; join?: () => void };
let note: Note | null = null, timer: ReturnType<typeof setTimeout> | undefined; const all = new Set<() => void>();
/** One plain line at the top of any page. With `join` it is a button, and stays longer. */
export function notice(next: Note | null) {
  clearTimeout(timer); note = next; all.forEach((f) => f());
  if (next) timer = setTimeout(() => notice(null), next.join ? 20000 : 4000);
}
export function Notice() {
  const n = useSyncExternalStore((f) => { all.add(f); return () => { all.delete(f); }; }, () => note, () => null), safe = useSafeAreaInsets();
  return n && (
    <Animated.View key={n.text} entering={FadeInUp.duration(300).reduceMotion(ReduceMotion.System)} exiting={FadeOutUp.duration(200).reduceMotion(ReduceMotion.System)} pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, top: safe.top + 8, zIndex: 100 }}>
      <Pressable accessibilityRole={n.join ? 'button' : 'alert'} accessibilityLiveRegion="polite" onPress={() => { notice(null); n.join?.(); }} style={{ minHeight: 56, borderRadius: 20, borderWidth: 2, borderColor: c.gold, backgroundColor: c.raised, paddingHorizontal: 18, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={{ flex: 1, fontFamily: font.bold, fontSize: 16, lineHeight: 22, color: c.cream }}>{n.text}</Text>{n.join && <Text style={{ fontFamily: font.heavy, fontSize: 16, color: c.hot }}>Join</Text>}
      </Pressable>
    </Animated.View>
  );
}
