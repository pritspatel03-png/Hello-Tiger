import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { EmptyState } from '@/empty/EmptyState';
import { SITE } from '@/lib/api';
import { cache } from '@/lib/cache';
import { useAlerts, useMatches, useShow, type Alert } from '@/lib/data';
import { supabase } from '@/lib/supabase';
import { ago } from '@/lib/time';
import { Button, c, font, Icon, P, Page, Skeleton, Tap, Title, type IconName } from '@/lib/ui';

const words = (a: Alert, name: string): [string, string, IconName] => ({
  match: ['Your matches are here', 'Have a look', 'heart'], mutual: ['It’s mutual', `You and ${name} both said yes`, 'heart'], message: [`${name} wrote to you`, 'Open the chat', 'chat'], plan: [`${name} has a plan`, 'Say yes, or suggest something else', 'cal'],
  heart: [`${name} hearted your message`, 'Open the chat', 'heart'], game: ['Your turn', `${name} played a game with you`, 'game'], call: [`${name} asked to talk`, 'Open the chat', 'phone'], events: ['New campus events', 'See this week', 'star'], report: ['A report needs you', 'You’re on call. Open admin', 'shield'],
} as Record<Alert['kind'], [string, string, IconName]>)[a.kind];
const NUM = ['Nothing', 'One new thing', 'Two new things', 'Three new things', 'Four new things', 'Five new things'];

export default function Alerts() {
  const router = useRouter(), q = useAlerts(), { matches } = useMatches(), [all, setAll] = useState(false), [now] = useState(() => Date.now()), show = useShow(q, 'noAlerts');
  // everything counts as seen when you leave this page, so new ones stay marked while you read
  useEffect(() => () => { void supabase.rpc('see_alerts').then(() => cache.invalidateQueries({ queryKey: ['alerts'] })); }, []);
  if (show === 'loading') return <Page back bar="Alerts"><Skeleton height={94} /></Page>;
  // an alert about someone who is gone has nowhere to go
  const list = (q.data ?? []).flatMap((a) => { const m = matches?.find((x) => x.id === a.match_id); return a.match_id && !m ? [] : [{ a, m }]; }), fresh = list.filter((x) => !x.a.seen_at).length;
  if (show !== 'ready' || !list.length) return <EmptyState state={show === 'ready' ? 'noAlerts' : show} on={{ retry: () => void q.refetch() }} />;
  const open = all || list.length === 1, to = (a: Alert, m: (typeof list)[0]['m']): Href => (a.kind === 'events' ? '/events' : !m ? '/matches' : a.kind === 'game' ? { pathname: '/games/[id]', params: { id: m.id, name: m.name } } : { pathname: '/chat/[id]', params: { id: m.id } });
  return (
    <Page back bar="Alerts" right={<Tap label="Settings" onPress={() => router.push('/alert-settings')} />} foot={<P dim small>On your lock screen these only say “New message”.</P>}>
      <Title size={52}>{fresh ? NUM[fresh] ?? `${fresh} new things` : 'All caught up?'}</Title>
      <View style={{ height: open ? list.length * 104 : 124, marginTop: 10 }}>
        {list.slice(0, open ? undefined : 3).map(({ a, m }, i) => <OneAlert key={a.id} a={a} i={i} open={open} text={words(a, m?.name ?? '')} when={ago(a.created_at, now)} onPress={() => (!open && i ? setAll(true) : a.kind === 'report' ? void Linking.openURL(`${SITE}/admin`) : router.push(to(a, m)))} />)}
      </View>
      {list.length > 1 && <Button kind="plain" tall={52} label={all ? 'Stack them' : 'See all'} onPress={() => setAll(!all)} />}
    </Page>
  );
}
function OneAlert({ a, i, open, text: [title, note, icon], when, onPress }: { a: Alert; i: number; open: boolean; text: [string, string, IconName]; when: string; onPress: () => void }) {
  const st = useAnimatedStyle(() => { const s = { damping: 16, stiffness: 160, reduceMotion: ReduceMotion.System }; return { transform: [{ translateY: withSpring(open ? i * 104 : i * 11, s) }, { scale: withSpring(open ? 1 : 1 - i * 0.05, s) }] }; }), gold = !a.seen_at && (open || i === 0), ink = gold ? c.onGold : c.cream;
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, zIndex: 50 - i }, st]}>
      <Pressable accessibilityRole="button" onPress={onPress} style={{ height: 94, borderRadius: 26, borderWidth: 2, borderColor: gold ? c.gold : c.line, backgroundColor: gold ? c.gold : c.raised, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16 }}>
        <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: '#241a05', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} color="#ffc233" /></View>
        <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontFamily: font.heavy, fontSize: 17, color: ink }}>{title}</Text><Text numberOfLines={1} style={{ fontFamily: font.body, fontSize: 15, color: ink, marginTop: 2 }}>{note}</Text></View>
        <Text style={{ fontFamily: font.bold, fontSize: 13, color: ink }}>{when}</Text>
      </Pressable>
    </Animated.View>
  );
}
