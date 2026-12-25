import { useRouter } from 'expo-router';
import { useState } from 'react';
import { EmptyState } from '@/empty/EmptyState';
import { useShow } from '@/lib/data';
import { useMyWeek, weekChanged } from '@/lib/share';
import { supabase } from '@/lib/supabase';
import { Button, c, Err, Field, P, Page, Skeleton, Title } from '@/lib/ui';
import { Week, type Slot } from '@/lib/week';

export default function MyWeek() {
  const router = useRouter(), q = useMyWeek(), show = useShow(q, 'noCalendar', false), [what, setWhat] = useState(''), [err, setErr] = useState('');
  const tap = async (s: Slot) => {
    const { error } = await supabase.rpc('set_busy', { d: s.day, p: s.part, busy: s.free, what: what.trim() || null });
    setErr(error ? 'That didn’t save. Try again.' : ''); await weekChanged();
  };
  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => void q.refetch() }} />;
  return (
    <Page back bar="My week" foot={<><Err>{err}</Err><Button kind="plain" icon="cal" label="Connect a calendar" onPress={() => router.push('/connect-calendar')} /><Button kind="plain" label="Change my usual free times" onPress={() => router.push('/setup/free')} /></>}>
      <Title size={48}>Your next seven days.</Title>
      <P dim>Tap a free time to mark it busy. Tap again to free it. Nobody sees this unless you share it with one match.</P>
      {q.data ? <Week slots={q.data} onPress={(s) => void tap(s)} look={(s) => {
        const marked = !s.free && s.marked;
        return { text: s.free ? 'Free' : s.label ?? 'Busy', bg: s.free ? c.gold : c.raised, ink: s.free ? c.onGold : marked ? c.cream : c.sand, tap: s.free || marked };
      }} /> : <Skeleton rows={5} height={46} />}
      <Field label="What’s it for? Only shown if you share everything" value={what} onChangeText={setWhat} maxLength={60} placeholder="Lab, work, gym" />
      <P dim small>Grey times come from your usual free times.</P>
    </Page>
  );
}
