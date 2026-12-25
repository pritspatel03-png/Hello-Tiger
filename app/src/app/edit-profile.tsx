import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { LinearTransition, ReduceMotion } from 'react-native-reanimated';
import { EmptyState } from '@/empty/EmptyState';
import { cache } from '@/lib/cache';
import { useShow, type Prompt } from '@/lib/data';
import { useMe } from '@/lib/me';
import { FACULTIES, YEARS } from '@/lib/quiz';
import { supabase } from '@/lib/supabase';
import { Button, c, Err, Field, font, Page, Pick, Skeleton, Square, Tap } from '@/lib/ui';
import { PhotoSpot, useMyPhotos } from './setup/photos';

export default function EditProfile() {
  const router = useRouter(), { me, uid, refresh } = useMe(), [err, setErr] = useState(''), my = useMyPhotos(uid!, setErr), show = useShow(my.q, 'error', false);
  const [name, setName] = useState(me?.first_name ?? ''), [faculty, setFaculty] = useState(me?.faculty ?? ''), [year, setYear] = useState(me?.year ?? ''), [order, setOrder] = useState<Prompt[] | null>(null), prompts = order ?? my.q.data?.prompts ?? [];
  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => void my.q.refetch() }} />;
  const up = (i: number) => { const x = [...prompts]; [x[i - 1], x[i]] = [x[i]!, x[i - 1]!]; setOrder(x); };
  const save = async () => {
    if (!name.trim()) return setErr('Add your name.');
    setErr('');
    const a = await supabase.from('profiles').update({ first_name: name.trim(), faculty, year }).eq('id', uid!);
    const b = order ? await supabase.from('prompts').upsert(order.map((x, i) => ({ user_id: uid!, slot: i + 1, question: x.question, answer: x.answer, voice_path: x.voice_path }))) : { error: null };
    if (a.error || b.error) return setErr('That didn’t save. Try again.');
    await Promise.all([refresh(), cache.invalidateQueries({ queryKey: ['person', uid] })]);
    router.back();
  };
  return (
    <Page back bar="Edit profile" right={<Tap label="Preview" onPress={() => router.push('/profile')} />} foot={<><Err>{err}</Err><Button label="Save" disabled={!!my.busy} onPress={save} /></>}>
      {show === 'loading' ? <Skeleton rows={1} height={170} /> : <View style={{ flexDirection: 'row', gap: 10, height: 170 }}><PhotoSpot my={my} slot={1} label="your main photo" style={{ flex: 2 }} /><PhotoSpot my={my} slot={2} label="photo two" style={{ flex: 1 }} /><PhotoSpot my={my} slot={3} label="photo three" style={{ flex: 1 }} /></View>}
      <Field label="First name" value={name} onChangeText={setName} maxLength={24} />
      <View style={{ flexDirection: 'row', gap: 12 }}><View style={{ flex: 1.55 }}><Pick label="Faculty" value={faculty} options={FACULTIES} onPick={setFaculty} /></View><Pick label="Year" value={year} options={YEARS} onPick={setYear} /></View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ fontFamily: font.bold, fontSize: 15, color: c.cream }}>Prompts</Text><Tap label="Edit" onPress={() => router.push('/setup/prompts')} /></View>
      <View style={{ gap: 8, marginTop: -8 }}>{prompts.map((x, i) => (
        <Animated.View key={x.question} layout={LinearTransition.duration(260).reduceMotion(ReduceMotion.System)} style={{ minHeight: 60, borderRadius: 20, backgroundColor: c.card, paddingLeft: 16, paddingRight: 8, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}><Text style={{ fontFamily: font.semi, fontSize: 14, color: c.sand }}>{x.question}</Text><Text numberOfLines={1} style={{ fontFamily: font.heavy, fontSize: 16, color: c.cream }}>{x.answer}</Text></View>
          {i > 0 && <View style={{ transform: [{ rotate: '180deg' }] }}><Square size={44} icon="down" label={`Move “${x.question}” up`} ink={c.cream} onPress={() => up(i)} /></View>}
        </Animated.View>))}</View>
    </Page>
  );
}
