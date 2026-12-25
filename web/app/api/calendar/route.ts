import { z } from 'zod';
import { addFile, addLink, addProvider, loginLink, ready, stateOk } from '@/lib/calendar';
import { allow, no, student } from '@/lib/server';

export const maxDuration = 30;
const Body = z.discriminatedUnion('do', [
  z.object({ do: z.literal('link'), link: z.string().trim().min(10).max(2000) }),
  z.object({ do: z.literal('file'), text: z.string().min(20).max(1_000_000) }),
  z.object({ do: z.literal('start'), kind: z.enum(['google', 'outlook']) }),
  z.object({ do: z.literal('finish'), kind: z.enum(['google', 'outlook']), code: z.string().min(5).max(4000), state: z.string().max(400) }),
]);
export async function POST(req: Request) {
  const who = await student(req);
  if (!who) return no('Log in again.', 401);
  if (!(await allow(`cal:${who}`, 10, 600))) return no('Too many tries. Wait a few minutes.', 429);
  const raw = await req.text(); if (raw.length > 1_100_000) return no('That calendar is too big.', 413);
  let b: z.infer<typeof Body>; try { b = Body.parse(JSON.parse(raw)); } catch { return no('That is not a calendar.', 400); }
  if (b.do === 'start') return ready(b.kind) ? Response.json({ url: loginLink(b.kind, who) }) : no('Not switched on yet. Use a calendar link for now.', 503);
  if (b.do === 'finish' && !stateOk(b.state, b.kind, who)) return no('That took too long. Start again.', 400);
  try {
    if (b.do === 'link') await addLink(who, b.link); else if (b.do === 'file') await addFile(who, b.text); else await addProvider(who, b.kind, b.code);
    return Response.json({ ok: true });
  } catch { return no(b.do === 'link' ? 'We couldn’t read that link. Copy the public calendar link, the one that starts with https or webcal.' : 'We couldn’t read that calendar.', 400); }
}
