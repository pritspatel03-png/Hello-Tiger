import { readFile } from 'node:fs/promises';

// The home page is one plain file, made once at build and served from the edge.
export const dynamic = 'force-static';
export async function GET() {
  const page = await readFile(process.cwd() + '/home/index.html', 'utf8');
  return new Response(page.replace('{{TURNSTILE}}', process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '').replaceAll('{{SITE}}', process.env.NEXT_PUBLIC_SITE_URL ?? ''), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
