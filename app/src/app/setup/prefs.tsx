import { useState } from 'react';
import { View } from 'react-native';
import { useMe } from '@/lib/me';
import { GENDERS, HOPES, WANTS } from '@/lib/quiz';
import { useStep } from '@/lib/step';
import { supabase } from '@/lib/supabase';
import { Button, Chips, Err, Field, Option, P, Page, Title } from '@/lib/ui';

export default function Prefs() {
  const { me } = useMe();
  const { save, err, setErr, onboarded } = useStep('/setup/photos');
  const [gender, setGender] = useState(me?.gender ?? ''), [wants, setWants] = useState<string[]>(me?.wants ?? []), [hope, setHope] = useState(me?.hoping_for ?? ''), [contact, setContact] = useState(me?.contact ?? '');
  const next = () => {
    if (!gender || !wants.length || !hope) return setErr('Pick one in each group.');
    return save(async () => supabase.from('private_details').update({ gender, wants, hoping_for: hope, contact: contact.trim() || null }).eq('user_id', me!.uid));
  };
  return (
    <Page back bar="About you" step={2} foot={<><Err>{err}</Err><P dim small>Your picks are only used for matching. Never shown.</P><Button label={onboarded ? 'Save' : 'Next: your photos'} onPress={next} /></>}>
      <Title size={50}>Who and what?</Title>
      <View style={{ gap: 8 }}><P bold dim>I’m a</P><Chips>{GENDERS.map((t) => <Option key={t} label={t} on={gender === t} onPress={() => setGender(t)} />)}</Chips></View>
      <View style={{ gap: 8 }}><P bold dim>I’d like to meet</P><Chips>{WANTS.map((t) => <Option key={t} role="checkbox" label={t} on={wants.includes(t)} onPress={() => setWants(wants.includes(t) ? wants.filter((w) => w !== t) : [...wants, t])} />)}</Chips></View>
      <View style={{ gap: 8 }}><P bold dim>I’m looking for</P><Chips>{HOPES.map((t) => <Option key={t} label={t} on={hope === t} onPress={() => setHope(t)} />)}</Chips></View>
      <Field label="Instagram or number, if you want" value={contact} onChangeText={setContact} maxLength={80} autoCapitalize="none" />
      <P dim small>A match sees it only after you both say yes.</P>
    </Page>
  );
}
