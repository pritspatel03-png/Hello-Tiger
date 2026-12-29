import { after } from 'next/server';
import { makeInterest } from '@/lib/interest';
import { email, ip, isHuman, need, oops } from '@/lib/server';

export const runtime = 'nodejs', preferredRegion = 'yul1';
let ready: ReturnType<typeof makeInterest> | undefined;
const ask = (r: Request) => (ready ??= makeInterest({
  dbUrl: need('NEXT_PUBLIC_SUPABASE_URL') + '/rest/v1', dbKey: need('SUPABASE_SECRET_KEY'), codeKey: need('LOGIN_CODE_KEY'), site: need('NEXT_PUBLIC_SITE_URL'),
  ip, isHuman, later: (job) => after(job),
  send: async (to, name, link) => { await email(to, 'confirm', { name, link }); },
}))(r);
export const POST = async (r: Request) => { const a = await ask(r); if (a.status >= 500) await oops('interest'); return a; };
