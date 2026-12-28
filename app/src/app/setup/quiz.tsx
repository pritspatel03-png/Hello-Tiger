import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInRight, ReduceMotion } from 'react-native-reanimated';
import { EmptyState } from '@/empty/EmptyState';
import { cache } from '@/lib/cache';
import { got, useShow } from '@/lib/data';
import { useMe } from '@/lib/me';
import { useStep } from '@/lib/step';
import { supabase } from '@/lib/supabase';
import { BackButton, Button, c, Err, font, Option, P, Page, Skeleton, Tap, Title } from '@/lib/ui';

export default function Quiz() {
  const uid = useMe().uid!, router = useRouter(), { save, err, setErr, onboarded } = useStep('/setup/free'), key = ['me', uid, 'quiz'];
  // the questions come from admin, so new words need no new app. The number is what the matcher knows them by
  const quiz = useQuery({ queryKey: ['quiz'], queryFn: () => got(supabase.from('quiz').select('id, question, options').order('id').limit(20)) as Promise<{ id: number; question: string; options: string[] }[]> }), list = quiz.data ?? [];
  const q = useQuery({ queryKey: key, queryFn: async () => Object.fromEntries((await got(supabase.from('answers').select('question_id, value').eq('user_id', uid).limit(20))).map((a) => [a.question_id, a.value])) as Record<number, number> }), show = useShow({ data: quiz.data && q.data, isPending: q.isPending || quiz.isPending, error: q.error ?? quiz.error }, 'error', false);
  const picked = q.data ?? {}, gap = list.findIndex((x) => picked[x.id] === undefined), [at, setAt] = useState<number | null>(null), i = at ?? Math.max(0, gap);
  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => { void q.refetch(); void quiz.refetch(); } }} />;
  const { id: n, question, options } = list[i] ?? { id: 0, question: '', options: [] }, last = i === list.length - 1;
  const pick = async (value: number) => {
    setAt(i);
    const before = picked[n];
    cache.setQueryData(key, { ...picked, [n]: value });
    const { error } = await supabase.from('answers').upsert({ user_id: uid, question_id: n, value });
    if (error) cache.setQueryData<Record<number, number>>(key, (x) => { const y = { ...x }; if (before === undefined) delete y[n]; else y[n] = before; return y; });
    setErr(error ? 'That answer didn’t save. Tap it again. After Feb 10 the quiz is closed.' : '');
  };
  const leave = () => (onboarded ? router.back() : router.replace('/setup/free'));
  return (
    <Page foot={<><Err>{err}</Err><Button label={last ? 'Done' : 'Next question'} disabled={picked[n] === undefined} onPress={() => { if (!last) return setAt(i + 1); if (gap >= 0) return setAt(gap); return save(async () => {}); }} />
      <P dim small center>Saved as you go. Edit until Feb 10.</P>{i > 0 && <Tap center label="Previous question" onPress={() => setAt(i - 1)} />}</>}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 46 }}>
        <View style={{ flex: 1 }}><BackButton /></View>
        <Text accessibilityLabel={`Question ${i + 1} of ${20}`} style={{ fontFamily: font.title, fontSize: 24, lineHeight: 32, color: c.cream }}>{i + 1} <Text style={{ color: c.sand }}>OF {20}</Text></Text>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>{(onboarded || Object.keys(picked).length >= 5) && <Tap label={onboarded ? 'Save' : 'Later'} color={c.cream} onPress={leave} />}</View>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.raised, overflow: 'hidden' }}><View style={{ height: 6, borderRadius: 3, width: `${((i + 1) / 20) * 100}%`, backgroundColor: c.gold }} /></View>
      {show === 'loading' ? <Skeleton rows={5} /> : (
        <Animated.View key={i} entering={at === null ? undefined : FadeInRight.duration(280).reduceMotion(ReduceMotion.System)} style={{ gap: 12, marginTop: 18 }}>
          <View style={{ minHeight: 150, justifyContent: 'flex-end', marginBottom: 14 }}><Title size={50}>{question}</Title></View>
          {options.map((t, v) => <Option key={t} big={72} label={t} on={picked[n] === v} onPress={() => void pick(v)} />)}
        </Animated.View>
      )}
    </Page>
  );
}
