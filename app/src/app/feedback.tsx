import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useMatch } from '@/lib/data';
import { useMe } from '@/lib/me';
import { supabase } from '@/lib/supabase';
import { Button, c, Err, Field, Option, P, Page, Tap, Title } from '@/lib/ui';

const OUT = [['again', 'We’re seeing each other again'], ['friends', 'Fun, but just friends'], ['no fit', 'Not a fit'], ['never met', 'We never met up']];

export default function Feedback() {
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>(), router = useRouter(), uid = useMe().uid!;
  const other = useMatch(id).match?.other;
  const [out, setOut] = useState(OUT[0]![0]!), [note, setNote] = useState(''), [err, setErr] = useState(''), [sent, setSent] = useState(false);
  const send = async () => {
    const { error } = await supabase.from('date_feedback').insert({ match_id: id, user_id: uid, outcome: out, note: note.trim() || null });
    if (error) setErr(error.code === '23505' ? 'You already told us about this one. Thank you.' : 'That didn’t send. Try again.'); else setSent(true);
  };
  if (sent) return <Page back title="Thank you."><P>{name} never sees this.</P><Button label="Done" onPress={() => router.dismissTo('/dates')} /></Page>;
  return (
    <Page back bar={`You and ${name}`} foot={<><P dim small center>{name} never sees this. Our team can.</P><Err>{err}</Err><Button label="Send" onPress={send} />{other && <Tap center icon="flag" color={c.soft} label="I didn’t feel safe" onPress={() => router.push({ pathname: '/report', params: { who: other, name, id } })} />}</>}>
      <Title size={60}>So? How’d it go?</Title>
      {OUT.map(([k, t]) => <Option key={k} big={66} label={t!} on={out === k} onPress={() => setOut(k!)} />)}
      <Field label="Anything we should know?" value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="Optional" />
    </Page>
  );
}
