'use client';
import { use, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { match, type Pair, type Quiz as Weights, type Student } from '@/lib/match';
import { loadReports } from '@/lib/reports';
import { age, api, call, cap, count, date, db, dropSelfie, Empty, links, Msg, opening, Person, Reason, say, Shell, Sure, tellPhones, time, useLoad, user, useReason, useRun, Wait, type Device, type Stats } from './lib';

type Leave = (how: 'logout' | 'logout-all', then: 'out') => Promise<void>;
type Props = { more: string; leave: Leave; again: (what: 'forgot' | 'setup') => Promise<void> };
const Head = ({ children, sub }: { children: ReactNode; sub?: string }) => <><h1>{children}</h1>{sub && <p className="soft">{sub}</p>}</>;
const NUM = ['Nothing', 'One thing', 'Two things', 'Three things', 'Four things', 'Five things'], DONE = { nothing: 'No action', warned: 'Warned', suspended: 'Paused 7 days', banned: 'Removed', waiting: 'Waiting' } as Record<string, string>;
const mailed = (did: string, emailed: boolean | null) => did + (emailed === null ? '' : emailed ? ' They got an email.' : ' The email didn’t send, so they don’t know yet.');

// ---------- today ----------
type Day = { steps: number[]; oldest_photo: string | null; next_event: string | null; oldest_request: string | null };
const STEPS = ['Got a code', 'Finished age and rules', 'Added photos', 'Wrote prompts', 'Finished 20 questions'], LOSE = ['', 'Age and rules lose the most people.', 'Photos lose the most people. Try letting them add photos after the quiz.', 'Prompts lose the most people.', 'The 20 questions lose the most people.'];
const daysLeft = (t: string) => 30 - Math.floor((Date.now() - Date.parse(t)) / 86400_000);
function Today() {
  const { stats: s } = use(Shell), day = useLoad(() => call<Day>('admin_today'), JSON.stringify(s)), after = useLoad(() => call<{ outcome: string; note: string | null }[]>('admin_feedback'));
  const need = [s.reports, s.photos, s.selfies, s.events, s.requests].filter(Boolean).length;
  const tile = (to: string, n: number, one: string, many: string, note: string) => <a href={'#' + to} className={to === 'reports' && n ? 'hot' : ''}><b>{n}</b><strong>{n === 1 ? one : many}</strong><span>{note}</span></a>;
  return <><Head>{need ? `${NUM[need]} ${need === 1 ? 'needs' : 'need'} you` : 'Nothing needs you'}</Head><Wait of={day}>{() => {
    const d = day.data!, lost = d.steps.map((n, i) => (i ? d.steps[i - 1] - n : 0)), worst = lost.indexOf(Math.max(...lost)), any = lost[worst] > 0;
    return <>
      <div className="tiles">
        {tile('reports', s.reports, 'report', 'reports', s.oldest_report ? `Oldest: ${age(s.oldest_report)}` : 'None open')}{tile('photos', s.photos, 'photo to check', 'photos to check', d.oldest_photo ? `Oldest: ${age(d.oldest_photo)}` : 'All checked')}
        {tile('selfies', s.selfies, 'selfie to check', 'selfies to check', 'Erased in 24 h')}{tile('events', s.events, 'event to check', 'events to check', d.next_event ? `First one ${date(d.next_event)}` : 'None waiting')}
        {tile('data', s.requests, 'data request', 'data requests', d.oldest_request ? `${Math.max(0, daysLeft(d.oldest_request))} days left` : 'None open')}
      </div>
      <h2>Where people stop signing up</h2>
      <div className="bars">{STEPS.map((t, i) => <div key={t}><span>{t}</span><i><i className={any && i === worst ? 'worst' : ''} style={{ width: `${d.steps[0] ? Math.min(100, (d.steps[i] / d.steps[0]) * 100) : 0}%`, animationDelay: i * 60 + 'ms' }} /></i><b>{d.steps[i]}</b></div>)}</div>
      <p className="soft">{!d.steps[0] ? 'Nobody has signed up yet.' : any ? LOSE[worst] : 'Everyone finished so far.'}</p>
      {!!after.data?.length && <><h2>After the dates</h2>{after.data.map((f, i) => <div className="count" key={i}><span>{f.note ?? 'No note'}</span><b>{f.outcome}</b></div>)}</>}
    </>;
  }}</Wait></>;
}

// ---------- is it working? ----------
type Health = { db_mb: number; files_mb: number; jobs: Record<string, { at: string; failed: string }>; problems: { place: string; what: string; times: number; last_at: string }[] };
const LATE = { backup: 1, 'clean-up': 0.125 }; // days
const MEANS: [string, string][] = [
  ['site email', 'An email didn’t go out. Check the Gmail app password, and the limit of about 500 a day.'], ['site login', 'Someone couldn’t log in or sign up, and it was our fault. The database may have been down.'],
  ['site phone alerts', 'Alerts didn’t reach phones.'], ['site photo check', 'New photos weren’t checked. They wait in Photo checks.'], ['site clean-up', 'Part of the hourly clean-up didn’t finish. It tries again next hour.'],
  ['site calendar', 'A calendar didn’t sync. One person is normal, many means the Google key.'], ['site dates', 'A date didn’t reach someone’s Google Calendar.'], ['site admin', 'Something in this admin site failed.'],
  ['app page crash', 'A page of the app broke while someone was using it.'], ['app crash', 'The app closed by itself on someone’s phone.'], ['app load', 'A page didn’t load on someone’s phone.'],
];
function Working() {
  const all = useLoad(() => call<Health>('admin_health')), [now] = useState(Date.now);
  return <><Head sub="The last 7 days. No names here, only what broke and how often.">Is it working?</Head><Wait of={all}>{() => {
    const { db_mb, files_mb, jobs, problems } = all.data!;
    const job = (k: keyof typeof LATE, name: string) => { const j = jobs[k], late = !j || now - Date.parse(j.at) > LATE[k] * 86400_000; return <div className="count"><span>{name}{j?.failed && `. Not finished: ${j.failed}`}</span><b className={late || j.failed ? 'hot' : 'ok'}>{j ? `${date(j.at)} ${time(j.at)}` : 'Never'}</b></div>; };
    const full = (name: string, mb: number, max: number) => <div className="count"><span>{name}</span><b className={mb > max * 0.8 ? 'hot' : 'ok'}>{mb} of {max} MB</b></div>;
    return <>
      {job('backup', 'Last backup')}{job('clean-up', 'Last hourly clean-up')}{full('Database', db_mb, 500)}{full('Photos and voice notes', files_mb, 1000)}{/* shortcut: the free plan's limits, change them when you upgrade */}
      <h2>What broke</h2>
      {problems.map((p) => <div className="count" key={p.place + p.what}><span><b>{p.place}</b> {p.what}<br /><span className="soft">{MEANS.find(([k]) => p.place.startsWith(k))?.[1]} Last {date(p.last_at).toLowerCase()} {time(p.last_at)}.</span></span><b>{count(p.times, 'time', 'times')}</b></div>)}
      {!problems.length && <p className="soft">Nothing in the last 7 days.</p>}
      <p className="soft small">“site” is this website, “app” is a student’s phone. If this page itself won’t open, look at kit/BACKUPS.md.</p>
    </>;
  }}</Wait></>;
}

// ---------- reports ----------
const URGENT = ['Under 18', 'Something happened in person'];
function Reports() {
  const { stats } = use(Shell), list = useLoad(async () => { const [open, closed] = await Promise.all([loadReports(db), loadReports(db, true)]); return { open, closed }; }, stats.reports), [all, setAll] = useState(false), [id, setId] = useState(''), r = useReason(), { busy, run, msg } = useRun();
  const close = (rid: string, action: string, did: string) => run(async () => { const { emailed } = await api<{ emailed: boolean | null }>('report', { id: rid, action, reason: r.need() }); r.setWhy(''); setId(rid); await list.reload(); return mailed(did, emailed); });
  return <><Head>Reports</Head><Wait of={list}>{() => {
    const { open, closed } = list.data!, rows = [...open, ...(all ? closed : open.length || id ? closed.slice(0, 5) : [])], x = rows.find((y) => y.id === id) ?? rows[0];
    if (!x) return <Empty art="zen" bg="#1b2f4a" title="No reports. Good day." text="New ones ring your phone straight away. Someone always has to be on call.">{closed.length > 0 && <button className="dark" onClick={() => setAll(true)}>See closed reports</button>}</Empty>;
    return <div className="split">
      <div className="pick">{rows.map((y) => { const hot = URGENT.includes(y.reason); return <button key={y.id} aria-pressed={y === x} onClick={() => { if (y !== x) { setId(y.id); r.setWhy(''); } }}><span><b className={y.closed_at ? 'ok' : hot ? 'hot' : 'gold'}>{y.closed_at ? 'Done' : hot ? 'Urgent' : 'Today'}</b><i>{age(y.created_at)} ago</i></span>{y.reason}</button>; })}
        {!all && closed.length > 5 && <button className="plain" onClick={() => setAll(true)}>See closed reports</button>}</div>
      <section className="box" aria-label="Selected report" key={x.id}>
        <h2 className="big">{x.reason}</h2><p>{x.details ?? 'They didn’t write anything more.'}</p>
        <dl><dt>Reported person</dt><dd><Person n={x.number} why="Looking at a report" /></dd><dt>Reports before</dt><dd>{x.before ? `${x.before}${x.last_outcome ? `, last time: ${DONE[x.last_outcome].toLowerCase()}` : ''}` : 'None'}</dd><dt>Messages shared</dt><dd>{x.messages.length ? 'Only the ones the reporter attached' : 'None'}</dd></dl>
        {x.messages.map((m, i) => <blockquote key={i}>{m.kind === 'voice' ? m.url ? <audio controls src={m.url} /> : 'A voice note that is gone' : m.kind === 'drawing' ? <svg viewBox="0 0 340 400" width="170" role="img" aria-label="Drawing" fill="none" stroke="#ffc233" strokeWidth="6" strokeLinecap="round"><path d={m.body} /></svg> : m.kind === 'text' ? m.body : `(${m.kind}) ${m.body}`}</blockquote>)}
        {x.closed_at ? <p className="soft">{date(x.closed_at)}: <b className="ok">{DONE[x.outcome ?? ''] ?? 'Closed'}</b>. The reason is in the audit log.</p> : <>
          <Reason r={r} label="Your reason, kept in the audit log" /><p className="soft small">If you warn, pause or remove them, they get this reason by email. Don’t write who reported them.</p>
          <div className="row"><button className="plain" disabled={busy} onClick={() => close(x.id, 'warned', 'Warned.')}>Warn</button><button className="plain" disabled={busy} onClick={() => close(x.id, 'suspended', 'Paused for 7 days.')}>Pause 7 days</button><Sure label="Remove for good" sure="Yes, remove for good" disabled={busy} onYes={() => close(x.id, 'banned', 'Removed.')} /><button className="plain" disabled={busy} onClick={() => close(x.id, 'nothing', 'Closed.')}>No action</button></div></>}
        <Msg msg={msg} />
      </section>
    </div>;
  }}</Wait></>;
}

// ---------- photo checks ----------
type Photo = { user_id: string; number: number; slot: number; path: string; created_at: string; reports: number; seen: string; url?: string | null };
const BAD = ['Nude', 'Someone else’s photo', 'A child', 'Hate', 'Phone number or address'];
function Photos() {
  const list = useLoad(async () => { const rows = await call<Photo[]>('admin_photos'), urls = await links('photos', rows.map((p) => p.path)); return rows.map((p) => ({ ...p, url: urls.get(p.path) })); });
  const { busy, run, msg } = useRun(), [did, setDid] = useState<Record<string, 'yes' | 'no'>>({}), [asking, setAsking] = useState(''), { stats } = use(Shell);
  const decide = (p: Photo, ok: boolean, reason: string) => run(async () => { await call('admin_photo', { who: p.user_id, n: p.slot, file: p.path, ok, seen: p.seen, reason }); setAsking(''); setDid((d) => ({ ...d, [p.path]: ok ? 'yes' : 'no' })); });
  return <><Head sub="Nobody sees a photo until you say yes. Oldest first.">Okay to show?</Head><Wait of={list}>{() => {
    const rows = list.data!, over = rows.every((p) => did[p.path]);
    return <>
      {!rows.length ? <Empty art="hammock" bg="#14473c" title="Every photo is checked." text="New ones show up here on their own."><a className="button dark" href="#today">Go to today</a></Empty> : <div className="cards">{rows.map((p) => { const d = did[p.path]; return <article key={p.path}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a private link that lasts a minute */}
        <div>{p.url && d !== 'no' ? <img src={p.url} alt={`Photo ${p.slot} of ${user(p.number)}`} /> : <p className="soft">{d === 'no' ? 'Gone' : 'No file'}</p>}<span key={d} className={'tag' + (d === 'yes' ? ' ok' : d === 'no' || p.reports ? ' hot' : '')}>{d === 'yes' ? 'Showing now' : d === 'no' ? 'Removed' : p.reports ? `Reported ${p.reports === 1 ? 'once' : p.reports === 2 ? 'twice' : p.reports + ' times'}` : 'Waiting'}</span></div>
        <p><b><Person n={p.number} why="Checking a photo" /></b><span className="soft">{age(p.created_at)}</span></p>
        {asking === p.path ? <div className="why" role="group" aria-label="Why remove it?">{BAD.map((t) => <button key={t} disabled={busy} onClick={() => decide(p, false, t)}>{t}</button>)}<button className="plain" onClick={() => setAsking('')}>Keep it</button></div>
          : <div className="two"><button className={d === 'yes' ? 'on' : ''} disabled={busy || !!d || !p.url} onClick={() => decide(p, true, 'Checked, okay to show')}>Okay</button><button className="danger" disabled={busy || d === 'no'} onClick={() => setAsking(p.path)}>Remove</button></div>}
      </article>; })}</div>}
      <Msg msg={msg} />
      {over && stats.photos > 0 && <button onClick={() => void list.reload()}>Next photos</button>}
      <div className="tips"><p><b>Remove it if</b>it’s nude, someone else’s photo, a child, hate, or shows a phone number or address.</p><p><b>If someone looks under 18</b>Pause the account first, then open their page. Don’t save or share the photo.</p></div>
    </>;
  }}</Wait></>;
}

