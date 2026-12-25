import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { turnOnAlerts } from '@/lib/push';
import { Button, c, Icon, P, Page, Rings, Title } from '@/lib/ui';

export default function Done() {
  const router = useRouter(), [note, setNote] = useState('');
  return (
    <Page behind={<Rings y={276} strong={[0.95, 0.75, 0.55, 0.4]} />} foot={<>{note ? <P dim center>{note}</P> : null}<Button icon="bell" label="Turn on alerts" onPress={async () => setNote(await turnOnAlerts())} /><Button kind="plain" label="Go to my countdown" onPress={() => router.replace('/home')} /></>}>
      <View style={{ height: 158 }} />
      <Animated.View entering={ZoomIn.duration(450).reduceMotion(ReduceMotion.System)} style={{ alignSelf: 'center', width: 128, height: 128, borderRadius: 44, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={76} color={c.onGold} line={2.4} /></Animated.View>
      <View style={{ height: 14 }} /><Title size={76} center>You’re in.</Title>
      <P center>Now go to class. We’ll message you when matches drop.</P>
    </Page>
  );
}
