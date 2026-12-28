import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useAnswer } from './answer';
import { warm } from './cache';
import { loadPerson, personKey, usePerson, useSuperlikes, type Match } from './data';
import { usePageChange } from './PageChange';
import { PrivatePhoto } from './Private';
import { weekday } from './time';
import { Button, c, Err, font, Icon, P, Page, Shade, Title } from './ui';

const FAR = 110; // how far a card must go to count as an answer
/** Home, once matches are out: right says yes, left passes, up sends a superlike, and the next person comes up */
export function Deck({ people, bell }: { people: Match[]; bell: ReactNode }) {
  const m = people[0]!, next = people[1], { width, height } = useWindowDimensions(), go = usePageChange(), { answer, err } = useAnswer(m, true);
  const supers = useSuperlikes(), can = !!supers?.remaining, x = useSharedValue(0), y = useSharedValue(0), [held, setHeld] = useState(false), box = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => { x.set(0); y.set(0); }, [m.id, x, y]);
  const back = () => { const s = { damping: 17, stiffness: 150 }; x.set(withSpring(0, s)); y.set(withSpring(0, s)); };
  useEffect(() => { if (next) warm(personKey(next.other), () => loadPerson(next.other)); }, [next]);
  const say = async (yes: boolean, superlike = false) => {
    if (superlike && !can) return back();
    setHeld(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (superlike) y.set(withTiming(-height, { duration: 300 })); else x.set(withTiming((yes ? 1 : -1) * width * 1.3, { duration: 260 }));
    // not saved: the card comes back, so nobody thinks they answered
    try { if (!(await answer(yes, superlike))) back(); } finally { setHeld(false); }
  };
  const pan = Gesture.Pan().enabled(!held).activeOffsetX([-12, 12]).activeOffsetY(-14).failOffsetY(14).onUpdate((e) => { const up = e.translationY < 0 && -e.translationY > Math.abs(e.translationX); x.set(up ? 0 : e.translationX); y.set(up ? e.translationY : 0); })
    .onEnd((e) => {
      const flick = Math.abs(e.velocityX) > 900 && Math.abs(e.translationX) > 40 && e.velocityX * e.translationX > 0;
      if (-e.translationY > FAR && -e.translationY > Math.abs(e.translationX)) scheduleOnRN(say, true, true);
      else if (Math.abs(e.translationX) > FAR || flick) scheduleOnRN(say, e.translationX > 0); else scheduleOnRN(back);
    });
  const top = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${x.value / 24}deg` }] }));
  const under = useAnimatedStyle(() => { const k = Math.min(1, Math.max(Math.abs(x.value), -y.value) / FAR); return { opacity: 0.5 + k * 0.5, transform: [{ scale: 0.94 + k * 0.06 }] }; });
  const yes = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, x.value / FAR)) })), no = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, -x.value / FAR)) })), sup = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, -y.value / FAR)) }));
  const open = () => box.current?.measureInWindow((left, y, w, h) => go({ pathname: '/match/[id]', params: { id: m.id } }, 'card', { x: left, y, w, h }, c.card));
  return (
    <Page scroll={false} foot={<><Err>{err}</Err><View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ flex: 1 }}><Button kind="plain" label="Pass" disabled={held} onPress={() => say(false)} /></View>
      <Super left={supers?.remaining} name={m.name} disabled={held || !can} onPress={() => say(true, true)} />
      <View style={{ flex: 1.6 }}><Button label="Yes, let’s talk" disabled={held} onPress={() => say(true)} /></View>
    </View><P dim small center>{supers && supers.likes <= 5 ? (supers.likes ? `${supers.likes} ${supers.likes === 1 ? 'yes' : 'yeses'} left today. ` : 'No yeses left today. New ones at midnight. ') : ''}{can || !supers ? `Swipe up to superlike. ${m.name} will know.` : `No superlikes left${supers.next_at ? ` until ${weekday(new Date(supers.next_at))}` : ''}.`}</P></>}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><P bold>{people.length === 1 ? 'Last one' : `${people.length >= 50 ? '50+' : people.length} to answer`}</P>{bell}</View>
      <View ref={box} collapsable={false} style={{ flex: 1 }}>
        {next && <Animated.View key={next.id} style={[fill, under]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none"><Card m={next} /></Animated.View>}
        <GestureDetector gesture={pan}>
          <Animated.View key={m.id} style={[fill, top]}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Read about ${m.name}`} onPress={open} style={{ flex: 1 }}><Card m={m} /></Pressable>
            <Stamp text="Yes" style={yes} right={false} /><Stamp text="Pass" style={no} right /><Stamp text="Superlike" style={sup} right={false} />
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
    <View style={{ flex: 1, borderRadius: 34, overflow: 'hidden', backgroundColor: '#4a2a10', borderWidth: m.superliked ? 5 : 0, borderColor: '#ffc233' }}>
      <PrivatePhoto bucket="blurs" path={p?.photos[0]?.blur_path} label={`${m.name}, blurry`} blur={8} style={{ width: '100%', height: '100%' }} />
      {p && !p.photos[0] && <NoPhoto name={m.name} />}
      <Shade />
      <View style={{ position: 'absolute', left: 20, right: 20, bottom: 20, gap: 4 }}>
        {m.superliked && <Superliked />}
        <Title size={56} color={c.onDark}>{m.name}</Title>
        <Text style={{ fontFamily: font.semi, fontSize: 16, color: c.onDark }}>{m.faculty}, {m.year} year</Text>
        {m.reasons[0] && <Text numberOfLines={2} style={{ fontFamily: font.bold, fontSize: 16, lineHeight: 22, color: '#ffc233' }}>{m.reasons[0]}</Text>}
        <Text style={{ fontFamily: font.body, fontSize: 15, color: c.onDark }}>Tap to read their prompts and clear the photo</Text>
      </View>
    </View>
  );
}
/** Their photo is still waiting for a person to check it */
export const NoPhoto = ({ name, half }: { name: string; half?: boolean }) => <View pointerEvents="none" style={[fill, { alignItems: 'center', paddingTop: half ? 24 : 70, gap: 6 }]}><Text accessibilityElementsHidden style={{ fontFamily: font.title, fontSize: half ? 84 : 140, lineHeight: half ? 108 : 180, textTransform: 'uppercase', color: '#8a5a24' }}>{name[0]}</Text><Text style={{ fontFamily: font.semi, fontSize: 15, color: c.onDark }}>Photo on its way</Text></View>;
export const Superliked = () => <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: '#ffc233' }}><Icon name="star" size={16} color={c.onGold} on /><Text style={{ fontFamily: font.heavy, fontSize: 14, color: c.onGold }}>Superliked you</Text></View>;
/** The star, with how many are left this week */
export function Super({ left, name, disabled, onPress }: { left?: number; name: string; disabled: boolean; onPress: () => unknown }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Superlike ${name}. ${left ?? 0} left this week`} accessibilityState={{ disabled }} disabled={disabled} onPress={() => void onPress()} style={{ width: 62, minHeight: 58, borderRadius: 18, borderWidth: 2, borderColor: c.gold, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.45 : 1 }}>
      <Icon name="star" size={22} color={c.hot} on /><Text style={{ fontFamily: font.bold, fontSize: 13, color: c.cream }}>{left ?? ' '}</Text>
    </Pressable>
  );
}
function Stamp({ text, style, right }: { text: string; style: object; right: boolean }) {
  return <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ position: 'absolute', top: 24, [right ? 'right' : 'left']: 22, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 6, backgroundColor: right ? '#14110a' : '#ffc233' }, style]}><Text style={{ fontFamily: font.title, fontSize: 34, lineHeight: 44, textTransform: 'uppercase', color: right ? c.onDark : c.onGold }}>{text}</Text></Animated.View>;
}
