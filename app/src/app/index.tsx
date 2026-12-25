import { Redirect } from 'expo-router';
import { useMe } from '@/lib/me';

export default function Start() {
  const { uid, me, onboarded } = useMe();
  if (!uid) return <Redirect href="/welcome" />;
  if (onboarded) return <Redirect href="/home" />;
  return <Redirect href={!me ? '/setup/age' : !me.gender ? '/setup/prefs' : '/setup/photos'} />;
}
