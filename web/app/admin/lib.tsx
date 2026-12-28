'use client';
import { createClient } from '@supabase/supabase-js';
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

// Every read and write is a database function that checks the admins table and two-step login itself, or one of our own routes that asks one first.
// The short key is kept in memory only: close or reload the tab and you're out.
let key = { access: '', until: 0 }, ended = () => {};
export const onEnd = (f: () => void) => { ended = f; };
export const forget = () => { key = { access: '', until: 0 }; };
export class Bad extends Error { constructor(say: string, public status: number) { super(say); } }
type Said = { error?: string; access?: string; expires_in?: number; link?: string; ticket?: string; here?: string; devices?: Device[] };
export type Device = { id: string; device: string; last_used_at: string };
const post = async (path: string, body: object, access: string) => {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(access && { Authorization: 'Bearer ' + access }) }, body: JSON.stringify(body) }).catch(() => { throw new Bad('No connection. Try again.', 0); });
  const d = await r.json().catch(() => ({})) as { error?: string };
  if (!r.ok) throw new Bad(d.error ?? 'Something went wrong. Try again.', r.status);
  return d;
};
/** Login things */
export const say = async (action: string, body: object = {}) => {
  const d = await post('/api/login/' + action, body, key.access) as Said;
  if (d.access) key = { access: d.access, until: Date.now() + (d.expires_in! - 60) * 1000 };
  return d;
};
let renewing: Promise<unknown> | undefined;
const token = async () => {
  if (typeof window === 'undefined') return '';
  if (Date.now() > key.until) await (renewing ??= say('refresh').catch((e) => { if ((e as Bad).status === 401) { forget(); ended(); } throw e; }).finally(() => { renewing = undefined; }));
  return key.access;
};
export const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://localhost:54321', process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'missing', { accessToken: token });
/** A database function. Its own sentences (P0001) are for people; anything else is not */
export const call = async <T,>(fn: string, args?: object): Promise<T> => {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Bad(error.code === 'P0001' && error.message !== 'not available' ? error.message : error.message === 'not available' ? 'That can’t be done now. Log in again if it keeps happening.' : 'Something went wrong. Try again.', 400);
  return data as T;
};
/** The steps that end in an email or a file */
export const api = async <T,>(action: string, body: object) => await post('/api/admin/' + action, body, await token()) as T;
export const tellPhones = async () => await post('/api/push', {}, await token()) as { sent: number; emailed: number; emailsOf: number | null };
/** Links to private files. They last a minute, so they are made when a page opens */
export const links = async (bucket: string, paths: string[]) => paths.length ? new Map((await db.storage.from(bucket).createSignedUrls(paths, 60)).data?.map((x) => [x.path, x.signedUrl])) : new Map<string | null, string>();
export const dropSelfie = (path: string) => db.storage.from('selfies').remove([path]);

export type Stats = Record<'verified' | 'reports' | 'photos' | 'selfies' | 'events' | 'requests' | 'waiting' | 'released', number> & { closed: boolean; closed_message: string | null; oldest_report: string | null };
export const Shell = createContext<{ stats: Stats; refresh: () => Promise<void> }>(null!);

/** Loads when the page opens and when `on` changes. Old data stays while new data loads. */
export function useLoad<T>(load: () => Promise<T>, on: unknown = '') {
  const [s, set] = useState<{ data?: T; error?: string }>({}), last = useRef(load), turn = useRef(0);
  useEffect(() => { last.current = load; });
  const reload = useCallback(async () => {
    const mine = ++turn.current; // only the newest answer counts, so a slow old search can't replace a new one
    try { const data = await last.current(); if (mine === turn.current) set({ data }); } catch (e) { if (mine === turn.current) set((x) => ({ ...x, error: (e as Error).message })); }
  }, []);
  useEffect(() => { void reload(); }, [reload, on]);
  return { ...s, reload, set: (data: T) => set({ data }) };
}
/** Runs one press at a time and says how it went */
export function useRun() {
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState({ text: '', bad: false }), { refresh } = use(Shell);
  const run = async (work: () => Promise<string | void>) => {
    if (busy) return; setBusy(true); setMsg({ text: '', bad: false });
    try { const text = (await work()) ?? ''; setMsg({ text, bad: false }); void refresh(); } catch (e) { setMsg({ text: (e as Error).message, bad: true }); }
    setBusy(false);
  };
  return { busy, run, msg, setMsg };
}
export const Msg = ({ msg, rest }: { msg: { text: string; bad: boolean }; rest?: ReactNode }) => <div className={'say' + (msg.bad ? ' bad' : '')} role={msg.bad ? 'alert' : 'status'}>{msg.text || rest}</div>;

export function Wait({ of: { data, error, reload }, children }: { of: { data?: unknown; error?: string; reload: () => void }; children: () => ReactNode }) {
  if (data !== undefined) return <>{error && <p className="say bad" role="alert">{error}</p>}{children()}</>;
  return error ? <div className="oops"><p role="alert">{error}</p><button className="plain" onClick={reload}>Try again</button></div> : <div className="wait" role="status" aria-label="Loading"><i /><i /><i /></div>;
}
export const Empty = ({ art, bg, title, text, children }: { art: string; bg: string; title: string; text: string; children?: ReactNode }) => (
  <div className="empty"><Scene name={art} bg={bg} /><div><h2>{title}</h2><p>{text}</p><div className="row">{children}</div></div></div>
);
// eslint-disable-next-line @next/next/no-img-element -- a moving drawing, nothing to resize
export const Scene = ({ name, bg }: { name: string; bg: string }) => <img className="scene" src={`/scenes/admin/${name}.svg`} alt="" style={{ background: bg }} />;
/** For what can't be undone: the first press only asks */
export function Sure({ label, sure, onYes, disabled, className = 'danger' }: { label: string; sure: string; onYes: () => void; disabled?: boolean; className?: string }) {
  const [on, setOn] = useState(false);
  return <button type="button" className={className + (on ? ' sure' : '')} disabled={disabled} onBlur={() => setOn(false)} onClick={() => { if (on) onYes(); setOn(!on); }}>{on ? sure : label}</button>;
}
/** The reason goes in the log and sometimes to the person, so it can't be empty */
export function useReason() {
  const [why, setWhy] = useState('');
  return { why, setWhy, need: () => { if (why.trim().length >= 3) return why.trim(); document.getElementById('why')?.focus(); throw new Bad('Write your reason first. It goes in the log.', 400); } };
}
export const Reason = ({ r, label }: { r: { why: string; setWhy: (t: string) => void }; label: string }) => <label>{label}<textarea id="why" value={r.why} onChange={(e) => r.setWhy(e.target.value)} maxLength={300} /></label>;

export const user = (n: number | null) => (n === null ? 'Gone' : 'User ' + String(n).padStart(4, '0'));
/** Opening a person is logged with this. Set by whatever link was pressed */
export const opening = { why: '' };
export const Person = ({ n, why, children }: { n: number | null; why: string; children?: ReactNode }) => n === null ? <>Deleted account</> : <a href={'#users/' + n} onClick={() => { opening.why = why; }}>{children ?? user(n)}</a>;
const ZONE = 'America/Halifax', day = (t: string | number) => new Date(t).toLocaleDateString('en-CA', { timeZone: ZONE });
export const date = (t: string) => { const d = day(t); return d === day(Date.now()) ? 'Today' : d === day(Date.now() - 86400_000) ? 'Yesterday' : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: ZONE }); };
export const time = (t: string) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: ZONE });
export const age = (t: string) => { const m = Math.max(0, Math.floor((Date.now() - Date.parse(t)) / 60_000)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} d`; };
export const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
