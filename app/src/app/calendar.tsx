import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { got, useEvents, useMatches, usePlans, useSaved } from '@/lib/data';
import { useMe } from '@/lib/me';
import { MATCH_DAY } from '@/lib/quiz';
import { supabase } from '@/lib/supabase';
import { clock, dayKey } from '@/lib/time';
import { Button, c, Card, font, P, Page, Side, Square, Tap, Title } from '@/lib/ui';

type Item = { title: string; note: string; kind: 'match' | 'date' | 'event' };
export default function Calendar() {
  const router = useRouter(), uid = useMe().uid!, [today] = useState(() => new Date()), [ahead, setAhead] = useState(0), [day, setDay] = useState(() => dayKey(new Date()));
  const events = useEvents().data ?? [], saved = useSaved().data ?? [], plans = usePlans().data ?? [], mutual = useMatches().matches?.filter((m) => m.mutual) ?? [];
  const mine = useQuery({ queryKey: ['busy', uid], queryFn: () => got(supabase.from('busy_times').select('id, starts_at, label').eq('user_id', uid).eq('source', 'me').gte('starts_at', new Date(Date.now() - 31 * 86400000).toISOString()).order('starts_at').limit(200)) }).data ?? [];
  const items: Record<string, Item[]> = {}, add = (d: Date, x: Item) => { (items[dayKey(d)] ??= []).push(x); };
  add(new Date(+MATCH_DAY - 86400000), { title: 'Quiz closes', note: 'Last day to change your answers', kind: 'event' });
  add(MATCH_DAY, { title: 'Match day', note: '9:00 AM. Everyone at once.', kind: 'match' });
  for (const p of plans) { const m = mutual.find((x) => x.id === p.match); if (m) add(p.at, { title: `${p.idea} with ${m.name}`, note: `${clock(p.at)}, ${p.place}`, kind: 'date' }); }
  for (const e of events) if (saved.includes(e.id)) add(new Date(e.starts_at), { title: e.title, note: `${e.place}, ${clock(new Date(e.starts_at))}`, kind: 'event' });
  for (const b of mine) add(new Date(b.starts_at as string), { title: (b.label as string) ?? 'Busy', note: `${clock(new Date(b.starts_at as string))}. Only you see this.`, kind: 'event' });
  const first = new Date(today.getFullYear(), today.getMonth() + ahead, 1), count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), cells = [...Array(first.getDay()).fill(0), ...Array.from({ length: count }, (_, i) => i + 1)], picked = items[day] ?? [];
  const pick = (n: number) => { setAhead(n); const d = n ? new Date(today.getFullYear(), today.getMonth() + n, 1) : today; setDay(dayKey(d)); };
  return (
    <Page back bar={first.toLocaleDateString('en-US', { month: 'long' })} right={<Square icon="plus" label="Add something" onPress={() => router.push({ pathname: '/add-event', params: { day } })} />} foot={<>
      <Side>{[mutual[0] ? <Button key="s" tall={54} label={`Share with ${mutual[0].name}`} onPress={() => router.push({ pathname: '/share-calendar', params: { id: mutual[0]!.id } })} /> : null, <Button key="c" kind="plain" tall={54} label="Connect mine" onPress={() => router.push('/connect-calendar')} />]}</Side>
      <View style={{ flexDirection: 'row', gap: 18, minHeight: 20 }}>{([['Match day', c.gold], ['Date', c.pine], ['Event', c.raised]] as const).map(([t, bg]) => <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ width: 16, height: 16, borderRadius: 5, backgroundColor: bg, borderWidth: bg === c.raised ? 2 : 0, borderColor: c.edge }} /><Text style={{ fontFamily: font.semi, fontSize: 14, color: c.cream }}>{t}</Text></View>)}</View>
    </>}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 }}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((t, i) => <View key={i} style={{ width: `${100 / 7}%`, height: 28, alignItems: 'center' }}><P dim small bold>{t}</P></View>)}
        {cells.map((n: number, i) => {
          const key = n ? dayKey(new Date(first.getFullYear(), first.getMonth(), n)) : '', kinds = items[key]?.map((x) => x.kind) ?? [], k = kinds.includes('match') ? 'match' : kinds.includes('date') ? 'date' : kinds[0], on = key === day && !!n;
          return <View key={i} style={{ width: `${100 / 7}%`, height: 54, padding: 3 }}>{n > 0 && <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${first.toLocaleDateString('en-US', { month: 'long' })} ${n}${items[key] ? ', ' + items[key]!.map((x) => x.title).join(', ') : ''}`} onPress={() => setDay(key)}
            style={{ flex: 1, borderRadius: 15, borderWidth: 2, borderColor: on ? c.cream : k === 'event' ? c.edge : 'transparent', backgroundColor: k === 'match' ? c.gold : k === 'date' ? c.pine : k ? c.raised : 'transparent', alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: font.bold, fontSize: 16, color: k === 'match' ? c.onGold : k === 'date' ? c.onDark : c.cream }}>{n}</Text></Pressable>}</View>;
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{ahead > 0 ? <Tap label="Earlier" onPress={() => pick(ahead - 1)} /> : <View />}{ahead < 5 && <Tap label="Next month" onPress={() => pick(ahead + 1)} />}</View>
      <Title size={34}>{new Date(day + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</Title>
      {(picked.length ? picked : [{ title: 'Nothing yet', note: 'A good day to ask someone out.' }]).map((x, i) => <Card key={i}><Text style={{ fontFamily: font.heavy, fontSize: 19, color: c.cream }}>{x.title}</Text><P dim>{x.note}</P></Card>)}
    </Page>
  );
}
