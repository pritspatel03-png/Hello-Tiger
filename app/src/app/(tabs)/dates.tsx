import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { getCheckin, type Checkin } from '@/lib/checkin';
import { warm } from '@/lib/cache';
import { loadEvents, useMatches, usePlans } from '@/lib/data';
import { IDEA_LIST } from '@/lib/ideas';
import { addToGoogle } from '@/lib/plan';
import { clock, weekday } from '@/lib/time';
import { c, font, Icon, Line, Page, Row, Section, Tap, Tile, Title } from '@/lib/ui';

export default function Dates() {
  const router = useRouter(), { matches } = useMatches(), mutual = matches?.filter((m) => m.mutual) ?? [], plan = usePlans().data?.find((p) => mutual.some((m) => m.id === p.match)), who = mutual.find((m) => m.id === plan?.match), [check, setCheck] = useState<Checkin | null>(null);
  useFocusEffect(useCallback(() => { void getCheckin().then(setCheck); }, []));
  return (
    <Page>
      <Title size={60}>Go outside.</Title>
      {plan && who && (
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/chat/[id]', params: { id: who.id } })} style={{ padding: 20, borderRadius: 30, backgroundColor: c.pine }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontFamily: font.bold, fontSize: 15, color: c.onDark }}>{weekday(plan.at)}, {clock(plan.at)}</Text><Text style={{ fontFamily: font.bold, fontSize: 15, color: c.onDark }}>With {who.name}</Text></View>
          <View style={{ marginVertical: 10 }}><Title size={46} color={c.onDark}>{plan.idea}</Title></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="check" size={20} color={c.onDark} line={2.6} /><Text style={{ fontFamily: font.semi, fontSize: 15, color: c.onDark }}>You both said yes</Text></View>
        </Pressable>
      )}
      {plan && who && <Tap icon="cal" label="Add to Google Calendar" onPress={() => addToGoogle(plan)} />}
      {check && <Row title="Safety check-in" note={`${weekday(new Date(check.at))}, ${clock(new Date(check.at))}. Tap any time.`} onPress={() => router.push('/checkin')} right={<Icon name="shield" color={c.hot} />} />}
      <View style={{ height: 2 }} />
      <Section right={mutual[0] ? <Tap icon="spin" label="Spin for one" onPress={() => router.push({ pathname: '/play/[game]', params: { game: 'wheel', id: mutual[0]!.id, name: mutual[0]!.name } })} /> : undefined}>Good first dates</Section>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -22, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 22, gap: 12 }}>
        {IDEA_LIST.map((x) => <Pressable key={x.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/idea/[id]', params: { id: x.id } })} style={{ width: 167, height: 158, padding: 16, borderRadius: 26, borderWidth: 2, borderColor: c.line, backgroundColor: c.card, justifyContent: 'space-between' }}><Tile icon={x.icon} size={52} /><View><Text numberOfLines={1} style={{ fontFamily: font.heavy, fontSize: 16, color: c.cream }}>{x.name}</Text><Text style={{ fontFamily: font.body, fontSize: 14, color: c.sand }}>{x.short}</Text></View></Pressable>)}
      </ScrollView>
      <View>
        <Line icon="star" title="Campus events" note="Go with friends or a match" onPressIn={() => warm(['events'], loadEvents)} onPress={() => router.push('/events')} />
        <Line icon="cal" title="My calendar" note="You choose who sees your free times" onPress={() => router.push('/calendar')} />
        {mutual.map((m) => <Line key={m.id} icon="heart" title={`You and ${m.name}`} note="See when you’re both free" onPress={() => router.push({ pathname: '/together', params: { id: m.id, name: m.name } })} />)}
      </View>
    </Page>
  );
}
