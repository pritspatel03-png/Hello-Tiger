import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Path, Text as Label } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import type { Play } from '@/app/play/[game]';
import { usePoll } from '../games';
import { useMe } from '../me';
import { supabase } from '../supabase';
import { Button, c, Chips, Err, Field, font, P, Page, Segments, Title } from '../ui';

type Idea = { id: string; user_id: string; idea: string };
const WHOSE = ['both', 'mine', 'theirs'] as const, YOU = ['#ffc233', '#ffe3a1', '#ffb03a'], THEM = ['#1f5c4d', '#2f7a66', '#17463b'], R = 150;
const at = (deg: number, r = R) => `${R + r * Math.sin((deg * Math.PI) / 180)} ${R - r * Math.cos((deg * Math.PI) / 180)}`;

export function Wheel({ id, name }: Play) {
  const router = useRouter(), uid = useMe().uid!;
  const [ideas, setIdeas] = useState<Idea[]>([]), [whose, setWhose] = useState(0), [text, setText] = useState(''), [won, setWon] = useState<string | null>(null), [err, setErr] = useState('');
  const turn = useSharedValue(0), seen = useRef<string | null | undefined>(undefined), spinning = useRef(false);
  const pool = ideas.filter((x) => !whose || (whose === 1) === (x.user_id === uid)), step = 360 / (pool.length || 1);

  const spinTo = useCallback((idea: string, list: Idea[]) => {
    const i = list.findIndex((x) => x.idea === idea);
    if (i < 0) return setWon(idea);
    const each = 360 / list.length;
    spinning.current = true; setWon(null);
    const land = () => { spinning.current = false; setWon(idea); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); };
    turn.set(turn.get() % 360);
    turn.set(withTiming(360 * 6 - (i + 0.5) * each, { duration: 3200, easing: Easing.out(Easing.cubic) }, () => { scheduleOnRN(land); }));
  }, [turn]);
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      supabase.from('wheel_ideas').select('id, user_id, idea').eq('match_id', id).order('created_at'),
      supabase.from('wheel_spins').select('idea, at').eq('match_id', id).maybeSingle(),
    ]);
    if (a.error || b.error) return setErr('Check your internet.');
    if (spinning.current) return;
    setIdeas(a.data);
    // the other phone spun: the wheel turns here too. An old spin only shows its answer
    const last = seen.current; seen.current = b.data?.at ?? null;
    if (!b.data || b.data.at === last) return;
    if (last === undefined) setWon(b.data.idea); else { setWhose(0); spinTo(b.data.idea, a.data); }
  }, [id, spinTo]);
  usePoll(load);

  const add = async () => {
    const { error } = await supabase.rpc('add_idea', { mid: id, idea: text.trim() });
    if (error) return setErr(ideas.length >= 10 ? 'The wheel is full. Take one of yours off.' : 'Pick something new, 2 to 18 letters.');
    setErr(''); setText(''); await load();
  };
  const remove = async (x: Idea) => { const { error } = await supabase.from('wheel_ideas').delete().eq('id', x.id); if (error) setErr('That didn’t work. Try again.'); else await load(); };
  const spin = async () => {
    if (spinning.current) return;
    spinning.current = true;
    const { data, error } = await supabase.rpc('spin_wheel', { mid: id, whose: WHOSE[whose] });
    if (error) { spinning.current = false; return setErr('That didn’t spin. Try again.'); }
    const { data: last } = await supabase.from('wheel_spins').select('at').eq('match_id', id).maybeSingle();
    seen.current = last?.at ?? null; setErr('');
    spinTo(data, pool);
  };
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  let you = 0, them = 0;
  return (
    <Page back bar="Date wheel" foot={<><Err>{err}</Err><Button label={won ? `Plan it: ${won}` : 'Skip it, plan our own'} onPress={() => router.push({ pathname: '/plan', params: { id, name, idea: won ?? '' } })} /></>} right={<P color={c.hot}>{ideas.length} of 10</P>}>
      <Title size={38}>Both add. One spins.</Title>
      <Segments options={['Both of us', 'Only mine', `Only ${name}’s`]} value={whose} onChange={(i) => { if (!spinning.current) { setWhose(i); setWon(null); turn.set(0); } }} />
      <View style={{ width: R * 2, alignSelf: 'center', alignItems: 'center' }}>
        <View style={{ width: 0, height: 0, borderLeftWidth: 11, borderRightWidth: 11, borderTopWidth: 20, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: c.cream, zIndex: 1, marginBottom: -8 }} />
        <Animated.View style={st}>
          <Svg width={R * 2} height={R * 2}>
            {!pool.length && <Circle cx={R} cy={R} r={R - 2} fill={c.card} stroke={c.line} strokeWidth={3} />}
            {pool.map((x, i) => {
              const own = x.user_id === uid, fill = own ? YOU[you++ % 3] : THEM[them++ % 3];
              return (
                <G key={x.id}>
                  {pool.length === 1 ? <Circle cx={R} cy={R} r={R - 2} fill={fill} /> : <Path d={`M${R} ${R}L${at(i * step)}A${R} ${R} 0 ${step > 180 ? 1 : 0} 1 ${at((i + 1) * step)}Z`} fill={fill} stroke={c.night} strokeWidth={3} />}
                  <Label x={R} y={34} fill={own ? c.onGold : c.cream} fontSize={12} fontWeight="700" textAnchor="middle" transform={`rotate(${(i + 0.5) * step} ${R} ${R})`}>{x.idea.length > 13 && pool.length > 6 ? x.idea.slice(0, 11) + '…' : x.idea}</Label>
                </G>
              );
            })}
          </Svg>
        </Animated.View>
        <Pressable accessibilityRole="button" accessibilityLabel="Spin the wheel" disabled={!pool.length} onPress={spin} style={{ position: 'absolute', top: 12 + R - 38, width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: c.night, backgroundColor: c.cream, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.title, fontSize: 20, lineHeight: 28, color: c.onGold }}>SPIN</Text>
        </Pressable>
      </View>
      <View accessibilityLiveRegion="polite"><Title center size={28} color={c.hot}>{won ?? (pool.length ? 'Tap spin' : 'Add an idea')}</Title></View>
      <P dim small center>Gold is yours. Green is {name}’s.</P>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}><View style={{ flex: 1 }}><Field label="Add your idea" value={text} onChangeText={setText} maxLength={18} onSubmitEditing={add} /></View><View style={{ width: 84 }}><Button kind="plain" label="Add" disabled={text.trim().length < 2} onPress={add} /></View></View>
      <Chips>{ideas.filter((x) => x.user_id === uid).map((x) => (
        <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={`Remove ${x.idea}`} onPress={() => remove(x)} style={{ minHeight: 44, borderRadius: 15, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: c.raised }}><P small>{x.idea}  ×</P></Pressable>
      ))}</Chips>
    </Page>
  );
}
