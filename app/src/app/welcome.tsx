import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import { MARK } from '@/lib/mark';
import { Button, c, P, Page, Rings, Title } from '@/lib/ui';

export default function Welcome() {
  const router = useRouter(), calm = useReducedMotion(), v = useSharedValue(calm ? 1 : 0);
  useEffect(() => { v.set(withTiming(1, { duration: 800, easing: Easing.bezier(0.3, 1.6, 0.5, 1) })); }, [v]);
  const hey = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value * 2), transform: [{ translateY: (1 - v.value) * 60 }, { scale: 0.4 + v.value * 0.6 }, { rotate: `${(1 - v.value) * -16}deg` }] }));
  return (
    <Page behind={<Rings y={184} strong={[0.95, 0.95, 0.7, 0.5]} />}
      foot={<><Button label="Start with your Dal email" onPress={() => router.push('/signup')} /><Button kind="plain" label="I already have an account" onPress={() => router.push('/login')} /><View style={{ marginTop: 8 }}><P dim small>18+ only. Independent student project. Not affiliated with, endorsed by, or operated by Dalhousie University.</P></View></>}>
      <Animated.View accessible accessibilityLabel="Hello Tiger" style={[{ position: 'absolute', top: 66, alignSelf: 'center' }, hey]}><SvgXml xml={MARK} width={236} height={236} /></Animated.View>
      <View style={{ height: 284 }} />
      <View><Title size={84}>Hello</Title><Title size={84} color={c.hot}>Tiger.</Title></View>
      <P>You came here to study. You can have fun, too.</P>
    </Page>
  );
}
