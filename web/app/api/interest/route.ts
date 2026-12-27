import { after } from 'next/server';
import { makeInterest } from '@/lib/interest';
import { email, ip, isHuman, need } from '@/lib/server';

export const runtime = 'nodejs', preferredRegion = 'yul1';
let ready: ReturnType<typeof makeInterest> | undefined;
export const POST = (r: Request) => (ready ??= makeInterest({
  dbUrl: need('NEXT_PUBLIC_SUPABASE_URL') + '/rest/v1', dbKey: need('SUPABASE_SECRET_KEY'), codeKey: need('LOGIN_CODE_KEY'), site: need('NEXT_PUBLIC_SITE_URL'),
  ip, isHuman, later: (job) => after(job),
  send: async (to, name, link) => { await email(to, 'Confirm it’s you', `Hi ${name},\n\nTap this so we know it's really you, and we'll email you when the Hello Tiger app is ready:\n${link}\n\nIf this wasn't you, ignore it. We delete it after 7 days.`); },
}))(r);
