import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { EmptyState } from '@/empty/EmptyState';
import { usePerson, useShow } from '@/lib/data';
import { uploadVoice } from '@/lib/files';
import { useMe } from '@/lib/me';
import { PROMPTS } from '@/lib/quiz';
import { useStep } from '@/lib/step';
import { supabase } from '@/lib/supabase';
import { Button, c, Err, font, Icon, P, Page, Skeleton, Tap, Title } from '@/lib/ui';
import { useVoice } from '@/lib/voice';

type Mine = { question: string; answer: string; voice_path: string | null; uri?: string };
const MAX = 80;

export default function Prompts() {
  const uid = useMe().uid!, { save, err, setErr, onboarded } = useStep('/setup/quiz'), q = usePerson(uid), show = useShow(q, 'noPrompts', false);
  const [list, setList] = useState<Mine[]>(() => [0, 1, 2].map((i) => ({ question: PROMPTS[i]!, answer: '', voice_path: null }))), [at, setAt] = useState(0), filled = useRef(false);
  const voice = useVoice(10, setErr), box = useRef<ComponentRef<typeof TextInput>>(null), p = list[at]!;
  useEffect(() => {
    if (!q.data || filled.current) return;
    filled.current = true; // once: a later refresh must not wipe what they are typing
    const had = q.data.prompts;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved answers arrive after the page
    if (had.length) setList((old) => old.map((x, i) => had.find((d) => d.slot === i + 1) ?? x));
  }, [q.data]);
  const set = (change: Partial<Mine>, i = at) => setList((old) => old.map((x, j) => (j === i ? { ...x, ...change } : x)));
  const stop = async () => { const v = await voice.stop(); if (v) set({ uri: v.uri }); };
  const swap = () => set({ question: PROMPTS.slice(PROMPTS.indexOf(p.question) + 1).concat(PROMPTS).find((x) => !list.some((y) => y.question === x))!, answer: '', uri: undefined, voice_path: null });
  const next = () => {
    const gap = list.findIndex((x) => !x.answer.trim());
    if (gap >= 0) { setAt(gap); return setErr(gap === at ? 'Write a few words first.' : ''); }
    return save(async () => {
      const rows = [];
      for (const [i, x] of list.entries()) rows.push({ user_id: uid, slot: i + 1, question: x.question, answer: x.answer.trim(), voice_path: x.uri ? await uploadVoice(uid, x.uri, Platform.OS === 'web') : x.voice_path });
      return supabase.from('prompts').upsert(rows);
    });
  };
  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => void q.refetch() }} />;
  const has = !!(p.uri || p.voice_path), missing = list.filter((x) => !x.answer.trim()).length;
  return (
    <Page back bar="Your prompts" step={4} foot={<><Err>{err}</Err><P dim small>Three prompts. Your match reads these before your face clears up.</P>
      <Button label={missing > (p.answer.trim() ? 0 : 1) || (missing && !p.answer.trim()) ? 'Next prompt' : onboarded ? 'Save' : 'Next: 20 questions'} disabled={voice.on} onPress={next} /></>}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {list.map((x, i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Prompt ${i + 1}${x.answer ? ', written' : ''}`} accessibilityState={{ selected: i === at }} disabled={voice.on} onPress={() => setAt(i)} style={{ flex: 1, height: 46, borderRadius: 15, borderWidth: 2, borderColor: i === at ? c.gold : c.line, backgroundColor: i === at ? c.gold : c.card, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.title, fontSize: 20, lineHeight: 28, color: i === at ? c.onGold : c.cream }}>{i + 1}</Text>{x.answer.trim() && i !== at ? <Icon name="check" size={16} color={c.hot} /> : null}</Pressable>)}
      </View>
      {show === 'loading' ? <Skeleton rows={1} height={250} /> : (
        <Pressable accessible={false} onPress={() => box.current?.focus()} style={{ borderRadius: 32, backgroundColor: c.gold, padding: 22, gap: 8, minHeight: 250 }}>
          <Title size={34} color={c.onGold}>{p.question}</Title>
          <TextInput ref={box} accessibilityLabel={p.question} value={p.answer} onChangeText={(answer) => { setErr(''); set({ answer }); }} maxLength={MAX} multiline placeholder="Finish the sentence" placeholderTextColor="#7a5a12" selectionColor={c.onGold} style={{ flexGrow: 1, fontFamily: font.semi, fontSize: 24, lineHeight: 32, color: c.onGold, padding: 0, textAlignVertical: 'top', ...(Platform.OS === 'web' ? { outlineStyle: 'none' as never } : {}) }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Pressable accessibilityRole="button" onPress={swap} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 2, borderColor: c.onGold, borderRadius: 14, paddingHorizontal: 14 }}><Icon name="swap" size={18} color={c.onGold} /><Text style={{ fontFamily: font.heavy, fontSize: 15, color: c.onGold }}>New prompt</Text></Pressable>
            <Text style={{ fontFamily: font.bold, fontSize: 14, color: c.onGold }}>{MAX - p.answer.length} left</Text>
          </View>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" onPress={() => void (voice.on ? stop() : voice.start())} style={{ minHeight: 66, borderRadius: 20, borderWidth: 2, borderColor: voice.on ? c.ember : c.line, backgroundColor: c.card, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingVertical: 10 }}>
        <Icon name="mic" color={voice.on ? c.soft : c.hot} /><Text style={{ flex: 1, fontFamily: font.bold, fontSize: 16, lineHeight: 21, color: c.cream }}>{voice.on ? voice.full ? 'That’s ten seconds. Tap to keep it' : `Tap to stop. ${voice.secs} of 10 seconds` : has ? 'Voice note added. Tap to record again' : 'Say it too: 10 second voice note'}</Text>
      </Pressable>
      {has && !voice.on && <Tap label="Remove the voice note" color={c.soft} onPress={() => set({ uri: undefined, voice_path: null })} />}
    </Page>
  );
}
