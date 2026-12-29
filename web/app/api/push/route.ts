import { allow, asStudent, email, mailer, need, no, oops, push, student } from '@/lib/server';

export const maxDuration = 300;
// Sends "Your matches are here" to phones, then by email. The database only hands out either list to an admin with two-step login.
export async function POST(req: Request) {
  const who = await student(req);
  if (!who) return no('Log in again.', 401);
  if (!(await allow(`push:${who}`, 5, 600))) return no('Slow down a little.', 429);
  const db = asStudent(req), tokens = await db.rpc('admin_push_tokens');
  if (tokens.error) return no('Not here.', 403);
  const { sent } = await push(tokens.data as string[], 'Your matches are here');
  // one email each, so nobody sees another address. No names, no matches: just come and look
  const list = await db.rpc('admin_match_emails');
  if (list.error) await oops('match emails', list.error);
  if (list.error) return Response.json({ sent, emailed: 0, emailsOf: null });
  const emails = list.data as string[];
  let emailed = 0;
  if (process.env.SMTP_PASS) {
    const via = mailer(true);
    for (let i = 0; i < emails.length; i += 5) {
      const went = (await Promise.all(emails.slice(i, i + 5).map((to) => email(to, 'matches', { link: need('NEXT_PUBLIC_SITE_URL') }, via)))).filter(Boolean).length;
      if (!went) break; // the day's limit is used up, or the server is down
      emailed += went;
    }
    via.close();
  }
  return Response.json({ sent, emailed, emailsOf: emails.length });
}
