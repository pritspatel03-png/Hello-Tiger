import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { EmptyState } from '@/empty/EmptyState';
import { said } from '@/lib/api';
import { Code, dal, device, NOT_DAL } from '@/lib/auth';
import { login, LoginError } from '@/lib/login';
import { useRobot } from '@/lib/robot';
import { Button, c, DalField, Err, Field, Gold, P, Page, Tap, Title } from '@/lib/ui';

export default function Login() {
  const router = useRouter(), robot = useRobot(), start = useLocalSearchParams<{ code?: string }>();
  const [id, setId] = useState(''), [password, setPassword] = useState(''), [codeFor, setCodeFor] = useState(''), [wrong, setWrong] = useState(0), [err, setErr] = useState(start.code ? 'Type your Dal email, then tap “Email me a code”.' : '');
  const logIn = async () => {
    const email = dal(id);
    setErr('');
    if (!email) return setErr(NOT_DAL);
    try { await login.withPassword(email, password, device()); } catch (e) { if (e instanceof LoginError && e.status === 400) setWrong((n) => n + 1); else setErr(said(e)); }
  };
  const sendCode = async (email: string) => { try { await login.sendCode(email, robot.token); } finally { robot.again(); } };
  const useCode = async () => {
    const email = dal(id);
    if (!email) return setErr('Type your Dal email first.');
    setErr('');
    try { await sendCode(email); setCodeFor(email); } catch (e) { setErr(said(e)); }
  };
  if (codeFor) return <Code title="No password? No problem." text="If that email has an account, a code is on its way. It works for 10 minutes." button="Log in" check={(code) => login.withCode(codeFor, code, device())} resend={() => sendCode(codeFor)} robot={robot.box} />;
  // our own count, on this phone. The database keeps the real one and says the same words either way
  if (wrong >= 5) return <EmptyState state="locked" on={{ emailCode: () => { setWrong(0); setErr('Tap “Email me a code”.'); } }} />;
  return (
    <Page back bar="Log in" foot={<View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}><P>New here?</P><Tap label="Sign up" onPress={() => router.replace('/signup')} /></View>}>
      <View style={{ height: 14 }} />
      <Title size={60}>{wrong ? 'That’s not it.' : <>Back for <Gold>more.</Gold></>}</Title>
      {wrong ? <View accessibilityLiveRegion="polite" style={{ borderRadius: 22, padding: 18, backgroundColor: '#3a1710' }}><Text style={{ fontFamily: 'Inter-Regular', fontSize: 16, lineHeight: 23, color: '#ffd9cc' }}>Wrong email or password. You have {5 - wrong} {wrong === 4 ? 'try' : 'tries'} left.</Text></View> : <View style={{ height: 8 }} />}
      <DalField value={id} onChange={setId} />
      <Field label="Password" bad={!!wrong} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" maxLength={200} onSubmitEditing={logIn} right={wrong ? undefined : <Tap label="Forgot it?" onPress={() => router.push('/forgot')} />} />
      <Err>{err}</Err>
      <Button label={wrong ? 'Try again' : 'Log in'} disabled={!password} onPress={logIn} />
      {wrong ? <Button kind="plain" label="Reset my password" onPress={() => router.push('/forgot')} /> : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><View style={{ flex: 1, height: 2, backgroundColor: c.line }} /><P dim>or</P><View style={{ flex: 1, height: 2, backgroundColor: c.line }} /></View>}
      <Button kind={wrong ? 'quiet' : 'plain'} label="Email me a code" disabled={!robot.ready} onPress={useCode} />
      {robot.box}
    </Page>
  );
}
