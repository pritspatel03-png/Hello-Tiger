import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { EmptyState } from '@/empty/EmptyState';
import { useMatches, useShow } from '@/lib/data';
import { useMe } from '@/lib/me';
import { LEVELS, setShare, useMyWeek, useShares } from '@/lib/share';
import { Button, c, Card, Err, font, Gold, P, Page, Segments, Side, Skeleton, Title } from '@/lib/ui';
import { dayName } from '@/lib/week';

export default function ShareWeek() {
  const start = useLocalSearchParams<{ id?: string }>().id, router = useRouter(), uid = useMe().uid!, all = useMatches(), mutual = all.matches?.filter((m) => m.mutual) ?? [], week = useMyWeek().data, shares = useShares(uid), [last, setLast] = useState(start), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const show = useShow({ data: all.matches && shares.data, isPending: all.q.isPending || shares.isPending, error: all.error ?? shares.error }, 'noChats', !mutual.length);
  if (show === 'loading') return <Page back bar="Who sees my week"><Skeleton /></Page>;
  if (show !== 'ready') return <EmptyState state={show} on={{ retry: () => { void all.q.refetch(); void shares.refetch(); } }} />;
  // the person you came from is on top
  const list = [...mutual].sort((a, b) => Number(b.id === start) - Number(a.id === start)), level = (who: string) => LEVELS.indexOf(shares.data?.find((x) => x.viewer === who)?.level ?? null);
  const m = list.find((x) => x.id === last) ?? list[0]!, now = level(m.other), days = [...new Set(week?.map((s) => s.day))].slice(0, 5), on = list.filter((x) => level(x.other)).length;
  const change = async (who: string[], to: number) => { if (busy) return; setErr(''); setBusy(true); try { await setShare(uid, who, to); } catch { setErr('That didn’t save. Look at who is on, then try again.'); } finally { setBusy(false); } };
  return (
    <Page back bar="Who sees my week" foot={<><Err>{err}</Err><Button label={now ? `See when you and ${m.name} are free` : 'Done'} onPress={() => (now ? router.push({ pathname: '/together', params: { id: m.id, name: m.name } }) : router.back())} /><P dim small center>Turns off by itself on Sunday. Stop any time.</P></>}>
      <Title size={50}>You pick <Gold>each person.</Gold></Title>
      <P dim>{on ? `${on} ${on === 1 ? 'person sees' : 'people see'} your week right now.` : 'Nobody sees your week right now.'}</P>
      {list.length > 1 && <Side>{[<Button key="a" kind="plain" tall={50} disabled={busy} label="Free times to all" onPress={() => change(list.map((x) => x.other), 1)} />, <Button key="n" kind="plain" tall={50} disabled={busy || !on} label="Stop for all" onPress={() => change(list.map((x) => x.other), 0)} />]}</Side>}
      {list.map((x) => (
        <View key={x.id} style={{ gap: 8 }}>
          <Text style={{ fontFamily: font.heavy, fontSize: 18, color: c.cream }}>{x.name}</Text>
          <Segments options={['Nothing', 'Free times', 'Everything']} value={level(x.other)} onChange={(i) => { setLast(x.id); void change([x.other], i); }} />
        </View>
      ))}
      <P dim small bold>What it looks like to {m.name}</P>
      {week ? <Card style={{ padding: 14 }}><View style={{ flexDirection: 'row', gap: 6 }}>{days.map((d) => <View key={d} style={{ flex: 1, gap: 6 }}><P small bold center>{dayName(d)}</P>{week.filter((s) => s.day === d).map((s) => {
        const free = now > 0 && s.free, t = now === 0 ? '' : s.free ? 'Free' : now === 2 ? s.label ?? 'Busy' : 'Busy';
        return <View key={s.part} style={{ height: 58, borderRadius: 14, backgroundColor: free ? c.gold : c.raised, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 }}><Text numberOfLines={2} style={{ fontFamily: font.bold, fontSize: 13, textAlign: 'center', color: free ? c.onGold : c.sand }}>{t}</Text></View>;
      })}</View>)}</View></Card> : <Skeleton rows={1} height={230} />}
      <P dim>{[`${m.name} sees nothing about your week.`, `${m.name} sees when you’re free. Busy is just busy.`, `${m.name} sees what your busy times are too.`][now]}</P>
    </Page>
  );
}
