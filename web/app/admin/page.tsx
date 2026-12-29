'use client';
import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import './admin.css';
import { Bad, call, forget, onEnd, say, Scene, Shell, type Stats } from './lib';
import { PAGES } from './pages';

const IDLE = 15 * 60_000, tries = new Map<string, number>();
type Step = 'login' | 'locked' | 'code' | 'setup' | 'forgot' | 'reset' | 'lost' | 'notyou' | 'out' | 'timed' | 'in';
const SCENES: Record<Exclude<Step, 'in'> | 'wrong', [string, string]> = { login: ['guard', '#14473c'], wrong: ['knock', '#5b2140'], locked: ['door', '#1b2f4a'], code: ['clocks', '#8a4f16'], setup: ['cables', '#5b2140'], forgot: ['box', '#2a2114'], reset: ['box', '#2a2114'], lost: ['dark', '#0b0a12'], notyou: ['cardboard', '#14473c'], out: ['suitcase', '#b9441f'], timed: ['padlock', '#1b2140'] };
/** "Chrome on Windows", so you know your own devices in the list */
const device = () => { const u = navigator.userAgent; return `${/Edg/.test(u) ? 'Edge' : /Firefox/.test(u) ? 'Firefox' : /Chrome/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'Browser'} on ${/Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iPhone' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : 'a computer'}, admin`; };
// a full load: the home page is its own HTML file, not a Next.js page
// eslint-disable-next-line @next/next/no-location-assign-relative-destination
const home = () => location.assign('/');
const digits = (t: string) => t.replace(/\D/g, '').slice(0, 6);
const dal = (t: string) => t.trim().toLowerCase().replace(/@dal\.ca$/, '') + '@dal.ca';

