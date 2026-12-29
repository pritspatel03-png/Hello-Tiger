import { z } from 'zod';
import { allow, asStudent, need, no, oops, student } from '@/lib/server';

const daily = async (path: string, body: object) => {
  const r = await fetch('https://api.daily.co/v1/' + path, { method: 'POST', headers: { Authorization: 'Bearer ' + need('DAILY_KEY'), 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  return { ok: r.ok, data: await r.json() as { url?: string; token?: string } };
};
export const GET = async (req: Request) => (await student(req)) ? Response.json({ on: !!process.env.DAILY_KEY }) : no('Log in again.', 401);
// Opens the room only after the other person said yes. The database decides, as this student.
export async function POST(req: Request) {
  const who = await student(req);
  if (!who) return no('Log in again.', 401);
  if (!(await allow(`call:${who}`, 20, 600))) return no('Slow down a little.', 429);
  if (!process.env.DAILY_KEY) return no('Calls are not switched on yet.', 503);
  const id = z.object({ id: z.uuid() }).safeParse(await req.json().catch(() => null));
  if (!id.success) return no('Not found.', 400);
  const kind = await asStudent(req).rpc('call_open', { cid: id.data.id });
  if (kind.error || !kind.data) return no('This call has ended.', 403);
  try {
    // two people, one hour, camera off to start, never recorded (recording is off unless asked for)
    const exp = Math.floor(Date.now() / 1000) + 3600, name = 'ht-' + id.data.id;
    await daily('rooms', { name, privacy: 'private', properties: { exp, max_participants: 2, eject_at_room_exp: true, start_video_off: true } }); // the second person's request finds it already there
    const t = await daily('meeting-tokens', { properties: { room_name: name, exp, eject_at_token_exp: true, start_video_off: true } });
    const room = await fetch('https://api.daily.co/v1/rooms/' + name, { headers: { Authorization: 'Bearer ' + need('DAILY_KEY') }, signal: AbortSignal.timeout(8000) });
    const { url } = await room.json() as { url?: string };
    if (!t.ok || !t.data.token || !url) throw new Error('daily');
    return Response.json({ url, token: t.data.token, kind: kind.data });
  } catch (e) { await oops('calls', e); return no('The call didn’t connect. Try again.', 502); }
}
