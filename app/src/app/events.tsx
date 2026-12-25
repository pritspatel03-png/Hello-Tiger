import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { EmptyState } from '@/empty/EmptyState';
import { useEvents, useSaved, useShow } from '@/lib/data';
import { clock } from '@/lib/time';
import { Button, c, Chips, deal, font, Option, P, Page, Skeleton, Square, Title } from '@/lib/ui';

const KINDS = ['All', 'Free', 'Night', 'Saved'];
export default function Events() {
  const router = useRouter(), q = useEvents(), saved = useSaved().data ?? [], [kind, setKind] = useState('All'), show = useShow(q, 'noEvents');
  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => void q.refetch() }} />;
  const list = (q.data ?? []).filter((e) => kind === 'All' || (kind === 'Free' ? e.free : kind === 'Night' ? new Date(e.starts_at).getHours() >= 18 : saved.includes(e.id)));
  return (
    <Page back right={<Square icon="cal" label="My calendar" onPress={() => router.push('/calendar')} />} foot={<><Button kind="plain" icon="plus" label="Add an event" onPress={() => router.push({ pathname: '/add-event', params: { who: 'everyone' } })} /><P dim small>Everyone sees the same list. Our team checks every event first.</P></>}>
      <Title size={52}>Coming up</Title>
      <Chips>{KINDS.map((t) => <Option key={t} label={t} on={t === kind} onPress={() => setKind(t)} />)}</Chips>
      {show === 'loading' ? <Skeleton /> : !list.length ? <P dim>{kind === 'Saved' ? 'Save an event and it waits for you here.' : 'Nothing like that right now.'}</P> : <View>{list.map((e, i) => {
        const d = new Date(e.starts_at);
        return (
          <Animated.View key={e.id} entering={deal(i)}>
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })} style={{ minHeight: 100, borderTopWidth: 2, borderTopColor: c.line, flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ width: 80 }}><Text style={{ fontFamily: font.bold, fontSize: 14, color: c.sand }}>{d.toLocaleDateString('en-US', { weekday: 'short' })}</Text><Text style={{ fontFamily: font.title, fontSize: 38, lineHeight: 46, color: c.hot }}>{d.getDate()}</Text></View>
              <View style={{ flex: 1 }}><Text style={{ fontFamily: font.heavy, fontSize: 18, color: c.cream }}>{e.title}</Text><Text style={{ fontFamily: font.body, fontSize: 15, lineHeight: 20, color: c.sand, marginTop: 2 }}>{e.place}, {clock(d)}{e.posted_by ? `. From ${e.posted_by}` : ''}</Text></View>
            </Pressable>
          </Animated.View>
        );
      })}</View>}
    </Page>
  );
}
