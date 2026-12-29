import 'server-only';
import { judge } from './photo';
import { oops, secretClient } from './server';

const small = (p: string) => p.replace(/-l\.jpg$/, '-s.jpg');
/** Looks at new photos, one student's or the oldest of everyone's. A photo that can't be checked stays hidden and goes to a person. */
export async function checkPhotos(who?: string) {
  const db = secretClient(), files = db.storage; // the database only lets our server decide, so a student's own login can't do this
  let q = db.from('photos').select('user_id, slot, path, blur_path').is('okayed_at', null).is('risk', null).order('created_at').limit(who ? 3 : 20);
  if (who) q = q.eq('user_id', who);
  const { data, error } = await q; if (error) throw new Error('photos');
  const removed: number[] = []; let waiting = 0;
  for (const p of data) {
    const seen = new Date().toISOString(), get = async (bucket: string, path: string) => { const r = await files.from(bucket).download(path); if (r.error) throw new Error('file'); return Buffer.from(await r.data.arrayBuffer()); };
    let v: Awaited<ReturnType<typeof judge>>;
    try { v = await judge(await Promise.all([...new Set([p.path, small(p.path)])].map((x) => get('photos', x))), await get('blurs', p.blur_path)); } catch (e) { await oops('photo check', e); v = { say: 'unsure', risk: 1 }; }
    if (v.say === 'no' && !who) v.say = 'unsure'; // nobody is there to be told, so a person looks
    const done = await db.rpc('photo_checked', { who: p.user_id, n: p.slot, file: p.path, seen, verdict: v.say, p_risk: v.risk }); if (done.error) throw new Error('photo_checked');
    if (v.say === 'unsure') waiting++;
    if (v.say === 'no' && done.data) { removed.push(p.slot); await files.from('photos').remove([p.path, small(p.path)]); await files.from('blurs').remove([p.blur_path]); } // the hourly job finds what this misses
  }
  return { removed, waiting };
}
