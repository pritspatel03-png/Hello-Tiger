import { FlashList } from '@shopify/flash-list';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '@/empty/EmptyState';
import { warm } from '@/lib/cache';
import { loadPerson, personKey, useMatches, usePerson, useShow, type Match } from '@/lib/data';
import { NoPhoto, Superliked } from '@/lib/Deck';
import { useMe } from '@/lib/me';
import { usePageChange } from '@/lib/PageChange';
import { PrivatePhoto } from '@/lib/Private';
import { left } from '@/lib/time';
import { c, deal, font, Icon, P, Page, Skeleton, Title } from '@/lib/ui';

/** Everyone, two in a row. Only the cards near the screen are drawn. The server sends at most 191. */
export default function Matches() {
  const { q, matches, none } = useMatches(), show = useShow(q, none, q.data && !q.data.matches.length), safe = useSafeAreaInsets(), paused = useMe().me?.status === 'paused';
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t); }, []);
  if (paused) return <EmptyState state="paused" inTab />;
  if (show === 'loading') return <Page><Title size={56}>Your matches.</Title><Skeleton rows={2} height={220} /></Page>;
  if (show !== 'ready') return <EmptyState state={show} inTab on={{ retry: () => void q.refetch() }} />;
  const list = matches!.filter((x) => x.mutual || (x.my_answer !== false && +new Date(x.expires_at) > now)); // someone I passed on doesn't come back
  if (!list.length) return <EmptyState state="caughtUp" inTab />;
  return (
    <View style={{ flex: 1, backgroundColor: c.night }}>
      <FlashList data={list} numColumns={2} keyExtractor={(m) => m.id} extraData={now} style={{ width: '100%', maxWidth: 560, alignSelf: 'center' }} contentContainerStyle={{ paddingTop: safe.top + 10, paddingHorizontal: 16, paddingBottom: 18 }}
        ListHeaderComponent={<View style={{ paddingHorizontal: 6, paddingBottom: 12 }}><Title size={56}>Your <Text style={{ color: c.hot }}>{list.length === 1 ? 'match.' : `${list.length} matches.`}</Text></Title><P dim>Tap someone to read their page.</P></View>}
        renderItem={({ item, index }) => <Animated.View entering={index < 6 ? deal(index) : undefined} style={{ padding: 6 }}><MatchCard key={item.id} m={item} now={now} /></Animated.View>} />
    </View>
  );
}

function MatchCard({ m, now }: { m: Match; now: number }) {
  const p = usePerson(m.other).data, go = usePageChange(), box = useRef<ComponentRef<typeof View>>(null);
  const note = m.mutual ? 'You both said yes' : m.my_answer ? 'You said yes' : `${left(m.expires_at, now)} left`;
  const see = () => box.current?.measureInWindow((x, y, w, h) => go({ pathname: '/match/[id]', params: { id: m.id } }, 'card', { x, y, w, h }, c.card));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${m.name}, ${m.faculty}${m.superliked ? ', superliked you' : ''}. ${note}`} onPressIn={() => warm(personKey(m.other), () => loadPerson(m.other))} onPress={see}>
      <View ref={box} collapsable={false} style={{ aspectRatio: 0.78, borderRadius: 26, overflow: 'hidden', backgroundColor: '#4a2a10', borderWidth: m.superliked ? 4 : 0, borderColor: '#ffc233' }}>
        <PrivatePhoto bucket="blurs" path={p?.photos[0]?.blur_path} label={`${m.name}, blurry`} blur={8} style={{ width: '100%', height: '100%' }} />
        {p && !p.photos[0] && <NoPhoto name={m.name} half />}
        {m.superliked && <View style={{ position: 'absolute', left: 4, bottom: 6 }}><Superliked /></View>}
        {m.mutual && <View style={{ position: 'absolute', right: 8, top: 8, width: 40, height: 40, borderRadius: 14, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}><Icon name="heart" size={20} color={c.onGold} /></View>}
      </View>
      <View style={{ paddingHorizontal: 6, paddingTop: 8, paddingBottom: 6 }}>
        <Text numberOfLines={1} style={{ fontFamily: font.heavy, fontSize: 18, color: c.cream }}>{m.name}</Text>
        <Text numberOfLines={1} style={{ fontFamily: font.body, fontSize: 14, color: c.sand }}>{m.faculty}</Text>
        <Text numberOfLines={1} style={{ fontFamily: font.semi, fontSize: 14, color: m.mutual || m.my_answer ? c.hot : c.sand }}>{note}</Text>
      </View>
    </Pressable>
  );
}
