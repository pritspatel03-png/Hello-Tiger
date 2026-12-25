import { useLocalSearchParams, useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { EmptyState } from '@/empty/EmptyState';
import { useAnswer } from '@/lib/answer';
import { useMatch, useShow } from '@/lib/data';
import { Button, deal, Err, font, Gold, P, Page, Skeleton, Title } from '@/lib/ui';

export default function Why() {
  const { id } = useLocalSearchParams<{ id: string }>(), router = useRouter(), { q, match: m } = useMatch(id), show = useShow(q, 'expired', q.data && !m), { answer, err } = useAnswer(m);
  if (show === 'loading') return <Page back><Skeleton /></Page>;
  if (!m) return <EmptyState state={show === 'ready' ? 'expired' : show} on={{ retry: () => void q.refetch() }} />;
  return (
    <Page back bar={`You and ${m.name}`} foot={<><Err>{err}</Err>{m.mutual ? <Button label="Say hello" onPress={() => router.replace({ pathname: '/chat/[id]', params: { id: m.id } })} /> : m.my_answer === null ? <Button label="Yes, let’s talk" onPress={() => answer(true)} /> : null}</>}>
      <View style={{ height: 6 }} /><Title size={48}>You agree on the <Gold>big stuff.</Gold></Title><P dim>These counted most. No scores, no percent.</P>
      {m.reasons.map((r, i) => <Animated.View key={r} entering={deal(i)} style={{ borderRadius: 26, padding: 20, backgroundColor: ['#ffd23f', '#ffb03a', '#ffe19a'][i % 3] }}><Text style={{ fontFamily: font.title, fontSize: 30, lineHeight: 36, textTransform: 'uppercase', color: '#241a05' }}>{r}</Text></Animated.View>)}
      <P dim small>Everything else is for you two to find out.</P>
    </Page>
  );
}
