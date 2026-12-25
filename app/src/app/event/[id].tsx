import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '@/empty/EmptyState';
import { cache } from '@/lib/cache';
import { useEvents, useMatches, useSaved, useShow } from '@/lib/data';
import { useMe } from '@/lib/me';
import { askOut } from '@/lib/plan';
import { supabase } from '@/lib/supabase';
import { clock, longDay } from '@/lib/time';
import { Button, c, Err, font, Line, Lines, P, Page, Skeleton, Square, Title } from '@/lib/ui';

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), router = useRouter(), safe = useSafeAreaInsets(), uid = useMe().uid!, q = useEvents(), e = q.data?.find((x) => x.id === id), show = useShow(q, 'notFound', q.data && !e), saved = useSaved().data ?? [], mutual = useMatches().matches?.filter((m) => m.mutual) ?? [], [err, setErr] = useState('');
  if (show === 'loading') return <Page back><Skeleton /></Page>;
  if (!e) return <EmptyState state={show === 'ready' ? 'notFound' : show} on={{ retry: () => void q.refetch() }} />;
  const at = new Date(e.starts_at), on = saved.includes(id);
  const keep = async () => {
    const { error } = on ? await supabase.from('saved_events').delete().eq('user_id', uid).eq('event_id', id) : await supabase.from('saved_events').insert({ user_id: uid, event_id: id });
    setErr(error ? 'That didn’t save. Try again.' : ''); await cache.invalidateQueries({ queryKey: ['saved'] });
  };
  const ask = async (m: (typeof mutual)[0]) => { try { await askOut(m.id, uid, { at, idea: e.title.slice(0, 80), place: e.place.slice(0, 80) }); router.push({ pathname: '/chat/[id]', params: { id: m.id } }); } catch { setErr('That didn’t send. Try again.'); } };
  return (
    <Page hero={<View style={{ backgroundColor: c.amber, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingTop: safe.top + 10, paddingHorizontal: 22, paddingBottom: 26, gap: 4 }}>
      <View style={{ alignSelf: 'flex-start', marginBottom: 34 }}><Square icon="back" label="Back" ink={c.onGold} onPress={() => (router.canGoBack() ? router.back() : router.replace('/events'))} /></View>
      <Text style={{ fontFamily: font.bold, fontSize: 17, color: c.onGold }}>{longDay(at)}, {clock(at)}</Text><Title size={60} color={c.onGold}>{e.title}</Title>
    </View>} foot={<><Err>{err}</Err>{mutual.map((m) => <Button key={m.id} label={`Ask ${m.name} to come`} onPress={() => ask(m)} />)}<Button kind={mutual.length ? 'plain' : 'gold'} icon={on ? 'check' : 'cal'} label={on ? 'On my calendar' : 'Add to my calendar'} onPress={keep} /></>}>
      {e.about ? <P dim>{e.about}</P> : null}
      <Lines>
        <Line icon="pin" title={e.place} note={e.spot ?? undefined} />
        {e.rules ? <Line icon="shield" title={e.rules} /> : null}
        {e.free ? <Line icon="star" title="Free" /> : null}
        <Line icon="check" title={e.posted_by ? `Posted by ${e.posted_by}` : 'Checked by our team'} note={e.posted_by ? 'Checked by our team' : undefined} />
        {/^https:\/\//.test(e.link ?? '') && <Line icon="link" title="More about it" note={e.link!.replace('https://', '').split('/')[0]} onPress={() => void Linking.openURL(e.link!)} />}
      </Lines>
    </Page>
  );
}
