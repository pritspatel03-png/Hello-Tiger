import { useState } from 'react';
import { View } from 'react-native';
import { useMe } from '@/lib/me';
import { FACULTIES, YEARS } from '@/lib/quiz';
import { useStep } from '@/lib/step';
import { supabase } from '@/lib/supabase';
import { Button, Err, Field, Gold, P, Page, Pick, Tick, Title } from '@/lib/ui';

const RULES = ['I’m 18 or older', 'I’ll be kind, and a no means no', 'I’ll use my own name and photos'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m, i) => [String(i + 1).padStart(2, '0'), m] as [string, string]);
const DAYS = Array.from({ length: 31 }, (_, i) => [String(i + 1).padStart(2, '0'), String(i + 1)] as [string, string]);
const YEARS_BORN = Array.from({ length: 60 }, (_, i) => String(new Date().getFullYear() - 17 - i));

export default function Age() {
  const { uid, me } = useMe();
  const { save, err, setErr } = useStep('/setup/prefs');
  const [name, setName] = useState(me?.first_name ?? ''), [faculty, setFaculty] = useState(me?.faculty ?? ''), [year, setYear] = useState(me?.year ?? '');
  const [[y, m, d], setBirth] = useState<string[]>(me?.birth_date?.split('-') ?? ['', '', '']), [agreed, setAgreed] = useState<boolean[]>(RULES.map(() => !!me));

  const next = () => {
    if (!name.trim() || !faculty || !year) return setErr('Add your name, faculty and year.');
    const birth = `${y}-${m}-${d}`, date = new Date(birth + 'T00:00:00');
    if (!y || !m || !d || isNaN(+date) || date.getDate() !== Number(d)) return setErr('Add your whole birth date.');
    const limit = new Date(); limit.setFullYear(limit.getFullYear() - 18);
    if (date > limit) return setErr('Hello Tiger is only for people 18 and older.');
    if (agreed.includes(false)) return setErr('Tick all three.');
    const id = uid!, row = { first_name: name.trim(), faculty, year };
    return save(async () => {
      const p = me ? await supabase.from('profiles').update(row).eq('id', id) : await supabase.from('profiles').upsert({ id, ...row }, { ignoreDuplicates: true });
      if (p.error) return p;
      const have = await supabase.from('private_details').select('user_id').eq('user_id', id).maybeSingle();
      return have.data
        ? supabase.from('private_details').update({ birth_date: birth }).eq('user_id', id)
        : supabase.from('private_details').insert({ user_id: id, birth_date: birth, adult_confirmed_at: new Date().toISOString() });
    });
  };
  return (
    <Page back bar="Before you start" step={1} foot={<><Err>{err}</Err><Button label="Continue" onPress={next} /><P dim small center>Report anyone, any time. A person reads every report.</P></>}>
      <Title size={56}>Adults <Gold>only.</Gold></Title>
      <P dim>Hello Tiger is for students who are 18 or older. Lying about your age gets you removed for good.</P>
      <View style={{ gap: 12 }}>{RULES.map((t, i) => <Tick key={t} label={t} on={agreed[i]!} onPress={() => setAgreed(agreed.map((v, j) => (j === i ? !v : v)))} />)}</View>
      <Field label="First name" value={name} onChangeText={setName} maxLength={24} autoComplete="given-name" placeholder="What people call you" />
      <View style={{ flexDirection: 'row', gap: 8 }}><Pick label="Born" placeholder="Month" value={m!} options={MONTHS} onPick={(v) => setBirth([y!, v, d!])} /><Pick label="Day" placeholder="Day" value={d!} options={DAYS} onPick={(v) => setBirth([y!, m!, v])} /><Pick label="Year" placeholder="Year" value={y!} options={YEARS_BORN} onPick={(v) => setBirth([v, m!, d!])} /></View>
      <View style={{ flexDirection: 'row', gap: 10 }}><Pick label="Faculty" value={faculty} options={FACULTIES} onPick={setFaculty} /><Pick label="Year at Dal" value={year} options={YEARS} onPick={setYear} /></View>
      <P dim small>Matches see your first name, faculty and year. Never your birth date.</P>
    </Page>
  );
}
