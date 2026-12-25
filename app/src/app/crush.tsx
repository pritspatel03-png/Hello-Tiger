import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { dal, NOT_DAL } from '@/lib/auth';
import { got } from '@/lib/data';
import { supabase } from '@/lib/supabase';
import { Button, c, DalField, Err, font, Gold, Icon, P, Page, Square, Title } from '@/lib/ui';

export default function Crush() {
  const q = useQuery({ queryKey: ['crushes'], queryFn: () => got(supabase.rpc('my_crushes')) as Promise<{ id: string; hint: string | null }[]> }), list = q.data ?? [], left = 3 - list.length, [id, setId] = useState(''), [err, setErr] = useState('');
  const add = async () => {
    const email = dal(id);
    if (!email) return setErr(NOT_DAL);
    const { error } = await supabase.rpc('add_crush', { email });
    if (error) return setErr('That didn’t work. It can’t be your own email, and your three lock on Feb 10.');
    setErr(''); setId(''); await q.refetch();
  };
  const drop = async (cid: string) => { const { error } = await supabase.rpc('drop_crush', { cid }); setErr(error ? 'You can’t change your three any more.' : ''); await q.refetch(); };
  return (
    <Page back bar="Secret crush" foot={<><Err>{err}</Err><View style={{ borderRadius: 26, backgroundColor: c.card, padding: 18, flexDirection: 'row', gap: 14 }}><Icon name="lock" color={c.hot} /><View style={{ flex: 1 }}><P dim>We never email them or hint that someone added them. You can’t change your three after Feb 10.</P></View></View></>}>
      <View style={{ height: 6 }} /><Title size={49}>Three names. <Gold>Zero awkward.</Gold></Title><P dim>Add someone’s Dal email. If they add you too, you both find out on match day. If not, nobody ever knows.</P>
      {list.map((x) => <View key={x.id} style={{ minHeight: 72, borderRadius: 24, backgroundColor: c.gold, paddingLeft: 18, paddingRight: 10, flexDirection: 'row', alignItems: 'center' }}><Text style={{ flex: 1, fontFamily: font.heavy, fontSize: 18, color: c.onGold }}>{x.hint ?? 'Someone'}</Text><Square icon="x" label={`Take off ${x.hint ?? 'this one'}`} ink={c.onGold} bg="transparent" onPress={() => void drop(x.id)} /></View>)}
      {left > 0 && <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}><View style={{ flex: 1 }}><DalField label="Their Dal email" value={id} onChange={setId} /></View><View style={{ width: 80 }}><Button tall={62} label="Add" disabled={!id.trim()} onPress={add} /></View></View>}
      {left > 1 && <View style={{ minHeight: 66, borderRadius: 22, borderWidth: 2, borderStyle: 'dashed', borderColor: c.line, justifyContent: 'center', paddingHorizontal: 18 }}><P dim>{left === 2 ? 'One more after that' : 'Two more after that'}</P></View>}
    </Page>
  );
}
