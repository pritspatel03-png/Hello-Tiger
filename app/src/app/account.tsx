import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { got } from '@/lib/data';
import { login } from '@/lib/login';
import { useMe } from '@/lib/me';
import { supabase } from '@/lib/supabase';
import { Button, Line, Lines, Page, Title } from '@/lib/ui';

export default function Account() {
  const router = useRouter(), { uid, me } = useMe(), email = useQuery({ queryKey: ['me', uid, 'email'], queryFn: () => got(supabase.rpc('my_email')) as Promise<string> }).data, n = useQuery({ queryKey: ['devices'], queryFn: login.devices }).data?.devices.length;
  return (
    <Page back bar="Account" foot={<Button kind="plain" label="Log out" onPress={() => router.push('/log-out')} />}>
      <Title size={52}>Keys and locks.</Title>
      <Lines>
        <Line icon="chat" title="Dal email" note={email ? `${email}. This can’t be changed.` : ' '} />
        <Line icon="lock" title="Password" note="Change it any time" onPress={() => router.push('/forgot')} />
        <Line icon="check" title={me?.verified ? 'Verified' : 'Not verified yet'} note={me?.verified ? 'Email, age and selfie done' : 'Your selfie is the last step'} onPress={() => router.push('/setup/selfie')} />
        <Line icon="phone" title="Where you’re logged in" note={n ? `${n} device${n === 1 ? '' : 's'}` : ' '} onPress={() => router.push('/devices')} />
        <Line icon="down" title="Download or delete" note="Your data, your call" onPress={() => router.push('/privacy')} />
      </Lines>
    </Page>
  );
}
