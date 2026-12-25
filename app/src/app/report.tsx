import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { cache } from '@/lib/cache';
import { supabase } from '@/lib/supabase';
import { useMe } from '@/lib/me';
import { Button, Err, Field, Option, P, Page, Tile, Title } from '@/lib/ui';

const REASONS = ['Made me uncomfortable', 'Rude or threatening messages', 'Not who they said they were', 'Under 18', 'Something happened in person', 'Something else'];

export default function Report() {
  const router = useRouter(), uid = useMe().uid!;
  const { who, name, id } = useLocalSearchParams<{ who: string; name: string; id: string }>();
  const [reason, setReason] = useState(REASONS[0]!), [details, setDetails] = useState(''), [err, setErr] = useState(''), [gone, setGone] = useState<'' | 'reported' | 'blocked'>('');
  const block = async (how: 'reported' | 'blocked') => {
    const { error } = await supabase.rpc('block_user', { who });
    if (error) return setErr('That didn’t go through. Try again.');
    // nothing of theirs stays in memory
    for (const k of [['chat', id], ['person', who], ['turn', id]]) cache.removeQueries({ queryKey: k });
    setGone(how);
  };
  const send = async () => {
    // their last messages go with the report, read before the block closes the chat
    const theirs = await supabase.from('messages').select('id').eq('match_id', id).eq('sender', who).order('created_at', { ascending: false }).limit(50);
    const { error } = await supabase.from('reports').insert({ reporter: uid, about: who, reason, details: details.trim() || null, message_ids: (theirs.data ?? []).map((x) => x.id) });
    if (error) return setErr('The report didn’t send. Try again.');
    await block('reported');
  };
  const leave = (to: '/home' | '/help') => { for (const k of ['matches', 'chats', 'alerts', 'plans']) void cache.invalidateQueries({ queryKey: [k] }); router.dismissTo('/home'); if (to !== '/home') router.push(to); };
  if (gone) return (
    <Page foot={<><Button label="Back to home" onPress={() => leave('/home')} /><Button kind="danger" label="I need help now" onPress={() => leave('/help')} /></>}>
      <View style={{ height: 160 }} /><Tile icon="shield" size={92} /><View style={{ height: 6 }} /><Title size={62}>{name} is gone.</Title>
      <P>They’re blocked and can’t see you or message you.{gone === 'reported' ? ' A real person will read your report.' : ''}</P>
    </Page>
  );
  return (
    <Page back bar={`Report ${name}`} foot={<><Err>{err}</Err><Button label="Send report and block" onPress={send} /><Button kind="plain" label="Just block" onPress={() => block('blocked')} /></>}>
      <Title size={44}>What happened?</Title><P dim>They won’t be told it was you.</P>
      <View style={{ gap: 7 }}>{REASONS.map((t) => <Option key={t} label={t} on={reason === t} onPress={() => setReason(t)} />)}</View>
      <Field label="Tell us more, if you want" value={details} onChangeText={setDetails} multiline maxLength={2000} />
      <P dim small>Their recent messages to you are attached. In danger? Call 911 first.</P>
    </Page>
  );
}
