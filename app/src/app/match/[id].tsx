import { useAudioPlayer } from 'expo-audio';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '@/empty/EmptyState';
import { useAnswer } from '@/lib/answer';
import { cache } from '@/lib/cache';
import { Super, Superliked } from '@/lib/Deck';
import { personKey, useMatch, usePerson, useShow, useSuperlikes, type Match, type loadPerson } from '@/lib/data';
import { link } from '@/lib/files';
import { useNoCapture } from '@/lib/noCapture';
import { PrivatePhoto } from '@/lib/Private';
import { Song } from '@/lib/song';
import { supabase } from '@/lib/supabase';
import { Button, c, Err, font, Icon, P, Page, Shade, Skeleton, Square, Tap, Title } from '@/lib/ui';


export default function MatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), { q, match } = useMatch(id), show = useShow(q, 'expired', q.data && !match);
  if (show === 'loading') return <Page back><Skeleton /></Page>;
  return match ? <Profile m={match} /> : <EmptyState state={show === 'ready' ? 'expired' : show} on={{ retry: () => void q.refetch() }} />;
}

function Profile({ m }: { m: Match }) {
  useNoCapture();
  const router = useRouter(), safe = useSafeAreaInsets(), player = useAudioPlayer(null), { answer, err } = useAnswer(m), supers = useSuperlikes(), q = usePerson(m.other), show = useShow(q, 'error', false), p = q.data;
  const [opened, setOpened] = useState<number[] | null>(null), [note, setNote] = useState('');
  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => void q.refetch() }} />;
  const prompts = p?.prompts ?? [], total = prompts.length, open = opened ?? prompts.slice(0, p?.read ?? 0).map((_, i) => i), clear = total > 0 && open.length >= total;
  const read = async (i: number) => {
    if (open.includes(i)) return;
    // the server keeps the count, and only hands over the clear photo once all of them are read
    const n = open.length + 1, { error } = await supabase.rpc('read_prompt', { who: m.other, n });
    if (error) return setNote('Check your internet and try again.');
    setNote(''); setOpened([...open, i]);
    cache.setQueryData<Awaited<ReturnType<typeof loadPerson>>>(personKey(m.other), (x) => x && { ...x, read: Math.max(x.read, n) });
  };
  const play = async (path: string) => { const url = await link('voice', path); if (url) { player.replace(url); player.play(); } else setNote('That voice note didn’t load.'); };
  const main = p?.photos[0];
  return (
    <Page hero={
      <View style={{ height: 355, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: 'hidden', backgroundColor: '#4a2a10' }}>
        <StatusBar style="light" />
        {main && <PrivatePhoto key={String(clear)} bucket={clear ? 'photos' : 'blurs'} path={clear ? main.path : main.blur_path} soft={clear ? main.blur_path : undefined} blur={clear ? 0 : [8, 5, 3][open.length] ?? 3} label={clear ? `${m.name}’s photo` : `${m.name}, blurry`} style={{ width: '100%', height: '100%' }} />}
        <Shade />
        <View style={{ position: 'absolute', left: 22, right: 22, top: safe.top + 10, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Square solid icon="back" label="Back" ink={c.onDark} onPress={() => (router.canGoBack() ? router.back() : router.replace('/matches'))} />
          <Square solid icon="flag" label="Report or block" ink={c.onDark} onPress={() => router.push({ pathname: '/report', params: { who: m.other, name: m.name, id: m.id } })} />
        </View>
        <View style={{ position: 'absolute', left: 22, right: 22, bottom: 16, flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
          <View style={{ flex: 1 }}>{m.superliked && <Superliked />}<Title size={60} color={c.onDark}>{m.name}</Title><Text style={{ fontFamily: font.semi, fontSize: 16, color: c.onDark }}>{m.faculty}, {m.year} year</Text></View>
          {total > 0 && <View accessibilityLiveRegion="polite" style={{ height: 38, borderRadius: 14, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: clear ? '#ffc233' : '#14110a' }}><Text style={{ fontFamily: font.bold, fontSize: 14, color: clear ? '#241a05' : c.onDark }}>{clear ? `Hi, ${m.name}` : `${open.length} of ${total} read`}</Text></View>}
        </View>
      </View>
    } foot={<>
      <Err>{note || err}</Err>
      {m.mutual ? <Button icon="chat" label="Say hello" onPress={() => router.push({ pathname: '/chat/[id]', params: { id: m.id } })} />
        : m.my_answer === null ? <View style={{ flexDirection: 'row', gap: 10 }}><View style={{ flex: 1 }}><Button kind="plain" label="Pass" onPress={() => answer(false)} /></View><Super left={supers?.remaining} name={m.name} disabled={!supers?.remaining} onPress={() => answer(true, true)} /><View style={{ flex: 1.6 }}><Button label="Yes, let’s talk" onPress={() => answer(true)} /></View></View>
          : <P dim center>You answered. If they say yes too, chat opens.</P>}
    </>}>
      {show === 'loading' ? <Skeleton height={82} /> : prompts.map((x, i) => {
        const on = open.includes(i);
        return (
          <Pressable key={x.slot} accessibilityRole={on ? undefined : 'button'} accessibilityLabel={on ? undefined : `Read: ${x.question}`} disabled={on} onPress={() => void read(i)}
            style={{ minHeight: 82, borderRadius: 24, borderWidth: 2, borderColor: on ? c.gold : c.line, backgroundColor: on ? c.gold : c.card, paddingHorizontal: 18, paddingVertical: 14, justifyContent: 'center', gap: 3 }}>
            <Text style={{ fontFamily: font.semi, fontSize: 14, color: on ? c.onGold : c.cream }}>{x.question}</Text>
            {on ? <Animated.Text entering={FadeIn.duration(400).reduceMotion(ReduceMotion.System)} style={{ fontFamily: font.heavy, fontSize: 18, lineHeight: 25, color: c.onGold }}>{x.answer}</Animated.Text> : <Text style={{ fontFamily: font.heavy, fontSize: 18, color: c.cream }}>Tap to read</Text>}
            {on && x.voice_path && <Tap icon="play" color={c.onGold} label="Hear it" onPress={() => play(x.voice_path!)} />}
          </Pressable>
        );
      })}
      {clear && p!.photos.slice(1).map((x, i) => <PrivatePhoto key={x.slot} bucket="photos" path={x.path} soft={x.blur_path} label={`Photo ${i + 2} of ${m.name}`} style={{ width: '100%', aspectRatio: 4 / 5, borderRadius: 30 }} />)}
      {p?.songs.map((x) => <Song key={x} song={x} />)}
      {m.reasons.length > 0 && <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/why/[id]', params: { id: m.id } })} style={{ minHeight: 44, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: font.bold, fontSize: 16, color: c.hot }}>Why you two matched</Text><Icon name="next" size={16} color={c.hot} /></Pressable>}
      {m.my_answer === null && !m.mutual && <P dim small center>Passing is silent. They never find out. A superlike tells them.</P>}
    </Page>
  );
}
