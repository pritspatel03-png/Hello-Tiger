import { useQuery } from '@tanstack/react-query';
import { cache } from './cache';
import { got } from './data';
import { supabase } from './supabase';
import type { Slot } from './week';

export const LEVELS = [null, 'free_times', 'everything'];
export const useMyWeek = () => useQuery({ queryKey: ['week', 'mine'], queryFn: () => got(supabase.rpc('my_week')) as Promise<Slot[]> });
export const useTheirWeek = (mid?: string) => useQuery({ queryKey: ['week', mid], enabled: !!mid, queryFn: () => got(supabase.rpc('match_week', { mid })) as Promise<Slot[]> });
/** Who sees my week right now, and how much, until Sunday. Only people I picked. */
export const useShares = (uid: string) => useQuery({ queryKey: ['week', 'share'], queryFn: () => got(supabase.from('calendar_shares').select('viewer, level').eq('owner', uid).gt('expires_at', new Date().toISOString()).limit(200)) as Promise<{ viewer: string; level: string }[]> });
export async function setShare(uid: string, viewers: string[], level: number) {
  // the old one always ends first, so a change that fails shares nothing
  const gone = await supabase.from('calendar_shares').delete().eq('owner', uid).in('viewer', viewers);
  if (gone.error) throw gone.error;
  let failed: unknown;
  if (level) {
    const end = new Date(); end.setDate(end.getDate() + ((7 - end.getDay()) % 7)); end.setHours(23, 59, 0, 0);
    failed = (await supabase.from('calendar_shares').insert(viewers.map((viewer) => ({ owner: uid, viewer, level: LEVELS[level], expires_at: end.toISOString() })))).error;
  }
  await cache.invalidateQueries({ queryKey: ['week', 'share'] });
  if (failed) throw failed;
}
export const weekChanged = () => cache.invalidateQueries({ queryKey: ['week'] });