// ---------- selfie checks ----------
type Selfie = { user_id: string; path: string; pose: string; photo: string | null };
function Selfies() {
  const { stats } = use(Shell), { busy, run, msg } = useRun();
  // one person at a time, so nobody else's face is on your screen
  const list = useLoad(async () => { const [s] = await call<Selfie[]>('admin_selfies'); return s ? { s, face: (await links('selfies', [s.path])).get(s.path), main: s.photo ? (await links('photos', [s.photo])).get(s.photo) : undefined } : null; }, stats.selfies);
  const decide = (s: Selfie, ok: boolean, reason: string) => run(async () => { await call('admin_verify', { who: s.user_id, ok, reason }); const { error } = await dropSelfie(s.path); await list.reload(); return error ? 'Saved. The selfie is erased within the hour.' : 'Saved. Selfie erased.'; });
  return <Wait of={list}>{() => {
    if (!list.data) return <><Head>Selfie checks</Head><Empty art="hammock" bg="#14473c" title="Every selfie is checked." text="Checked selfies are already deleted. New ones show up here on their own."><a className="button dark" href="#today">Go to today</a></Empty></>;
    const { s, face, main } = list.data;
    return <><Head>Is this the same person?</Head><div className="faces" key={s.path}>
      {/* eslint-disable-next-line @next/next/no-img-element -- private links that last a minute */}
      {([['Selfie', face, `We asked for: ${s.pose}`], ['Main photo', main, 'Their main photo']] as const).map(([alt, url, text]) => <figure key={alt}>{url ? <img src={url} alt={alt} /> : <p className="soft">No {alt.toLowerCase()}</p>}<figcaption>{text}</figcaption></figure>)}
      <div><span className="n" key={stats.selfies}>{stats.selfies}</span><b>left to check</b><button disabled={busy || !face || !main} onClick={() => decide(s, true, 'Pose and face match')}>Same person</button><button className="plain" disabled={busy} onClick={() => decide(s, false, 'Could not tell')}>Can’t tell</button><button className="danger" disabled={busy} onClick={() => decide(s, false, 'Not the same person')}>Not them</button><Msg msg={msg} rest="“Can’t tell” asks them for a new selfie." /></div>
    </div><p className="soft">Compare faces only. Selfies are erased once you decide, and always within 24 hours.</p></>;
  }}</Wait>;
}

