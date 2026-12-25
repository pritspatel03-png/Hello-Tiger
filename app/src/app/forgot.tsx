import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Scene } from '@/empty/Scene';
import { said } from '@/lib/api';
import { Code, dal, device, NOT_DAL } from '@/lib/auth';
import { got } from '@/lib/data';
import { holdLogin, login } from '@/lib/login';
import { useMe } from '@/lib/me';
import { useRobot } from '@/lib/robot';
import { supabase } from '@/lib/supabase';
import { Button, Check, DalField, Err, Field, Gold, Icon, c, P, Page, Rings, Tap, Title } from '@/lib/ui';

// Also how you change a password you still know: a code to your email proves it is you.
export default function Forgot() {
  const router = useRouter(), robot = useRobot(), { uid, me } = useMe();
  const mine = useQuery({ queryKey: ['me', uid, 'email'], enabled: !!uid, queryFn: () => got(supabase.rpc('my_email')) as Promise<string> });
  const [id, setId] = useState(''), [sent, setSent] = useState(''), [ticket, setTicket] = useState(''), [a, setA] = useState(''), [b, setB] = useState(''), [err, setErr] = useState(''), [done, setDone] = useState(false);
  const send = async (email: string) => { try { await login.forgot(email, robot.token); } finally { robot.again(); } };
  const start = async () => {
    const email = uid ? mine.data : dal(id);
    if (!email) return setErr(uid ? 'Still loading. Try again.' : NOT_DAL);
    setErr('');
    try { await send(email); setSent(email); } catch (e) { setErr(said(e)); }
  };
  const checks: [string, boolean][] = [['At least 10 characters', a.length >= 10], ['Not your name or Dal ID', a.length > 0 && ![sent.split('@')[0], me?.first_name].some((x) => x && a.toLowerCase().includes(x.toLowerCase()))], ['Both match', a.length > 0 && a === b]];
  // the key arrives with the new password. Hold the page change until they have read "Locked in"
  const save = async () => { setErr(''); holdLogin(true); try { await login.newPassword(ticket, a, device()); setDone(true); } catch (e) { holdLogin(false); setErr(said(e)); } };
  const finish = () => { holdLogin(false); if (uid) router.dismissTo('/you'); };

  if (done) return (
    <Page behind={<Rings y={276} strong={[0.95, 0.75, 0.55, 0.4]} />} foot={<Button label="Go to my countdown" onPress={finish} />}>
      <View style={{ height: 164 }} /><View style={{ alignSelf: 'center', width: 128, height: 128, borderRadius: 44, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}><Icon name="lock" size={62} color={c.onGold} /></View>
      <View style={{ height: 34 }} /><Title size={64} center>Locked in.</Title><P dim center>New password saved. Your other devices were logged out.</P>
    </Page>
  );
  if (ticket) return (
    <Page back bar="New password" foot={<><P dim small center>This logs you out on every other device.</P><Button label="Save password" disabled={checks.some((x) => !x[1])} onPress={save} /></>}>
      <View style={{ height: 6 }} /><Title size={52}>Make it a good one.</Title>
      <Field label="New password" value={a} onChangeText={setA} secureTextEntry autoComplete="new-password" maxLength={200} /><Field label="Type it again" value={b} onChangeText={setB} secureTextEntry autoComplete="new-password" maxLength={200} />
      {checks.map(([t, on]) => <View key={t} accessible accessibilityLabel={`${t}: ${on ? 'yes' : 'not yet'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Check on={on} size={26} /><P bold dim={!on}>{t}</P></View>)}
      <Err>{err}</Err>
    </Page>
  );
  if (sent) return <Code title="Got six digits?" text="If that email has an account, a code is on its way. It works for 10 minutes." button="Continue" check={async (code) => setTicket((await login.forgotCode(sent, code)).ticket)} resend={() => send(sent)} robot={robot.box} />;
  return (
    <Page back bar="Reset password" foot={<><Button label="Send the code" disabled={!robot.ready} onPress={start} /><Tap center label="I remembered it" onPress={() => router.back()} /></>}>
      <Scene name="books" width={346} tall={170} style={{ borderRadius: 30, alignSelf: 'center' }} />
      <Title>Blame <Gold>midterms.</Gold></Title><P dim>{uid ? `We’ll send a code to ${mine.data ?? 'your Dal email'} so you can make a new password.` : 'Tell us your Dal email and we’ll send a code to make a new password.'}</P>
      {!uid && <DalField value={id} onChange={setId} />}
      <Err>{err}</Err>{robot.box}
    </Page>
  );
}
