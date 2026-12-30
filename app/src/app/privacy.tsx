import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Share, Text } from 'react-native';
import { cache } from '@/lib/cache';
import { useMe } from '@/lib/me';
import { supabase } from '@/lib/supabase';
import { Button, c, Card, Err, Field, font, Gold, Line, Lines, P, Page, Tap, Title } from '@/lib/ui';

export default function Privacy() {
  const router = useRouter(), { me, refresh } = useMe(), [note, setNote] = useState(''), [fix, setFix] = useState('');
  const ask = async (what: 'fix' | 'copy') => { const { error } = await supabase.rpc('ask_data', { what, ...(what === 'fix' && { about: fix.trim() }) }); if (!error && what === 'fix') setFix(''); setNote(error ? 'That didn’t send. Try again.' : 'Sent. We’ll answer in your Dal email.'); };
  const download = async () => {
    const { data, error } = await supabase.rpc('my_data');
    if (error) return setNote('Couldn’t get your data. Try again.');
    await Share.share({ message: JSON.stringify(data, null, 2) })
      .catch(() => setNote('Sharing isn’t available here. Use the phone app.'));
  };
  const pause = async () => {
    const { error } = await supabase.rpc('pause_me', { paused: me!.status === 'active' });
    if (error) setNote('That didn’t save.'); else { await refresh(); void cache.invalidateQueries({ queryKey: ['matches'] }); }
  };
  return (
    <Page back bar="Your data">
      <Title size={46}>It’s yours. <Gold>Take it back</Gold> any time.</Title>
      <Lines>
        <Line icon="eye" title="Your match sees" note="First name, faculty, year, prompts, photos, songs" />
        <Line icon="lock" title="Nobody sees" note="Quiz answers, email, crushes" />
        <Line icon="cal" title="Only if you share it" note="Your week, with people you pick, until Sunday" />
        <Line icon="clock" title="Deleted for everyone" note="Answers and matches, by April 12, 2027" />
      </Lines>
      <Button kind="plain" icon="down" label="Download my data" onPress={download} />
      <Button kind="plain" label={me!.status === 'paused' ? 'Unpause my profile' : 'Pause my profile'} onPress={pause} />
      {me!.status === 'paused' && <P>You’re paused. You won’t be matched or shown.</P>}
      <Err>{note}</Err>
      <Card style={{ gap: 10 }}><Text style={{ fontFamily: font.heavy, fontSize: 18, color: c.cream }}>Something wrong in your data?</Text><P dim>Tell us what to fix, like your birth date. A person reads it.</P><Field label="What should we fix?" value={fix} onChangeText={setFix} maxLength={500} multiline /><Button kind="plain" label="Send" disabled={!fix.trim()} onPress={() => ask('fix')} /><Tap label="Or ask a person for a full copy" onPress={() => ask('copy')} /></Card>
      <Card style={{ borderWidth: 2, borderColor: '#7a3b26', gap: 10 }}><Text style={{ fontFamily: font.heavy, fontSize: 18, color: c.cream }}>Delete my account</Text><P dim>Photos, answers, chats and matches. This can’t be undone.</P><Button kind="danger" icon="trash" label="Delete everything" onPress={() => router.push('/delete')} /></Card>
    </Page>
  );
}
