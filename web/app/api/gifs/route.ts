import { z } from 'zod';
import { createHmac } from 'node:crypto';
import { allow, need, no, student } from '@/lib/server';

const file = z.object({ gif: z.object({ url: z.string() }).optional(), webp: z.object({ url: z.string() }).optional() }).optional();
// shortcut: this shape is from KLIPY's docs and has not met the real service yet. Try it once when you add the key
const Found = z.object({ data: z.object({ data: z.array(z.object({ title: z.string().optional(), file: z.object({ hd: file, md: file, sm: file, xs: file }) }).or(z.unknown().transform(() => null))) }) });
const HOST = 'https://static.klipy.com/';

// Our server asks, so KLIPY never sees who is searching. Strictest rating.
export async function GET(req: Request) {
  const who = await student(req);
  if (!who) return no('Log in again.', 401);
  const app = process.env.KLIPY_KEY;
  if (!app) return Response.json({ on: false, gifs: [] });
  if (!(await allow(`gif:${who}`, 60, 600))) return no('Slow down a little.', 429);
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 60);
  try {
    const name = createHmac('sha256', need('LOGIN_CODE_KEY')).update('gif|' + who).digest('hex').slice(0, 24);
    const r = await fetch(`https://api.klipy.com/api/v1/${encodeURIComponent(app)}/gifs/${q ? 'search' : 'trending'}?${new URLSearchParams({ ...(q && { q }), per_page: '24', customer_id: name, content_filter: 'high', format_filter: 'gif,webp' })}`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error('klipy ' + r.status);
    const gifs = Found.parse(await r.json()).data.data.flatMap((g) => {
      const small = g?.file.sm ?? g?.file.xs ?? g?.file.md, url = small?.webp?.url ?? small?.gif?.url;
      return url?.startsWith(HOST) && /^[A-Za-z0-9/_.-]{1,300}$/.test(url.slice(HOST.length)) ? [{ url, title: g!.title ?? 'GIF' }] : [];
    });
    return Response.json({ on: true, gifs });
  } catch (e) { console.error('gifs', e instanceof Error ? e.message.slice(0, 80) : 'failed'); return no('GIFs are resting. Try again in a minute.', 502); }
}
