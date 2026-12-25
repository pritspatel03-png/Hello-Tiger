// GIF pictures come through us, so the GIF company never sees a student's address. One host only, pictures only.
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join('/');
  if (!/^[A-Za-z0-9/_.-]{1,300}$/.test(path) || path.includes('..')) return new Response(null, { status: 404 });
  const r = await fetch('https://static.klipy.com/' + path, { redirect: 'error', signal: AbortSignal.timeout(8000) }).catch(() => null);
  const type = r?.headers.get('content-type') ?? '', size = Number(r?.headers.get('content-length') ?? 0);
  if (!r?.ok || !/^image\/(gif|webp|jpeg)$/.test(type) || size > 8_000_000) return new Response(null, { status: 404 });
  return new Response(r.body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable' } });
}
