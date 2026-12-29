import { timingSafeEqual } from 'node:crypto';
import { syncDates, syncDue } from '@/lib/calendar';
import { checkPhotos } from '@/lib/photos';
import { oops, ring, secretClient } from '@/lib/server';

export const maxDuration = 300;
// Called every hour by .github/workflows/cleanup.yml. Each job runs even if another one fails.
async function run(req: Request) {
  const want = Buffer.from(`Bearer ${process.env.CRON_SECRET}`), got = Buffer.from(req.headers.get('authorization') ?? '');
  if (!process.env.CRON_SECRET || want.length !== got.length || !timingSafeEqual(want, got)) return new Response(null, { status: 401 });

  const db = secretClient(), ok = <T,>(r: { data: T; error: unknown }) => { if (r.error) throw new Error('database'); return r.data; };
  const jobs = {
    // selfies: gone once decided, or after 24 hours
    selfies: async () => {
      const old = ok(await db.from('verifications').select('user_id, path, status').or(`status.neq.pending,created_at.lt.${new Date(Date.now() - 86400_000).toISOString()}`).limit(500)) ?? [];
      if (!old.length) return;
      ok(await db.storage.from('selfies').remove(old.map((v) => v.path)));
      const stale = old.filter((v) => v.status === 'pending').map((v) => v.user_id);
      if (stale.length) ok(await db.from('verifications').delete().in('user_id', stale));
    },
    // photos and voice notes of deleted accounts, or that were swapped for another
    files: async () => {
      for (let n = 0; n < 25; n++) { // 200 at a time, up to 5,000 an hour
        const list = ok(await db.rpc('unused_files')) as [string, string][];
        if (!list.length) return;
        for (const bucket of new Set(list.map((f) => f[0]))) ok(await db.storage.from(bucket).remove(list.filter((f) => f[0] === bucket).map((f) => f[1])));
      }
    },
    login: async () => { ok(await db.rpc('login_tidy')); ok(await db.rpc('tidy_alerts')); },
    photos: () => checkPhotos(), // from old copies of the app, or a check that broke off
    calendars: syncDue,
    dates: () => syncDates(),
    alerts: async () => { ok(await db.rpc('queue_events')); await ring(); },
  };
  const failed: string[] = [];
  for (const [name, job] of Object.entries(jobs)) try { await job(); } catch { failed.push(name); }
  for (const name of failed) await oops('clean-up ' + name);
  await db.rpc('job_done', { p_name: 'clean-up', p_failed: failed.join(', ') }); // the admin page says when this last ran
  return Response.json({ failed }, { status: failed.length ? 500 : 200 });
}
export const POST = run, GET = run; // Vercel's own timer uses GET