// ---------- match run ----------
type Input = { students: (Student & { number: number })[]; blocked: [string, string][]; crushes: [string, string][]; quiz: Weights };
const FEB10 = Date.parse('2027-02-10T23:59:59-04:00');
function Match() {
  const { stats: s } = use(Shell), { busy, run, msg } = useRun(), [out, setOut] = useState<{ pairs: Pair[]; got: [string, number][]; blocked: number; none: number[]; odd: [number, number, number][] }>(), [typed, setTyped] = useState(''), [close, setClose] = useState(s.closed_message ?? ''), [unsent, setUnsent] = useState(false);
  const [now] = useState(() => Date.now()), closed = s.closed, step = s.waiting ? 3 : out ? 2 : s.released ? 4 : closed ? 1 : 0;
  const practise = () => run(async () => {
    const [x, past] = await Promise.all([call<Input>('admin_match_input'), call<Record<string, string[]>>('admin_past_pairs')]), pairs = match(x.students, x.blocked, x.crushes, x.quiz, past), of = new Map(x.students.map((u) => [u.id, { n: u.number, k: 0 }])), bad = new Set(x.blocked.flatMap(([a, b]) => [a + b, b + a]));
    for (const p of pairs) { of.get(p.a)!.k++; of.get(p.b)!.k++; }
    const all = [...of.values()];
    setOut({ pairs, got: ([['Got three or more', 3, Infinity], ['Got one or two', 1, 2], ['Got none', 0, 0]] as const).map(([t, a, b]) => [t, all.filter((u) => u.k >= a && u.k <= b).length]), blocked: pairs.filter((p) => bad.has(p.a + p.b)).length, none: all.filter((u) => !u.k).map((u) => u.n), odd: [...pairs].filter((p) => !p.crush).sort((p, q) => p.score - q.score).slice(0, 5).map((p) => [of.get(p.a)!.n, of.get(p.b)!.n, Math.round(p.score * 100)]) });
  });
  const T = [['Close the quiz', 'Feb 10, 11:59 PM'], ['Practice run', 'No one is told'], ['You check it', 'Odd pairs and no-matches'], ['Release', 'Feb 11, 9:00 AM']], say_ = ['The quiz is still open. Practising is safe: it changes nothing for students.', 'Safe to press. It changes nothing for students.', closed ? 'Read the pairs we flagged before you go on.' : 'This was only practice. Close the quiz before you keep a run.', 'This emails everyone with someone new at once, and can’t be undone.', 'Everyone can see their matches. Another run only adds new people, up to 20 each. Nobody meets the same person twice.'];
  const release = () => run(async () => {
    const n = await call<number>('admin_release', { reason: 'Match day' }); setTyped(''); setOut(undefined);
    return `Released ${count(n, 'match', 'matches')}${await tellAll()}`;
  });
  const tellAll = async () => { const p = await tellPhones().catch(() => null); setUnsent(!p || (!p.sent && !p.emailed)); return p ? `. Phones: ${p.sent}. Emails: ${p.emailed} of ${p.emailsOf ?? 'an unknown number'}.` : ', but we don’t know if the alerts and emails went out. Check your own email before you send them again.'; };
  return <>
    {s.verified < 20 && !s.waiting && !s.released ? <><Head>Match run</Head><Empty art="dig" bg="#1b2f4a" title="Nobody to match yet." text={`A practice run needs at least 20 verified people. There ${s.verified === 1 ? 'is 1' : `are ${s.verified}`} so far. Share the home page to get started.`}><button onClick={() => run(async () => { await navigator.clipboard.writeText(location.origin); return 'Copied.'; })}>Copy the link</button><Msg msg={msg} /></Empty></> : <>
      <Head sub="Practise the run as often as you like. Real matches only leave when you press release and type the date.">Nothing goes out by itself</Head>
      <ol className="steps">{T.map(([t, d], i) => <li key={t} className={i < step ? 'done' : i === step ? 'now' : ''} aria-current={i === step ? 'step' : undefined}><b>{i + 1}</b><strong>{t}</strong>{d}</li>)}</ol>
      <div className="halves">
        <div className="box">{out ? <><h2>Last practice run</h2>{([...out.got, ['Blocked pairs matched', out.blocked]] as [string, number][]).map(([k, v]) => <div className="count" key={k}><span>{k}</span><b>{v}</b></div>)}
          {out.none.length > 0 && <p className="soft small">Nobody for: {out.none.slice(0, 12).map((n) => <Person key={n} n={n} why="Got no match in a practice run" />)}{out.none.length > 12 && ` and ${out.none.length - 12} more`}</p>}
          {out.odd.length > 0 && <p className="soft small">Weakest pairs: {out.odd.map(([a, b, k]) => <span key={a + '+' + b}><Person n={a} why="An odd pair in a practice run" /> + <Person n={b} why="An odd pair in a practice run" /> ({k}%)</span>)}</p>}</>
          : <><h2>Right now</h2><div className="count"><span>Verified people</span><b>{s.verified}</b></div><div className="count"><span>Saved, still hidden</span><b>{s.waiting}</b></div><div className="count"><span>Released</span><b>{s.released}</b></div></>}</div>
        <div className="box line">
          <h2>{step === 4 ? 'Released' : T[step][0]}</h2><p className="soft">{say_[step]}</p>
          {step === 3 && <label>Type Feb 11 to unlock<input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></label>}
          <Msg msg={msg} />
          <div className="row end">
            {step === 0 && <><Sure className="" label="Close the quiz" sure="Yes, close it for everyone" disabled={busy} onYes={() => run(() => call('admin_doors', { open: false, reason: 'Closing before the match run' }))} /><button className="plain" disabled={busy} onClick={practise}>Run a practice</button></>}
            {(step === 1 || step === 4) && <button disabled={busy} onClick={practise}>{step === 4 ? 'Practise another run' : 'Run a practice'}</button>}
            {unsent && <Sure className="plain" label="Send the alerts again" sure="Yes, tell everyone again" disabled={busy} onYes={() => run(async () => 'Tried again' + await tellAll())} />}
            {step === 2 && <><button disabled={busy || !closed || out!.blocked > 0 || !out!.pairs.length} onClick={() => run(async () => { await call('admin_save_matches', { pairs: out!.pairs.map(({ a, b, reasons }) => ({ a, b, reasons })), reason: 'Checked the practice run' }); return 'Saved. Still hidden from everyone.'; })}>Looks right</button><button className="plain" disabled={busy} onClick={practise}>Run it again</button></>}
            {step === 3 && <button disabled={busy || typed.trim().toLowerCase() !== 'feb 11'} onClick={release}>Release to everyone</button>}
            {(step === 2 || step === 3) && <button className="plain" disabled={busy} onClick={() => run(async () => { if (s.waiting) await call('admin_start_over', { reason: 'Starting the match run over' }); setOut(undefined); setTyped(''); return 'Back to the practice run.'; })}>Start over</button>}
            {step > 0 && step < 3 && closed && !s.released && now < FEB10 && <button className="plain" disabled={busy} onClick={() => run(async () => { await call('admin_doors', { open: true, reason: 'Opening the quiz again' }); setOut(undefined); return 'The quiz is open again.'; })}>Open the quiz again</button>}
          </div>
        </div>
      </div></>}
    <form className="box line shut" onSubmit={(e) => { e.preventDefault(); void run(async () => { await call('admin_closed', { message: close.trim(), reason: close.trim() ? 'Closed the app with a message' : 'Opened the app' }); return close.trim() ? 'The app is closed. Everyone sees your message.' : 'The app is open.'; }); }}>
      <label>Something broke? Close the app with a message. Leave it empty to open the app again.<input value={close} onChange={(e) => setClose(e.target.value)} maxLength={200} /></label><button className="plain" disabled={busy}>{close.trim() ? 'Close the app' : 'Open the app'}</button>
    </form>
  </>;
}

