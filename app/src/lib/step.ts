import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { cache } from './cache';
import { useMe } from './me';

// Each setup page saves, then goes to the next one. Opened again later for editing, it goes back instead.
export function useStep(next: Href) {
  const router = useRouter(), { uid, onboarded, refresh } = useMe();
  const [err, setErr] = useState('');
  const save = async (work: () => Promise<{ error: unknown } | void>) => {
    setErr('');
    try {
      const r = await work();
      if (r?.error) throw r.error;
      await Promise.all([refresh(), cache.invalidateQueries({ queryKey: ['mine'] }), cache.invalidateQueries({ queryKey: ['person', uid] })]);
      if (onboarded && router.canGoBack()) router.back(); else router.replace(next);
    } catch { setErr('That didn’t save. Check it and try again.'); }
  };
  return { save, err, setErr, onboarded };
}
