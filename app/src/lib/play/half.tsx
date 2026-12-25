import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import type { Play } from '@/app/play/[game]';
import { HALF } from '../art';
import { usePoll } from '../games';
import { useMatches } from '../data';
import { useMe } from '../me';
import { supabase } from '../supabase';
import { Button, c, Err, Field, font, Icon, P, Page, Title } from '../ui';

const W = 320, H = 344;
export function HalfPhoto({ id, name }: Play) {
  const [code, setCode] = useState(''), [theirs, setTheirs] = useState(''), [done, setDone] = useState<string | null>(null), [err, setErr] = useState('');
  const apart = useSharedValue(1), uid = useMe().uid!;
  // each phone holds a different half
  const mineLeft = uid < (useMatches().matches?.find((m) => m.id === id)?.other ?? ''), near = mineLeft ? 0 : W / 2, far = mineLeft ? W / 2 : 0, side = mineLeft ? 1 : -1;
  usePoll(useCallback(async () => { const { data } = await supabase.rpc('half_done', { mid: id }); if (data) setDone(data); }, [id]));
  useEffect(() => {
    if (!done) return;
    apart.value = withTiming(0, { duration: 700, easing: Easing.bezier(0.3, 1.6, 0.5, 1) });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }, [done, apart]);
  const right = useAnimatedStyle(() => ({ opacity: 1 - apart.value * 0.85, transform: [{ translateX: apart.value * 24 * side }, { rotate: `${apart.value * 6 * side}deg` }] }));
  const start = async () => { const { data, error } = await supabase.rpc('start_half', { mid: id }); if (error) setErr('That didn’t work. Try again.'); else { setErr(''); setCode(data); } };
  const join = async () => {
    const { data, error } = await supabase.rpc('join_half', { mid: id, their_code: theirs });
    if (error) return setErr('Check your internet.');
    if (!data) return setErr(`Not it. Ask ${name} to read it again. Five tries, and codes last 10 minutes.`);
    setErr(''); setDone(new Date().toISOString());
  };
  return (
    <Page back bar="Half a photo" foot={<><Err>{err}</Err>{!done && !code && <><P dim small center>Meet {name} somewhere public to put it back together.</P><Button label="We’re together right now" onPress={start} /></>}</>}>
      <Title>{done ? 'Whole.' : code ? 'Phones out, you two.' : 'You only have half of this.'}</Title>
      <View accessible accessibilityLabel={done ? 'A drawing of two tigers at the harbour' : 'Half of a drawing'} style={{ width: W, height: H, alignSelf: 'center', borderRadius: 26, borderWidth: done ? 0 : 2, borderStyle: 'dashed', borderColor: c.line, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: near, width: W / 2, height: H, overflow: 'hidden' }}><View style={{ marginLeft: -near }}><SvgXml xml={HALF} width={W} height={H} /></View></View>
        {done && <Animated.View style={[{ position: 'absolute', left: far, width: W / 2, height: H, overflow: 'hidden' }, right]}><View style={{ marginLeft: -far }}><SvgXml xml={HALF} width={W} height={H} /></View></Animated.View>}
        {!done && <View style={{ position: 'absolute', left: far, width: W / 2, height: H, alignItems: 'center', justifyContent: 'center' }}><Icon name="lock" size={26} color={c.sand} /><P dim>{name} has</P><P dim>this half</P></View>}
      </View>
      {done ? <><Title size={24} color={c.hot}>{new Date(done).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' })}</Title><P dim>Proof you left the house.</P></> : code ? (
        <>
          <P dim>Show {name}</P><Text accessibilityLabel={code.split('').join(' ')} style={{ fontFamily: font.title, fontSize: 56, lineHeight: 72, letterSpacing: 10, color: c.hot }}>{code}</Text>
          <Field label={`Type ${name}’s`} value={theirs} onChangeText={(t) => setTheirs(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} />
          <Button label="Put it together" disabled={theirs.length !== 4} onPress={join} />
        </>
      ) : null}
    </Page>
  );
}
