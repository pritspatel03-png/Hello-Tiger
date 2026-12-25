import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { setCheckin } from '@/lib/checkin';
import { IDEA_LIST } from '@/lib/ideas';
import { useMe } from '@/lib/me';
import { askOut } from '@/lib/plan';
import { useMyWeek, useTheirWeek } from '@/lib/share';
import { clock, dayKey, shortClock } from '@/lib/time';
import { Button, c, Chips, Err, Field, font, Line, Lines, Option, P, Page, Tap, Title, Toggle } from '@/lib/ui';
import { at as when, HOURS } from '@/lib/week';

const past = (d: Date) => +d < Date.now(), part = (h: number) => (h < 17 ? 0 : h < 21 ? 1 : 2);
export default function Plan() {
  const { id, name, ...given } = useLocalSearchParams<{ id: string; name: string; day?: string; part?: string; idea?: string }>(), router = useRouter(), uid = useMe().uid!, mine = useMyWeek().data, theirs = useTheirWeek(id).data;
  const [days] = useState(() => Array.from({ length: 10 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return dayKey(d); })), [day, setDay] = useState(given.day && days.includes(given.day) ? given.day : days[1]!);
  const [hour, setHour] = useState(HOURS[Number(given.part ?? 1)]?.[given.part === '1' || !given.part ? 2 : 0] ?? 19), [idea, setIdea] = useState(given.idea || IDEA_LIST[0]!.name), [place, setPlace] = useState(() => IDEA_LIST.find((x) => x.name === given.idea)?.place ?? IDEA_LIST[0]!.place), [open, setOpen] = useState(''), [safe, setSafe] = useState(true), [err, setErr] = useState('');
  const at = when(day, hour), check = new Date(+at + 90 * 60000), known = IDEA_LIST.find((x) => x.name === idea);
  const bothFree = (d: string, p?: number) => !!mine?.some((s) => s.day === d && s.free && (p === undefined || s.part === p) && theirs?.some((t) => t.day === d && t.part === s.part && t.free));
  const send = async () => {
    if (past(at)) return setErr('That time has passed. Pick a later one.');
    if (!idea.trim() || !place.trim()) return setErr('Add what and where, somewhere public.');
    setErr('');
    try { await askOut(id, uid, { at, idea, place }); } catch { return setErr('The plan didn’t send. Try again.'); }
    const reminded = safe ? await setCheckin({ at: +check, name, match: id }) : true;
    router.dismissTo({ pathname: '/chat/[id]', params: { id, note: reminded ? '' : 'Plan sent, but this phone can’t remind you. Open Dates to check in.' } });
  };
  return (
    <Page back bar={`Plan with ${name}`} foot={<><Err>{err}</Err><P bold center>{at.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}, {clock(at)}</P><Button icon="send" label={`Send the plan to ${name}`} onPress={send} /></>}>
      <Title size={44}>{theirs?.length ? 'Pick a night you’re both free.' : 'Pick a night.'}</Title>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -22, flexGrow: 0 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 22 }}>
        {days.map((d) => { const on = d === day, x = when(d, 12), ink = on ? c.onGold : c.cream; return (
          <Pressable key={d} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setDay(d)} style={{ width: 108, height: 112, borderRadius: 26, borderWidth: 2, borderColor: on ? c.gold : c.line, backgroundColor: on ? c.gold : c.card, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.bold, fontSize: 15, color: ink }}>{x.toLocaleDateString('en-US', { weekday: 'short' })}</Text><Text style={{ fontFamily: font.title, fontSize: 36, lineHeight: 46, color: ink }}>{x.getDate()}</Text>{bothFree(d) ? <Text style={{ fontFamily: font.bold, fontSize: 13, color: ink }}>Both free</Text> : null}
          </Pressable>); })}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -22, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 22 }}>{HOURS.flat().map((h) => <Option key={h} label={shortClock(when(day, h)) + (bothFree(day, part(h)) ? ' ♥' : '')} on={h === hour} onPress={() => setHour(h)} />)}</ScrollView>
      <Lines>
        <Line icon={known?.icon ?? 'star'} title={idea || 'What?'} note={known?.short} right={<Tap label={open === 'idea' ? 'Done' : 'Change'} onPress={() => setOpen(open === 'idea' ? '' : 'idea')} />} />
        {open === 'idea' && <View style={{ gap: 10, paddingBottom: 14 }}><Chips>{IDEA_LIST.map((x) => <Option key={x.id} label={x.name} on={idea === x.name} onPress={() => { setIdea(x.name); setPlace(x.place); }} />)}</Chips><Field accessibilityLabel="Your own idea" placeholder="Or your own idea" value={known ? '' : idea} onChangeText={setIdea} maxLength={80} /></View>}
        <Line icon="pin" title={place ? `Meet: ${place}` : 'Meet where?'} note="Not at anyone’s home. Ever, for a first date." right={<Tap label={open === 'place' ? 'Done' : 'Change'} onPress={() => setOpen(open === 'place' ? '' : 'place')} />} />
        {open === 'place' && <View style={{ paddingBottom: 14 }}><Field accessibilityLabel="Meet where?" value={place} onChangeText={setPlace} maxLength={80} placeholder="At the front doors" /></View>}
        <Line icon="shield" title="Safety check-in" note={`We ask if you’re okay at ${clock(check)}. Only on this phone.`} right={<Toggle label="Safety check-in" on={safe} onChange={setSafe} />} />
      </Lines>
    </Page>
  );
}