// ---------- events ----------
type Event = { id: string; title: string; place: string; starts_at: string; link: string | null; approved_at: string | null; about: string | null; spot: string | null; rules: string | null; posted_by: string | null; free: boolean };
/** A date box speaks this computer's time. Halifax is what students see, so say so if they differ */
const local = (t: string) => { const d = new Date(t); return new Date(+d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
function Events() {
  const list = useLoad(async () => (await call<Event[]>('admin_events')).sort((a, b) => +!!a.approved_at - +!!b.approved_at || a.starts_at.localeCompare(b.starts_at))), { busy, run, msg } = useRun(), [edit, setEdit] = useState<Event | 'new' | null>(null), [fresh, setFresh] = useState('');
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget, f = new FormData(form), t = (n: string) => String(f.get(n) ?? '').trim();
    const x = { title: t('title'), place: t('place'), starts_at: new Date(t('starts')).toISOString(), link: t('link'), about: t('about'), spot: t('spot'), rules: t('rules'), posted_by: t('by'), free: f.get('free') === 'on' };
    void run(async () => { if (edit && edit !== 'new') await call('admin_edit_event', { eid: edit.id, change: x, reason: 'Edited ' + x.title.slice(0, 60) }); else await call('admin_add_event', { ...x, reason: 'Added ' + x.title.slice(0, 60) }); form.reset(); setFresh(x.title); setEdit(null); await list.reload(); return 'Posted. Every student sees it on their calendar.'; });
  };
  const judge = (x: Event, ok: boolean) => run(async () => { await call('admin_event', { eid: x.id, ok, reason: (ok ? 'Approved ' : 'Removed ') + x.title.slice(0, 60) }); setEdit(null); await list.reload(); return ok ? 'Approved. Every student sees it now.' : 'Removed.'; });
  return <><Head>{list.data && !list.data.length && !edit ? 'Events' : 'Events everyone sees'}</Head><Wait of={list}>{() => {
    if (!list.data!.length && !edit) return <Empty art="disco" bg="#5b2140" title="Nothing on campus yet." text="Add the first event, or paste a link to a society’s post."><button onClick={() => setEdit('new')}>Add an event</button><Msg msg={msg} /></Empty>;
    const x = edit && edit !== 'new' ? edit : null;
    return <div className="split events">
      <div><h2>On the calendar</h2>{list.data!.map((ev) => <div className={'line' + (ev.title === fresh ? ' new' : '')} key={ev.id}><b>{new Date(ev.starts_at).toLocaleDateString('en-US', { day: 'numeric', timeZone: 'America/Halifax' })}</b><span><strong>{ev.title}</strong><span className="soft">{ev.place}, {date(ev.starts_at)}, {time(ev.starts_at)}.{ev.posted_by ? ` From ${ev.posted_by}` : ''}{ev.link && <> <a href={ev.link} target="_blank" rel="noreferrer">See the post</a></>}</span></span><span className="row">{!ev.approved_at && <button className="small" disabled={busy} onClick={() => judge(ev, true)}>Approve</button>}<button className="small plain" disabled={busy} onClick={() => setEdit(ev)}>Edit</button></span></div>)}
        <h2>From Instagram</h2><p className="soft">Paste a society’s post in the form. Connecting accounts, so new posts wait here by themselves, needs an app that Meta has approved. We don’t have one yet.</p></div>
      <form className="box" onSubmit={save} key={x?.id ?? 'new'} aria-label={x ? 'Edit event' : 'New event'}><h2 className="big">{x ? 'Edit the event' : 'Add an event'}</h2>
        <label>Name<input name="title" defaultValue={x?.title} maxLength={80} required /></label><label>Where<input name="place" defaultValue={x?.place} maxLength={80} required placeholder="Point Pleasant, front gate" /></label><label>When<input name="starts" type="datetime-local" defaultValue={x ? local(x.starts_at) : undefined} required /></label><label>Instagram post or link<input name="link" type="url" defaultValue={x?.link ?? ''} maxLength={300} placeholder="https://" /></label>
        <details open={!!x && !!(x.about || x.spot || x.rules || x.posted_by || x.free)}><summary>More, if you have it</summary><label>Where exactly<input name="spot" defaultValue={x?.spot ?? ''} maxLength={80} placeholder="Lower level, LSC" /></label><label>What happens<textarea name="about" defaultValue={x?.about ?? ''} maxLength={300} /></label><label>Rules<input name="rules" defaultValue={x?.rules ?? ''} maxLength={80} placeholder="19+ after 9 PM. Bring ID" /></label><label>Posted by<input name="by" defaultValue={x?.posted_by ?? ''} maxLength={60} /></label><label className="check"><input type="checkbox" name="free" defaultChecked={x?.free} />It’s free</label></details>
        <button disabled={busy}>{x ? 'Save' : 'Post to everyone'}</button>{x && <div className="row"><button type="button" className="plain" onClick={() => setEdit(null)}>Cancel</button><Sure label="Remove" sure="Yes, remove it" disabled={busy} onYes={() => judge(x, false)} /></div>}<Msg msg={msg} rest="Goes on every student’s calendar right away." />
      </form>
    </div>;
  }}</Wait></>;
}

// ---------- people ----------
type Row = { number: number; faculty: string | null; joined: string; reports: number; status: string };
const STATUS: Record<string, [string, string]> = { active: ['Active', 'ok'], paused: ['Paused', 'gold'], suspended: ['Paused by us', 'gold'], banned: ['Removed', 'hot'], new: ['Signing up', 'soft'] };
function Users({ more, ...rest }: Props) { return more ? <One n={Number(more)} key={more} {...rest} /> : <Everyone />; }
function Pick<T extends string>({ of, on, set }: { of: readonly (readonly [T, string])[]; on: T; set: (t: T) => void }) { return <>{of.map(([k, t]) => <button key={k} className="chip" aria-pressed={on === k} onClick={() => set(k)}>{t}</button>)}</>; }
/** A list that grows downwards from the last line, never by page number */
function useMore<T>(fetch: (before: T | null) => Promise<T[]>, on: string) {
  const [extra, setExtra] = useState<{ on: string; rows: T[]; end: boolean }>({ on, rows: [], end: false }), first = useLoad(() => fetch(null), on), mine = extra.on === on ? extra : { on, rows: [], end: false }, rows = first.data ? [...first.data, ...mine.rows] : undefined;
  return { ...first, data: rows, last: !rows || rows.length < 50 || mine.end, next: async () => { const got = await fetch(rows!.at(-1)!); setExtra({ on, rows: [...mine.rows, ...got], end: got.length < 50 }); } };
}
function Everyone() {
  const [typed, setTyped] = useState(''), [q, setQ] = useState(''), [show, setShow] = useState<'all' | 'reported' | 'paused' | 'removed'>('all'), { busy, run, msg } = useRun();
  useEffect(() => { const t = setTimeout(() => setQ(typed.trim()), 250); return () => clearTimeout(t); }, [typed]);
  const list = useMore<Row>((before) => call('admin_people', { q, show, before: before?.number ?? null }), q + '|' + show);
  return <><Head>Everyone</Head>
    <div className="find"><input type="search" aria-label="Search by user number or email" placeholder="User number or full Dal email" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={40} autoCapitalize="none" /><Pick of={[['all', 'All'], ['reported', 'Reported'], ['paused', 'Paused'], ['removed', 'Removed']]} on={show} set={setShow} /></div>
    <Wait of={list}>{() => <div className="table people"><div className="th"><span>Number</span><span>Faculty</span><span>Joined</span><span>Reports</span><span>Status</span></div>
      {list.data!.map((u) => <a key={u.number} href={'#users/' + u.number} onClick={() => { opening.why = 'Opened from the list'; }}><b>{String(u.number).padStart(4, '0')}</b><span>{u.faculty ?? 'Not yet'}</span><span className="soft">{date(u.joined)}</span><b className={u.reports ? 'hot' : 'soft'}>{u.reports || 'None'}</b><b className={STATUS[u.status][1]}>{STATUS[u.status][0]}</b></a>)}
      {!list.data!.length && <p className="soft pad">{q ? 'Nobody matches that. Try the whole email.' : 'Nobody here.'}</p>}</div>}</Wait>
    {!list.last && <button className="plain" disabled={busy} onClick={() => run(list.next)}>Show more</button>}<Msg msg={msg} />
    <p className="soft small">Names and photos only show once you open someone. Opening them is logged.</p></>;
}
type Full = { id: string; number: number; joined: string; admin: boolean; last_here: string | null; adult: boolean | null; profile: { first_name: string; faculty: string; status: string; suspended_until: string | null; verified: boolean } | null; selfie: { status: string; at: string } | null; photos: { slot: number; path: string; okayed: boolean; url?: string }[]; before: { at: string; kind: string; what: string; ended: string }[] };
const SAID: Record<string, string> = { warned: 'Warned', suspended: 'Paused for 7 days', banned: 'Removed', active: 'Let back in', selfie: 'Asked for a new selfie', logout: 'Logged out their devices', 'okay photo': 'Photo okayed', 'remove photo': 'Photo removed', verify: 'Selfie passed', 'reject selfie': 'Selfie not passed' };
function One({ n }: { n: number } & Omit<Props, 'more'>) {
  const load = async (why: string) => { const p = await call<Full>('admin_person', { n, reason: why }), urls = await links('photos', p.photos.map((x) => x.path)); return { ...p, photos: p.photos.map((x) => ({ ...x, url: urls.get(x.path) })) }; };
  const x = useLoad(() => load(opening.why || 'Opened from a link')), r = useReason(), { busy, run, msg } = useRun();
  const act = (action: string, did: string) => run(async () => { const { emailed } = await api<{ emailed: boolean | null }>('act', { who: x.data!.id, action, reason: r.need() }); r.setWhy(''); x.set(await load('After a change')); return mailed(did, emailed); });
  return <><a className="up" href="#users">Everyone</a><Head>{user(n)}</Head><Wait of={x}>{() => {
    const p = x.data!, s = p.profile, [main, ...others] = p.photos, state = s && STATUS[s.status], shut = s?.status === 'suspended' || s?.status === 'banned';
    return <div className="person">
      <div className="pics">{[main, ...others].map((f, i) => f?.url ? <figure key={f.slot} className={i ? '' : 'main'}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a private link that lasts a minute */}
        <img src={f.url} alt={`Photo ${f.slot}`} />{!f.okayed && <span className="tag">Waiting</span>}</figure> : !i && <figure key="none" className="main"><p className="soft">No photos</p></figure>)}</div>
      <div><section className="box"><dl><dt>First name</dt><dd>{s?.first_name ?? 'Not yet'}</dd><dt>Faculty</dt><dd>{s?.faculty ?? 'Not yet'}</dd><dt>Status</dt><dd className={state?.[1]}>{state ? state[0] : 'Signing up'}{s?.suspended_until && s.status === 'suspended' ? `, until ${date(s.suspended_until)}` : ''}</dd><dt>Dal email</dt><dd>Checked {date(p.joined)}</dd><dt>Selfie</dt><dd>{s?.verified ? 'Same person' : p.selfie?.status === 'pending' ? 'Waiting for a check' : p.selfie ? 'Not passed' : 'Not yet'}</dd><dt>Said 18 or over</dt><dd>{p.adult ? 'Yes' : 'Not yet'}</dd><dt>Last here</dt><dd>{p.last_here ? date(p.last_here) : 'Logged out'}</dd></dl></section>
        <h2>What happened before</h2>{!p.before.length && <p className="soft">Nothing.</p>}{p.before.map((b, i) => <div className="past" key={i}><span className="soft">{date(b.at)}</span><span>{b.kind === 'report' ? `Report: ${b.what.charAt(0).toLowerCase()}${b.what.slice(1)}` : SAID[b.what] ?? cap(b.what)}</span>{b.kind === 'report' && <b className={b.ended === 'nothing' ? 'soft' : 'hot'}>{DONE[b.ended] ?? cap(b.ended)}</b>}</div>)}
        <p className="soft small">You can’t read their chats. Only messages attached to a report show up, in <a href="#reports">Reports</a>.</p></div>
      <div className="acts">{p.admin ? <p className="soft">This is an admin. Admins can only be changed in the database.</p> : <><Reason r={r} label="Your reason" />
        {shut ? <button className="plain" disabled={busy} onClick={() => act('active', 'Back in.')}>Let them back in</button> : <><button className="plain" disabled={busy} onClick={() => act('warned', 'Warned.')}>Warn</button><button className="plain" disabled={busy || !s} onClick={() => act('suspended', 'Paused for 7 days.')}>Pause 7 days</button><button className="plain" disabled={busy || !p.selfie} onClick={() => act('selfie', 'Asked.')}>Ask for a new selfie</button></>}
        <button className="plain" disabled={busy} onClick={() => act('logout', 'Logged out everywhere.')}>Log out their devices</button>{s?.status !== 'banned' && <Sure label="Remove for good" sure="Yes, remove for good" disabled={busy || !s} onYes={() => act('banned', 'Removed.')} />}
        <Msg msg={msg} rest="They get an email with your reason and can ask for a second look." /></>}</div>
    </div>;
  }}</Wait></>;
}

