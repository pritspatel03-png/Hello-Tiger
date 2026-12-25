// web/app/api/login/[action]/route.ts
import { after } from 'next/server';
import { makeLogin, type Mail } from '@/lib/login';

export const runtime = 'nodejs', preferredRegion = 'yul1'; // Montréal, next to the database
const need = (n: string) => { const v = process.env[n]; if (!v) throw new Error('Missing ' + n); return v; };
const words = (m: Mail) => m.kind === 'changed'
  ? { subject: 'Your password was changed', text: 'Your Hello Tiger password was just changed, and every other device was logged out.\n\nIf this wasn’t you, use Forgot password now.' }
  : { subject: `${m.code} is your code`, text: `${m.kind === 'known' ? 'You already have a Hello Tiger account, so this code just logs you in.' : { signup: 'Welcome to Hello Tiger.', reset: 'Use this to pick a new password.', delete: 'Use this to delete your account.' }[m.purpose!] ?? 'Here is your code.'}\n\n${m.code}\n\nIt works once, for 10 minutes. We will never ask you for it.\nIf you didn’t ask for this, you can ignore it.` };

let ready: ReturnType<typeof makeLogin> | undefined;
const login = () => (ready ??= makeLogin({
  dbUrl: need('NEXT_PUBLIC_SUPABASE_URL') + '/rest/v1', dbKey: need('SUPABASE_SECRET_KEY'), signingKey: JSON.parse(need('LOGIN_SIGNING_KEY')),
  codeKey: need('LOGIN_CODE_KEY'), lockKey: need('LOGIN_LOCK_KEY'), site: need('NEXT_PUBLIC_SITE_URL'),
  ip: (r) => r.headers.get('x-vercel-forwarded-for') ?? 'unknown', later: (job) => after(job),
  send: async (m) => {
    const w = words(m), r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + need('RESEND_API_KEY'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: need('MAIL_FROM'), to: m.to, subject: w.subject, text: w.text + '\n\nIndependent student project. Not affiliated with, endorsed by, or operated by Dalhousie University.' }) });
    if (!r.ok) console.error('email failed', r.status);
  },
  isHuman: async (token, ip) => (await (await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret: need('TURNSTILE_SECRET_KEY'), response: token, remoteip: ip }) })).json()).success === true,
}));
export const POST = async (r: Request, { params }: { params: Promise<{ action: string }> }) => login()(r, (await params).action);
