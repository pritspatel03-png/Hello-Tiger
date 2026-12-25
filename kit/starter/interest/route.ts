// web/app/api/interest/route.ts
import { after } from 'next/server';
import { makeInterest } from '@/lib/interest';

export const runtime = 'nodejs', preferredRegion = 'yul1';
const need = (n: string) => { const v = process.env[n]; if (!v) throw new Error('Missing ' + n); return v; };
let ready: ReturnType<typeof makeInterest> | undefined;
export const POST = (r: Request) => (ready ??= makeInterest({
  dbUrl: need('NEXT_PUBLIC_SUPABASE_URL') + '/rest/v1', dbKey: need('SUPABASE_SECRET_KEY'), codeKey: need('LOGIN_CODE_KEY'), site: need('NEXT_PUBLIC_SITE_URL'),
  ip: (q) => q.headers.get('x-vercel-forwarded-for') ?? 'unknown', later: (job) => after(job),
  isHuman: async (token, ip) => (await (await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret: need('TURNSTILE_SECRET_KEY'), response: token, remoteip: ip }) })).json()).success === true,
  send: async (to, name, link) => {
    const q = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + need('RESEND_API_KEY'), 'Content-Type': 'application/json' }, body: JSON.stringify({ from: need('MAIL_FROM'), to, subject: 'Confirm it’s you',
      text: `Hi ${name},\n\nTap this so we know it's really you, and we'll email you when the Hello Tiger app is ready:\n${link}\n\nIf this wasn't you, ignore it. We delete it after 7 days.\n\nIndependent student project. Not affiliated with, endorsed by, or operated by Dalhousie University.` }) });
    if (!q.ok) console.error('email failed', q.status);
  },
}))(r);
