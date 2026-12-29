import { checkPhotos } from '@/lib/photos';
import { allow, no, oops, student } from '@/lib/server';

export const maxDuration = 60;
// The app calls this right after an upload. It only ever looks at the caller's own waiting photos.
export async function POST(req: Request) {
  const who = await student(req);
  if (!who) return no('Log in again.', 401);
  if (!(await allow(`photo:${who}`, 30, 600))) return no('Slow down a little.', 429);
  try { return Response.json(await checkPhotos(who)); } catch (e) { await oops('photo check', e); return no('We couldn’t check that photo. A person will.', 500); }
}
