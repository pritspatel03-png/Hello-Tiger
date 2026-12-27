import { after } from 'next/server';
import { makeLogin, type Mail } from '@/lib/login';
import { email, ip, isHuman, need, wipe } from '@/lib/server';

export const runtime = 'nodejs', preferredRegion = 'yul1'; // Montréal, next to the database
const words = (m: Mail): [string, string] => m.kind === 'changed'
  ? ['Your password was changed', 'Your Hello Tiger password was just changed, and every other device was logged out.\n\nIf this wasn’t you, use Forgot password now.']
  : [`${m.code} is your code`, `${m.kind === 'known' ? 'You already have a Hello Tiger account, so this code just logs you in.' : { signup: 'Welcome to Hello Tiger.', reset: 'Use this to pick a new password.', delete: 'Use this to delete your account.' }[m.purpose!] ?? 'Here is your code.'}\n\n${m.code}\n\nIt works once, for 10 minutes. We will never ask you for it.\nIf you didn’t ask for this, you can ignore it.`];

let ready: ReturnType<typeof makeLogin> | undefined;
const login = () => (ready ??= makeLogin({
  dbUrl: need('NEXT_PUBLIC_SUPABASE_URL') + '/rest/v1', dbKey: need('SUPABASE_SECRET_KEY'), signingKey: JSON.parse(need('LOGIN_SIGNING_KEY')),
  codeKey: need('LOGIN_CODE_KEY'), lockKey: need('LOGIN_LOCK_KEY'), site: need('NEXT_PUBLIC_SITE_URL'),
  ip, isHuman, wipe, later: (job) => after(job), send: async (m) => { await email(m.to, ...words(m)); },
}));
export const POST = async (r: Request, { params }: { params: Promise<{ action: string }> }) => login()(r, (await params).action);
