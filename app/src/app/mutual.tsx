import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useMatch, usePerson } from '@/lib/data';
import { small } from '@/lib/files';
import { useMe } from '@/lib/me';
import { PrivatePhoto } from '@/lib/Private';
import { Button, c, font, Icon, Page } from '@/lib/ui';

const RINGS = ['#e39a12', '#b87809', '#8a5a08', '#5e3f0a', '#3d2b0c'];
const pop = Easing.bezier(0.3, 1.6, 0.5, 1);

// two badges crash together, the heart lands, then the title stamps
export default function Mutual() {
  const router = useRouter(), { me, uid } = useMe(), { width: W } = useWindowDimensions(), { id, name } = useLocalSearchParams<{ id: string; name: string }>();
  const other = useMatch(id).match?.other, mine = usePerson(uid!).data?.photos[0], them = usePerson(other).data, theirs = them?.photos[0], seen = !!them && them.read >= them.prompts.length;
  const crash = useSharedValue(0), heart = useSharedValue(0), stamp = useSharedValue(0), pulse = useSharedValue(0);
  useEffect(() => {
    pulse.value = withDelay(500, withTiming(1, { duration: 700, easing: Easing.bezier(0.2, 0.8, 0.3, 1) }));
    crash.value = withTiming(1, { duration: 500, easing: pop }); heart.value = withDelay(420, withTiming(1, { duration: 350, easing: pop })); stamp.value = withDelay(750, withTiming(1, { duration: 400, easing: pop }));
  }, [crash, heart, stamp, pulse]);
  const left = useAnimatedStyle(() => ({ transform: [{ translateX: (crash.value - 1) * 260 }, { rotate: '-6deg' }] })), right = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - crash.value) * 260 }, { rotate: '6deg' }] }));
  const land = useAnimatedStyle(() => ({ transform: [{ scale: heart.value }] })), title = useAnimatedStyle(() => ({ opacity: Math.min(1, stamp.value), transform: [{ scale: 1.5 - 0.5 * stamp.value }] }));
  const rings = useAnimatedStyle(() => ({ opacity: 0.38 * pulse.value, transform: [{ scale: 0.3 + 0.7 * pulse.value }] }));
  const face = { width: 130, height: 160, borderRadius: 36, borderWidth: 4, borderColor: c.gold, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' } as const, fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const, letter = { fontFamily: font.title, fontSize: 64, lineHeight: 84, textTransform: 'uppercase' } as const;
  return (
    <Page scroll={false} bg="#17493d">
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, rings]}><Svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">{RINGS.map((r, i) => <Circle key={r} cx={195} cy={250} r={60 + i * 78} fill="none" stroke={r} strokeWidth={30} />)}</Svg></Animated.View>
      <View style={{ flex: 1, justifyContent: 'center', gap: 14 }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 12 }}>
        <Animated.View style={[face, { backgroundColor: c.gold }, left]}><Text style={[letter, { color: c.onGold }]}>{me?.first_name[0]}</Text>{mine && <PrivatePhoto bucket="photos" path={small(mine.path)} label="" style={fill} />}</Animated.View>
        <Animated.View style={[face, { backgroundColor: c.pine }, right]}><Text style={[letter, { color: c.onDark }]}>{name[0]}</Text>{theirs && <PrivatePhoto bucket={seen ? 'photos' : 'blurs'} path={seen ? small(theirs.path) : theirs.blur_path} label="" style={fill} />}</Animated.View>
        <Animated.View style={[{ position: 'absolute', top: 52, width: 56, height: 56, borderRadius: 28, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }, land]}><Icon name="heart" size={30} color={c.onGold} /></Animated.View>
      </View>
      <Animated.View style={title}><Text accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit style={{ fontFamily: font.title, fontSize: Math.min(100, W * 0.255), lineHeight: Math.min(112, W * 0.286), textAlign: 'center', textTransform: 'uppercase', color: c.onDark }}>It’s{'\n'}mutual.</Text></Animated.View>
      <Text style={{ fontFamily: font.body, fontSize: 17, lineHeight: 25, textAlign: 'center', color: c.onDark }}>You both said yes. Say something before you overthink it.</Text>
      </View>
      <Button icon="chat" label="Say hello" onPress={() => router.replace({ pathname: '/chat/[id]', params: { id } })} />
      <Button kind="onPine" icon="game" label="Break the ice with a game" onPress={() => router.replace({ pathname: '/games/[id]', params: { id, name } })} />
    </Page>
  );
}
