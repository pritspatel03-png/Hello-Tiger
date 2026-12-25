import { memo, useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import { MOTION, SCENES, type Layer as LayerData, type SceneName } from './scenes';

type Props = { name: SceneName; tall?: number; width?: number; playing?: boolean; style?: StyleProp<ViewStyle> };

/** One moving picture. The art sits at the bottom, and any extra height becomes sky. */
export const Scene = memo(function Scene({ name, tall, width, playing = true, style }: Props) {
  const screen = useWindowDimensions().width;
  const calm = useReducedMotion();
  const s = SCENES[name], w = width ?? screen, k = w / 390, h = tall ?? s.h * k, sky = h / k - s.h;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={s.label} style={[{ width: w, height: h, backgroundColor: s.bg, overflow: 'hidden' }, style]}>
      {s.layers.map((l, i) => <Layer key={i} l={l} w={w} h={h} k={k} sky={sky} box={`0 ${-sky} 390 ${s.h + sky}`} go={playing && !calm} />)}
    </View>
  );
});

type LayerProps = { l: LayerData; w: number; h: number; k: number; sky: number; box: string; go: boolean };
const Layer = memo(function Layer({ l, w, h, k, sky, box, go }: LayerProps) {
  const [svg, motion, delay = 0, origin] = l;
  const art = <SvgXml xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${svg}</svg>`} width={w} height={h} />;
  if (!motion) return <View style={StyleSheet.absoluteFill}>{art}</View>;
  return <Mover motion={motion} delay={delay} origin={origin} k={k} sky={sky} go={go}>{art}</Mover>;
});

function Mover({ motion, delay, origin, k, sky, go, children }: { motion: string; delay: number; origin?: [number, number]; k: number; sky: number; go: boolean; children: React.ReactNode }) {
  const m = MOTION[motion], keys = m.k, lin = !!m.lin, o = origin ?? m.o ?? [195, 150];
  const t = useSharedValue(0);
  // Standing still, show the frame where everything can be seen
  const rest = keys.reduce((a, b) => (b[6] > a[6] ? b : a))[0];
  const shift = (((-delay / m.d) % 1) + 1) % 1;
  useEffect(() => {
    if (!go) { cancelAnimation(t); t.value = 0; return; }
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: m.d, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [go, m.d, t]);
  const move = useAnimatedStyle(() => {
    const p = go ? (t.value + shift) % 1 : rest;
    let i = 0;
    while (i < keys.length - 2 && p > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1];
    let f = Math.min(1, Math.max(0, (p - a[0]) / (b[0] - a[0] || 1)));
    if (!lin) f = f * f * (3 - 2 * f);
    const at = (n: number) => a[n] + (b[n] - a[n]) * f;
    return { opacity: at(6), transform: [{ translateX: at(1) * k }, { translateY: at(2) * k }, { rotate: `${at(3)}deg` }, { scale: at(4) }, { scaleY: at(5) }] };
  });
  return <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: [o[0] * k, (o[1] + sky) * k, 0] }, move]}>{children}</Animated.View>;
}
