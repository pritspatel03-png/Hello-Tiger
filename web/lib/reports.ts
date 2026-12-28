import type { SupabaseClient } from '@supabase/supabase-js';

export type Report = { id: string; number: number | null; before: number; last_outcome: string | null; closed_at: string | null; outcome: string | null; reason: string; details: string | null; messages: { kind: string; body: string; url?: string }[]; created_at: string };
/** Open or closed reports for the admin page. Every voice note gets its link in one request. The links last a minute. */
export async function loadReports(db: SupabaseClient, closed = false): Promise<Report[]> {
  const { data, error } = await db.rpc('admin_reports', { closed });
  if (error) throw new Error('The reports didn’t load. Try again.');
  const rows = data as Report[], notes = rows.flatMap((r) => r.messages).filter((m) => m.kind === 'voice'), path = (m: { body: string }) => m.body.split(' ')[0];
  if (notes.length) {
    const signed = await db.storage.from('voice').createSignedUrls([...new Set(notes.map(path))], 60), links = new Map(signed.data?.map((x) => [x.path, x.signedUrl ?? undefined]));
    for (const m of notes) m.url = links.get(path(m));
  }
  return rows;
}
