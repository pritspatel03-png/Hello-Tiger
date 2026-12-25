import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Scene } from '@/empty/Scene';
import { said } from '@/lib/api';
import { logOut } from '@/lib/cache';
import { useMe } from '@/lib/me';
import { turnOffAlerts } from '@/lib/push';
import { Button, c, Err, P, Page, Tap, Title } from '@/lib/ui';

export default function LogOut() {
  const router = useRouter(), { onboarded } = useMe(), [err, setErr] = useState('');
  return (
    <Page hero={<Scene name="bye" tall={410} style={{ borderBottomLeftRadius: 38, borderBottomRightRadius: 38 }} />} foot={<><Err>{err}</Err><Button label="Stay" onPress={() => router.back()} /><Button kind="plain" label="Log out" onPress={async () => { try { await turnOffAlerts(); await logOut(); } catch (e) { setErr(said(e)); } }} />{!onboarded && <Tap center label="Delete my account" color={c.soft} onPress={() => router.push('/delete')} />}</>}>
      <Title size={62}>Leaving already?</Title><P dim>{onboarded ? 'Your matches, chats and answers stay right here.' : 'What you’ve filled in so far stays right here.'}</P>
    </Page>
  );
}
