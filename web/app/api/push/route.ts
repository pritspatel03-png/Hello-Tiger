import { asStudent, DISCLAIMER, need, no, push, student } from '@/lib/server';

export const maxDuration = 300;
// Sends "Your matches are here" to phones, then by email. The database only hands out either list to an admin with two-step login.
export async function POST(req: Request) {
  if (!(await student(req))) return no('Log in again.', 401);
  const db = asStudent(req), tokens = await db.rpc('admin_push_tokens');
  if (tokens.error) return no('Not here.', 403);
  const sent = await push(tokens.data as string[], 'Your matches are here');
  // one email each, so nobody sees another address. No names, no matches: just come and look
  const list = await db.rpc('admin_match_emails');
  if (list.error) return Response.json({ sent, emailed: 0, emailsOf: null });
  const emails = list.data as string[];
  let emailed = 0;
  if (process.env.RESEND_API_KEY) for (let i = 0; i < emails.length; i += 100) {
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(emails.slice(i, i + 100).map((to) => ({ from: need('MAIL_FROM'), to, subject: 'Your matches are here', text: `Open Hello Tiger to see them. They last 48 hours.\n\nPassing is silent. Nobody is told.\n\n${DISCLAIMER}` }))),
    });
    if (res.ok) emailed += Math.min(100, emails.length - i);
  }
  return Response.json({ sent, emailed, emailsOf: emails.length });
}
