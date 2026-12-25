import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInRight, ReduceMotion } from 'react-native-reanimated';
import type { Play } from '@/app/play/[game]';
import { BINGO, DARE, DEEP, LINES, TRUTH } from '../games';
import { Button, c, font, Icon, P, Page, Push, Segments, Side, Tap, Title } from '../ui';

/** Truth or dare: a stack of cards, answered in the chat */
export function Dare({ id }: Play) {
  const router = useRouter(), [deck, setDeck] = useState(0), [i, setI] = useState(0), text = [TRUTH, DARE][deck]![i % 4]!, truth = !deck, bg = truth ? '#ffd23f' : c.pine, ink = truth ? '#241a05' : c.onDark, edge = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 36 } as const;
  const pick = (d: number) => { setI(d === deck ? i + 1 : i); setDeck(d); };
  return (
    <Page back bar="Truth or dare" foot={<><Side>{[<Button key="t" tall={64} label="Truth" onPress={() => pick(0)} />, <Button key="d" tall={64} kind="pine" label="Dare" onPress={() => pick(1)} />]}</Side><Tap center label="Skip, no questions asked" color={c.sand} onPress={() => setI(i + 1)} /></>}>
      <View style={{ flexGrow: 1, minHeight: 400, marginTop: 8, marginBottom: 14 }}>
        <View style={[edge, { backgroundColor: '#8a5a08', transform: [{ rotate: '4deg' }] }]} /><View style={[edge, { backgroundColor: '#c98a14', transform: [{ rotate: '-2.5deg' }] }]} />
        <Animated.View key={`${deck}-${i}`} entering={FadeInRight.duration(420).reduceMotion(ReduceMotion.System)} style={{ flexGrow: 1, borderRadius: 36, padding: 24, justifyContent: 'space-between', gap: 20, backgroundColor: bg }}>
          <Title size={34} color={ink}>{truth ? 'Truth' : 'Dare'}</Title><Text accessibilityRole="header" style={{ fontFamily: font.heavy, fontSize: 31, lineHeight: 39, color: ink }}>{text}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.dismissTo({ pathname: '/chat/[id]', params: { id, draft: `${text}\n` } })} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={{ fontFamily: font.heavy, fontSize: 16, color: ink }}>Your turn. Answer in chat</Text><Icon name="next" size={16} color={ink} /></Pressable>
        </Animated.View>
      </View>
    </Page>
  );
}
/** Go deeper: three levels of questions, on a quiet green page */
export function Deep({ id, name }: Play) {
  const router = useRouter(), [deck, setDeck] = useState(0), [i, setI] = useState(0), text = DEEP[deck]![i % DEEP[deck]!.length]!;
  return (
    <Page back bar="Go deeper" bg={c.pine} ink={c.onDark} foot={<><Button label="Next question" onPress={() => setI(i + 1)} /><Button kind="onPine" label="Answer in chat" onPress={() => router.dismissTo({ pathname: '/chat/[id]', params: { id, draft: `${text}\n` } })} /></>}>
      <Segments bg="#17493d" options={['Easy', 'Warmer', 'Deep']} value={deck} onChange={(d) => { setDeck(d); setI(0); }} />
      <Animated.View key={`${deck}-${i}`} entering={FadeInRight.duration(420).reduceMotion(ReduceMotion.System)} style={{ flexGrow: 1, minHeight: 300, gap: 24, justifyContent: 'center' }}>
        <Text accessibilityRole="header" style={{ fontFamily: font.heavy, fontSize: 38, lineHeight: 47, color: c.onDark }}>{text}</Text><P color={c.onDark}>You answer first. Then {name}.</P>
      </Animated.View>
    </Page>
  );
}

export function Bingo({ id, name }: Play) {
  const router = useRouter(), [on, setOn] = useState<number[]>([]), win = LINES.find((l) => l.every((x) => on.includes(x)));
  return (
    <Page back bar="Date bingo" bg={c.gold} ink={c.onGold}>
      <StatusBar style="dark" />
      <Title color={c.onGold}>{win ? 'Bingo!' : 'Three in a row'}</Title>
      <P color={c.onGold}>{win ? 'Whoever saw it last buys the hot chocolate.' : 'Play it on your date. Phones away between squares.'}</P>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {BINGO.map((t, i) => {
          const hit = on.includes(i);
          return (
            <Pressable key={t} accessibilityRole="checkbox" accessibilityState={{ checked: hit }} onPress={() => setOn(hit ? on.filter((x) => x !== i) : [...on, i])}
              style={{ width: '31%', flexGrow: 1, minHeight: 118, borderRadius: 26, padding: 8, justifyContent: 'center', backgroundColor: win?.includes(i) ? c.pine : hit ? c.onGold : '#ffe19a' }}>
              <Text style={{ fontFamily: font.bold, fontSize: 15, textAlign: 'center', color: hit ? c.onDark : c.onGold }}>{t}</Text>
            </Pressable>
          );
        })}
      </View>
      <Push />
      <Button kind="dark" label="We’re done, how was it?" onPress={() => router.push({ pathname: '/feedback', params: { id, name } })} />
      <Button kind="darkLine" label="Start over" onPress={() => setOn([])} />
    </Page>
  );
}
