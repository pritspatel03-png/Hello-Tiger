import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { clearCheckin, getCheckin, type Checkin } from '@/lib/checkin';
import { clock, weekday } from '@/lib/time';
import { Button, P, Page, Title } from '@/lib/ui';

export default function CheckinScreen() {
  const router = useRouter(), [x, setX] = useState<Checkin | null | undefined>();
  useEffect(() => { void getCheckin().then(setX); }, []);
  const fine = () => { void clearCheckin(); if (x) router.replace({ pathname: '/feedback', params: { id: x.match, name: x.name } }); else router.back(); };
  if (x === undefined) return <Page back>{null}</Page>;
  return (
    <Page back close foot={<><Button tall={84} label="Yes, having fun" onPress={fine} /><Button tall={72} kind="plain" icon="phone" label="Fake me a phone call" onPress={() => router.push('/fakecall')} /><Button tall={72} kind="danger" icon="shield" label="I need help" onPress={() => router.push('/help')} />
      <P dim small center>We don’t watch this screen or message anyone for you. In danger, call 911.</P></>}>
      <View style={{ height: 44 }} />{x && <P bold dim>{weekday(new Date(x.at))}, {clock(new Date(x.at))}</P>}
      <Title size={70}>{x ? `All good with ${x.name}?` : 'All good?'}</Title><P dim>Only you can see this screen.</P>
    </Page>
  );
}
