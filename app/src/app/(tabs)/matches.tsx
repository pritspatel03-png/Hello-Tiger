import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { EmptyState } from '@/empty/EmptyState';
import { warm } from '@/lib/cache';
import { loadPerson, personKey, useMatches, usePerson, useShow, type Match } from '@/lib/data';
import { usePageChange } from '@/lib/PageChange';
import { PrivatePhoto } from '@/lib/Private';
import { Button, c, deal, font, Icon, Page, Skeleton, Title } from '@/lib/ui';

const W = 270;
export default function Matches() {
  const { q, matches, released } = useMatches(), show = useShow(q, released ? 'noMatch' : 'notYet', q.data && !q.data.matches.length);
  const go = usePageChange(), box = useRef<ComponentRef<typeof View>>(null), { width } = useWindowDimensions(), [at, setAt] = useState(0), pos = useSharedValue(0), from = useSharedValue(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t); }, []);
  if (show === 'loading') return <Page><Title size={56}>Your three.</Title><Skeleton rows={1} height={370} /></Page>;
  if (show !== 'ready') return <EmptyState state={show} inTab on={{ retry: () => void q.refetch() }} />;
  const list = matches!, n = list.length, i = Math.min(at, n - 1), m = list[i]!, open = list.filter((x) => !x.mutual), left = open.length ? Math.max(0, Math.min(...open.map((x) => (+new Date(x.expires_at) - now) / 3600000))) : NaN;
  if (list.every((x) => x.mutual || x.my_answer !== null) && !list.some((x) => x.mutual)) return <EmptyState state="caughtUp" inTab />;
  const move = (to: number) => { const k = Math.max(0, Math.min(n - 1, to)); setAt(k); pos.set(withSpring(k, { damping: 17, stiffness: 150 })); };
  const pan = Gesture.Pan().activeOffsetX([-12, 12]).failOffsetY([-14, 14]).onStart(() => { from.set(pos.value); }).onUpdate((e) => { pos.set(from.value - e.translationX / W); })
    .onEnd((e) => { scheduleOnRN(move, Math.round(from.value - e.translationX / W - e.velocityX / 1200)); });
  const see = () => box.current?.measureInWindow((x, y, w, h) => go({ pathname: '/match/[id]', params: { id: m.id } }, 'card', { x: x + w / 2 - W / 2, y, w: W, h }, c.card));
  const early = () => warm(personKey(m.other), () => loadPerson(m.other));
  return (
    <Page foot={<>
      <Title size={60} center>{m.name}</Title>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 6 }}>{n > 1 && list.map((x, k) => <View key={x.id} style={{ width: k === i ? 28 : 8, height: 8, borderRadius: 4, backgroundColor: k === i ? c.gold : c.line }} />)}</View>
      <Button label={m.mutual ? 'Open their page' : m.my_answer === null ? 'Read, then see' : 'You answered. Look again'} onPressIn={early} onPress={see} />
    </>}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Title size={56}>Your <Text style={{ color: c.hot }}>{['one.', 'two.', 'three.'][n - 1]}</Text></Title>
        {isFinite(left) && <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="clock" size={18} color={c.sand} /><Text style={{ fontFamily: font.bold, fontSize: 15, color: c.sand }}>{left < 1 ? 'Under an hour' : `${Math.floor(left)} h left`}</Text></View>}
      </View>
      <GestureDetector gesture={pan}>
        <View ref={box} collapsable={false} style={{ height: 380, marginHorizontal: -22, overflow: 'hidden' }}>
          {list.map((x, k) => <Animated.View key={x.id} entering={deal(k)} style={{ position: 'absolute', left: (Math.min(width, 560) - W) / 2, top: 6, zIndex: k === i ? 2 : 1 }}><MatchCard m={x} k={k} pos={pos} on={k === i} onIn={k === i ? early : undefined} onPress={() => (k === i ? see() : move(k))} /></Animated.View>)}
        </View>
      </GestureDetector>
    </Page>
  );
}

function MatchCard({ m, k, pos, on, onPress, onIn }: { m: Match; k: number; pos: SharedValue<number>; on: boolean; onPress: () => void; onIn?: () => void }) {
  const p = usePerson(m.other).data;
  const st = useAnimatedStyle(() => { const d = k - pos.value; return { opacity: 1 - Math.min(1, Math.abs(d)) * 0.45, transform: [{ perspective: 1100 }, { translateX: d * 236 }, { scale: 1 - Math.min(1, Math.abs(d)) * 0.16 }, { rotateY: `${d * -24}deg` }] }; });
  return (
    <Animated.View style={st}>
      <Pressable accessibilityRole="button" accessibilityLabel={on ? `Open ${m.name}` : `Show ${m.name}`} onPressIn={onIn} onPress={onPress} style={{ width: W, height: 370, borderRadius: 34, overflow: 'hidden', backgroundColor: '#4a2a10' }}>
        <PrivatePhoto bucket="blurs" path={p?.photos[0]?.blur_path} label={`${m.name}, blurry`} blur={8} style={{ width: '100%', height: '100%' }} />
        <View style={{ position: 'absolute', left: 18, top: 18, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 8, backgroundColor: 'rgba(20, 17, 10, 0.8)' }}><Text style={{ fontFamily: font.bold, fontSize: 14, color: c.onDark }}>{m.faculty}</Text></View>
        {m.mutual && <View style={{ position: 'absolute', right: 14, bottom: 14, width: 44, height: 44, borderRadius: 16, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}><Icon name="heart" color={c.onGold} /></View>}
      </Pressable>
    </Animated.View>
  );
}
