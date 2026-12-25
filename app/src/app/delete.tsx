import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Scene } from '@/empty/Scene';
import { said } from '@/lib/api';
import { forgetEverything } from '@/lib/cache';
import { login } from '@/lib/login';
import { turnOffAlerts } from '@/lib/push';
import { Button, c, Err, Field, font, P, Page, Tap, Title } from '@/lib/ui';

/** Also shown to someone we removed: they may still erase what we hold. `stay` is where "keep" goes then. */
export default function Delete({ stay }: { stay?: () => void }) {
  const router = useRouter(), [word, setWord] = useState(''), [proof, setProof] = useState(''), [byCode, setByCode] = useState(false), [err, setErr] = useState(''), keep = () => (stay ? stay() : router.back());
  const sendCode = async () => { setErr(''); try { await login.sendDeleteCode(); setByCode(true); setProof(''); } catch (e) { setErr(said(e)); } };
  const remove = async () => { setErr(''); try { await turnOffAlerts(); await login.deleteAccount(byCode ? { code: proof } : { password: proof }); await forgetEverything(); } catch (e) { setErr(said(e)); } };
  return (
    <Page back={!stay} bar="Delete everything" foot={<><Err>{err}</Err><Button label="Keep my account" onPress={keep} /><Button kind="danger" label="Delete everything now" disabled={word.trim().toUpperCase() !== 'DELETE' || !proof} onPress={remove} /></>}>
      <Scene name="box" width={346} tall={150} style={{ borderRadius: 30, alignSelf: 'center' }} />
      <Title size={56}>Really go?</Title><P>We erase your photos, prompts, answers, chats and matches today. This can’t be undone.</P>
      <Field label="Type DELETE to confirm" value={word} onChangeText={setWord} autoCapitalize="characters" autoCorrect={false} />
      <Field label={byCode ? 'The code we emailed you' : 'Your password'} value={proof} onChangeText={setProof} secureTextEntry={!byCode} keyboardType={byCode ? 'number-pad' : 'default'} maxLength={byCode ? 6 : 200} />
      {byCode ? <Text style={{ fontFamily: font.body, fontSize: 14, color: c.sand }}>Look in Junk too.</Text> : <Tap label="No password? Email me a code" onPress={sendCode} />}
    </Page>
  );
}