export default function Admin() {
  const [step, setStep] = useState<Step>('login');
  const [qr, setQr] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [wrong, setWrong] = useState(false);
  const [name, setName] = useState(''), [code, setCode] = useState(''), [until, setUntil] = useState(0), [human, setHuman] = useState('');
  const to = useCallback((s: Step) => { setStep(s); setErr(''); setWrong(false); setCode(''); }, []);
  const go = async (work: () => Promise<void>) => { if (busy) return; setBusy(true); setErr(''); try { await work(); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  const submit = (e: FormEvent<HTMLFormElement>, work: (f: FormData) => Promise<void>) => { e.preventDefault(); const f = new FormData(e.currentTarget); void go(() => work(f)); };

  const leave = useCallback(async (how: 'logout' | 'logout-all', then: Step) => { await say(how).catch(() => {}); forget(); history.replaceState(null, '', location.pathname); to(then); }, [to]);
  useEffect(() => onEnd(() => to('login')), [to]);
  // a password alone opens nothing: this only finds out which step comes next. The database checks the numbers on every page after it
  const inside = async () => {
    const who = await call<string>('knock_admin');
    if (who === 'no') return leave('logout', 'notyou');
    if (who === 'setup') setQr((await say('two-step-start')).link ?? '');
    to(who === 'setup' ? 'setup' : 'code');
  };
  const login = (e: FormEvent<HTMLFormElement>) => submit(e, async (f) => {
    forget(); setWrong(false); const email = dal(name);
    try { await say('password', { email, password: String(f.get('password')), device: device() }); } catch (x) {
      // counted here and not told by the server, so nobody learns which usernames exist. The real lock is in the database
      if (!(x instanceof Bad) || x.status !== 400 || !x.message.startsWith('That email and password')) throw x;
      const n = (tries.get(email) ?? 0) + 1; tries.set(email, n);
      if (n >= 5) { tries.delete(email); setUntil(Date.now() + IDLE); return to('locked'); }
      setWrong(true); throw new Error(`Wrong username or password. ${5 - n === 1 ? '1 try' : 5 - n + ' tries'} left, then admin locks for 15 minutes.`);
    }
    tries.delete(email); await inside();
  });
  const verify = (e: FormEvent<HTMLFormElement>) => submit(e, async () => { if (code.length !== 6) throw new Error('Type all six numbers.'); try { await say('two-step', { code }); } catch (x) { setCode(''); throw x; } setQr(''); to('in'); });
  const forgot = (e: FormEvent<HTMLFormElement>) => submit(e, async () => { await say('forgot', { email: dal(name), human }); to('reset'); });
  const reset = (e: FormEvent<HTMLFormElement>) => submit(e, async (f) => { const { ticket } = await say('forgot-check', { email: dal(name), code }); await say('forgot-finish', { ticket, password: String(f.get('password')), device: device() }); await inside(); });

  if (step === 'in') return <Inside leave={leave} again={async (what) => { if (what === 'forgot') return leave('logout', 'forgot'); setQr((await say('two-step-start')).link ?? ''); to('setup'); }} />;
  const [art, bg] = SCENES[step === 'login' && wrong ? 'wrong' : step];
  const username = <label>Dal username<span className="dal"><input name="username" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="username" autoCapitalize="none" spellCheck={false} aria-invalid={wrong} /><i>@dal.ca</i></span></label>;
  const error = err && <p className="say bad" role="alert">{err}</p>, back = <button type="button" className="plain" onClick={() => to('login')}>Back to log in</button>;
  const views: Record<Exclude<Step, 'in'>, ReactNode> = {
    // method="post": without it, a press before the page is ready would put the password in the address
    login: <form method="post" onSubmit={login}><h1>{wrong ? 'That didn’t work.' : 'Staff only.'}</h1><p className="lead">{wrong ? 'Check both boxes and try again.' : 'Log in with your Hello Tiger admin account.'}</p>{username}<label>Password<input name="password" type="password" required autoComplete="current-password" aria-invalid={wrong} /></label>{error}
      <button disabled={busy}>{busy ? 'One second' : wrong ? 'Try again' : 'Next'}</button><button type="button" className="plain" onClick={() => to('forgot')}>Forgot password</button><p className="foot">Not on the team? This page isn’t for you. The app is.</p></form>,
    locked: <div><h1>Locked for 15 minutes.</h1><p className="lead">Too many wrong tries. We emailed every admin about it.</p><Clock until={until} done={() => to('login')} /><p className="lead">Wasn’t you? Change your password as soon as this ends.</p><button className="plain" onClick={() => to('forgot')}>I forgot my password</button></div>,
    code: <form method="post" onSubmit={verify}><h1>Now the six numbers.</h1><p className="lead">Open your authenticator app and type the code for Hello Tiger admin. It changes every 30 seconds.</p><label>Six-digit code<input className={'six' + (code.length === 6 ? ' full' : '')} name="code" value={code} onChange={(e) => setCode(digits(e.target.value))} inputMode="numeric" autoComplete="one-time-code" autoFocus /></label><div className="say" role="status">{code.length === 6 ? 'All six. You’re good.' : `${6 - code.length} to go`}</div>{error}
      <button disabled={busy}>Open admin</button><button type="button" className="plain" onClick={() => void leave('logout', 'lost')}>Lost my phone</button></form>,
    setup: <form method="post" onSubmit={verify}><h1>Connect your authenticator.</h1><ol><li><b>1.</b> Open an authenticator app on your phone.</li><li><b>2.</b> Scan this. Do it now, because the first phone to scan it wins.</li></ol><div className="qr">{qr && <QRCodeSVG value={qr} size={176} bgColor="#fff6dd" fgColor="#241a05" title="QR code for your authenticator app" />}</div><details><summary>Can’t scan it?</summary><p>Type this key in the app: <code>{/secret=(\w+)/.exec(qr)?.[1]}</code></p></details><label>3. Type the code it shows<input name="code" value={code} onChange={(e) => setCode(digits(e.target.value))} inputMode="numeric" autoComplete="one-time-code" placeholder="Six digits" /></label>{error}<button disabled={busy}>Turn it on</button></form>,
    forgot: <form method="post" onSubmit={forgot}><h1>Lost your password?</h1><p className="lead">We’ll email a 6-digit code to your Dal address. You still need your authenticator app after that.</p>{username}<Human onDone={setHuman} />{error}<button disabled={busy}>Email me a code</button>{back}</form>,
    reset: <form method="post" onSubmit={reset}><h1>Check your email.</h1><p className="lead">If {dal(name)} has an account, a code is on its way. It works once, for 10 minutes.</p><label>Six-digit code<input name="code" value={code} onChange={(e) => setCode(digits(e.target.value))} inputMode="numeric" autoComplete="one-time-code" required /></label><label>New password<input name="password" type="password" minLength={10} maxLength={200} required autoComplete="new-password" placeholder="10 characters or more" /></label>{error}<button disabled={busy}>Save it</button>{back}</form>,
    lost: <div><h1>No phone, no admin.</h1><p className="lead">There’s no way around this on purpose. If there were, a thief could use it too.</p><div className="tip"><b>What to do</b>Ask another admin to press “Set up a new phone” for you, after they see you in person. Your old phone stops working right away.</div><button onClick={() => to('login')}>Back to log in</button></div>,
    notyou: <div><h1>Nothing to see here.</h1><p className="lead">Your account works in the app, but it can’t open admin.</p><button onClick={home}>Go to the home page</button><button className="plain" onClick={() => to('login')}>Use another account</button><p className="foot">This try was written in the audit log.</p></div>,
    out: <div><h1>You’re out. Bye.</h1><p className="lead">Admin is closed on this computer. New reports still ring your phone.</p><button onClick={() => to('login')}>Log in again</button><p className="foot">On a shared computer? Close this tab too.</p></div>,
    timed: <div><h1>You dozed off.</h1><p className="lead">Nobody touched admin for 15 minutes, so we logged you out. Anything you already saved is safe.</p><button onClick={() => to('login')}>Log in again</button></div>,
  };
  return <div className="door"><div className="panel" key={art}><Scene name={art} bg={bg} /><b>Hello Tiger <span>admin</span></b></div><main key={step}>{views[step]}</main></div>;
}

function Clock({ until, done }: { until: number; done: () => void }) {
  const [left, setLeft] = useState(IDLE), end = useRef(done);
  useEffect(() => { end.current = done; });
  useEffect(() => { const t = setInterval(() => { const x = until - Date.now(); setLeft(x); if (x <= 0) end.current(); }, 500); return () => clearInterval(t); }, [until]);
  const s = Math.max(0, Math.ceil(left / 1000));
  return <div className="clock" role="timer">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</div>;
}
/** Cloudflare's check, the same as on the home page. Nothing to press for almost everyone */
function Human({ onDone }: { onDone: (token: string) => void }) {
  const box = useRef<HTMLDivElement>(null), site = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY, tell = useRef(onDone);
  useEffect(() => {
    if (!site) return;
    type Turnstile = { render: (el: HTMLElement, o: object) => string; remove: (id: string) => void };
    const w = window as unknown as { turnstile?: Turnstile }; let id: string | undefined;
    const show = () => { if (box.current && w.turnstile) id = w.turnstile.render(box.current, { sitekey: site, theme: 'dark', size: 'flexible', appearance: 'interaction-only', callback: tell.current }); };
    if (w.turnstile) show(); else { const s = Object.assign(document.createElement('script'), { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', onload: show }); document.head.append(s); }
    return () => { if (id) w.turnstile?.remove(id); };
  }, [site]);
  return <div ref={box} />;
}

const read = () => { const [id, more] = location.hash.slice(1).split('/'); return { id: Object.hasOwn(PAGES, id) ? id : 'today', more: more ?? '' }; };
function Inside({ leave, again }: { leave: (how: 'logout' | 'logout-all', then: Step) => Promise<void>; again: (what: 'forgot' | 'setup') => Promise<void> }) {
  const [stats, setStats] = useState<Stats>(), [bad, setBad] = useState(''), [at, setAt] = useState(read), nav = useRef<HTMLElement>(null);
  const refresh = useCallback(async () => { try { setStats(await call<Stats>('admin_stats')); setBad(''); } catch (e) { setBad((e as Error).message); } }, []);
  useEffect(() => { const f = () => { setAt(read()); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the numbers in the menu
  useEffect(() => { void refresh(); const t = setInterval(() => { if (!document.hidden) void refresh(); }, 60_000); return () => clearInterval(t); }, [refresh, at.id]);
  useEffect(() => { nav.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [at.id, !stats]); // eslint-disable-line react-hooks/exhaustive-deps
  // 15 minutes without a touch. Checked on coming back too, because a sleeping tab has no timers
  useEffect(() => {
    let last = Date.now(); const touch = () => { last = Date.now(); }, look = () => { if (Date.now() - last > IDLE) void leave('logout', 'timed'); };
    const on = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll'], t = setInterval(look, 5000);
    for (const e of on) addEventListener(e, touch, { passive: true });
    const back = () => { if (!document.hidden) look(); }; document.addEventListener('visibilitychange', back);
    return () => { clearInterval(t); for (const e of on) removeEventListener(e, touch); document.removeEventListener('visibilitychange', back); };
  }, [leave]);
  const { View } = PAGES[at.id], link = (id: string) => { const { title, n } = PAGES[id], k = stats && n ? stats[n] : 0; return <a key={id} href={'#' + id} aria-current={at.id === id ? 'page' : undefined} className={id === 'logout' ? 'bye' : undefined}><span>{title}</span>{k > 0 && <b>{k}</b>}</a>; };
  return (
    <div className="admin">
      <nav aria-label="Admin" ref={nav}><div className="mark">Hello <span>Tiger</span></div>{Object.keys(PAGES).slice(0, 13).map(link)}<hr />{link('me')}{link('logout')}</nav>
      <main key={at.id + at.more}>{stats ? <Shell value={{ stats, refresh }}><View more={at.more} leave={leave} again={again} /></Shell> : bad ? <div className="oops"><p role="alert">{bad}</p><button className="plain" onClick={() => void refresh()}>Try again</button></div> : <div className="wait" role="status" aria-label="Loading"><i /><i /><i /></div>}</main>
    </div>
  );
}
