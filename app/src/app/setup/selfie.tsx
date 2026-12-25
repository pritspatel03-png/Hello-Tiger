import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { EmptyState } from '@/empty/EmptyState';
import { Scene } from '@/empty/Scene';
import { got, usePerson } from '@/lib/data';
import { NoCamera, pickPhoto, uploadSelfie } from '@/lib/files';
import { useMe } from '@/lib/me';
import { PrivatePhoto } from '@/lib/Private';
import { turnOnAlerts } from '@/lib/push';
import { POSES } from '@/lib/quiz';
import { supabase } from '@/lib/supabase';
import { Button, c, Err, Gold, Icon, Line, Lines, P, Page, Row, Tap, Title } from '@/lib/ui';

type Mine = { status: string; note: string | null };
/** Verify: the list, the camera, "looks good?", and then waiting, done or try again */
export default function Selfie() {
  const { uid, me, onboarded, refresh } = useMe(), router = useRouter();
  const mine = useQuery({ queryKey: ['me', uid, 'check'], queryFn: () => got(supabase.from('verifications').select('status, note').eq('user_id', uid!).maybeSingle()) as Promise<Mine | null>, staleTime: 0 });
  const email = useQuery({ queryKey: ['me', uid, 'email'], queryFn: () => got(supabase.rpc('my_email')) as Promise<string> }), photo = usePerson(uid!).data?.photos[0];
  const [pose, setPose] = useState(() => POSES[Math.floor(Math.random() * POSES.length)]!), [uri, setUri] = useState(''), [err, setErr] = useState(''), [blocked, setBlocked] = useState(false), [again, setAgain] = useState(false), [note, setNote] = useState('');
  const next = () => (onboarded && router.canGoBack() ? router.back() : router.replace(onboarded ? '/home' : '/setup/prompts'));
  const take = async () => { setErr(''); try { const u = await pickPhoto(true); if (u) setUri(u); } catch (e) { if (e instanceof NoCamera) setBlocked(true); else setErr('The camera didn’t open. Try again.'); } };
  const send = async () => {
    setErr('');
    try {
      const path = await uploadSelfie(uid!, uri);
      await supabase.from('verifications').delete().eq('user_id', uid!); // only removes one that wasn't approved
      const { error } = await supabase.from('verifications').insert({ user_id: uid, path, pose });
      if (error) throw error;
      setUri(''); setAgain(false); await Promise.all([mine.refetch(), refresh()]);
    } catch { setErr('That didn’t send. Try again.'); }
  };
  if (blocked) return <EmptyState state="noCamera" on={{ openSettings: () => { setBlocked(false); void Linking.openSettings(); } }} />;
  if (uri) return (
    <Page back={false} bar="Looks good?" foot={<><Err>{err}</Err><Button label="Send it" onPress={send} /><Button kind="plain" label="Take it again" onPress={take} /></>}>
      <Image source={uri} contentFit="cover" cachePolicy="none" style={{ width: '100%', height: 400, borderRadius: 36 }} accessibilityLabel="Your selfie" />
      {['Your whole face is showing', `The pose: ${pose.toLowerCase()}`, 'No sunglasses, no filter'].map((t) => <View key={t} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Icon name="check" size={20} color={c.hot} line={2.6} /><P bold>{t}</P></View>)}
    </Page>
  );
  if (me?.verified) return (
    <Page bg={c.pine} foot={<Button label="Keep going" onPress={next} />}>
      <View style={{ height: 90 }} />
      <View style={{ alignSelf: 'center' }}><PrivatePhoto bucket="photos" path={photo?.path} label="Your photo" style={{ width: 210, height: 250, borderRadius: 56, borderWidth: 5, borderColor: c.gold }} /><View style={{ position: 'absolute', right: -14, bottom: -14, width: 70, height: 70, borderRadius: 24, borderWidth: 6, borderColor: c.pine, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={40} color={c.onGold} line={2.6} /></View></View>
      <View style={{ height: 24 }} /><Title size={66} center color={c.onDark}>Certified tiger.</Title><P center color={c.onDark}>Your matches see a gold check beside your name. Your selfie is deleted.</P>
    </Page>
  );
  if (mine.data?.status === 'pending' && !again) return (
    <Page hero={<Scene name="look" tall={400} style={{ borderBottomLeftRadius: 38, borderBottomRightRadius: 38 }} />} foot={<>{note ? <P dim center>{note}</P> : null}<Button label={onboarded ? 'Done' : 'Next: your prompts'} onPress={next} /><Button kind="plain" icon="bell" label="Tell me when it’s done" onPress={async () => setNote(await turnOnAlerts())} /></>}>
      <Title>A real person is looking.</Title><P dim>Someone on our team compares your selfie with your photos. It usually takes a few hours. Keep going while you wait.</P>
    </Page>
  );
  if (mine.data?.status === 'rejected' && !again) return (
    <Page back bar="Verify" foot={<><Err>{err}</Err><Button label="Try again" onPress={() => setAgain(true)} /></>}>
      <Scene name="dark" width={346} tall={160} style={{ borderRadius: 30, alignSelf: 'center' }} /><Title size={50}>We couldn’t tell.</Title><P dim>It happens. {mine.data.note ?? 'We couldn’t match your selfie to your photo.'}</P>
      <Lines><Line icon="sun" title="Face a window or a lamp" /><Line icon="eye" title="Hold the phone at eye level" /><Line icon="pen" title="Update your main photo if you look different now" onPress={() => router.push('/setup/photos')} /></Lines>
    </Page>
  );
  const done = <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" color={c.onDark} line={2.6} /></View>;
  return (
    <Page back bar="Verify" foot={<><Err>{err}</Err><Button icon="cam" label="Take my selfie" onPress={take} /><Tap center label="Do it later" onPress={next} /></>}>
      <Title>Real people <Gold>only.</Gold></Title><P dim>Three quick checks. You need all three before match day.</P>
      <Row title="Dal email" note={email.data ?? ' '} right={done} /><Row title="18 or older" note="You confirmed this" right={done} />
      <View style={{ borderRadius: 24, backgroundColor: c.gold, padding: 18, gap: 4 }}>
        <P bold color={c.onGold}>A quick selfie: {pose.toLowerCase()}</P><P color={c.onGold}>To check your photos are you</P>
        <Tap label="New pose" color={c.onGold} icon="swap" onPress={() => setPose(POSES[(POSES.indexOf(pose) + 1) % POSES.length]!)} />
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}><Icon name="shield" color={c.hot} /><View style={{ flex: 1 }}><P dim>Matches never see your selfie. We delete it within 24 hours. No face software. We never ask for your DalCard or passport.</P></View></View>
    </Page>
  );
}
