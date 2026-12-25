import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { EmptyState } from '@/empty/EmptyState';
import { said, SITE } from '@/lib/api';
import { Code, dal, device, NOT_DAL } from '@/lib/auth';
import { loadConfig } from '@/lib/config';
import { login } from '@/lib/login';
import { useRobot } from '@/lib/robot';
import { Button, c, DalField, Err, Field, font, P, Page, Tap, Title } from '@/lib/ui';

export default function Signup() {
  const router = useRouter(), robot = useRobot(), config = useQuery({ queryKey: ['config'], queryFn: loadConfig });
  const [id, setId] = useState(''), [password, setPassword] = useState(''), [sent, setSent] = useState(''), [err, setErr] = useState(''), [now] = useState(() => Date.now());
  const send = async () => {
    const email = dal(id);
    if (!email) return setErr(NOT_DAL);
    if (password.length < 10) return setErr('Use 10 characters or more.');
    setErr('');
    try { await login.signUp(email, password, robot.token); setSent(email); } catch (e) { setErr(said(e)); } finally { robot.again(); }
  };
  if (config.data?.signups_close && Date.parse(config.data.signups_close) < now) return <EmptyState state="doorsClosed" on={{ waitlist: () => void Linking.openURL(SITE + '/#join') }} />;
  if (sent) return <Code title="Six digits. Then you’re in." text={`Sent to ${sent}. It works for 10 minutes.`} button="Let me in" check={(code) => login.signUpCode(sent, code, device())} robot={robot.box}
    resend={async () => { try { await login.signUp(sent, password, robot.token); } finally { robot.again(); } }} />;
  const link = { fontFamily: font.bold, color: c.cream, textDecorationLine: 'underline' } as const;
  return (
    <Page back bar="Sign up" foot={<>
      <Button label="Send my code" disabled={!robot.ready} onPress={send} />
      <Text style={{ textAlign: 'center', fontFamily: font.body, fontSize: 14, lineHeight: 20, color: c.sand }}>By joining you agree to the <Text accessibilityRole="link" style={link} onPress={() => void Linking.openURL(SITE + '/terms')}>house rules</Text> and <Text accessibilityRole="link" style={link} onPress={() => void Linking.openURL(SITE + '/privacy')}>privacy page</Text>.</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}><P>Already in?</P><Tap label="Log in" onPress={() => router.replace('/login')} /></View>
    </>}>
      <View style={{ height: 6 }} /><Title>Prove you’re a Tiger.</Title><P dim>Only students with a Dal email can join. We’ll send it a code to check.</P>
      <View style={{ gap: 8, marginTop: 6 }}><DalField value={id} onChange={setId} /><P dim small>We never show your email to anyone.</P></View>
      <View style={{ gap: 8 }}><Field label="Make a password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" maxLength={200} /><P dim small>10 characters or more. A short sentence works well.</P></View>
      <Err>{err}</Err>{robot.box}
    </Page>
  );
}
