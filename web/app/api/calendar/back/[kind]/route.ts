import { isProvider } from '@/lib/calendar';

// Google and Microsoft send the student back here. This only hands the code to the app: the app sends it in with its own login,
// so a link from someone else can't connect your calendar to their account.
export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params, q = new URL(req.url).searchParams;
  if (!isProvider(kind)) return new Response(null, { status: 404 });
  const to = new URLSearchParams({ kind, code: (q.get('code') ?? '').slice(0, 4000), state: (q.get('state') ?? '').slice(0, 400) });
  return new Response(null, { status: 302, headers: { Location: `hellotiger://connect-calendar?${to}` } });
}
