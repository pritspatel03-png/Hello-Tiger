import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useAnswer } from './answer';
import { warm } from './cache';
import { loadPerson, personKey, usePerson, type Match } from './data';
import { usePageChange } from './PageChange';
import { PrivatePhoto } from './Private';
import { Button, c, Err, font, P, Page, Shade, Side, Title } from './ui';

const FAR = 110; // how far a card must go to count as an answer
/** Home, once matches are out: right says yes, left passes, and the next person comes up */
export function Deck({ people, bell }: { people: Match[]; bell: ReactNode }) {
  const m = people[0]!, next = people[1], { width } = useWindowDimensions(), go = usePageChange(), { answer, err } = useAnswer(m, true);
  const x = useSharedValue(0), [held, setHeld] = useState(false), box = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => { x.set(0); }, [m.id, x]);
  useEffect(() => { if (next) warm(personKey(next.other), () => loadPerson(next.other)); }, [next]);
  const say = async (yes: boolean) => {
    setHeld(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    x.set(withTiming((yes ? 1 : -1) * width * 1.3, { duration: 260 }));
    // not saved: the card comes back, so nobody thinks they answered
    try { if (!(await answer(yes))) x.set(withSpring(0, { damping: 17, stiffness: 150 })); } finally { setHeld(false); }
  };
  const pan = Gesture.Pan().enabled(!held).activeOffsetX([-12, 12]).failOffsetY([-14, 14]).onUpdate((e) => { x.set(e.translationX); })
    .onEnd((e) => {
      const flick = Math.abs(e.velocityX) > 900 && Math.abs(e.translationX) > 40 && e.velocityX * e.translationX > 0;
      if (Math.abs(e.translationX) > FAR || flick) scheduleOnRN(say, e.translationX > 0); else x.set(withSpring(0, { damping: 17, stiffness: 150 }));
    });
  const top = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { rotate: `${x.value / 24}deg` }] }));
  const under = useAnimatedStyle(() => { const k = Math.min(1, Math.abs(x.value) / FAR); return { opacity: 0.5 + k * 0.5, transform: [{ scale: 0.94 + k * 0.06 }] }; });
  const yes = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, x.value / FAR)) })), no = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, -x.value / FAR)) }));
  const open = () => box.current?.measureInWindow((left, y, w, h) => go({ pathname: '/match/[id]', params: { id: m.id } }, 'card', { x: left, y, w, h }, c.card));
  return (
    <Page scroll={false} foot={<><Err>{err}</Err><Side wide={1.6}>{[<Button key="n" kind="plain" label="Pass" disabled={held} onPress={() => say(false)} />, <Button key="y" label="Yes, let’s talk" disabled={held} onPress={() => say(true)} />]}</Side></>}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><P bold>{people.length === 1 ? 'Last one' : `${people.length} to answer`}</P>{bell}</View>
      <View ref={box} collapsable={false} style={{ flex: 1 }}>
        {next && <Animated.View key={next.id} style={[fill, under]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none"><Card m={next} /></Animated.View>}
        <GestureDetector gesture={pan}>
          <Animated.View key={m.id} style={[fill, top]}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Read about ${m.name}`} onPress={open} style={{ flex: 1 }}><Card m={m} /></Pressable>
            <Stamp text="Yes" style={yes} right={false} /><Stamp text="Pass" style={no} right />
          </Animated.View>
        </GestureDetector>
      </View>
    </Page>
  );
}
const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;

function Card({ m }: { m: Match }) {
  const p = usePerson(m.other).data;
  return (
    <View style={{ flex: 1, borderRadius: 34, overflow: 'hidden', backgroundColor: '#4a2a10' }}>
      <PrivatePhoto bucket="blurs" path={p?.photos[0]?.blur_path} label={`${m.name}, blurry`} blur={8} style={{ width: '100%', height: '100%' }} />
      <Shade />
      <View style={{ position: 'absolute', left: 20, right: 20, bottom: 20, gap: 4 }}>
        <Title size={56} color={c.onDark}>{m.name}</Title>
        <Text style={{ fontFamily: font.semi, fontSize: 16, color: c.onDark }}>{m.faculty}, {m.year} year</Text>
        {m.reasons[0] && <Text numberOfLines={2} style={{ fontFamily: font.bold, fontSize: 16, lineHeight: 22, color: '#ffc233' }}>{m.reasons[0]}</Text>}
        <Text style={{ fontFamily: font.body, fontSize: 15, color: c.onDark }}>Tap to read their prompts and clear the photo</Text>
      </View>
    </View>
  );
}
function Stamp({ text, style, right }: { text: string; style: object; right: boolean }) {
  return <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ position: 'absolute', top: 24, [right ? 'right' : 'left']: 22, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 6, backgroundColor: right ? '#14110a' : '#ffc233' }, style]}><Text style={{ fontFamily: font.title, fontSize: 34, lineHeight: 44, textTransform: 'uppercase', color: right ? c.onDark : c.onGold }}>{text}</Text></Animated.View>;
}
