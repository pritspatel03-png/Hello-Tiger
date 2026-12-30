import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ClockColor, EmptyState } from '@/empty/EmptyState';
import { atMatchTime } from '@/lib/cache';
import { Deck } from '@/lib/Deck';
import { useAlerts, useCounts, useMatches, useShow } from '@/lib/data';
import { useMe } from '@/lib/me';
import { usePageChange } from '@/lib/PageChange';
import { MATCH_DAY } from '@/lib/quiz';
import { Button, c, font, Icon, P, Page, Rings, Row, Square, Tile, Title } from '@/lib/ui';

const TALL = 200;
/** One number that rolls up like an old clock */
function Digit({ n, i }: { n: number; i: number }) {
  const calm = useReducedMotion(), v = useSharedValue(calm ? n : 0);
  useEffect(() => { v.set(withTiming(n, { duration: 1200 + i * 350, easing: Easing.bezier(0.15, 0.85, 0.2, 1) })); }, [n, i, v]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: -v.value * TALL }] }));
  return <View style={{ height: TALL, overflow: 'hidden' }}><Animated.View style={st}>{[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((x) => <Text key={x} allowFontScaling={false} style={{ height: TALL, fontFamily: font.title, fontSize: 184, lineHeight: TALL, color: c.onGold }}>{x}</Text>)}</Animated.View></View>;
}

export default function Home() {
  const router = useRouter(), go = usePageChange(), safe = useSafeAreaInsets(), { me, uid } = useMe();
  const { q, matches, released, none, load } = useMatches(), show = useShow(q, 'error', false), counts = useCounts(uid).data, fresh = useAlerts().data?.some((a) => !a.seen_at);
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((+MATCH_DAY - now) / 1000)), days = Math.ceil(left / 86400), waiting = !released && left < 3600;

  // one tick a second only in the last day. Before that a minute is plenty
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), left < 90000 ? 1000 : 60000); return () => clearInterval(t); }, [left < 90000]); // eslint-disable-line react-hooks/exhaustive-deps -- only when the last day starts
  useEffect(() => (released ? undefined : atMatchTime(MATCH_DAY, () => void load())), [released]); // eslint-disable-line react-hooks/exhaustive-deps -- load never changes what it does
  // waiting room: ask again every 15 to 25 seconds, spread out so 1,500 phones don't ask together
  useEffect(() => {
    if (!waiting || left) return;
    const t = setInterval(() => void load(), 15000 + Math.random() * 10000);
    return () => clearInterval(t);
  }, [waiting, !left]); // eslint-disable-line react-hooks/exhaustive-deps

  const bell = (ink: string, solid?: boolean) => <View><Square icon="bell" label={fresh ? 'Alerts, something new' : 'Alerts'} ink={ink} solid={solid} onPress={() => router.push('/alerts')} />{fresh && <View style={{ position: 'absolute', right: -3, top: -3, width: 14, height: 14, borderRadius: 7, backgroundColor: c.ember }} />}</View>;
  if (me?.status === 'paused') return <EmptyState state="paused" inTab />;
  if (released && matches && !matches.length) return <EmptyState state={none} inTab />;
  const open = released ? (matches ?? []).filter((x) => !x.mutual && x.my_answer === null && +new Date(x.expires_at) > now) : [];
  if (open.length) return <Deck people={open} bell={bell(c.cream)} />;
  if (waiting) return (
    <Page behind={<Rings y={354} strong={[0, 1, 0.75, 0.55, 0.35]} />} foot={<><Title size={38}>Everyone finds out together.</Title><P dim>{left ? 'Stay on this page. Your matches open by themselves at 9:00.' : 'A person is opening the doors. Any second now, right here.'}</P></>}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><P bold>Thu, Feb 11</P>{bell(c.cream)}</View>
      <View accessible accessibilityRole="timer" style={{ height: 266, marginTop: 100, alignItems: 'center', justifyContent: 'center' }}>
        <P bold dim>{left ? 'Doors open in' : 'Doors are opening'}</P><Text style={{ fontFamily: font.title, fontSize: left ? 100 : 64, lineHeight: 116, color: c.hot, fontVariant: ['tabular-nums'] }}>{left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Now'}</Text>
      </View>
    </Page>
  );
  // no countdown while we don't know if the matches are out
  if (show === 'error' || show === 'offline') return <EmptyState state={show} inTab on={{ retry: () => void load() }} />;
  const line = (title: string, note: string, to: Href) => (
    <Pressable accessibilityRole="button" onPress={() => router.push(to)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 60, borderBottomWidth: 2, borderBottomColor: c.line }}>
      <Text style={{ flex: 1, fontFamily: font.bold, fontSize: 17, color: c.cream }}>{title}</Text><Text style={{ fontFamily: font.body, fontSize: 15, color: c.sand }}>{note}</Text><Icon name="next" size={18} color={c.sand} />
    </Pressable>
  );
  const hero = { backgroundColor: c.gold, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingTop: safe.top + 12, paddingHorizontal: 22, paddingBottom: 24 } as const;
  return (
    <Page hero={released ? (
      <View style={hero}><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 40 }}><P bold color={c.onGold}>Hi {me?.first_name}</P>{bell(c.onGold)}</View><Title size={64} color={c.onGold}>Your matches are here.</Title><View style={{ height: 24 }} /><Button kind="dark" label="See them" onPress={() => go('/matches', 'stripes')} /></View>
    ) : (
      <View style={hero}>
        <ClockColor style="dark" />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ fontFamily: font.bold, fontSize: 17, color: c.onGold }}>Matches drop in</Text>{bell(c.onGold)}</View>
        <View accessible accessibilityLabel={`${days} ${days === 1 ? 'day' : 'days'}`} style={{ flexDirection: 'row', marginLeft: -4 }}>{String(days).split('').map((d, i) => <Digit key={i} n={Number(d)} i={i} />)}</View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}><Text style={{ fontFamily: font.title, fontSize: 38, lineHeight: 46, textTransform: 'uppercase', color: c.onGold }}>{days === 1 ? 'Day' : 'Days'}</Text><Text style={{ fontFamily: font.bold, fontSize: 16, lineHeight: 30, color: c.onGold }}>Thu, Feb 11, 9:00 AM</Text></View>
      </View>
    )}>
      {me && !me.verified && <Row title="Prove it’s you" note="Only verified people get matched" onPress={() => router.push('/setup/selfie')} right={<Icon name="next" size={18} color={c.hot} />} />}
      {!released && (
        <Pressable accessibilityRole="button" onPress={() => router.push('/crush')} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 92, paddingHorizontal: 16, paddingVertical: 12, borderWidth: 2, borderColor: c.line, borderRadius: 24, backgroundColor: c.card }}>
          <Tile icon="heart" /><View style={{ flex: 1 }}><Text style={{ fontFamily: font.heavy, fontSize: 18, color: c.cream }}>Got a secret crush?</Text><Text style={{ fontFamily: font.body, fontSize: 15, color: c.sand, marginTop: 3 }}>They only find out if it’s mutual</Text></View>
        </Pressable>
      )}
      <View>
        {line('Your prompts', counts ? `${counts.prompts} of 3` : '', '/setup/prompts')}
        {line('Your quiz', counts ? `${counts.answers} of 20` : '', '/setup/quiz')}
        {line('Free times', `${me?.free_slots.length ?? 0} window${me?.free_slots.length === 1 ? '' : 's'}`, '/setup/free')}
      </View>
    </Page>
  );
}
