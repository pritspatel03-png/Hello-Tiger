import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { allow, asStudent, leaveLink, mailer, no, note, secretClient, student } from '@/lib/server';

export const maxDuration = 300, preferredRegion = 'yul1';
// The admin steps that end in an email or a file. Everything else the page asks the database directly.
// Each one first calls a database function AS THE ADMIN: that checks the admins table and two-step login, and writes the log.
const reason = z.string().trim().min(3, 'Write your reason first. It goes in the log.').max(300), id = z.uuid();
const NOTICE = ['warned', 'suspended', 'banned', 'active', 'selfie'] as const;
const shapes = {
  act: z.object({ who: id, action: z.enum([...NOTICE, 'logout']), reason }),
  report: z.object({ id, action: z.enum(['nothing', 'warned', 'suspended', 'banned']), reason }),
  data: z.object({ id, step: z.enum(['file', 'send', 'fixed', 'no']), reason }),
  launch: z.object({ step: z.enum(['test', 'send']), subject: z.string().trim().min(1, 'Write a subject.').max(120), message: z.string().trim().min(1, 'Write a message.').max(2000), reason }),
};
class Refused extends Error { constructor(say: string, public status: number) { super(say); } }

const jobs: { [K in keyof typeof shapes]: (b: z.infer<(typeof shapes)[K]>, ask: <T>(fn: string, args: object) => Promise<T>) => Promise<object> } = {
  act: async (b, ask) => { await ask('admin_act', b); return { emailed: b.action === 'logout' ? null : await tell(b.who, b.action, b.reason) }; },
  report: async (b, ask) => { const who = await ask<string | null>('admin_close_report', { rid: b.id, action: b.action, reason: b.reason }); return { emailed: who && b.action !== 'nothing' ? await tell(who, b.action, b.reason) : null }; },
  data: async (b, ask) => {
    const r = await ask<{ account: string; file: string | null }>('admin_request', { rid: b.id, step: b.step, reason: b.reason }), db = secretClient(), files = db.storage.from('exports');
    if (b.step === 'file') {
      const copy = await db.rpc('data_copy', { p_account: r.account }), file = `${r.account}/${randomUUID()}.json`;
      if (copy.error || (await files.upload(file, JSON.stringify(copy.data, null, 2), { contentType: 'application/json' })).error || (await db.from('data_requests').update({ file }).eq('id', b.id)).error) throw new Error('export');
      // what is in it, never the words: admins can't read chats
      return { holds: Object.fromEntries(Object.entries(copy.data as Record<string, unknown>).filter((x): x is [string, unknown[]] => Array.isArray(x[1])).map(([k, v]) => [k, v.length])) };
    }
    if (b.step === 'send') {
      const link = await files.createSignedUrl(r.file!, 86400, { download: 'hello-tiger-my-data.json' }); if (link.error) throw new Refused('That file is too old. Make it again.', 400);
      if (!(await note(await address(r.account), 'data', { link: link.data.signedUrl }))) throw new Refused('The email didn’t send. Try again.', 502);
      if ((await db.from('data_requests').update({ closed_at: new Date().toISOString(), outcome: 'Sent. The link worked for 24 hours' }).eq('id', b.id)).error) throw new Error('close');
    }
    return {};
  },
  launch: async (b, ask) => {
    const post = process.env.MAILING_ADDRESS; if (!post) throw new Refused('Add MAILING_ADDRESS on the server first. The law asks for it.', 400);
    const send = (to: string, via?: ReturnType<typeof mailer>) => { const leave = leaveLink(to); return note(to, 'launch', { subject: b.subject, message: b.message }, { via, foot: [`you get this because you asked us to tell you. stop these emails: ${leave}`, post], headers: { 'List-Unsubscribe': `<${leave.replace('/leave?', '/api/leave?')}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }); };
    const me = await ask<string>('admin_launch', { step: b.step, p_subject: b.subject, p_message: b.message, reason: b.reason });
    if (b.step === 'test') { if (!(await send(me))) throw new Refused('The test didn’t send. Try again.', 502); return { to: me }; }
    // shortcut: runs inside one request and Gmail stops at about 500 a day. Press the button again for the rest, or move to a mail service past that
    const db = secretClient(), via = process.env.SMTP_PASS ? mailer(true) : undefined, stop = Date.now() + 270_000; let sent = 0;
    while (Date.now() < stop) {
      const next = await db.rpc('launch_next', { p_max: 5 }); if (next.error) throw new Error('launch_next');
      const who = next.data as { email: string }[]; if (!who.length) break;
      const went = await Promise.all(who.map((x) => send(x.email, via))), back = who.filter((_, i) => !went[i]).map((x) => x.email);
      sent += who.length - back.length;
      if (back.length) await db.rpc('launch_back', { p_emails: back });
      if (back.length === who.length) break; // the day's limit is used up, or the server is down
    }
    via?.close();
    return { sent };
  },
};
const address = async (who: string) => { const { data } = await secretClient().rpc('login_email', { p_account: who }); if (!data) throw new Refused('That account is gone.', 404); return data as string; };
const tell = async (who: string, what: (typeof NOTICE)[number], why: string) => note(await address(who), what, { reason: why });

export async function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
  const who = await student(req);
  if (!who) return no('Log in again.', 401);
  if (!(await allow(`admin:${who}`, 300, 600))) return no('Slow down a little.', 429);
  const { action } = await params; if (!Object.hasOwn(shapes, action)) return no('Not here.', 404);
  const what = action as keyof typeof shapes, db = asStudent(req);
  // before the body is even read: a student learns nothing here, not even what the fields are called
  if ((await db.rpc('admin_stats')).error) return no('Not here.', 403);
  const b = shapes[what].safeParse(await req.json().catch(() => null)); if (!b.success) return no(b.error.issues.find((i) => i.code === 'too_small')?.message ?? 'Check what you typed.', 400);
  try {
    return Response.json(await (jobs[what] as (b: unknown, ask: <T>(fn: string, args: object) => Promise<T>) => Promise<object>)(b.data, async <T,>(fn: string, args: object) => {
      const r = await db.rpc(fn, args); if (r.error) throw new Refused(r.error.code === 'P0001' && r.error.message !== 'not available' ? r.error.message : 'That can’t be done now.', 400); return r.data as T; // P0001: a sentence we wrote ourselves
    }));
  } catch (e) {
    if (e instanceof Refused) return no(e.message, e.status);
    console.error('admin', what, e instanceof Error ? e.message : 'failed'); return no('Something broke on our side. Try again.', 500);
  }
}
