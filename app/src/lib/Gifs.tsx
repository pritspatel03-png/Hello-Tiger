import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { api } from './api';
import { REACTIONS } from './art';
import { gifAddress } from './Bubble';
import { Field, P } from './ui';

type Found = { on: boolean; gifs: { url: string; title: string }[] };
/** Our own eight tigers first. Real GIFs follow when KLIPY is switched on. */
export default function Gifs({ onPick }: { onPick: (body: string) => void }) {
  const [text, setText] = useState(''), [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(text.trim().toLowerCase().slice(0, 60)), 400); return () => clearTimeout(t); }, [text]);
  const found = useQuery({ queryKey: ['gifs', q], queryFn: () => api<Found>(`gifs?q=${encodeURIComponent(q)}`), retry: false }), tigers = Object.entries(REACTIONS).filter(([k]) => !q || k.replace(/-/g, ' ').includes(q)), gifs = found.data?.gifs ?? [];
  const box = { width: '48%', aspectRatio: 4 / 3, borderRadius: 18, overflow: 'hidden' } as const;
  return (
    <View style={{ height: 300, gap: 10 }}>
      {found.data?.on && <Field accessibilityLabel="Search GIFs" placeholder="Search GIFs" value={text} onChangeText={setText} maxLength={60} autoCorrect={false} />}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {tigers.map(([k, xml]) => <Pressable key={k} accessibilityRole="button" accessibilityLabel={`Send tiger: ${k.replace(/-/g, ' ')}`} onPress={() => onPick(k)} style={box}><SvgXml xml={xml} width="100%" height="100%" /></Pressable>)}
        {gifs.map((g) => <Pressable key={g.url} accessibilityRole="button" accessibilityLabel={`Send GIF: ${g.title}`} onPress={() => onPick(g.url)} style={box}><Image source={gifAddress(g.url)} cachePolicy="memory" contentFit="cover" style={{ width: '100%', height: '100%' }} /></Pressable>)}
        {!tigers.length && !gifs.length && !found.isFetching && <P dim>Nothing for that. Try “yes”, “sad” or “party”.</P>}
      </ScrollView>
      {found.data?.on && <P dim small>GIFs from KLIPY</P>}
    </View>
  );
}
