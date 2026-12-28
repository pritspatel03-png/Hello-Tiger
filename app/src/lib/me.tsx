import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { forgetPhone } from './checkin';
import { getAccess, onLogin } from './login';
import { supabase } from './supabase';

export type Me = {
  uid: string; first_name: string; faculty: string; year: string; verified: boolean; status: 'active' | 'paused' | 'suspended' | 'banned'; suspended_until: string | null;
  gender: string | null; wants: string[]; hoping_for: string | null; contact: string | null; free_slots: number[]; birth_date: string | null; alerts: string[];
} | null;
type State = { loading: boolean; uid: string | null; me: Me; onboarded: boolean; error: unknown; refresh: () => Promise<void> };

const Ctx = createContext<State>(null!);
export const useMe = () => useContext(Ctx);

export async function loadMe(uid: string): Promise<Me> {
  const { data, error } = await supabase.from('profiles').select('first_name, faculty, year, verified, status, suspended_until, private_details(gender, wants, hoping_for, contact, free_slots, birth_date, alerts)').eq('id', uid).maybeSingle();
  if (error) throw error;
  if (!data?.private_details) return null;
  const { private_details, ...profile } = data;
  return { uid, ...profile, ...(private_details as unknown as Omit<NonNullable<Me>, 'uid' | keyof typeof profile>) }; // one row each, though the types say a list
}

export function MeProvider({ children }: { children: ReactNode }) {
  const [uid, setUid] = useState<string | null | undefined>(undefined), [offline, setOffline] = useState<unknown>(null), cache = useQueryClient();
  const wake = useCallback(async () => { try { setOffline(null); if (!(await getAccess())) setUid(null); } catch (e) { setOffline(e); } }, []);
  useEffect(() => {
    // logged out: the plan reminder and the friend's number go too
    const off = onLogin((id) => { setUid(id); if (!id) void forgetPhone(); });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- find out once whether someone is logged in
    void wake();
    return off;
  }, [wake]);
  const q = useQuery({ queryKey: ['me', uid], queryFn: () => loadMe(uid!), enabled: !!uid });
  const refresh = useCallback(async () => { if (uid === undefined) return wake(); await cache.refetchQueries({ queryKey: ['me', uid] }); }, [cache, uid, wake]);
  const me = q.data ?? null, error = uid === undefined ? offline : q.data === undefined ? q.error : null;
  // setup is finished once the last step, free times, is saved
  const value = useMemo(() => ({ loading: !error && (uid === undefined || (!!uid && q.data === undefined)), uid: uid ?? null, me, onboarded: !!me?.free_slots.length, error, refresh }), [error, uid, q.data, me, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
