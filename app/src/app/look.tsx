import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { setLook } from '@/lib/theme';
import { Button, c, Err, font, look, Page, Title } from '@/lib/ui';

const LOOKS = [['night', 'Midnight gold', 'Dark', '#1f190f', '#fff3d6', '#ffc233'], ['butter', 'Butter', 'Light', '#fff6dd', '#241a05', '#f2a007']] as const;
export default function Look() {
  const [pick, setPick] = useState<'night' | 'butter'>(look), [err, setErr] = useState('');
  return (
    <Page back bar="Look" foot={<><Err>{err}</Err><Button label="Save" disabled={pick === look} onPress={() => setLook(pick).catch(() => setErr('That didn’t save. Try again.'))} /></>}>
      <Title size={48}>Day tiger or night tiger?</Title><View style={{ height: 4 }} />
      {LOOKS.map(([k, name, kind, bg, ink, dot]) => { const on = k === pick; return (
        <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setPick(k)} style={{ height: 190, borderRadius: 36, borderWidth: 4, borderColor: on ? c.gold : c.line, backgroundColor: bg, padding: 22, justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontFamily: font.bold, fontSize: 15, color: ink }}>{kind}</Text><Text style={{ fontFamily: font.bold, fontSize: 15, color: ink }}>{on ? 'On' : ''}</Text></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}><View style={{ flex: 1, maxWidth: 210 }}><Title size={44} color={ink}>{name}</Title></View><View style={{ width: 58, height: 62, borderRadius: 20, backgroundColor: dot }} /></View>
        </Pressable>); })}
    </Page>
  );
}
