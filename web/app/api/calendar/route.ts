import { z } from 'zod';
import { addFile, addLink, addProvider, loginLink, ready, stateOk, syncDates } from '@/lib/calendar';
import { allow, asStudent, no, oops, student } from '@/lib/server';

export const maxDuration = 30;
const Body = z.discriminatedUnion('do', [
  z.object({ do: z.literal('link'), link: z.string().trim().min(10).max(2000) }),
  z.object({ do: z.literal('file'), text: z.string().min(20).max(1_000_000) }),
  z.object({ do: z.literal('start'), kind: z.enum(['google', 'outlook']), dates: z.boolean().optional() }),
  z.object({ do: z.literal('finish'), kind: z.enum(['google', 'outlook']), code: z.string().min(5).max(4000), state: z.string().max(400) }),
  z.object({ do: z.literal('date'), id: z.number().int().positive() }),
]);
/** Which calendars are switched on. The app hides what can't work yet. */
export async function GET(req: Request) {
  if (!(await student(req))) return no('Log in again.', 401);
  return Response.json({ google: ready('google'), outlook: ready('outlook') });
}
export async function POST(req: Request) {
  const who = await student(req);
  if (!who) return no('Log in again.', 401);
  if (!(await allow(`cal:${who}`, 10, 600))) return no('Too many tries. Wait a few minutes.', 429);
  const raw = await req.text(); if (raw.length > 1_100_000) return no('That calendar is too big.', 413);
  let b: z.infer<typeof Body>; try { b = Body.parse(JSON.parse(raw)); } catch { return no('That is not a calendar.', 400); }
  if (b.do === 'start') return ready(b.kind) ? Response.json({ url: loginLink(b.kind, who, b.dates) }) : no('Not switched on yet. Use a calendar link for now.', 503);
  if (b.do === 'finish' && !stateOk(b.state, b.kind, who)) return no('That took too long. Start again.', 400);
  if (b.do === 'date') {
    // someone just said "I'm in". Only for a date in their own chats
    const { data } = await asStudent(req).from('messages').select('id').eq('id', b.id).eq('kind', 'plan').eq('hearted', true).maybeSingle();
    if (!data) return no('That date isn’t there any more.', 404);
    try { await syncDates(b.id); return Response.json({ ok: true }); } catch (e) { await oops('dates to Google', e); return no('We couldn’t reach your calendar.', 502); } // the hourly job tries again
  }
  try {
    if (b.do === 'finish') return Response.json({ ok: true, dates: await addProvider(who, b.kind, b.code) });
    if (b.do === 'link') await addLink(who, b.link); else await addFile(who, b.text);
    return Response.json({ ok: true });
  } catch (e) { if (b.do === 'finish') await oops('calendar ' + b.kind, e); return no(b.do === 'link' ? 'We couldn’t read that link. Copy the public calendar link, the one that starts with https or webcal.' : 'We couldn’t read that calendar.', 400); }
}
