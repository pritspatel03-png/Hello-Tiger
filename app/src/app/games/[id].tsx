import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import Animated from 'react-native-reanimated';
import { EmptyState } from '@/empty/EmptyState';
import { got, useMatches, useShow } from '@/lib/data';
import { GAMES, type GameId } from '@/lib/games';
import { usePageChange } from '@/lib/PageChange';
import { supabase } from '@/lib/supabase';
import { Button, c, deal, font, Gold, Line, Lines, P, Page, Section, Skeleton, Tile, Title } from '@/lib/ui';

const FIRST: GameId[] = ['dare', 'truths', 'finish', 'wheel'], NEW: GameId[] = ['rope', 'half', 'flags', 'guess', 'draw', 'hot', 'deep', 'bingo'], OLD: GameId[] = ['this', 'dare', 'truths', 'finish', 'wheel'];
const pick = (ids: GameId[]) => ids.map((id) => GAMES.find((g) => g.id === id)!);
export default function Games() {
  const start = useLocalSearchParams<{ id: string; name?: string }>(), m = useMatches(), match = m.matches?.find((x) => x.id === start.id) ?? m.matches?.find((x) => x.mutual), id = match?.id ?? '', name = match?.name ?? '', go = usePageChange(), [all, setAll] = useState(false), show = useShow(m.q, 'noGames', m.q.data && !match?.mutual);
  const turn = useQuery({ queryKey: ['turn', id], enabled: !!id, staleTime: 0, refetchInterval: 15000, queryFn: async () => ((await got(supabase.rpc('game_counts', { mid: id }))) as { game: string; mine: number; theirs: number }[]).find((g) => g.theirs > g.mine)?.game ?? null }).data, next = GAMES.find((g) => g.id === turn);
  if (show === 'loading') return <Page back><Skeleton /></Page>;
  if (show !== 'ready') return <EmptyState state={show} on={{ retry: () => void m.q.refetch() }} />;
  const open = (game: GameId) => (e: GestureResponderEvent) => go({ pathname: '/play/[game]', params: { game, id, name } }, 'circle', { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY });
  if (all) return (
    <Page back bar="All games" foot={<Button kind="plain" label="Fewer" onPress={() => setAll(false)} />}>
      <Title size={50}>Pick your chaos.</Title><P dim small>Skip anything you like.</P>
      <Section>New</Section>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{pick(NEW).map((g) => (
        <Pressable key={g.id} accessibilityRole="button" onPress={open(g.id)} style={{ width: '47%', flexGrow: 1, minHeight: 68, borderRadius: 26, borderWidth: 2, borderColor: c.line, backgroundColor: c.card, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11 }}>
          <Tile icon={g.icon} size={40} /><View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontFamily: font.title, fontSize: 18, lineHeight: 24, textTransform: 'uppercase', color: c.cream }}>{g.name}</Text><Text style={{ fontFamily: font.body, fontSize: 14, color: c.sand }}>{g.note}</Text></View>
        </Pressable>))}</View>
      <Section>Classics</Section>
      <Lines>{pick(OLD).map((g) => <Pressable key={g.id} accessibilityRole="button" accessibilityLabel={g.name} onPress={open(g.id)}><View pointerEvents="none"><Line slim icon={g.icon} title={g.name} onPress={() => {}} /></View></Pressable>)}</Lines>
    </Page>
  );
  const big = next ?? pick(['this'])[0]!;
  return (
    <Page back bar={`You and ${name}`} foot={<Button kind="plain" tall={50} label="See all 13 games" onPress={() => setAll(true)} />}>
      <Title size={58}>Your <Gold>move.</Gold></Title>
      <Pressable accessibilityRole="button" onPress={open(big.id)} style={{ borderRadius: 32, backgroundColor: c.gold, padding: 20, minHeight: 178, justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: font.bold, fontSize: 15, color: c.onGold }}>{next ? `${name} already picked. Your turn.` : 'Two minutes. No wrong answers.'}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}><View style={{ flex: 1 }}><Title size={50} color={c.onGold}>{big.name}</Title></View><Tile icon={big.icon} size={74} /></View>
      </Pressable>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{pick(FIRST).filter((g) => g.id !== big.id).concat(FIRST.includes(big.id) ? pick(['this']) : []).map((g, i) => (
        <Animated.View key={g.id} entering={deal(i / 2)} style={{ width: '47%', flexGrow: 1 }}><Pressable accessibilityRole="button" onPress={open(g.id)} style={{ height: 168, borderRadius: 28, borderWidth: 2, borderColor: c.line, backgroundColor: c.card, padding: 16, justifyContent: 'space-between' }}>
          <Tile icon={g.icon} size={54} /><View><Text style={{ fontFamily: font.title, fontSize: 23, lineHeight: 30, textTransform: 'uppercase', color: c.cream }}>{g.name}</Text><Text style={{ fontFamily: font.body, fontSize: 14, color: c.sand }}>{g.note}</Text></View>
        </Pressable></Animated.View>))}</View>
    </Page>
  );
}