// ---------- interest list ----------
type Who = { first_name: string; email: string; device: string; confirmed: boolean; created_at: string };
type Wants = Record<'form' | 'confirmed' | 'waiting' | 'iphone' | 'android' | 'other' | 'maybe' | 'no', number> & { rows: Who[] };
const PHONE: Record<string, string> = { iphone: 'iPhone', android: 'Android', other: 'Something else' };
function Interest() {
  const all = useLoad(() => call<Wants>('admin_interest')), list = useMore<Who>(async (before) => (await call<Wants>('admin_interest', { before: before?.created_at ?? null })).rows, ''), { busy, run, msg } = useRun();
  return <><Head>Who wants in</Head><Wait of={all}>{() => { const w = all.data!, phones = w.iphone + w.android; return <>
    <div className="tiles three"><div><b>{w.form}</b><strong>filled in the form</strong></div><div className="gold"><b>{w.confirmed}</b><strong>confirmed their email</strong></div><div><b>{w.waiting}</b><strong>not confirmed, deleted after 7 days</strong></div></div>
    <div className="split side"><div className="table wants"><div className="th"><span>Name</span><span>Email</span><span>Phone</span><span>When</span></div>{(list.data ?? w.rows).map((x) => <div key={x.created_at + x.email}><b>{x.first_name}</b><span>{x.email}</span><span>{PHONE[x.device] ?? x.device}</span><span className="soft">{date(x.created_at)}</span></div>)}{!w.form && <p className="soft pad">Nobody yet. Share the home page.</p>}{!list.last && <button className="plain" disabled={busy} onClick={() => run(list.next)}>Show more</button>}<Msg msg={msg} /></div>
      <aside className="box"><h2>What they carry</h2>{phones ? <div className="versus" role="img" aria-label={`iPhone ${w.iphone}, Android ${w.android}`}>{w.iphone > 0 && <span style={{ flexGrow: w.iphone }}>iPhone {w.iphone}</span>}{w.android > 0 && <span style={{ flexGrow: w.android }}>Android {w.android}</span>}</div> : <p className="soft">Nobody said yet.</p>}
        <div className="count"><span>Said maybe</span><b>{w.maybe}</b></div><div className="count"><span>Said not for me</span><b>{w.no}</b></div><p className="soft">Email them once, when the app is out.</p><a className="button" href="#emails">Write the launch email</a></aside></div>
  </>; }}</Wait></>;
}

