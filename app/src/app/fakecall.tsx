import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Vibration, View } from 'react-native';
import { Button, c, Option, P, Page, Title } from '@/lib/ui';

// Vibrates like a call on silent. Nothing on this screen says it's pretend once it starts.
export default function FakeCall() {
  const router = useRouter(), [wait, setWait] = useState(10), [state, setState] = useState<'set' | 'wait' | 'ring' | 'talk'>('set'), [secs, setSecs] = useState(0);
  useEffect(() => {
    if (state === 'wait') { const t = setTimeout(() => setState('ring'), wait * 1000); return () => clearTimeout(t); }
    if (state === 'ring') { Vibration.vibrate([0, 1000, 1200], true); return () => Vibration.cancel(); }
    if (state === 'talk') { const t = setInterval(() => setSecs((x) => x + 1), 1000); return () => clearInterval(t); }
  }, [state, wait]);
  if (state === 'set') return (
    <Page back bar="Fake call" title="Need a way out?">
      <P dim>Your phone vibrates like a real call. Keep this screen open.</P>
      {[5, 10, 30, 60].map((n) => <Option key={n} label={`In ${n} seconds`} on={wait === n} onPress={() => setWait(n)} />)}
      <Button label="Start" onPress={() => setState('wait')} />
    </Page>
  );
  if (state === 'wait') return <View accessibilityLabel="Waiting for the call" style={{ flex: 1, backgroundColor: '#000' }} />;
  return (
    <Page scroll={false} bg="#0b0a08">
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <P dim center>{state === 'ring' ? 'Incoming call' : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`}</P><Title size={76} center color={c.onDark}>Roommate</Title>
        {state === 'talk' && <P center color={c.onDark}>“Hey, I locked myself out again. Can you come home?”</P>}
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><Button kind="onPine" tall={70} label="Hang up" onPress={() => router.back()} /></View>
        {state === 'ring' && <View style={{ flex: 1 }}><Button kind="pine" tall={70} icon="phone" label="Answer" onPress={() => setState('talk')} /></View>}
      </View>
    </Page>
  );
}
