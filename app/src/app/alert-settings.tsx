import { useState } from 'react';
import { useMe } from '@/lib/me';
import { turnOnAlerts } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { Button, Err, Line, Lines, P, Page, Title, Toggle } from '@/lib/ui';

const KINDS = [['match', 'Match day', 'Feb 11 at 9:00 AM'], ['mutual', 'Mutual yes', 'The moment you both say yes'], ['chat', 'Messages and games', 'When it’s your turn'], ['events', 'Campus events', 'One short list a week']] as const;

export default function AlertSettings() {
  const { me, uid, refresh } = useMe(), [on, setOn] = useState<string[]>(me?.alerts ?? []), [note, setNote] = useState('');
  const flip = async (k: string) => {
    const next = on.includes(k) ? on.filter((x) => x !== k) : [...on, k];
    setOn(next); setNote('');
    const { error } = await supabase.from('private_details').update({ alerts: next }).eq('user_id', uid!);
    if (error) { setOn(on); setNote('That didn’t save. Try again.'); } else void refresh();
  };
  return (
    <Page back bar="Alerts" foot={<><Err>{note}</Err><Button kind="plain" icon="bell" label="Turn on alerts on this phone" onPress={async () => setNote(await turnOnAlerts())} /><P dim small>Marketing emails are always off unless you ask for them.</P></>}>
      <Title size={48}>We only text when it’s good.</Title>
      <Lines>
        {KINDS.map(([k, title, text]) => <Line key={k} title={title} note={text} right={<Toggle label={title} on={on.includes(k)} onChange={() => void flip(k)} />} />)}
        <Line title="Names on your lock screen" note="Never. It only says “New message”." />
      </Lines>
    </Page>
  );
}
