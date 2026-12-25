import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '@/empty/EmptyState';
import { Scene } from '@/empty/Scene';
import { useMatches } from '@/lib/data';
import { FERRY } from '@/lib/ferry';
import { IDEA_LIST } from '@/lib/ideas';
import { supabase } from '@/lib/supabase';
import { Button, c, Err, Line, Lines, P, Page, Side, Square, Title } from '@/lib/ui';

export default function IdeaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), router = useRouter(), safe = useSafeAreaInsets(), m = useMatches().matches?.find((x) => x.mutual), x = IDEA_LIST.find((i) => i.id === id), [saved, setSaved] = useState(false), [err, setErr] = useState('');
  if (!x) return <EmptyState state="notFound" />;
  const save = async () => { const { error } = await supabase.rpc('add_idea', { mid: m!.id, idea: x.name }); if (error) setErr('Your wheel may be full. Take one off first.'); else setSaved(true); };
  return (
    <Page hero={<View style={{ height: 330, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: 'hidden', backgroundColor: '#3d2036' }}>
      {x.scene ? <Scene name={x.scene} tall={330} /> : <SvgXml xml={FERRY} width="100%" height="100%" style={StyleSheet.absoluteFill} />}
      <View style={{ position: 'absolute', left: 22, top: safe.top + 10 }}><Square solid icon="back" label="Back" ink={c.onDark} onPress={() => (router.canGoBack() ? router.back() : router.replace('/dates'))} /></View>
    </View>} foot={m ? <><Err>{err}</Err><Side wide={1.5}>{[<Button key="s" kind="plain" label={saved ? 'On your wheel' : 'Save'} disabled={saved} onPress={save} />, <Button key="a" label={`Ask ${m.name}`} onPress={() => router.push({ pathname: '/plan', params: { id: m.id, name: m.name, idea: x.name } })} />]}</Side></> : undefined}>
      <Title size={50}>{x.name}</Title><P dim>{x.about}</P>
      <Lines>{x.facts.map(([icon, title, note]) => <Line key={title} icon={icon} title={title} note={note} />)}</Lines>
    </Page>
  );
}