// ---------- quiz editor ----------
type Q = { id: number; question: string; options: string[]; weight: number; answered: number };
function Quiz() {
  const list = useLoad(() => call<Q[]>('admin_quiz')), [id, setId] = useState(1), [draft, setDraft] = useState<Q | null>(null), [look, setLook] = useState(false), { busy, run, msg, setMsg } = useRun();
  return <><Head>The 20 questions</Head><Wait of={list}>{() => {
    const was = list.data!.find((q) => q.id === id)!, q = draft ?? was, words = q.question.trim() !== was.question || q.options.some((o, i) => o.trim() !== was.options[i]), changed = words || q.weight !== was.weight;
    const edit = (x: Partial<Q>) => { setMsg({ text: '', bad: false }); setDraft({ ...q, ...x }); };
    const save = () => run(async () => { const gone = await call<number>('admin_quiz_save', { n: id, p_question: q.question, p_options: q.options, p_weight: q.weight, reason: words ? 'New words' : `Counts ${['', 'a little', 'normal', 'a lot'][q.weight]} now` }); await list.reload(); setDraft(null); return gone ? `Saved. ${count(gone, 'person', 'people')} will be asked again.` : 'Saved.'; });
    return <div className="split quiz">
      <div className="pick rows">{list.data!.map((x) => <button key={x.id} aria-pressed={x.id === id} onClick={() => { setId(x.id); setDraft(null); setLook(false); setMsg({ text: '', bad: false }); }}><b>{x.id}</b>{x.question}</button>)}</div>
      <section className="box" aria-label="Edit question"><label>Question {id}<input value={q.question} maxLength={120} onChange={(e) => edit({ question: e.target.value })} /></label>
        <div className="four">{q.options.map((o, i) => <label key={i}>Answer {i + 1}<textarea value={o} maxLength={60} onChange={(e) => edit({ options: q.options.map((y, k) => (k === i ? e.target.value : y)) })} /></label>)}</div>
        <h2 id="weight">How much it counts</h2><div className="chips" role="group" aria-labelledby="weight"><Pick of={[['1', 'A little'], ['2', 'Normal'], ['3', 'A lot']]} on={String(q.weight)} set={(w) => edit({ weight: Number(w) })} /></div>
        <div className="row">{words && was.answered ? <Sure className="grow" label="Save" sure={`Yes, ask ${count(was.answered, 'person', 'people')} again`} disabled={busy} onYes={save} /> : <button className="grow" disabled={busy || !changed || q.options.some((o) => !o.trim()) || q.question.trim().length < 3} onClick={save}>Save</button>}<button className="plain" aria-expanded={look} onClick={() => setLook(!look)}>{look ? 'Hide the preview' : 'See it in the app'}</button></div>
        <Msg msg={msg} rest="Once people start answering, a changed question is asked again. Never ask about race, religion or disability." />
        {look && <div className="phone" role="img" aria-label="How it looks in the app"><i>{id} <span>of 20</span></i><strong>{q.question}</strong>{q.options.map((o, i) => <span key={i}>{o}</span>)}</div>}
      </section>
    </div>;
  }}</Wait></>;
}

