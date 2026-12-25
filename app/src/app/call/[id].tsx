import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { EmptyState } from '@/empty/EmptyState';
import { ring } from '@/lib/api';
import type { CallRow } from '@/lib/chat';
import { got, useMatch, usePerson, useShow } from '@/lib/data';
import { lazyPage } from '@/lib/Lazy';
import { useMe } from '@/lib/me';
import { Face } from '@/lib/Private';
import { supabase } from '@/lib/supabase';
import { Button, c, Err, Option, P, Page, Rings, Side, Skeleton, Tap, Title } from '@/lib/ui';

const Room = lazyPage(() => import('@/lib/CallRoom'), <Page><Skeleton rows={1} height={300} /></Page>, (again) => <EmptyState state="error" on={{ retry: again }} />);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export default function CallScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), router = useRouter(), uid = useMe().uid!, [err, setErr] = useState('');
  // live updates carry this. Asking every few seconds as well covers a phone whose live line dropped
  const q = useQuery({ queryKey: ['call', id], staleTime: 0, refetchInterval: (x) => (x.state.data?.state === 'asked' || x.state.data?.state === 'on' ? 4000 : false), queryFn: () => got(supabase.from('calls').select('id, match_id, asker, kind, state, created_at, started_at, ended_at').eq('id', id).maybeSingle()) as Promise<CallRow | null> });
  const x = q.data, { match: m } = useMatch(x?.match_id), them = usePerson(m?.other).data, show = useShow(q, 'chatEnded', q.data === null), clear = !!them && them.read >= them.prompts.length, photo = clear ? them?.photos[0]?.path : them?.photos[0]?.blur_path;
  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => void q.refetch() }} />;
  if (!x || !m) return <Page back><Skeleton /></Page>;

  const answer = async (yes: boolean, line?: string) => {
    const { error } = await supabase.rpc('answer_call', { cid: id, yes });
    if (error) { setErr('That call isn’t open any more.'); return void q.refetch(); }
    if (line) { await supabase.from('messages').insert({ match_id: m.id, sender: uid, kind: 'text', body: line }); ring(); }
    if (yes) await q.refetch(); else leave();
  };
  const leave = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/chat/[id]', params: { id: m.id } }));
  const end = async () => { await supabase.rpc('end_call', { cid: id }); await q.refetch(); };
  const report = () => router.push({ pathname: '/report', params: { who: m.other, name: m.name, id: m.id } });
  const note = async (a: string) => { await supabase.from('call_notes').insert({ call_id: id, user_id: uid, answer: a }); leave(); };

  if (x.state === 'on') return <Room id={id} name={m.name} photo={clear ? them?.photos[0]?.path : undefined} onEnd={() => void end()} onChat={() => router.push({ pathname: '/chat/[id]', params: { id: m.id } })} onReport={report} />;
  if (x.state === 'asked') {
    const mine = x.asker === uid;
    return (
      <Page behind={<Rings y={304} strong={[0, 1, 0.65, 0.45, 0.3]} />} foot={<><Err>{err}</Err>{mine ? <><P dim center>Your call starts the moment {m.name} says yes.</P><Button kind="plain" label="Never mind" onPress={async () => { await end(); leave(); }} /></> : <>
        <Button tall={66} icon="phone" label="Talk now" onPress={() => answer(true)} />
        <Side>{[<Button key="t" kind="plain" label="In 10 min" onPress={() => answer(false, 'Can we talk in 10 minutes?')} />, <Button key="n" kind="plain" label="Not today" onPress={() => answer(false)} />]}</Side>
        <P dim small center>{m.name} just sees “maybe later”.</P></>}</>}>
        <View style={{ height: 12 }} /><P bold center>{mine ? `Asking ${m.name}` : `${m.name} wants a ${x.kind} call`}</P>
        <View style={{ height: 80 }} /><View style={{ alignSelf: 'center' }}><Face path={photo} clear={clear} name={m.name} size={196} /></View><View style={{ height: 10 }} /><Title size={78} center>{m.name}</Title>
      </Page>
    );
  }
  if (!x.started_at) return <Page back foot={<Button label="Back to chat" onPress={leave} />}><View style={{ height: 150 }} /><Title size={64}>{x.state === 'later' ? 'Maybe later.' : 'Missed it.'}</Title><P dim>{x.state === 'later' ? `${m.name} can’t talk right now. The chat is still open.` : 'This call is over. You can always ask again.'}</P></Page>;
  const secs = Math.max(0, Math.round((Date.parse(x.ended_at ?? x.started_at) - Date.parse(x.started_at)) / 1000));
  return (
    <Page foot={<Tap center icon="flag" color={c.soft} label="Something felt wrong" onPress={report} />}>
      <View style={{ height: 112 }} /><Title size={34} color={c.hot}>{secs >= 60 ? `${plural(Math.floor(secs / 60), 'minute')}, ` : ''}{plural(secs % 60, 'second')}</Title><Title size={64}>How was that?</Title><P dim>Only you see this. It helps the next round.</P>
      <View style={{ height: 8 }} />
      {[['more', 'Didn’t want to hang up'], ['nice', 'Nice, let’s see'], ['no', 'Not for me']].map(([k, t]) => <Option key={k} big={66} label={t!} on={false} onPress={() => void note(k!)} />)}
      <Tap label="Skip" color={c.sand} onPress={leave} />
    </Page>
  );
}
