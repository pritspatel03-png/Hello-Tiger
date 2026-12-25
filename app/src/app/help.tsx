import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { getFriend, saveFriend, type Friend } from '@/lib/checkin';
import { DAL_SECURITY } from '@/lib/quiz';
import { Button, c, Err, Field, Icon, P, Line, Page, Row, Title, Urgent } from '@/lib/ui';

export default function Help() {
  const router = useRouter(), [friend, setFriend] = useState<Friend | null>(null), [edit, setEdit] = useState<Friend>({ name: '', phone: '' }), [err, setErr] = useState('');
  useEffect(() => { void getFriend().then(setFriend); }, []);
  const open = (url: string) => void Linking.openURL(url).catch(() => setErr('This device can’t do that. Use your phone app.'));
  const save = async () => {
    const f = { name: edit.name.trim(), phone: edit.phone.replace(/[^\d+]/g, '') };
    if (!f.name || f.phone.length < 7) return setErr('Add a name and a full number.');
    await saveFriend(f); setFriend(f); setErr('');
  };
  const phone = <Icon name="phone" color={c.cream} />;
  return (
    <Page back bar="Get help now" title="Who do you need?">
      <Urgent title="911" note="Danger right now" onPress={() => open('tel:911')} />
      {DAL_SECURITY ? <Row title="Dal Security" note={DAL_SECURITY} right={phone} onPress={() => open(`tel:${DAL_SECURITY.replace(/[^\d+]/g, '')}`)} /> : null}
      {friend ? (
        <>
          <Row title={`Call ${friend.name}`} note="The friend you picked" right={phone} onPress={() => open(`tel:${friend.phone}`)} />
          <Row title={`Text ${friend.name}`} note="Opens a message, you press send" onPress={() => open(`sms:${friend.phone}?body=${encodeURIComponent('Can you call me right now? I’m on a date and I want to leave.')}`)} />
          <Button kind="plain" label="Pick someone else" onPress={() => { setEdit(friend); setFriend(null); }} />
        </>
      ) : (
        <>
          <Title size={24}>Pick a friend</Title><P dim small>Saved on this phone only. We never see it.</P>
          <Field label="Name" value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} maxLength={40} />
          <Field label="Phone number" value={edit.phone} onChangeText={(phone) => setEdit({ ...edit, phone })} keyboardType="phone-pad" maxLength={20} />
          <Button kind="plain" label="Save" onPress={save} />
        </>
      )}
      <Err>{err}</Err>
      <Line icon="flag" title="Report what happened" note="Open the chat and tap Report. A person reads every one." onPress={() => router.push('/chat')} />
    </Page>
  );
}
