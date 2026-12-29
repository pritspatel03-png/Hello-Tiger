import { secretClient } from '@/lib/server';

export const dynamic = 'force-dynamic';
// For an outside watcher (kit/BACKUPS.md): 200 if the website and the database both work, 503 if not. Says nothing else.
export async function GET() {
  try {
    const { error } = await secretClient().from('app_config').select('min_version').limit(1).abortSignal(AbortSignal.timeout(8000)).single();
    if (error) throw error;
    return new Response('ok');
  } catch { return new Response('down', { status: 503 }); }
}
