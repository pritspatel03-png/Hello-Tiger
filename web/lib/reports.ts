import type { SupabaseClient } from '@supabase/supabase-js';

export type Report = { id: string; about_name: string | null; reason: string; details: string | null; messages: { kind: string; body: string; url?: string }[]; created_at: string };
/** Open reports for the admin page. Every voice note gets its link in one request. The links last a minute. */
export async function loadReports(db: SupabaseClient): Promise<Report[]> {
  const { data, error } = await db.rpc('admin_reports');
  if (error) throw error;
  const rows = data as Report[], notes = rows.flatMap((r) => r.messages).filter((m) => m.kind === 'voice'), path = (m: { body: string }) => m.body.split(' ')[0];
  if (notes.length) {
    const signed = await db.storage.from('voice').createSignedUrls([...new Set(notes.map(path))], 60), links = new Map(signed.data?.map((x) => [x.path, x.signedUrl ?? undefined]));
    for (const m of notes) m.url = links.get(path(m));
  }
  return rows;
}
