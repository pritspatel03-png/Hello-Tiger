import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useCounts, usePerson } from '@/lib/data';
import { small } from '@/lib/files';
import { useMe } from '@/lib/me';
import { PrivatePhoto } from '@/lib/Private';
import { c, font, Icon, Line, Page, look, Title } from '@/lib/ui';

export default function You() {
  const router = useRouter(), { me, uid } = useMe(), n = useCounts(uid).data, photo = usePerson(uid!).data?.photos[0], s = (x?: number) => (x === undefined ? ' ' : String(x));
  return (
    <Page>
      <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
        <PrivatePhoto bucket="photos" path={small(photo?.path)} label="Your photo" style={{ width: 112, height: 132, borderRadius: 32 }} />
        <View style={{ flex: 1 }}><Title size={38}>{me?.first_name}</Title><Text style={{ fontFamily: font.body, fontSize: 16, color: c.sand, marginTop: 2, marginBottom: 10 }}>{me?.faculty}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/edit-profile')} style={{ alignSelf: 'flex-start', height: 46, paddingHorizontal: 16, borderWidth: 2, borderColor: c.edge, borderRadius: 15, justifyContent: 'center' }}><Text style={{ fontFamily: font.bold, fontSize: 15, color: c.cream }}>Edit profile</Text></Pressable></View>
      </View>
      <Pressable accessibilityRole="button" onPress={() => router.push('/profile')} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 54, paddingHorizontal: 18, borderRadius: 20, backgroundColor: c.gold }}><Text style={{ fontFamily: font.heavy, flexShrink: 1, fontSize: 17, color: c.onGold }}>See what your match sees</Text><Icon name="eye" size={22} color={c.onGold} /></Pressable>
      <View style={{ marginTop: -2 }}>
        <Line slim icon="pen" title="Prompts" note={`${s(n?.prompts)} of 3 written`} onPress={() => router.push('/setup/prompts')} />
        <Line slim icon="cards" title="Quiz answers" note={`${s(n?.answers)} of 20, open until Feb 10`} onPress={() => router.push('/setup/quiz')} />
        <Line slim icon="music" title="Music" note={n?.songs ? `${n.songs} ${n.songs === 1 ? 'song' : 'songs'} from Spotify` : 'Add up to three songs'} onPress={() => router.push('/music')} />
        <Line slim icon="clock" title="Free times" note={`${me?.free_slots.length ?? 0} ${me?.free_slots.length === 1 ? 'window' : 'windows'}`} onPress={() => router.push('/setup/free')} />
        <Line slim icon="bell" title="Alerts" note="Match day and messages" onPress={() => router.push('/alert-settings')} />
        <Line slim icon="shield" title="Safety" note="Rules, help, blocked people" onPress={() => router.push('/safety')} />
        <Line slim icon="lock" title="Account" note="Password, devices, log out" onPress={() => router.push('/account')} />
        <Line slim icon="eye" title="Privacy and your data" note="Download or delete" onPress={() => router.push('/privacy')} />
        <Line slim icon="sun" title="Look" note={look === 'butter' ? 'Butter' : 'Midnight gold'} onPress={() => router.push('/look')} />
      </View>
    </Page>
  );
}
