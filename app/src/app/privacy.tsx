import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Share, Text } from 'react-native';
import { useMe } from '@/lib/me';
import { supabase } from '@/lib/supabase';
import { Button, c, Card, Err, font, Gold, Line, Lines, P, Page, Title } from '@/lib/ui';

export default function Privacy() {
  const router = useRouter(), { me, refresh } = useMe(), uid = me!.uid, [note, setNote] = useState('');
  const download = async () => {
    const parts = await Promise.all([
      supabase.from('profiles').select('first_name, faculty, year, verified, created_at').eq('id', uid),
      supabase.from('private_details').select('gender, wants, hoping_for, birth_date, contact, free_slots').eq('user_id', uid),
      supabase.from('prompts').select('question, answer').eq('user_id', uid),
      supabase.from('answers').select('question_id, value').eq('user_id', uid),
      supabase.from('messages').select('kind, body, created_at').eq('sender', uid),
      supabase.from('game_answers').select('game, round, answer').eq('user_id', uid),
      supabase.from('busy_times').select('starts_at, ends_at, label').eq('user_id', uid),
      supabase.from('profile_songs').select('song').eq('user_id', uid),
      supabase.from('saved_events').select('event_id').eq('user_id', uid),
      supabase.from('date_feedback').select('outcome, note, created_at').eq('user_id', uid),
    ]);
    if (parts.some((r) => r.error)) return setNote('Couldn’t get your data. Try again.');
    const names = ['profile', 'details', 'prompts', 'answers', 'messages', 'games', 'busy', 'songs', 'saved events', 'feedback'];
    await Share.share({ message: JSON.stringify(Object.fromEntries(parts.map((r, i) => [names[i], r.data])), null, 2) })
      .catch(() => setNote('Sharing isn’t available here. Use the phone app.'));
  };
  const pause = async () => {
    const { error } = await supabase.rpc('pause_me', { paused: me!.status === 'active' });
    if (error) setNote('That didn’t save.'); else await refresh();
  };
  return (
    <Page back bar="Your data">
      <Title size={46}>It’s yours. <Gold>Take it back</Gold> any time.</Title>
      <Lines>
        <Line icon="eye" title="Your match sees" note="First name, faculty, year, prompts, photos, songs" />
        <Line icon="lock" title="Nobody sees" note="Quiz answers, email, crushes" />
        <Line icon="cal" title="Only if you share it" note="Your week, with one match, until Sunday" />
        <Line icon="clock" title="Deleted for everyone" note="Answers and matches, by April 12, 2027" />
      </Lines>
      <Button kind="plain" icon="down" label="Download my data" onPress={download} />
      <Button kind="plain" label={me!.status === 'paused' ? 'Unpause my profile' : 'Pause my profile'} onPress={pause} />
      {me!.status === 'paused' && <P>You’re paused. You won’t be matched or shown.</P>}
      <Err>{note}</Err>
      <Card style={{ borderWidth: 2, borderColor: '#7a3b26', gap: 10 }}><Text style={{ fontFamily: font.heavy, fontSize: 18, color: c.cream }}>Delete my account</Text><P dim>Photos, answers, chats and matches. This can’t be undone.</P><Button kind="danger" icon="trash" label="Delete everything" onPress={() => router.push('/delete')} /></Card>
    </Page>
  );
}
