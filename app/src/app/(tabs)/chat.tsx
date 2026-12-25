import { useQueries } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { EmptyState } from '@/empty/EmptyState';
import { warm } from '@/lib/cache';
import { loadMessages } from '@/lib/chat';
import { got, readPlan, useChats, useMatches, usePerson, useShow, type Chat, type Match } from '@/lib/data';
import { GAMES } from '@/lib/games';
import { usePageChange } from '@/lib/PageChange';
import { Face } from '@/lib/Private';
import { supabase } from '@/lib/supabase';
import { ago } from '@/lib/time';
import { c, deal, font, Icon, Page, Section, Skeleton, Tile, Title } from '@/lib/ui';

const words = (x: Chat) => (x.mine ? 'You: ' : '') + (x.kind === 'text' ? x.body : x.kind === 'plan' ? `A plan: ${readPlan(x.body)?.idea ?? 'have a look'}` : ({ gif: 'Sent a GIF', song: 'Sent a song', voice: 'Sent a voice note', drawing: 'Sent a drawing' }[x.kind] ?? 'Something new'));

export default function Chats() {
  const router = useRouter(), go = usePageChange(), { q, matches } = useMatches(), chats = useChats(), show = useShow(q, 'noChats', !matches?.length), [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t); }, []);
  const open = (matches ?? []).filter((m) => m.mutual).map((m) => ({ m, last: chats.data?.find((x) => x.match_id === m.id) })).sort((a, b) => (b.last?.at ?? '').localeCompare(a.last?.at ?? '')), waiting = (matches ?? []).filter((m) => !m.mutual && m.my_answer !== false);
  const turns = useQueries({ queries: open.map(({ m }) => ({ queryKey: ['turn', m.id], queryFn: async () => ((await got(supabase.rpc('game_counts', { mid: m.id }))) as { game: string; mine: number; theirs: number }[]).find((g) => g.theirs > g.mine)?.game ?? null })) });
  if (show === 'loading') return <Page title="Chat"><Skeleton /></Page>;
  if (show !== 'ready') return <EmptyState state={show} inTab on={{ retry: () => void q.refetch() }} />;
  if (!open.length && !waiting.length) return <EmptyState state="noChats" inTab />;
  const first = open.findIndex((x) => x.last?.unread), top = first < 0 ? 0 : first;
  return (
    <Page>
      <Title size={60}>Chat</Title>
      {open.map(({ m, last }, i) => <Animated.View key={m.id} entering={deal(i)}><ChatRow m={m} last={last} now={now} gold={i === top} onIn={() => warm(['chat', m.id], async () => ({ pages: [await loadMessages(m.id)], pageParams: [undefined] }))} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: m.id } })} /></Animated.View>)}
      {open.map(({ m }, i) => { const g = GAMES.find((x) => x.id === turns[i]?.data); return g && (
        <Pressable key={m.id} accessibilityRole="button" onPress={(e) => go({ pathname: '/play/[game]', params: { game: g.id, id: m.id, name: m.name } }, 'circle', { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 78, paddingHorizontal: 16, borderWidth: 2, borderColor: c.line, borderRadius: 24, backgroundColor: c.card }}>
          <Tile icon={g.icon} size={48} /><Text style={{ flex: 1, fontFamily: font.bold, fontSize: 16, lineHeight: 21, color: c.cream }}>Your turn: {g.name} with {m.name}</Text><Icon name="next" size={18} color={c.hot} />
        </Pressable>); })}
      {waiting.length > 0 && <Section>Waiting</Section>}
      {waiting.map((m, i) => <Animated.View key={m.id} entering={deal(i + 1)}><WaitingRow m={m} now={now} onPress={() => router.push({ pathname: '/match/[id]', params: { id: m.id } })} /></Animated.View>)}
    </Page>
  );
}

function ChatRow({ m, last, now, gold, onPress, onIn }: { m: Match; last?: Chat; now: number; gold: boolean; onPress: () => void; onIn: () => void }) {
  const p = usePerson(m.other).data, ink = gold ? c.onGold : c.cream;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${m.name}${last?.unread ? ', new message' : ''}`} onPressIn={onIn} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: gold ? 18 : 14, borderRadius: 28, backgroundColor: gold ? c.gold : c.card }}>
      <Face path={p && (p.read >= p.prompts.length ? p.photos[0]?.path : p.photos[0]?.blur_path)} clear={!!p && p.read >= p.prompts.length} name={m.name} size={gold ? 64 : 58} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ fontFamily: font.title, fontSize: gold ? 32 : 26, lineHeight: gold ? 40 : 34, textTransform: 'uppercase', color: ink }}>{m.name}</Text>{last && <Text style={{ fontFamily: font.bold, fontSize: 14, color: ink }}>{ago(last.at, now)}</Text>}</View>
        <Text numberOfLines={2} style={{ fontFamily: last?.unread ? font.bold : font.semi, fontSize: gold ? 17 : 15, lineHeight: 22, color: ink }}>{last ? words(last) : 'It’s mutual. Say something first.'}</Text>
      </View>
      {last?.unread && <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: c.ember }} />}
    </Pressable>
  );
}
function WaitingRow({ m, now, onPress }: { m: Match; now: number; onPress: () => void }) {
  const p = usePerson(m.other).data, hours = Math.max(1, Math.floor((Date.parse(m.expires_at) - now) / 3600000));
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 88, paddingHorizontal: 14, borderRadius: 24, backgroundColor: c.card }}>
      <Face path={p?.photos[0]?.blur_path} name={m.name} size={58} />
      <View style={{ flex: 1 }}><Text style={{ fontFamily: font.heavy, fontSize: 18, color: c.cream }}>{m.name}</Text><Text style={{ fontFamily: font.body, fontSize: 15, lineHeight: 20, color: c.sand, marginTop: 2 }}>{m.my_answer ? `You said yes. They have ${hours} ${hours === 1 ? 'hour' : 'hours'}.` : 'You haven’t decided yet'}</Text></View>
      <Icon name="next" size={18} color={c.sand} />
    </Pressable>
  );
}
