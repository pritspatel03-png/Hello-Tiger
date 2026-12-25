'use client';
import { createClient } from '@supabase/supabase-js';
import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { match, type Student } from '@/lib/match';

// Every read and write here is a database function that checks the admins table and two-step login itself.
// The short key is kept in memory only: close or reload the tab and you're out.
let key = { access: '', until: 0 };
const say = async (action: string, body: object = {}) => {
  const r = await fetch('/api/login/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key.access && { Authorization: 'Bearer ' + key.access }) }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({})) as { error?: string; access?: string; expires_in?: number; link?: string };
  if (!r.ok) throw new Error(d.error ?? 'Something went wrong');
  if (d.access) key = { access: d.access, until: Date.now() + (d.expires_in! - 60) * 1000 };
  return d;
};
let renewing: Promise<unknown> | undefined;
const token = async () => { if (typeof window === 'undefined') return ''; if (Date.now() > key.until) await (renewing ??= say('refresh').finally(() => { renewing = undefined; })); return key.access; };
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://localhost:54321', process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'missing', { accessToken: token });

type Stats = Record<'people' | 'verified' | 'selfies' | 'reports' | 'interest' | 'waiting' | 'released', number>;
type Day = { steps: number[]; form: Record<'yes' | 'maybe' | 'confirmed' | 'iphone' | 'android', number>; no: number; events: number; oldest_report: string | null };
type Selfie = { user_id: string; first_name: string; path: string; pose: string; photo: string | null; urls?: string[] };
type Report = { id: string; about_name: string | null; reason: string; details: string | null; messages: { kind: string; body: string; url?: string }[]; created_at: string };
type Event = { id: string; title: string; place: string; starts_at: string; link: string | null; approved_at: string | null };
type Feedback = { outcome: string; note: string | null };
type Log = { action: string; reason: string; created_at: string };
type Pair = ReturnType<typeof match>[number];
const TABS = ['Today', 'Reports', 'Selfie checks', 'Match run', 'Events', 'Audit log'];
const STEPS = ['Got a code', 'Finished age and rules', 'Added photos', 'Wrote prompts', 'Finished 20 questions'];
const ago = (t: string) => { const h = Math.floor((Date.now() - Date.parse(t)) / 3600_000); return h < 1 ? 'Just now' : h < 24 ? `${h} h ago` : `${Math.floor(h / 24)} d ago`; };

const Empty = ({ art, title, text, children }: { art: string; title: string; text: string; children?: ReactNode }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <div className="empty"><img src={`/scenes/${art}.svg`} alt="" /><div><h2>{title}</h2><p>{text}</p>{children}</div></div>
);

export default function Admin() {
  const [step, setStep] = useState<'login' | 'code' | 'in'>('login');
  const [qr, setQr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState('');
  const [tab, setTab] = useState('Today');
  const [stats, setStats] = useState<Stats>();
  const [day, setDay] = useState<Day>();
  const [selfies, setSelfies] = useState<Selfie[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [open, setOpen] = useState(0);
  const [why, setWhy] = useState('');
  const [events, setEvents] = useState<Event[]>([]);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [log, setLog] = useState<Log[]>([]);
  const [run, setRun] = useState<{ pairs: Pair[]; counts: number[]; people: number; blocked: number }>();
  const [typed, setTyped] = useState('');
  const [close, setClose] = useState('');

  const go = async (work: () => Promise<string | void>) => {
    setBusy(true); setMsg('');
    try { setMsg((await work()) ?? ''); } catch (e) { setMsg((e as { message?: string }).message ?? 'Something went wrong'); }
    setBusy(false);
  };
  const call = async <T,>(fn: string, args?: object): Promise<T> => { const { data, error } = await db.rpc(fn, args); if (error) throw error; return data as T; };
  const signed = async (bucket: string, path: string) => (await db.storage.from(bucket).createSignedUrl(path, 60)).data?.signedUrl;

  const load = useCallback(async () => {
    setStats(await call<Stats>('admin_stats'));
    if (tab === 'Today') { setDay(await call<Day>('admin_today')); setFeedback(await call<Feedback[]>('admin_feedback')); }
    if (tab === 'Selfie checks') {
      const rows = await call<Selfie[]>('admin_selfies');
      if (rows[0]) rows[0].urls = [await signed('selfies', rows[0].path), rows[0].photo ? await signed('photos', rows[0].photo) : ''].map((u) => u ?? ''); // one person at a time, links last a minute
      setSelfies(rows);
    }
    if (tab === 'Reports') {
      const rows = await call<Report[]>('admin_reports');
      for (const r of rows) for (const m of r.messages) if (m.kind === 'voice') m.url = await signed('voice', m.body.split(' ')[0]);
      setReports(rows); setOpen(0);
    }
    if (tab === 'Events') setEvents(await call<Event[]>('admin_events'));
    if (tab === 'Audit log') setLog(await call<Log[]>('admin_history'));
    setLoaded(tab);
  }, [tab]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reload when the tab changes
  useEffect(() => { if (step === 'in') void go(load); }, [step, load]);

  const login = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void go(async () => {
      key = { access: '', until: 0 };
      await say('password', { email: f.get('email'), password: f.get('password'), device: 'Admin page' });
      await say('two-step-start').then((d) => setQr(d.link ?? ''), () => setQr('')); // refused once two-step is set up
      setStep('code');
    });
  };
  const verify = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const code = String(new FormData(e.currentTarget).get('code')); void go(async () => { await say('two-step', { code }); setStep('in'); }); };
  const out = () => void go(async () => { await say('logout').catch(() => {}); key = { access: '', until: 0 }; setStep('login'); });

  const decide = (s: Selfie, ok: boolean, reason: string) => void go(async () => { await call('admin_verify', { who: s.user_id, ok, reason }); await db.storage.from('selfies').remove([s.path]); await load(); return 'Saved. Selfie erased.'; });
  const closeReport = (r: Report, action: string) => void go(async () => { if (why.trim().length < 3) return 'Write your reason first. It goes in the log.'; await call('admin_close_report', { rid: r.id, action, reason: why.trim() }); setWhy(''); await load(); });
  const practise = () => void go(async () => {
    const input = await call<{ students: Student[]; blocked: [string, string][]; crushes: [string, string][] }>('admin_match_input');
    const pairs = match(input.students, input.blocked, input.crushes), count = new Map(input.students.map((s) => [s.id, 0])), bad = new Set(input.blocked.flatMap(([a, b]) => [a + b, b + a]));
    for (const p of pairs) for (const u of [p.a, p.b]) count.set(u, count.get(u)! + 1);
    setRun({ pairs, people: input.students.length, counts: [0, 1, 2, 3].map((k) => [...count.values()].filter((c) => c === k).length), blocked: pairs.filter((p) => bad.has(p.a + p.b)).length });
  });
  const keep = () => void go(async () => { const n = await call<number>('admin_save_matches', { pairs: run!.pairs.map(({ a, b, reasons }) => ({ a, b, reasons })), reason: 'match run' }); setRun(undefined); await load(); return `Saved ${n} matches. Still hidden from everyone.`; });
  const release = () => void go(async () => {
    const n = await call<number>('admin_release', { reason: 'match day' }); setTyped(''); await load();
    const r = await fetch('/api/push', { method: 'POST', headers: { Authorization: 'Bearer ' + (await token()) } });
    if (!r.ok) return `Released ${n}. Alerts and emails failed to send.`;
    const p = (await r.json()) as { sent: number; emailed: number; emailsOf: number | null };
    return `Released ${n}. Alerts sent: ${p.sent}. Emails sent: ${p.emailed} of ${p.emailsOf ?? 'an unknown number'}.`;
  });
  const addEvent = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget, f = new FormData(form), t = (n: string) => String(f.get(n) ?? '').trim();
    void go(async () => { await call('admin_add_event', { title: t('title'), place: t('place'), starts_at: new Date(t('starts')).toISOString(), link: t('link'), reason: 'added by admin', about: t('about'), spot: t('spot'), rules: t('rules'), posted_by: t('by'), free: f.get('free') === 'on' }); form.reset(); await load(); });
  };
  const event = (ev: Event, ok: boolean) => void go(async () => { await call('admin_event', { eid: ev.id, ok, reason: ok ? 'approved' : 'removed' }); await load(); });

  if (step !== 'in') return (
    <main style={{ maxWidth: 420 }}>
      <h1>{step === 'login' ? 'Admin' : 'Two-step login'}</h1>
      {msg && <p className="err" role="alert">{msg}</p>}
      {step === 'login' ? (
        <form onSubmit={login} style={{ marginTop: 22 }}>
          <label>Dal email<input name="email" type="email" required autoComplete="username" /></label>
          <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
          <button disabled={busy}>Log in</button>
        </form>
      ) : (
        <form onSubmit={verify} style={{ marginTop: 22 }}>
          {qr && <><p>Scan this with an authenticator app, once.</p><div style={{ width: 220, padding: 10, background: '#fff', borderRadius: 18, marginBottom: 16 }}><QRCodeSVG value={qr} size={200} title="Two-step login QR code" /></div></>}
          <label>6-digit code<input name="code" inputMode="numeric" pattern="\d{6}" maxLength={6} required autoComplete="one-time-code" /></label>
          <button disabled={busy}>Continue</button>
        </form>
      )}
    </main>
  );

  const ready = loaded === tab && stats, report = reports[open], face = selfies[0], need = (stats?.reports ? 1 : 0) + (stats?.selfies ? 1 : 0) + (day?.events ? 1 : 0);
  const stage = !stats ? 0 : stats.released ? 4 : stats.waiting ? 3 : run ? 2 : 1;
  return (
    <div className="admin">
      <nav aria-label="Admin">
        <div className="mark">Hello <span>Tiger</span></div>
        {TABS.map((t) => <button key={t} aria-current={t === tab ? 'page' : undefined} onClick={() => { setTab(t); setMsg(''); setWhy(''); }}>{t}</button>)}
        <button onClick={out}>Log out</button>
        <p>Two-step login on. Everything you do here is logged.</p>
      </nav>
      <main aria-busy={busy}>
        {msg && <p className="err" role="alert">{msg}</p>}
        {!ready && !msg && <p className="soft">Loading</p>}

        {ready && tab === 'Today' && day && <>
          <h1>{['All quiet', 'One thing needs you', 'Two things need you', 'Three things need you'][need]}</h1>
          <div className="tiles">
            <button className={stats.reports ? 'hot' : ''} onClick={() => setTab('Reports')}><b>{stats.reports}</b><strong>reports waiting</strong><span>{day.oldest_report ? `Oldest: ${ago(day.oldest_report)}` : 'None open'}</span></button>
            <button onClick={() => setTab('Selfie checks')}><b>{stats.selfies}</b><strong>selfies to check</strong><span>Erased after 24 hours</span></button>
            <button onClick={() => setTab('Events')}><b>{day.events}</b><strong>events to check</strong><span>Sent in by students</span></button>
          </div>
          <h2 style={{ margin: '36px 0 14px' }}>Where people stop signing up</h2>
          {STEPS.map((s, i) => <div className="bar" key={s}><span>{s}</span><i><i style={{ width: `${day.steps[0] ? Math.min(100, (day.steps[i] / day.steps[0]) * 100) : 0}%` }} /></i><b>{day.steps[i]}</b></div>)}
          <h2 style={{ margin: '36px 0 14px' }}>Home page form</h2>
          {([['Would use it', day.form.yes], ['Maybe', day.form.maybe], ['Not for me', day.no], ['Confirmed their email', day.form.confirmed], ['iPhone', day.form.iphone], ['Android', day.form.android]] as const).map(([k, v]) => <div className="count" key={k}><span>{k}</span><b>{v}</b></div>)}
          {feedback.length > 0 && <><h2 style={{ margin: '36px 0 14px' }}>After the dates</h2>{feedback.map((f, i) => <div className="count" key={i}><span>{f.note ?? ''}</span><b>{f.outcome}</b></div>)}</>}
        </>}

        {ready && tab === 'Reports' && <><h1>Reports</h1>{!report ? <Empty art="zen" title="No reports. Good day." text="New ones show up here. Someone always has to be on call." /> : (
          <div className="split">
            <div className="pick">{reports.map((r, i) => <button key={r.id} aria-pressed={i === open} onClick={() => { setOpen(i); setWhy(''); }}><span>{r.reason === 'Under 18' ? 'Urgent' : 'Open'}<i>{ago(r.created_at)}</i></span>{r.reason}</button>)}</div>
            <section className="box" aria-label="Selected report">
              <h2>{report.reason}</h2><p>{report.details}</p>
              <p className="soft">Reported person: <b>{report.about_name ?? 'deleted account'}</b>. Messages shared: only the ones the reporter attached.</p>
              {report.messages.map((m, i) => <blockquote key={i}>{m.kind === 'voice' ? <audio controls src={m.url} /> : m.kind === 'drawing' ? <svg viewBox="0 0 340 400" width="170" role="img" aria-label="Drawing" fill="none" stroke="#ffc233" strokeWidth="6" strokeLinecap="round"><path d={m.body} /></svg> : m.body}</blockquote>)}
              <label>Your reason, kept in the audit log<textarea value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} /></label>
              <div className="row"><button className="plain" disabled={busy} onClick={() => closeReport(report, 'suspended')}>Suspend</button><button className="danger" disabled={busy} onClick={() => closeReport(report, 'banned')}>Remove for good</button><button className="plain" disabled={busy} onClick={() => closeReport(report, 'nothing')}>No action</button></div>
            </section>
          </div>)}</>}

        {ready && tab === 'Selfie checks' && (!face ? <><h1>Selfie checks</h1><Empty art="hammock" title="Every selfie is checked." text="Checked selfies are already deleted. New ones show up here on their own."><button className="plain" onClick={() => setTab('Today')}>Go to today</button></Empty></> : <>
          <h1>Is this the same person?</h1>
          <div className="faces">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {[['Selfie', `We asked for: ${face.pose}`], ['Main photo', face.first_name]].map(([alt, text], i) => <figure key={alt}>{face.urls?.[i] ? <img src={face.urls[i]} alt={alt} /> : <p className="soft">No {alt.toLowerCase()}</p>}<figcaption>{text}</figcaption></figure>)}
            <div><span className="n">{stats.selfies}</span><b>left to check</b><button disabled={busy} onClick={() => decide(face, true, 'pose and face match')}>Same person</button><button className="plain" disabled={busy} onClick={() => decide(face, false, 'could not tell')}>Can’t tell</button><button className="danger" disabled={busy} onClick={() => decide(face, false, 'not the same person')}>Not them</button><span className="soft">“Can’t tell” asks them for a new selfie.</span></div>
          </div>
          <p className="soft">Compare faces only. Selfies are erased once you decide, and always within 24 hours.</p>
        </>)}

        {ready && tab === 'Match run' && (stats.verified < 20 && !stats.waiting && !stats.released ? <><h1>Match run</h1><Empty art="dig" title="Nobody to match yet." text={`A practice run needs at least 20 verified people. There are ${stats.verified} so far. Share the home page to get started.`}><button onClick={() => void go(async () => { await navigator.clipboard.writeText(location.origin); return 'Copied.'; })}>Copy the link</button></Empty></> : <>
          <h1>Nothing goes out by itself</h1><p className="soft" style={{ maxWidth: 640 }}>Practise the run as often as you like. Real matches only leave when you press release and type the date.</p>
          <ol className="steps">{([['Practice run', 'No one is told'], ['You check it', 'Odd pairs and no-matches'], ['Save', 'Still hidden'], ['Release', 'Feb 11, 9:00 AM']] as const).map(([t, d], i) => <li key={t} className={stage > i + 1 || stage === 4 ? 'done' : stage === i + 1 ? 'now' : ''}><b>{i + 1}</b><strong>{t}</strong>{d}</li>)}</ol>
          <div className="split half" style={{ marginTop: 28 }}>
            <div className="box">{run ? <><h2>This practice run</h2>{([['People', run.people], ['Got three matches', run.counts[3]], ['Got one or two', run.counts[1] + run.counts[2]], ['Got none', run.counts[0]], ['Blocked pairs matched', run.blocked]] as const).map(([k, v]) => <div className="count" key={k}><span>{k}</span><b>{v}</b></div>)}</> : <><h2>Right now</h2><div className="count"><span>Verified people</span><b>{stats.verified}</b></div><div className="count"><span>Saved, hidden</span><b>{stats.waiting}</b></div><div className="count"><span>Released</span><b>{stats.released}</b></div></>}</div>
            <div className="box line">
              <h2>{stats.released ? 'Matches are out' : stats.waiting ? 'Release' : run ? 'Check it' : 'Practice run'}</h2>
              <p className="soft">{stats.released ? 'Everyone can see theirs.' : stats.waiting ? 'This shows every match to students and cannot be undone.' : 'Safe to press. It changes nothing for students.'}</p>
              {stats.waiting > 0 && !stats.released && <label>Type Feb 11 to unlock<input value={typed} onChange={(e) => setTyped(e.target.value)} /></label>}
              <div className="row">
                {!stats.released && (stats.waiting ? <button disabled={busy || typed.trim().toLowerCase() !== 'feb 11'} onClick={release}>Release to everyone</button> : <button disabled={busy} onClick={practise}>Run a practice</button>)}
                {run && !stats.released && <button className="plain" disabled={busy || run.blocked > 0} onClick={keep}>Looks right, save it</button>}
                {stats.waiting > 0 && !stats.released && <button className="plain" disabled={busy} onClick={practise}>Run it again</button>}
              </div>
            </div>
          </div>
        </>)}
        {ready && tab === 'Match run' && <form className="box line" style={{ marginTop: 24 }} onSubmit={(e) => { e.preventDefault(); void go(async () => { await call('admin_closed', { message: close, reason: close ? 'closed the app' : 'opened the app' }); return close ? 'The app is closed. Everyone sees your message.' : 'The app is open.'; }); }}>
          <label>Close the app with a message. Leave it empty to open the app again.<input value={close} onChange={(e) => setClose(e.target.value)} maxLength={200} /></label><button className="plain" disabled={busy}>{close ? 'Close the app' : 'Open the app'}</button>
        </form>}

        {ready && tab === 'Events' && <><h1>Events everyone sees</h1>
          <div className="split events">
            <div><h2>On the calendar</h2>{!events.length && <p className="soft">Nothing yet. Add the first one here.</p>}
              {events.map((ev) => <div className="line-item" key={ev.id}><b>{new Date(ev.starts_at).getDate()}</b><span><strong>{ev.title}</strong><span className="soft">{ev.place}, {new Date(ev.starts_at).toLocaleString([], { month: 'short', hour: 'numeric', minute: '2-digit' })}{ev.approved_at ? '' : '. Waiting for you'}</span></span><span className="row" style={{ margin: 0 }}>{!ev.approved_at && <button className="small" disabled={busy} onClick={() => event(ev, true)}>Approve</button>}<button className="small plain" disabled={busy} onClick={() => event(ev, false)}>Remove</button></span></div>)}
            </div>
            <form className="box" onSubmit={addEvent}><h2>Add an event</h2>
              <label>Name<input name="title" maxLength={80} required /></label><label>Where<input name="place" maxLength={80} required /></label><label>Where exactly<input name="spot" maxLength={80} placeholder="Lower level, LSC" /></label>
              <label>When<input name="starts" type="datetime-local" required /></label><label>What happens<textarea name="about" maxLength={300} /></label><label>Rules<input name="rules" maxLength={80} placeholder="19+ after 9 PM. Bring ID" /></label><label>Posted by<input name="by" maxLength={60} /></label><label>Link<input name="link" type="url" placeholder="https://" /></label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 12 }}><input type="checkbox" name="free" style={{ width: 24, minHeight: 24, margin: 0 }} />Free</label>
              <button disabled={busy}>Post to everyone</button><p className="soft">Goes on every student’s calendar right away.</p>
            </form>
          </div></>}

        {ready && tab === 'Audit log' && <><h1>Audit log</h1>{log.map((l, i) => <div className="count" key={i}><span>{l.action}<span className="soft"> {l.reason}</span></span><span className="soft">{ago(l.created_at)}</span></div>)}</>}
      </main>
    </div>
  );
}
