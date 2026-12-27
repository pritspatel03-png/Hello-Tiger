import { useAudioPlayer } from 'expo-audio';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '@/empty/EmptyState';
import { usePerson, useShow } from '@/lib/data';
import { link } from '@/lib/files';
import { useMe } from '@/lib/me';
import { PrivatePhoto } from '@/lib/Private';
import { Song } from '@/lib/song';
import { Button, c, font, Icon, Page, Shade, Skeleton, Square, Tap, Title } from '@/lib/ui';

/** What your match sees, first blurry and then clear */
export default function Profile() {
  const router = useRouter(), safe = useSafeAreaInsets(), { me, uid } = useMe(), q = usePerson(uid!), show = useShow(q, 'noPhotos', q.data && !q.data.photos.length), player = useAudioPlayer(null), [blurry, setBlurry] = useState(false), p = q.data, main = p?.photos[0];
  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => void q.refetch() }} />;
  const play = async (path: string) => { const url = await link('voice', path); if (url) { player.replace(url); player.play(); } };
  return (
    <Page hero={<View style={{ height: 430, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: 'hidden', backgroundColor: '#4a2a10' }}>
      <StatusBar style="light" />
      {main && <PrivatePhoto key={String(blurry)} bucket={blurry ? 'blurs' : 'photos'} path={blurry ? main.blur_path : main.path} soft={blurry ? undefined : main.blur_path} blur={blurry ? 8 : 0} label={blurry ? 'Your photo, blurry' : 'Your photo'} style={{ width: '100%', height: '100%' }} />}
      <Shade />
      <View style={{ position: 'absolute', left: 22, right: 22, top: safe.top + 10, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Square solid icon="back" label="Back" ink={c.onDark} onPress={() => router.back()} />
        <Pressable accessibilityRole="button" onPress={() => setBlurry(!blurry)} style={{ height: 46, borderRadius: 15, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: '#14110a' }}><Text style={{ fontFamily: font.bold, fontSize: 15, color: c.onDark }}>{blurry ? 'See it clear' : 'See it blurry'}</Text></Pressable>
      </View>
      <View style={{ position: 'absolute', left: 22, right: 22, bottom: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Title size={46} color={c.onDark}>{me?.first_name}</Title>{me?.verified && <View accessible accessibilityLabel="Verified" style={{ width: 32, height: 32, borderRadius: 11, backgroundColor: '#ffc233', alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={20} color="#241a05" line={2.6} /></View>}</View>
        <Text style={{ fontFamily: font.semi, fontSize: 16, color: c.onDark }}>{me?.faculty}, {me?.year} year</Text>
      </View>
    </View>} foot={<Button icon="pen" label="Edit profile" onPress={() => router.push('/edit-profile')} />}>
      {show === 'loading' ? <Skeleton height={70} /> : p!.prompts.map((x) => <View key={x.slot} style={{ minHeight: 70, borderRadius: 24, backgroundColor: c.card, paddingHorizontal: 18, paddingVertical: 12 }}><Text style={{ fontFamily: font.semi, fontSize: 14, color: c.sand }}>{x.question}</Text><Text style={{ fontFamily: font.heavy, fontSize: 18, lineHeight: 25, color: c.cream }}>{x.answer}</Text>{x.voice_path && <Tap icon="play" label="Hear it" onPress={() => play(x.voice_path!)} />}</View>)}
      {!blurry && p?.photos.slice(1).map((x, i) => <PrivatePhoto key={x.slot} bucket="photos" path={x.path} soft={x.blur_path} label={`Your photo ${i + 2}`} style={{ width: '100%', aspectRatio: 4 / 5, borderRadius: 30 }} />)}
      {p?.songs.map((x) => <Song key={x} song={x} />)}
    </Page>
  );
}
