import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { cache } from '@/lib/cache';
import { useMatches } from '@/lib/data';
import { useMe } from '@/lib/me';
import { askOut } from '@/lib/plan';
import { weekChanged } from '@/lib/share';
import { supabase } from '@/lib/supabase';
import { clock, dayKey } from '@/lib/time';
import { Button, Err, Field, Option, P, Page, Pick, Title } from '@/lib/ui';
import { at as when } from '@/lib/week';

const TIMES = Array.from({ length: 15 }, (_, i) => [String(i + 8), clock(new Date(2027, 0, 1, i + 8))] as [string, string]);
export default function AddEvent() {
  const given = useLocalSearchParams<{ day?: string; who?: string }>(), router = useRouter(), uid = useMe().uid!, mutual = useMatches().matches?.filter((m) => m.mutual) ?? [];
  const [days] = useState(() => Array.from({ length: 60 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return [dayKey(d), d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })] as [string, string]; }));
  const [name, setName] = useState(''), [place, setPlace] = useState(''), [day, setDay] = useState(days.some((d) => d[0] === given.day) ? given.day! : days[1]![0]), [hour, setHour] = useState('19'), [who, setWho] = useState(given.who ?? 'me'), [err, setErr] = useState(''), [sent, setSent] = useState(false), out = who !== 'me';
  const add = async () => {
    const at = when(day, Number(hour)), title = name.trim();
    if (!title) return setErr('Give it a name.');
    if (out && !place.trim()) return setErr('Add where, somewhere public.');
    if (+at < Date.now()) return setErr('That time has passed. Pick a later one.');
    setErr('');
    try {
      if (who === 'everyone') { const { error } = await supabase.rpc('suggest_event', { title, place: place.trim(), starts_at: at.toISOString() }); if (error) throw error; return setSent(true); }
      if (out) { await askOut(who, uid, { at, idea: title, place }); return router.replace({ pathname: '/chat/[id]', params: { id: who } }); }
      const { error } = await supabase.from('busy_times').insert({ user_id: uid, starts_at: at.toISOString(), ends_at: new Date(+at + 2 * 3600000).toISOString(), label: title });
      if (error) throw error;
      await Promise.all([weekChanged(), cache.invalidateQueries({ queryKey: ['busy'] })]); router.back();
    } catch { setErr('That didn’t save. Try again.'); }
  };
  if (sent) return <Page foot={<Button label="Done" onPress={() => router.back()} />}><View style={{ height: 160 }} /><Title size={64}>Got it.</Title><P dim>Someone on our team checks it first. If it’s good, it shows up in Campus events.</P></Page>;
  return (
    <Page back bar="Add to my calendar" foot={<><Err>{err}</Err><Button label="Add it" onPress={add} /></>}>
      <Title size={48}>What’s happening?</Title>
      <Field label="Name it" value={name} onChangeText={setName} maxLength={60} placeholder="Study at the Killam" />
      <View style={{ flexDirection: 'row', gap: 10 }}><Pick label="Day" value={day} options={days} onPick={setDay} /><Pick label="Time" value={hour} options={TIMES} onPick={setHour} /></View>
      {out && <Field label="Where?" value={place} onChangeText={setPlace} maxLength={80} placeholder="Somewhere public" />}
      <P bold small>Who sees it?</P>
      <Option big={74} label="Only me" note="Shows as busy to anyone you share with" on={who === 'me'} onPress={() => setWho('me')} />
      {mutual.map((m) => <Option key={m.id} big={74} label={m.name} note={`Goes to your chat. ${m.name} can say yes`} on={who === m.id} onPress={() => setWho(m.id)} />)}
      <Option big={74} label="Everyone" note="We check it first, then it’s a campus event" on={who === 'everyone'} onPress={() => setWho('everyone')} />
    </Page>
  );
}
