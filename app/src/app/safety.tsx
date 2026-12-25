import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { c, font, Line, P, Page, Title, Urgent } from '@/lib/ui';

const RULES = ['Meet somewhere public and busy.', 'Tell a friend where you’ll be.', 'Get yourself there and home.', 'You can leave any time. No reason needed.'];

export default function Safety() {
  const router = useRouter();
  return (
    <Page back bar="Safety">
      <Urgent title="I need help now" onPress={() => router.push('/help')} />
      <Title size={36}>First date rules</Title>
      {RULES.map((t, i) => (
        <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: font.title, fontSize: 18, lineHeight: 26, color: c.hot }}>{i + 1}</Text></View>
          <View style={{ flex: 1 }}><P bold>{t}</P></View>
        </View>
      ))}
      <View>
        <Line icon="flag" title="Report someone" note="Open the chat and tap the flag. A person reads every one." onPress={() => router.push('/chat')} />
        <Line icon="x" title="Blocked people" note="They can’t see or match with you" onPress={() => router.push('/blocked')} />
        <Line icon="phone" title="Fake call" note="A reason to leave" onPress={() => router.push('/fakecall')} />
        <Line icon="shield" title="Safety check-in" note="Pick the friend you’d call" onPress={() => router.push('/help')} />
      </View>
      <P dim small>We check a Dal email and a selfie, not character. Nobody here can see your location.</P>
    </Page>
  );
}
