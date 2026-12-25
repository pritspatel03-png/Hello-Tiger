import { no, ring, student } from '@/lib/server';

// The app calls this right after it sends something. It only hands out alerts the database already queued.
export async function POST(req: Request) {
  if (!(await student(req))) return no('Log in again.', 401);
  try { await ring(); return Response.json({ ok: true }); } catch { return no('Something broke on our side.', 500); }
}
