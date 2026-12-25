import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { EmptyState } from '@/empty/EmptyState';
import { useMatches } from '@/lib/data';
import { useMe } from '@/lib/me';
import { LEVELS, setShare, useMyWeek, useShare } from '@/lib/share';
import { Button, c, Card, Chips, Err, font, Gold, Option, P, Page, Segments, Skeleton, Title } from '@/lib/ui';
import { dayName } from '@/lib/week';

export default function ShareWeek() {
  const start = useLocalSearchParams<{ id?: string }>(), router = useRouter(), uid = useMe().uid!, mutual = useMatches().matches?.filter((m) => m.mutual) ?? [], [id, setId] = useState(start.id), m = mutual.find((x) => x.id === id) ?? mutual[0], week = useMyWeek().data, share = useShare(uid), [err, setErr] = useState('');
  if (!m) return <EmptyState state="noChats" />;
  const level = share.data?.viewer === m.other ? LEVELS.indexOf(share.data.level) : 0, days = [...new Set(week?.map((s) => s.day))].slice(0, 5);
  const change = async (i: number) => { setErr(''); try { await setShare(uid, m.other, i); } catch { setErr('That didn’t save. Nothing is shared.'); } };
  return (
    <Page back bar="Share my week" foot={<><Err>{err}</Err><Button label={level ? 'See when you’re both free' : 'Keep it private'} onPress={() => (level ? router.push({ pathname: '/together', params: { id: m.id, name: m.name } }) : router.back())} /><P dim small center>Turns off by itself on Sunday. Stop any time.</P></>}>
      <Title size={50}>Only <Gold>{m.name}</Gold> sees this.</Title>
      {mutual.length > 1 && <Chips>{mutual.map((x) => <Option key={x.id} label={x.name} on={x.id === m.id} onPress={() => setId(x.id)} />)}</Chips>}
      <Segments options={['Nothing', 'Free times', 'Everything']} value={level} onChange={(i) => void change(i)} />
      <P dim small bold>What it looks like to {m.name}</P>
      {week ? <Card style={{ padding: 14 }}><View style={{ flexDirection: 'row', gap: 6 }}>{days.map((d) => <View key={d} style={{ flex: 1, gap: 6 }}><P small bold center>{dayName(d)}</P>{week.filter((s) => s.day === d).map((s) => {
        const free = level > 0 && s.free, t = level === 0 ? '' : s.free ? 'Free' : level === 2 ? s.label ?? 'Busy' : 'Busy';
        return <View key={s.part} style={{ height: 58, borderRadius: 14, backgroundColor: free ? c.gold : c.raised, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 }}><Text numberOfLines={2} style={{ fontFamily: font.bold, fontSize: 13, textAlign: 'center', color: free ? c.onGold : c.sand }}>{t}</Text></View>;
      })}</View>)}</View></Card> : <Skeleton rows={1} height={230} />}
      <P dim>{[`${m.name} sees nothing about your week.`, `${m.name} sees when you’re free. Busy is just busy.`, `${m.name} sees what your busy times are too.`][level]}{share.data && share.data.viewer !== m.other ? ' You’re sharing with someone else now. Sharing here ends that.' : ''}</P>
    </Page>
  );
}
