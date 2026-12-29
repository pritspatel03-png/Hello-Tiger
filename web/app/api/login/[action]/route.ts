import { after } from 'next/server';
import { makeLogin, type Mail } from '@/lib/login';
import { email, ip, isHuman, need, note, oops, wipe } from '@/lib/server';

export const runtime = 'nodejs', preferredRegion = 'yul1'; // Montréal, next to the database
// known = signed up with an email that already has an account. Otherwise the code's purpose names the email
const kind = (m: Mail) => (m.kind === 'code' ? m.purpose : m.kind) as Parameters<typeof email>[1];

let ready: ReturnType<typeof makeLogin> | undefined;
const login = () => (ready ??= makeLogin({
  dbUrl: need('NEXT_PUBLIC_SUPABASE_URL') + '/rest/v1', dbKey: need('SUPABASE_SECRET_KEY'), signingKey: JSON.parse(need('LOGIN_SIGNING_KEY')),
  codeKey: need('LOGIN_CODE_KEY'), lockKey: need('LOGIN_LOCK_KEY'), site: need('NEXT_PUBLIC_SITE_URL'),
  ip, isHuman, wipe, later: (job) => after(job), send: async (m) => { if (m.kind === 'locked') await note(m.to, 'locked', {}); else await email(m.to, kind(m), { code: m.code }); },
}));
export const POST = async (r: Request, { params }: { params: Promise<{ action: string }> }) => {
  const { action } = await params, a = await login()(r, action);
  if (a.status >= 500) await oops('login ' + action);
  return a;
};
