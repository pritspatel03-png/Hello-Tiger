import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { EmptyState } from '@/empty/EmptyState';
import { Scene } from '@/empty/Scene';
import { dal, NOT_DAL } from '@/lib/auth';
import { cache } from '@/lib/cache';
import { got, useShow } from '@/lib/data';
import { supabase } from '@/lib/supabase';
import { Button, DalField, Err, Line, Lines, P, Page, Skeleton, Title } from '@/lib/ui';

export default function Blocked() {
  const q = useQuery({ queryKey: ['blocks'], queryFn: () => got(supabase.rpc('my_blocks')) as Promise<{ id: string; who: string }[]> }), show = useShow(q, 'noBlocked', false), [id, setId] = useState(''), [err, setErr] = useState('');
  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => void q.refetch() }} />;
  const block = async () => {
    const email = dal(id);
    if (!email) return setErr(NOT_DAL);
    const { error } = await supabase.rpc('block_email', { email });
    if (error) return setErr('That didn’t work. It can’t be your own email.');
    setErr(''); setId(''); await q.refetch(); void cache.invalidateQueries({ queryKey: ['matches'] });
  };
  const undo = async (bid: string) => { const { error } = await supabase.rpc('unblock', { bid }); setErr(error ? 'That didn’t work. Try again.' : ''); await q.refetch(); };
  return (
    <Page back bar="Blocked people" foot={<Scene name="hide" width={346} tall={170} style={{ borderRadius: 30, alignSelf: 'center' }} />}>
      <Title size={52}>They can’t see you.</Title><P dim>No match, no chat, no hint that you blocked them.</P>
      {q.data ? <Lines>{q.data.map((b) => <Line key={b.id} title={b.who} right={<Button kind="plain" tall={46} label="Unblock" onPress={() => undo(b.id)} />} />)}</Lines> : <Skeleton rows={2} />}
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}><View style={{ flex: 1 }}><DalField label="Block someone before you match" value={id} onChange={setId} /></View><View style={{ width: 88 }}><Button tall={62} label="Block" disabled={!id.trim()} onPress={block} /></View></View>
      <P dim small>Useful for exes, TAs and roommates. If they have two Dal emails, like ab123456 and first.last, block both.</P><Err>{err}</Err>
    </Page>
  );
}
