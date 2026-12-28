// Asks first: mail scanners open every link, and a link that acted by itself would take people off the list
export default async function Leave({ searchParams }: { searchParams: Promise<{ t?: string; done?: string }> }) {
  const { t, done } = await searchParams;
  return (
    <main>
      <h1>{done === 'yes' ? 'Done. No more emails.' : done ? 'That link didn’t work.' : 'Stop our emails?'}</h1>
      {done ? <p>{done === 'yes' ? 'We deleted what you gave us in the form too.' : 'Open the link from the newest email again.'}</p> : <><p>We take you off the list and delete what you gave us in the form.</p><form method="post" action={'/api/leave?t=' + encodeURIComponent(String(t ?? ''))}><button>Yes, stop them</button></form></>}
    </main>
  );
}
