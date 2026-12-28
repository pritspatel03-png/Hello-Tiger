import { allow, ip, no, secretClient, whoLeaves } from '@/lib/server';

// The unsubscribe button, and the one inside Gmail and Outlook. The link is signed, so it only takes its own owner off the list.
export async function POST(req: Request) {
  if (!(await allow(`leave:${ip(req)}`, 60, 600))) return no('Slow down a little.', 429);
  const who = whoLeaves(new URL(req.url).searchParams.get('t') ?? '');
  const { error } = who ? await secretClient().rpc('leave_interest', { p_email: who }) : { error: true };
  return Response.redirect(new URL('/leave?done=' + (error ? 'no' : 'yes'), process.env.NEXT_PUBLIC_SITE_URL), 303);
}
