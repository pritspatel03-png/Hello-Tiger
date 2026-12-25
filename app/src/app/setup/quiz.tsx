import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInRight, ReduceMotion } from 'react-native-reanimated';
import { EmptyState } from '@/empty/EmptyState';
import { cache } from '@/lib/cache';
import { got, useShow } from '@/lib/data';
import { useMe } from '@/lib/me';
import { QUIZ } from '@/lib/quiz';
import { useStep } from '@/lib/step';
import { supabase } from '@/lib/supabase';
import { BackButton, Button, c, Err, font, Option, P, Page, Skeleton, Tap, Title } from '@/lib/ui';

export default function Quiz() {
  const uid = useMe().uid!, router = useRouter(), { save, err, setErr, onboarded } = useStep('/setup/free'), key = ['me', uid, 'quiz'];
  const q = useQuery({ queryKey: key, queryFn: async () => Object.fromEntries((await got(supabase.from('answers').select('question_id, value').eq('user_id', uid).limit(QUIZ.length))).map((a) => [a.question_id, a.value])) as Record<number, number> }), show = useShow(q, 'error', false);
  const picked = q.data ?? {}, gap = QUIZ.findIndex((_, n) => picked[n + 1] === undefined), [at, setAt] = useState<number | null>(null), i = at ?? Math.max(0, gap);
  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => void q.refetch() }} />;
  const [question, options] = QUIZ[i]!, last = i === QUIZ.length - 1;
  const pick = async (value: number) => {
    setAt(i);
    const before = picked[i + 1];
    cache.setQueryData(key, { ...picked, [i + 1]: value });
    const { error } = await supabase.from('answers').upsert({ user_id: uid, question_id: i + 1, value });
    if (error) cache.setQueryData<Record<number, number>>(key, (x) => { const y = { ...x }; if (before === undefined) delete y[i + 1]; else y[i + 1] = before; return y; });
    setErr(error ? 'That answer didn’t save. Tap it again.' : '');
  };
  const leave = () => (onboarded ? router.back() : router.replace('/setup/free'));
  return (
    <Page foot={<><Err>{err}</Err><Button label={last ? 'Done' : 'Next question'} disabled={picked[i + 1] === undefined} onPress={() => { if (!last) return setAt(i + 1); if (gap >= 0) return setAt(gap); return save(async () => {}); }} />
      <P dim small center>Saved as you go. Edit until Feb 10.</P>{i > 0 && <Tap center label="Previous question" onPress={() => setAt(i - 1)} />}</>}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 46 }}>
        <View style={{ flex: 1 }}><BackButton /></View>
        <Text accessibilityLabel={`Question ${i + 1} of ${QUIZ.length}`} style={{ fontFamily: font.title, fontSize: 24, lineHeight: 32, color: c.cream }}>{i + 1} <Text style={{ color: c.sand }}>OF {QUIZ.length}</Text></Text>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>{(onboarded || Object.keys(picked).length >= 5) && <Tap label={onboarded ? 'Save' : 'Later'} color={c.cream} onPress={leave} />}</View>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.raised, overflow: 'hidden' }}><View style={{ height: 6, borderRadius: 3, width: `${((i + 1) / QUIZ.length) * 100}%`, backgroundColor: c.gold }} /></View>
      {show === 'loading' ? <Skeleton rows={5} /> : (
        <Animated.View key={i} entering={at === null ? undefined : FadeInRight.duration(280).reduceMotion(ReduceMotion.System)} style={{ gap: 12, marginTop: 18 }}>
          <View style={{ minHeight: 150, justifyContent: 'flex-end', marginBottom: 14 }}><Title size={50}>{question}</Title></View>
          {options.map((t, v) => <Option key={t} big={72} label={t} on={picked[i + 1] === v} onPress={() => void pick(v)} />)}
        </Animated.View>
      )}
    </Page>
  );
}
