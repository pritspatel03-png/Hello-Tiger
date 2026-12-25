import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { EmptyState } from '@/empty/EmptyState';
import { said } from '@/lib/api';
import { logOut } from '@/lib/cache';
import { useShow } from '@/lib/data';
import { login } from '@/lib/login';
import { turnOffAlerts } from '@/lib/push';
import { Button, Err, P, Page, Row, Skeleton, Title } from '@/lib/ui';

const when = (t: string) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export default function Devices() {
  const router = useRouter(), q = useQuery({ queryKey: ['devices'], queryFn: login.devices }), show = useShow(q, 'error', false), [err, setErr] = useState('');
  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => void q.refetch() }} />;
  const end = async (id: string) => { setErr(''); try { await login.endDevice(id); await q.refetch(); } catch (e) { setErr(said(e)); } };
  const all = async () => { setErr(''); try { await turnOffAlerts(); await logOut(true); } catch (e) { setErr(said(e)); } };
  return (
    <Page back bar="Devices" foot={<><Err>{err}</Err><Button label="Change my password" onPress={() => router.push('/forgot')} /><Button kind="danger" label="Log out everywhere" onPress={all} /></>}>
      <Title size={52}>Is this all you?</Title><P dim>Don’t know one of these? Log it out and change your password.</P>
      {q.data ? [...q.data.devices].sort((a) => (a.id === q.data.here ? -1 : 1)).map((d) => { const here = d.id === q.data.here; return <Row key={d.id} title={here ? `This one: ${d.device}` : d.device} note={here ? 'Active now' : `Last used ${when(d.last_used_at)}`} right={here ? undefined : <View><Button kind="plain" tall={46} label="Log out" onPress={() => end(d.id)} /></View>} />; }) : <Skeleton rows={2} height={92} />}
    </Page>
  );
}