// ---------- emails ----------
const KINDS: [string, string, string][] = [['confirm', 'Confirm it’s you', 'Interest form'], ['signup', 'Code: new account', 'Signing up'], ['known', 'Code: already have an account', 'Signing up again'], ['login', 'Code: log in', 'No password login'], ['reset', 'Code: new password', 'Forgot password'], ['delete', 'Code: delete account', 'Deleting'], ['changed', 'Password was changed', 'After a change'], ['matches', 'Your matches are here', 'You release matches'],
  ['warned', 'A warning', 'You warn someone'], ['suspended', 'Paused for 7 days', 'You pause someone'], ['banned', 'Account closed', 'You remove someone'], ['active', 'Account open again', 'You let someone back in'], ['selfie', 'New selfie, please', 'You ask for one'], ['data', 'Your data is ready', 'You answer a request'], ['locked', 'Admin is locked', 'Five wrong passwords'], ['launch', 'The launch email', 'You send it, once']];
type Mail = { counts: Record<string, [number, number]>; launch: { subject: string; message: string; tested_at: string | null; started_at: string | null } | null; confirmed: number; left: number };
function Emails() {
  const all = useLoad(() => call<Mail>('admin_emails')), { busy, run, msg, setMsg } = useRun(), [own, setOwn] = useState<{ subject: string; message: string } | null>(null), [armed, setArmed] = useState(false);
  return <><Head>What we send</Head><Wait of={all}>{() => {
    const { counts, launch: l, confirmed, left } = all.data!, started = !!l?.started_at, f = started ? l! : own ?? l ?? { subject: 'it’s out', message: 'hey, you asked us to tell you. the app is out. link’s below.\n\n' + location.origin }, tested = !!l?.tested_at && l.subject === f.subject.trim() && l.message === f.message.trim();
    const type = (k: 'subject' | 'message', v: string) => { setArmed(false); setMsg({ text: '', bad: false }); setOwn({ subject: f.subject, message: f.message, [k]: v }); };
    const send = (step: 'test' | 'send') => run(async () => { const d = await api<{ to?: string; sent?: number }>('launch', { step, subject: f.subject, message: f.message, reason: step === 'test' ? 'Testing it first' : 'Launch' }); setArmed(false); await all.reload(); return step === 'test' ? `Test sent to ${d.to}. Read it on your phone first.` : `Sent to ${count(d.sent!, 'person', 'people')}.`; });
    return <div className="split mail">
      <div className="table kinds"><div className="th"><span>Email</span><span>Sent</span><span>Failed</span></div>{KINDS.map(([k, t, d]) => { const [sent, bad] = counts[k] ?? [0, 0]; return <div key={k}><span><b>{t}</b><span className="soft">{d}</span></span><span>{sent}</span><b className={bad ? 'hot' : 'soft'}>{bad}</b></div>; })}</div>
      <section className="box" aria-label="Launch email"><h2 className="big">The launch email</h2><p className="soft">{started ? left ? `${left} of ${confirmed} people are still waiting for it.` : 'It went to everyone who confirmed.' : `Goes to the ${count(confirmed, 'person', 'people')} who confirmed.`}</p>
        <label>Subject<input value={f.subject} maxLength={120} disabled={started} onChange={(e) => type('subject', e.target.value)} /></label><label>Message<textarea className="tall" value={f.message} maxLength={2000} disabled={started} onChange={(e) => type('message', e.target.value)} /></label>
        <p className="soft small">We add an unsubscribe link and your mailing address. The law asks for both.</p>
        <div className="stack">{!started && <button className="plain" disabled={busy} onClick={() => send('test')}>Send me a test</button>}
          <button disabled={busy || !tested || !left} onClick={() => { if (armed) return void send('send'); setMsg({ text: '', bad: false }); setArmed(true); }}>{started && !left ? 'Sent' : armed ? `Yes, send to ${count(left, 'person', 'people')}` : started ? 'Send the rest' : 'Send to everyone'}</button></div>
        <Msg msg={msg} rest={armed ? 'You can’t take it back.' : started ? '' : tested ? 'Test sent. Read it on your phone first.' : 'Send yourself a test to unlock this.'} /></section>
    </div>;
  }}</Wait></>;
}

// ---------- data requests ----------
type Ask = { id: string; number: number; kind: 'copy' | 'fix'; note: string | null; ready: boolean; created_at: string };
type Asks = { open: Ask[]; done: { id: string; number: number; kind: string; outcome: string; closed_at: string }[] };
function Data() {
  const { stats } = use(Shell), all = useLoad(() => call<Asks>('admin_requests'), stats.requests), { busy, run, msg } = useRun(), [no, setNo] = useState(''), r = useReason();
  const step = (x: Ask, what: string, reason: string, did: string) => run(async () => { const d = await api<{ holds?: Record<string, number> }>('data', { id: x.id, step: what, reason }); setNo(''); r.setWhy(''); await all.reload(); return d.holds ? `The file is ready. It holds ${Object.entries(d.holds).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(', ') || 'only their account'}. You can’t open it: their messages are in there.` : did; });
  return <><Head sub="You have 30 days to answer each one.">People asking for their data</Head><Wait of={all}>{() => <>
    <div className="asks">{all.data!.open.map((x) => { const left = daysLeft(x.created_at); return <section key={x.id}><div><span className="n">{Math.abs(left)}</span><b>{left < 0 ? 'days late' : left === 1 ? 'day left' : 'days left'}</b></div>
      <div><h2>{user(x.number)} {x.kind === 'copy' ? 'wants a copy' : 'wants something fixed'}</h2><p>{x.kind === 'copy' ? 'Profile, answers, matches and their own messages. Other people’s messages and names are left out.' : <>“{x.note}” <Person n={x.number} why="Asked us to fix their data">Open their page</Person></>}</p>{no === x.id && <Reason r={r} label="Why not? They get a right to complain, so be exact." />}</div>
      <div>{no === x.id ? <><button className="dark" disabled={busy} onClick={() => (r.why.trim().length < 3 ? run(async () => { r.need(); }) : step(x, 'no', r.why, 'Closed.'))}>Say no</button><button className="ink" onClick={() => setNo('')}>Back</button></> : <>{x.kind === 'copy' ? x.ready ? <button className="dark" disabled={busy} onClick={() => step(x, 'send', 'Sent their copy', 'Sent to their Dal email. The link stops working in 24 hours.')}>Send it to them</button> : <button className="dark" disabled={busy} onClick={() => step(x, 'file', 'Making their copy', '')}>Make the file</button> : <button className="dark" disabled={busy} onClick={() => step(x, 'fixed', 'Fixed after a check', 'Closed.')}>It’s fixed</button>}<button className="ink" disabled={busy} onClick={() => setNo(x.id)}>Say no, with a reason</button></>}</div></section>; })}
      {!all.data!.open.length && <p className="soft">Nobody is waiting.</p>}</div>
    <Msg msg={msg} />
    <h2>Done</h2><div className="table asked"><div className="th"><span>Who</span><span>Asked for</span><span>What we did</span><span>Closed</span></div>{all.data!.done.map((x) => <div key={x.id}><b>{user(x.number)}</b><span>{{ copy: 'Copy of data', fix: 'Fix something', delete: 'Delete everything' }[x.kind]}</span><span>{x.outcome}</span><span className="soft">{date(x.closed_at)}</span></div>)}{!all.data!.done.length && <p className="soft pad">None yet.</p>}</div>
    <p className="soft small">All answers are deleted by April 12, 2027, asked or not.</p>
  </>}</Wait></>;
}

