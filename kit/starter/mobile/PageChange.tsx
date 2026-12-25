import { useRouter, type Href } from 'expo-router';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

// The special page changes. Ordinary ones (push, sheet, tabs) come from the navigator: see layout.tsx.
//   circle  bursts out from your finger       heart  opens when it's mutual
//   card    the thing you tapped grows        stripes  tiger stripes on match day
// How it works: a colour covers the old page, the page changes underneath, then the colour clears.
export type Kind = 'circle' | 'card' | 'heart' | 'stripes';
export type From = { x: number; y: number; w?: number; h?: number };
type Job = { kind: Kind; from: From; color: string; id: number };

const { width: W, height: H } = Dimensions.get('window');
const IN: Record<Kind, number> = { circle: 460, card: 420, heart: 780, stripes: 520 };
const OUT: Record<Kind, number> = { circle: 220, card: 200, heart: 260, stripes: 520 };
const BARS = ['#ffc233', '#14110a', '#ffb03a', '#ffc233', '#14110a', '#ffb03a'];
const HEART = 'M50 88C20 64 4 48 4 29 4 14 15 4 28 4c9 0 17 5 22 13C55 9 63 4 72 4c13 0 24 10 24 25 0 19-16 35-46 59z';

const Ctx = createContext<(to: Href, kind: Kind, from?: From, color?: string) => void>(() => {});
export const usePageChange = () => useContext(Ctx);

export function PageChangeProvider({ children }: { children: ReactNode }) {
  const router = useRouter(), calm = useReducedMotion();
  const [job, setJob] = useState<Job | null>(null);
  const busy = useRef(false), ids = useRef(0);
  const cover = useSharedValue(0), clear = useSharedValue(0);

  const done = useCallback(() => { busy.current = false; setJob(null); }, []);
  const start = useCallback((to: Href, kind: Kind, from: From = { x: W / 2, y: H / 2 }, color = '#14110a') => {
    if (busy.current) return; // a second tap mid-change does nothing
    if (calm) { router.push(to); return; }
    busy.current = true; cover.value = 0; clear.value = 0;
    setJob({ kind, from, color, id: ++ids.current });
    const swap = () => { router.push(to); clear.value = withDelay(60, withTiming(1, { duration: OUT[kind], easing: Easing.inOut(Easing.cubic) }, () => { scheduleOnRN(done); })); };
    cover.value = withTiming(1, { duration: IN[kind], easing: Easing.bezier(0.55, 0, 0.2, 1) }, (ok) => { if (ok) scheduleOnRN(swap); else scheduleOnRN(done); });
  }, [calm, clear, cover, done, router]);

  return (
    <Ctx.Provider value={start}>
      {children}
      {job && <View key={job.id} style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Cover job={job} cover={cover} clear={clear} /></View>}
    </Ctx.Provider>
  );
}

type Part = { job: Job; cover: SharedValue<number>; clear: SharedValue<number> };
function Cover(p: Part) {
  if (p.job.kind === 'stripes') return <View style={s.tilt}>{BARS.map((c, i) => <Bar key={i} i={i} color={c} {...p} />)}</View>;
  if (p.job.kind === 'heart') return <Heart {...p} />;
  if (p.job.kind === 'card') return <Card {...p} />;
  return <Circle {...p} />;
}

function Circle({ job, cover, clear }: Part) {
  const { x, y } = job.from, r = Math.hypot(Math.max(x, W - x), Math.max(y, H - y));
  const st = useAnimatedStyle(() => ({ opacity: 1 - clear.value, transform: [{ scale: cover.value }] }));
  return <Animated.View style={[{ position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: job.color }, st]} />;
}

function Card({ job, cover, clear }: Part) {
  const { x, y, w = 120, h = 60 } = job.from;
  const st = useAnimatedStyle(() => ({
    opacity: 1 - clear.value, left: interpolate(cover.value, [0, 1], [x, 0]), top: interpolate(cover.value, [0, 1], [y, 0]),
    width: interpolate(cover.value, [0, 1], [w, W]), height: interpolate(cover.value, [0, 1], [h, H]), borderRadius: interpolate(cover.value, [0, 1], [26, 0]),
  }));
  return <Animated.View style={[{ position: 'absolute', backgroundColor: job.color }, st]} />;
}

function Heart({ job, cover, clear }: Part) {
  // Beats once, then fills the screen
  const st = useAnimatedStyle(() => ({ opacity: 1 - clear.value, transform: [{ scale: interpolate(cover.value, [0, 0.3, 0.45, 1], [0, 1.15, 0.9, (Math.hypot(W, H) / 200) * 3.4]) }] }));
  return <Animated.View style={[{ position: 'absolute', left: W / 2 - 100, top: H * 0.45 - 90, width: 200, height: 184 }, st]}><Svg width={200} height={184} viewBox="0 0 100 92"><Path d={HEART} fill={job.color} /></Svg></Animated.View>;
}

function Bar({ i, color, cover, clear }: Part & { i: number; color: string }) {
  const side = i % 2 ? 1 : -1;
  const st = useAnimatedStyle(() => {
    const a = interpolate(cover.value, [i * 0.07, 0.6 + i * 0.07], [side * W * 2.2, 0], 'clamp');
    const b = interpolate(clear.value, [i * 0.07, 0.6 + i * 0.07], [0, -side * W * 2.2], 'clamp');
    return { transform: [{ translateX: a + b }] };
  });
  return <Animated.View style={[{ flex: 1, marginTop: -1, backgroundColor: color }, st]} />;
}

// A small press for every button, so taps never feel dead
export function usePress() {
  const v = useSharedValue(1);
  return { style: useAnimatedStyle(() => ({ transform: [{ scale: v.value }] })), onPressIn: () => { v.value = withTiming(0.96, { duration: 90 }); }, onPressOut: () => { v.value = withSequence(withTiming(1.02, { duration: 110 }), withTiming(1, { duration: 120 })); } };
}

const s = StyleSheet.create({ tilt: { position: 'absolute', left: -W * 0.4, right: -W * 0.4, top: -H * 0.2, bottom: -H * 0.2, transform: [{ rotate: '-18deg' }] } });
