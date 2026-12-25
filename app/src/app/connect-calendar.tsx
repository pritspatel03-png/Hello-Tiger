import { useQuery } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { api, said } from '@/lib/api';
import { got, useMatches } from '@/lib/data';
import { weekChanged } from '@/lib/share';
import { supabase } from '@/lib/supabase';
import { Button, c, Check, Err, Field, font, Icon, P, Page, Title } from '@/lib/ui';

type Kind = 'google' | 'outlook' | 'link' | 'file';
const WAYS: [Kind, string, string, string][] = [['google', 'Google Calendar', 'Busy times, updated every hour', 'Connect'], ['outlook', 'Outlook', 'Your Dal account works too', 'Connect'], ['link', 'Apple Calendar', 'Paste a calendar link', 'Add link'], ['file', 'Class timetable', 'Upload the calendar file', 'Upload']];
let done = ''; // on Android the answer can arrive twice, from the browser and as a link. Each code works once

export default function Connect() {
  const back = useLocalSearchParams<{ kind?: string; code?: string; state?: string }>(), router = useRouter(), mutual = useMatches().matches?.filter((m) => m.mutual) ?? [], q = useQuery({ queryKey: ['week', 'calendars'], queryFn: () => got(supabase.rpc('my_calendars')) as Promise<{ kind: Kind }[]> });
  const [err, setErr] = useState(''), [busy, setBusy] = useState(''), [link, setLink] = useState<string | null>(null), have = q.data?.map((x) => x.kind) ?? [];
  const run = useCallback(async (kind: string, work: () => Promise<unknown>) => { setErr(''); setBusy(kind); try { await work(); await weekChanged(); setLink(null); } catch (e) { setErr(said(e)); } finally { setBusy(''); } }, []);
  const finish = useCallback((x: { kind?: string; code?: string; state?: string }) => { if (!x.kind || !x.code || !x.state || done === x.code) return; done = x.code; void run(x.kind, () => api('calendar', { do: 'finish', kind: x.kind, code: x.code, state: x.state })); }, [run]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- Google or Outlook sent them back here with a code
  useEffect(() => { finish(back); }, [back, finish]);
  const press = (kind: Kind) => {
    if (have.includes(kind)) return run(kind, async () => { const { error } = await supabase.rpc('drop_calendar', { what: kind }); if (error) throw error; });
    if (kind === 'link') return setLink('');
    if (kind === 'file') return run(kind, async () => {
      const f = await DocumentPicker.getDocumentAsync({ type: ['text/calendar', 'application/ics', '*/*'], copyToCacheDirectory: true });
      if (!f.canceled) await api('calendar', { do: 'file', text: await (await fetch(f.assets[0]!.uri)).text() });
    });
    return run(kind, async () => {
      const { url } = await api<{ url: string }>('calendar', { do: 'start', kind }), r = await WebBrowser.openAuthSessionAsync(url, 'hellotiger://connect-calendar');
      if (r.type === 'success') { const x = new URL(r.url).searchParams; finish({ kind, code: x.get('code') ?? undefined, state: x.get('state') ?? undefined }); }
    });
  };
  return (
    <Page back bar="Connect" foot={<><View style={{ flexDirection: 'row', gap: 12 }}><Icon name="lock" color={c.hot} /><View style={{ flex: 1 }}><P dim>Nobody sees this calendar. Sharing is a separate step, with one person at a time.</P></View></View>
      <Button label={mutual[0] ? 'Next: choose who sees it' : 'Done'} onPress={() => (mutual[0] ? router.push({ pathname: '/share-calendar', params: { id: mutual[0].id } }) : router.canGoBack() ? router.back() : router.replace('/calendar'))} /></>}>
      <Title size={50}>Bring your real week.</Title><P dim>We only read when you’re busy. Never what for.</P>
      {WAYS.map(([k, name, note, act]) => {
        const on = have.includes(k);
        return (
          <View key={k} style={{ borderRadius: 26, borderWidth: 2, borderColor: on ? c.gold : c.line, backgroundColor: c.card }}>
            <Pressable accessibilityRole="button" accessibilityState={{ checked: on, busy: busy === k }} disabled={!!busy} onPress={() => void press(k)} style={{ minHeight: 80, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}><Text style={{ fontFamily: font.heavy, fontSize: 18, color: c.cream }}>{name}</Text><Text style={{ fontFamily: font.body, fontSize: 15, color: c.sand, marginTop: 2 }}>{busy === k ? 'One moment…' : on ? 'Connected. Tap to remove.' : note}</Text></View>
              {on ? <Check on size={44} /> : <Text style={{ fontFamily: font.bold, fontSize: 15, color: c.hot }}>{act}</Text>}
            </Pressable>
            {k === 'link' && link !== null && !on && <View style={{ padding: 16, paddingTop: 0, gap: 10 }}><Field accessibilityLabel="Calendar link" value={link} onChangeText={setLink} placeholder="webcal://" autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={2000} /><P dim small>In Apple Calendar, make a calendar public and copy its link.</P><Button tall={50} label="Add link" disabled={link.trim().length < 10} onPress={() => run('link', () => api('calendar', { do: 'link', link: link.trim() }))} /></View>}
          </View>
        );
      })}
      <Err>{err}</Err>
    </Page>
  );
}
