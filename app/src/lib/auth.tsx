import * as Device from 'expo-device';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Linking, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { said } from './api';
import { SUPPORT_EMAIL } from './quiz';
import { Button, c, Err, font, Lines, Line, P, Page, Tap, Title } from './ui';

export const dal = (text: string) => {
  const email = text.trim().toLowerCase().replace(/^([^@]+)$/, '$1@dal.ca');
  return /^(?=[^@]{2,40}@)[a-z0-9]+([._-][a-z0-9]+)*@dal\.ca$/.test(email) ? email : null;
};
export const NOT_DAL = 'Use your Dal email, like ab123456 or first.last.';
/** Shown to you alone, in "Where you're logged in" */
export const device = () => (Platform.OS === 'web' ? 'Web browser' : Device.modelName ?? (Platform.OS === 'ios' ? 'iPhone' : 'Android phone')).slice(0, 60);

/** Six boxes over one hidden box, so pasting and the keyboard's own code button both work */
export function Digits({ value, onChange }: { value: string; onChange: (t: string) => void }) {
  const box = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <Pressable accessible={false} onPress={() => box.current?.focus()}>
      <View pointerEvents="none" style={{ flexDirection: 'row', gap: 8 }}>
        {[0, 1, 2, 3, 4, 5].map((i) => <View key={i} style={{ flex: 1, height: 72, borderRadius: 18, borderWidth: 2, borderColor: value[i] ? c.gold : c.line, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: font.title, fontSize: 38, lineHeight: 50, color: c.cream }}>{value[i] ?? ''}</Text></View>)}
      </View>
      <TextInput ref={box} accessibilityLabel="Your 6 digit code" value={value} onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus caretHidden
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: 0.011, color: 'transparent' }} />
    </Pressable>
  );
}

/** The page where you type a code. `resend` sends another. Says the same thing whether or not the email has an account. */
export function Code({ title, text, button, check, resend, robot }: { title: string; text: string; button: string; check: (code: string) => Promise<unknown>; resend: () => Promise<unknown>; robot?: React.ReactNode }) {
  const [code, setCode] = useState(''), [err, setErr] = useState(''), [note, setNote] = useState(''), [help, setHelp] = useState(false), last = useRef('');
  const go = async () => { if (code.length !== 6) return; setErr(''); try { await check(code); } catch (e) { setErr(said(e)); } };
  const again = async () => { setErr(''); setCode(''); try { await resend(); setNote('Sent. Look in Junk too.'); setHelp(false); } catch (e) { setErr(said(e)); } };
  // the sixth digit is enough: nobody should have to press a button too
  useEffect(() => { if (code.length === 6 && last.current !== code) { last.current = code; void go(); } }); // runs once per code
  if (help) return (
    <Page back={false} bar="Can’t get in?" title="Let’s get you in." right={<Tap label="Back" onPress={() => setHelp(false)} />}
      foot={<>{robot}<Button label="Send a new code" onPress={again} />{SUPPORT_EMAIL ? <Button kind="plain" label="Email a real person" onPress={() => void Linking.openURL('mailto:' + SUPPORT_EMAIL)} /> : null}<Err>{err}</Err></>}>
      <Lines>
        <Line title="Look in Junk" note="Dal email often puts new senders there first." /><Line title="Try your other address" note="If you have both ab123456 and first.last, try the one you log in to Dal with." />
        <Line title="Wait one minute" note="Codes can be slow when lots of people join at once." /><Line title="Just graduated?" note="You need an active student email to join." />
      </Lines>
    </Page>
  );
  return (
    <Page back bar="Check your email" foot={<Button label={button} disabled={code.length !== 6} onPress={go} />}>
      <View style={{ height: 14 }} /><Title>{title}</Title><P dim>{text}</P>
      <View style={{ marginTop: 10 }}><Digits value={code} onChange={setCode} /></View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Tap label="Send a new code" onPress={again} /><Tap label="Can’t get in?" color={c.cream} onPress={() => setHelp(true)} /></View>
      <Err>{err}</Err>{note && !err ? <P dim>{note}</P> : null}{robot}
    </Page>
  );
}
