import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { EmptyState } from '@/empty/EmptyState';
import { useMatch, useShow } from '@/lib/data';
import { useMe } from '@/lib/me';
import { TIMES } from '@/lib/quiz';
import { useMyWeek, useShares, useTheirWeek } from '@/lib/share';
import { Button, c, font, Gold, Line, P, Page, Skeleton, Title } from '@/lib/ui';
import { dayName, Week, type Slot } from '@/lib/week';

export default function Together() {
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>(), router = useRouter(), uid = useMe().uid!, other = useMatch(id).match?.other, mine = useMyWeek(), theirs = useTheirWeek(id), share = useShares(uid).data?.find((x) => x.viewer === other), [pick, setPick] = useState<Slot | null>(null);
  const show = useShow({ data: mine.data && theirs.data, isPending: mine.isPending || theirs.isPending, error: mine.error ?? theirs.error }, 'noCalendar', false);
  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => { void mine.refetch(); void theirs.refetch(); } }} />;
  const them = (s: Slot) => theirs.data?.find((x) => x.day === s.day && x.part === s.part), both = mine.data?.filter((s) => s.free && them(s)?.free) ?? [], shares = !!theirs.data?.length;
  if (shares && !both.length) return <EmptyState state="noOverlap" chatId={id} name={name} />;
  return (
    <Page back bar={`You and ${name}`} foot={<Button icon="send" label={pick ? `Ask about ${dayName(pick.day, true)} ${TIMES[pick.part]}` : 'Plan a date'} onPress={() => router.push({ pathname: '/plan', params: { id, name, ...(pick && { day: pick.day, part: String(pick.part) }) } })} />}>
      <Title size={52}>{shares ? <>{both.length} {both.length === 1 ? 'time' : 'times'} <Gold>{both.length === 1 ? 'overlaps.' : 'overlap.'}</Gold></> : <>Your week, <Gold>so far.</Gold></>}</Title>
      <P dim>{show === 'loading' ? ' ' : shares ? 'Tap one to ask.' : `${name} isn’t sharing their week with you. You can still suggest a time.`}</P>
      {show === 'loading' ? <Skeleton rows={5} height={48} /> : <Week slots={mine.data!} onPress={setPick} look={(s) => {
        const o = them(s);
        if (s.free && o?.free) return { text: 'Both free', icon: 'heart', bg: c.gold, ink: c.onGold, tap: true, on: pick?.day === s.day && pick.part === s.part };
        return s.free ? { text: o?.label ?? '', bg: c.pine, ink: c.onDark } : o?.free ? { text: '', bg: '#8c5a08', ink: c.onDark } : { text: o?.label ?? '', bg: c.card, ink: c.sand };
      }} />}
      <View style={{ flexDirection: 'row', gap: 18 }}>{([['You', c.pine], [name, '#8c5a08'], ['Both', c.gold]] as const).map(([t, bg]) => <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ width: 16, height: 16, borderRadius: 5, backgroundColor: bg }} /><Text style={{ fontFamily: font.semi, fontSize: 14, color: c.cream }}>{t}</Text></View>)}</View>
      <View><Line icon="eye" title={`What ${name} sees`} note={share ? (share.level === 'everything' ? 'Everything, until Sunday' : 'Your free times, until Sunday') : 'Nothing yet'} onPress={() => router.push({ pathname: '/share-calendar', params: { id } })} /><Line icon="cal" title="Change my week" onPress={() => router.push('/week')} /></View>
    </Page>
  );
}