// ---------- audit log ----------
type Line = { id: number; at: string; who: string; action: string; about: number | null; reason: string };
const DID: Record<string, string> = { ...SAID, opened: 'Opened', 'okay photo': 'Okayed a photo of', 'remove photo': 'Took down a photo of', verify: 'Passed the selfie of', 'reject selfie': 'Did not pass the selfie of', logout: 'Logged out', selfie: 'Asked for a new selfie from', suspended: 'Paused', 'logged in': 'Logged in', locked: 'Wrong password, 5 times', refused: 'Tried to open admin', 'new phone': 'Set up a new phone', 'report: nothing': 'Closed a report on', 'report: warned': 'Report: warned', 'report: suspended': 'Report: paused', 'report: banned': 'Report: removed', 'data: file': 'Made the data file of', 'data: send': 'Sent the data of', 'data: fixed': 'Fixed the data of', 'data: no': 'Said no to the data request of' };
function Log() {
  const [show, setShow] = useState<'all' | 'people' | 'photos' | 'logins'>('all'), list = useMore<Line>((before) => call('admin_history', { show, before: before?.id ?? null }), show), { busy, run, msg } = useRun();
  return <><Head sub="Nobody can edit or delete these lines, not even you.">Who did what</Head><div className="chips left"><Pick of={[['all', 'Everything'], ['people', 'People'], ['photos', 'Photos'], ['logins', 'Logins']]} on={show} set={setShow} /></div>
    <Wait of={list}>{() => <div className="table log"><div className="th"><span>When</span><span>Admin</span><span>What</span><span>Reason</span></div>{list.data!.map((l) => <div key={l.id}><span className="soft">{date(l.at)} {time(l.at)}</span><b>{l.who}</b><b className={/banned|locked|refused|remove photo/.test(l.action) ? 'hot' : ''}>{DID[l.action] ?? cap(l.action)}{l.about !== null && <> <Person n={l.about} why="Looking at the audit log" /></>}</b><span>{l.reason}</span></div>)}{!list.data!.length && <p className="soft pad">Nothing logged yet.</p>}</div>}</Wait>
    {!list.last && <button className="plain" disabled={busy} onClick={() => run(list.next)}>Show more</button>}<Msg msg={msg} /></>;
}

// ---------- your login ----------
type Me = { email: string; password_at: string; two_step_at: string | null; team: { id: string; number: number; me: boolean; today: boolean; tomorrow: boolean; phone: boolean }[] };
function You({ leave, again }: Props) {
  const me = useLoad(() => call<Me>('admin_me')), all = useLoad(async () => { const d = await say('devices'); return { here: d.here!, list: d.devices! }; }), { busy, run, msg } = useRun();
  const row = (x: Device, here: boolean) => <div className="device" key={x.id}><span><b>{here ? 'This computer' : x.device}</b><span className="soft">{here ? `${x.device}, now` : `Last here ${date(x.last_used_at).toLowerCase()}, ${time(x.last_used_at)}`}</span></span>{here ? <b className="ok">You’re here</b> : <button className="small plain" disabled={busy} onClick={() => run(async () => { await say('device-end', { id: x.id }); await all.reload(); return 'Logged out there. It can take 15 minutes.'; })}>Log out</button>}</div>;
  return <><Head>Your login</Head><Wait of={me}>{() => <>
    <div className="halves"><section className="box"><h2>Getting in</h2><dl><dt>Email</dt><dd>{me.data!.email}</dd><dt>Password</dt><dd>Changed {date(me.data!.password_at)}</dd><dt>Authenticator</dt><dd>{me.data!.two_step_at ? `On, since ${date(me.data!.two_step_at)}` : 'Off'}</dd><dt>Logs out after</dt><dd>15 minutes away</dd></dl><div className="row"><button className="plain" disabled={busy} onClick={() => void again('forgot')}>Change password</button><Sure className="plain" label="New phone" sure="Yes, my old one stops now" disabled={busy} onYes={() => run(async () => { await call('admin_new_phone', { who: me.data!.team.find((x) => x.me)!.id, reason: 'My own new phone' }); await again('setup'); })} /></div></section>
      <section className="box"><h2>Where you’re logged in</h2><Wait of={all}>{() => <>{all.data!.list.filter((x) => x.id === all.data!.here).map((x) => row(x, true))}{all.data!.list.filter((x) => x.id !== all.data!.here).map((x) => row(x, false))}</>}</Wait><button className="danger" disabled={busy} onClick={() => void leave('logout-all', 'out')}>Log out everywhere</button></section></div>
    <Msg msg={msg} /><h2>The team</h2>{me.data!.team.map((x) => <div className="device" key={x.id}><span><b>Admin {x.number}{x.me && ' (you)'}</b><span className="soft">{[x.today && 'On call today', x.tomorrow && 'On call tomorrow', !x.phone && 'No authenticator yet'].filter(Boolean).join('. ') || 'Off today'}</span></span>{!x.me && x.phone && <Sure className="small plain" label="Set up a new phone" sure="I saw them in person. Yes" disabled={busy} onYes={() => run(async () => { await call('admin_new_phone', { who: x.id, reason: 'Lost their phone, seen in person' }); await me.reload(); return `Done. Admin ${x.number} scans a new code at the next login.`; })} />}</div>)}
    <p className="soft small">Whoever is on call gets a ring for every new report. Admins can only be added in the database, never from this page.</p></>}</Wait></>;
}
function Logout({ leave }: Props) {
  const { stats: s } = use(Shell);
  return <div className="goodbye" role="dialog" aria-labelledby="lo"><div /><div><h1 id="lo">Log out?</h1><p>{s.reports ? <><b>{s.reports === 1 ? '1 report is' : `${s.reports} reports are`} still waiting.</b> The oldest is {age(s.oldest_report!)} old. Someone should be on call before you go.</> : 'No reports are waiting. See you.'}</p><div className="stack"><button onClick={() => void leave('logout', 'out')}>Log out</button><button className="plain" onClick={() => void leave('logout-all', 'out')}>Log out everywhere</button><a className="button plain" href="#today">Stay</a></div></div></div>;
}

export const PAGES: Record<string, { title: string; n?: keyof Pick<Stats, 'reports' | 'photos' | 'selfies' | 'events' | 'requests'>; View: (p: Props) => ReactNode }> = {
  today: { title: 'Today', View: Today }, reports: { title: 'Reports', n: 'reports', View: Reports }, photos: { title: 'Photo checks', n: 'photos', View: Photos }, selfies: { title: 'Selfie checks', n: 'selfies', View: Selfies }, match: { title: 'Match run', View: Match }, events: { title: 'Events', n: 'events', View: Events },
  users: { title: 'Users', View: Users }, interest: { title: 'Interest list', View: Interest }, quiz: { title: 'Quiz editor', View: Quiz }, emails: { title: 'Emails', View: Emails }, data: { title: 'Data requests', n: 'requests', View: Data }, log: { title: 'Audit log', View: Log },
  health: { title: 'Is it working?', View: Working },
  me: { title: 'Your login', View: You }, logout: { title: 'Log out', View: Logout },
};
