import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, ring } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { Button, Err, Gold, Option, P, Page, Title } from '@/lib/ui';

export const useCallsOn = () => useQuery({ queryKey: ['callson'], queryFn: () => api<{ on: boolean }>('call'), staleTime: 300000 });

export default function CallAsk() {
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>(), router = useRouter(), on = useCallsOn(), off = on.data?.on === false, [how, setHow] = useState<'voice' | 'video'>('voice'), [err, setErr] = useState('');
  const ask = async () => {
    const { data, error } = await supabase.rpc('ask_call', { mid: id, how });
    if (error) return setErr(/slow down/.test(error.message) ? 'You’ve asked a few times. Give it an hour.' : 'That didn’t go through. Try again.');
    ring();
    router.replace({ pathname: '/call/[id]', params: { id: data as string } });
  };
  return (
    <Page back bar={`Call ${name}`} foot={<><Err>{err}</Err><P dim small center>{off ? 'Calls aren’t switched on yet. Send a voice note for now.' : 'Never recorded. Your phone number stays private.'}</P><Button label={`Ask ${name}`} disabled={!on.data?.on} onPress={ask} /></>}>
      <View style={{ height: 84 }} />
      <Title>Nobody gets a <Gold>surprise call.</Gold></Title><P dim>{name} gets a message first. Your call only starts when you’ve both said yes.</P>
      <View style={{ height: 6 }} />
      <Option big={92} label="Voice call" note="Good for a first hello" on={how === 'voice'} onPress={() => setHow('voice')} /><Option big={92} label="Video call" note="Your camera starts off" on={how === 'video'} onPress={() => setHow('video')} />
    </Page>
  );
}
