import { allow, no, oops, ring, student } from '@/lib/server';

// The app calls this right after it sends something. It only hands out alerts the database already queued.
export async function POST(req: Request) {
  const who = await student(req);
  if (!who) return no('Log in again.', 401);
  if (!(await allow(`ring:${who}`, 300, 600))) return no('Slow down a little.', 429);
  try { await ring(); return Response.json({ ok: true }); } catch (e) { await oops('phone alerts', e); return no('Something broke on our side.', 500); }
}
