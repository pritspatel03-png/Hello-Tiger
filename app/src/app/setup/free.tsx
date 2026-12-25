import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useMe } from '@/lib/me';
import { DAYS, TIMES } from '@/lib/quiz';
import { useStep } from '@/lib/step';
import { supabase } from '@/lib/supabase';
import { Button, c, Err, Icon, P, Page, Title } from '@/lib/ui';

export default function Free() {
  const { me } = useMe();
  const { save, err, setErr, onboarded } = useStep('/done');
  const [slots, setSlots] = useState<number[]>(me?.free_slots ?? []);
  return (
    <Page back bar="When are you free?" step={6} foot={<><Err>{err}</Err><Button label={onboarded ? 'Save' : 'Finish'} onPress={() => (slots.length ? save(async () => supabase.from('private_details').update({ free_slots: slots }).eq('user_id', me!.uid)) : setErr('Tap at least one time.'))} /></>}>
      <Title size={46}>Tap your{'\n'}free time.</Title>
      <P dim>Matches only see when you’re both free. Nobody sees your classes.</P>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}><View style={{ width: 54 }} />{TIMES.map((t) => <View key={t} style={{ flex: 1 }}><P dim small bold center>{t[0]!.toUpperCase() + t.slice(1)}</P></View>)}</View>
        {DAYS.map((day, d) => (
          <View key={day} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 54 }}><P bold>{day}</P></View>
            {TIMES.map((t, n) => {
              const slot = d * 3 + n, on = slots.includes(slot);
              return <Pressable key={t} accessibilityRole="checkbox" accessibilityLabel={`${day} ${t}`} accessibilityState={{ checked: on }} onPress={() => { Haptics.selectionAsync().catch(() => {}); setSlots(on ? slots.filter((x) => x !== slot) : [...slots, slot]); }}
                style={{ flex: 1, height: 48, borderRadius: 16, borderWidth: 2, borderColor: on ? c.gold : c.line, backgroundColor: on ? c.gold : c.card, alignItems: 'center', justifyContent: 'center' }}>{on && <Icon name="check" size={20} color={c.onGold} line={2.6} />}</Pressable>;
            })}
          </View>
        ))}
      </View>
    </Page>
  );
}
