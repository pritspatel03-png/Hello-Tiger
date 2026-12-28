import { useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeInLeft, ReduceMotion } from 'react-native-reanimated';
import { EmptyState } from '@/empty/EmptyState';
import { Scene } from '@/empty/Scene';
import { STATES } from '@/empty/states';
import { api, ring } from '@/lib/api';
import { Bubble } from '@/lib/Bubble';
import { cache, warm } from '@/lib/cache';
import { addMessage, useChat, type Message } from '@/lib/chat';
import { ChatList, type Row } from '@/lib/ChatList';
import { got, useMatch, usePerson, useShow, type Match } from '@/lib/data';
import { uploadVoice } from '@/lib/files';
import { lazyPage } from '@/lib/Lazy';
import { useMe } from '@/lib/me';
import { useNoCapture } from '@/lib/noCapture';
import { usePageChange } from '@/lib/PageChange';
import { Face } from '@/lib/Private';
import { parseSong } from '@/lib/song';
import { supabase } from '@/lib/supabase';
import { BackButton, c, Err, font, P, Page, Skeleton, Square, Tap } from '@/lib/ui';
import { useVoice } from '@/lib/voice';

const Gifs = lazyPage(() => import('@/lib/Gifs'), <Skeleton rows={2} height={120} />, (again) => <Tap label="That didn’t load. Try again" onPress={again} />);

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), { q, match } = useMatch(id), show = useShow(q, 'chatEnded', q.data && !match?.mutual);
  if (show === 'loading') return <Page back><Skeleton /></Page>;
  return match?.mutual ? <Chat key={id} m={match} /> : <EmptyState state={show === 'ready' ? 'chatEnded' : show} on={{ retry: () => void q.refetch() }} />;
}

/** "Theo is typing", on a private line only these two can open. Nothing about it is ever saved. */
function useTyping(id: string) {
  const [on, setOn] = useState(false), line = useRef<ReturnType<typeof supabase.channel> | null>(null), last = useRef(0);
  useEffect(() => {
    let live = true, t: ReturnType<typeof setTimeout>;
    void supabase.realtime.setAuth().then(() => {
      if (!live) return;
      line.current = supabase.channel('chat:' + id, { config: { private: true } }).on('broadcast', { event: 'typing' }, () => { setOn(true); clearTimeout(t); t = setTimeout(() => setOn(false), 4000); }).subscribe();
    }).catch(() => { /* the chat works without it */ });
    return () => { live = false; clearTimeout(t); if (line.current) void supabase.removeChannel(line.current); line.current = null; };
  }, [id]);
  const tell = useCallback(() => { if (Date.now() - last.current < 2500) return; last.current = Date.now(); void line.current?.send({ type: 'broadcast', event: 'typing', payload: {} }).catch(() => {}); }, []);
  return { on, tell };
}

function Chat({ m }: { m: Match }) {
  useNoCapture();
  const { draft, note } = useLocalSearchParams<{ draft?: string; note?: string }>(), router = useRouter(), go = usePageChange(), uid = useMe().uid!, id = m.id, name = m.name, here = useIsFocused();
  const chat = useChat(id, uid), typing = useTyping(id), them = usePerson(m.other).data, clear = !!them && them.read >= them.prompts.length;
  const contact = useQuery({ queryKey: ['person', m.other, 'contact'], queryFn: () => got(supabase.rpc('match_contact', { mid: id })) as Promise<string | null> }).data;
  const seen = useQuery({ queryKey: ['seen', id], queryFn: async () => (await got(supabase.from('chat_reads').select('last_id').eq('match_id', id).neq('user_id', uid).maybeSingle()) as { last_id: number } | null)?.last_id ?? 0 }).data ?? 0;
  const [text, setText] = useState(draft ?? ''), [err, setErr] = useState(''), [gifs, setGifs] = useState(false), voice = useVoice(60, setErr), [sending, setSending] = useState(false);
  const { messages, waiting, send } = chat, newest = messages[messages.length - 1], show = useShow({ ...chat, data: chat.data }, 'newChat', false);
  const params = { id, name };

  // eslint-disable-next-line react-hooks/set-state-in-effect -- a game can hand over a first line while the chat is already open
  useEffect(() => { if (draft) setText(draft); }, [draft]);
  // "seen" is only true when the chat is really on screen
  const newestTheirs = newest && newest.sender !== uid ? newest.id : 0;
  useEffect(() => {
    if (!here) return;
    const saw = () => { if (AppState.currentState !== 'background') void supabase.rpc('saw_chat', { mid: id }).then(() => { void cache.invalidateQueries({ queryKey: ['chats'] }); void cache.invalidateQueries({ queryKey: ['alerts'] }); }); };
    saw();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') saw(); });
    return () => sub.remove();
  }, [here, id, newestTheirs]);

  const put = useCallback((kind: Message['kind'], body: string, key?: string) => {
    setErr(''); setGifs(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    void send(kind, body, key).catch(() => { /* the bubble itself says it was not sent */ });
  }, [send]);
  const say = () => { const body = text.trim(); if (!body) return; const song = parseSong(body); setText(''); put(song ? 'song' : 'text', song ?? body); };
  const heart = useCallback(async (mid: number, yes: boolean) => {
    const find = () => cache.getQueryData<{ pages: Message[][] }>(['chat', id])?.pages.flat().find((x) => x.id === mid), had = find();
    if (!had) return;
    Haptics.selectionAsync().catch(() => {});
    addMessage({ ...had, hearted: yes });
    const { error } = await supabase.rpc('heart', { message: mid, yes });
    if (error) { addMessage(had); return setErr('That didn’t go through. Try again.'); }
    if (had.kind === 'plan') { void cache.invalidateQueries({ queryKey: ['plans'] }); if (yes) void api('calendar', { do: 'date', id: mid }).catch(() => { /* the hourly job tries again */ }); }
    if (yes) ring();
  }, [id]);
  const sendVoice = async () => {
    const v = await voice.stop();
    if (!v) return;
    setSending(true);
    try { put('voice', `${await uploadVoice(uid, v.uri, Platform.OS === 'web')} ${v.secs}`); } catch { setErr('That voice note didn’t send. Try again.'); } finally { setSending(false); }
  };
  const bubble = useCallback((r: Row) => {
    const x = r.message ?? r.waiting!, mine = r.waiting ? true : r.message!.sender === uid, fresh = !!r.waiting || r.message === newest;
    return (
      <Animated.View entering={fresh ? (mine ? FadeInDown.duration(300) : FadeInLeft.duration(300)).reduceMotion(ReduceMotion.System) : undefined} style={{ paddingVertical: 5, opacity: r.waiting && !r.waiting.failed ? 0.65 : 1 }}>
        <Bubble m={x} mine={mine} name={name} onHeart={(mid, yes) => void heart(mid, yes)} />
        {r.waiting?.failed && <View style={{ alignSelf: 'flex-end' }}><Tap color={c.soft} label="Not sent. Try again" onPress={() => put(r.waiting!.kind, r.waiting!.body, r.waiting!.key)} /></View>}
      </Animated.View>
    );
  }, [uid, newest, name, heart, put]);

  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => void cache.refetchQueries({ queryKey: ['chat', id] }) }} />;
  const empty = show === 'ready' && !messages.length && !waiting.length, quick = { minHeight: 44, borderRadius: 16, borderWidth: 2, borderColor: c.line, paddingHorizontal: 14, justifyContent: 'center' } as const, quickText = { fontFamily: font.bold, fontSize: 15, color: c.cream } as const;
  return (
    <Page scroll={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: -22, paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 2, borderBottomColor: c.line }}>
        <BackButton />
        <Pressable accessibilityRole="button" accessibilityLabel={`${name}’s profile`} onPress={() => router.push({ pathname: '/match/[id]', params: { id } })} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Face path={clear ? them?.photos[0]?.path : them?.photos[0]?.blur_path} clear={clear} name={name} size={46} />
          <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontFamily: font.title, fontSize: 24, lineHeight: 30, textTransform: 'uppercase', color: c.cream }}>{name}</Text><Text accessibilityLiveRegion="polite" numberOfLines={1} style={{ fontFamily: font.body, fontSize: 14, color: typing.on ? c.hot : c.sand }}>{typing.on ? 'Typing…' : m.faculty}</Text></View>
        </Pressable>
        <Square icon="phone" label={`Call ${name}`} onPress={() => router.push({ pathname: '/call-ask', params })} />
        <Square icon="flag" label="Report or block" onPress={() => router.push({ pathname: '/report', params: { who: m.other, name, id } })} />
      </View>
      {note ? <P small color={c.hot}>{note}</P> : null}
      <View style={{ flex: 1, marginHorizontal: -6 }}>
        {show === 'loading' ? <Skeleton height={48} /> : empty ? (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
            <Scene name="table" width={346} tall={190} style={{ borderRadius: 30, alignSelf: 'center' }} />
            <Text accessibilityRole="header" style={{ fontFamily: font.title, fontSize: 42, lineHeight: 50, textTransform: 'uppercase', color: c.cream }}>{STATES.newChat.title}</Text><P dim>{STATES.newChat.text}</P>
            {STATES.newChat.openers?.map((o) => <Pressable key={o} accessibilityRole="button" onPress={() => setText(o)} style={quick}><Text style={quickText}>{o}</Text></Pressable>)}
          </ScrollView>
        ) : <ChatList messages={messages} waiting={waiting} older={chat.older} loadingOlder={chat.loadingOlder} bubble={bubble}
          top={<View style={{ alignSelf: 'center', maxWidth: 332, borderRadius: 18, backgroundColor: c.card, paddingHorizontal: 18, paddingVertical: 10, marginBottom: 6 }}><P dim small center>{contact ? `Their contact: ${contact}. ` : ''}Double tap a message to heart it.</P></View>} />}
      </View>
      {newest?.sender === uid && seen >= newest.id && !waiting.length && <View style={{ alignItems: 'flex-end', marginTop: -8 }}><P dim small>Seen</P></View>}
      <Err>{err}</Err>
      {gifs ? <Gifs onPick={(body) => put('gif', body)} /> : !text && !voice.on && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -22 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/together', params })} style={quick}><Text style={quickText}>When are we both free?</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/plan', params })} style={quick}><Text style={quickText}>Plan a date</Text></Pressable>
        </ScrollView>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginHorizontal: -22, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 2, borderTopColor: c.line }}>
        {voice.on ? (
          <>
            <Square size={50} icon="trash" label="Throw it away" onPress={() => void voice.stop()} />
            <View accessibilityLiveRegion="polite" style={{ flex: 1, height: 50, borderRadius: 17, borderWidth: 2, borderColor: c.ember, backgroundColor: c.card, justifyContent: 'center', paddingHorizontal: 14 }}><Text style={{ fontFamily: font.bold, fontSize: 16, color: c.cream }}>{voice.full ? 'That’s a minute' : 'Recording'} 0:{String(voice.secs % 60).padStart(2, '0')}</Text></View>
          </>
        ) : (
          <>
            <Square size={50} icon="game" label="Games" onPress={(e) => go({ pathname: '/games/[id]', params }, 'circle', { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })} />
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', minHeight: 50, borderRadius: 17, borderWidth: 2, borderColor: c.line, backgroundColor: c.card }}>
              <TextInput accessibilityLabel="Message" value={text} onChangeText={(t) => { setText(t); if (t) typing.tell(); }} maxLength={1000} placeholder="Say something" placeholderTextColor={c.faint} multiline onFocus={() => setGifs(false)}
                style={{ flex: 1, minWidth: 0, minHeight: 46, maxHeight: 120, color: c.cream, fontFamily: font.semi, fontSize: 16, paddingLeft: 14, paddingVertical: 12, textAlignVertical: 'center', ...(Platform.OS === 'web' ? { outlineStyle: 'none' as never } : {}) }} />
              <Pressable accessibilityRole="button" accessibilityLabel="GIFs and tigers" accessibilityState={{ expanded: gifs }} onPressIn={() => { Gifs.warm(); warm(['gifs', ''], () => import('@/lib/api').then((x) => x.api('gifs?q='))); }} onPress={() => setGifs(!gifs)} style={{ height: 46, paddingHorizontal: 14, justifyContent: 'center' }}><Text style={{ fontFamily: font.heavy, fontSize: 14, color: c.hot }}>GIF</Text></Pressable>
            </View>
          </>
        )}
        <Square size={50} bg={c.gold} ink={c.onGold} icon={voice.on || text.trim() ? 'send' : 'mic'} label={voice.on ? 'Send voice note' : text.trim() ? 'Send' : 'Record a voice note'} onPress={() => { if (sending) return; if (voice.on) void sendVoice(); else if (text.trim()) say(); else void voice.start(); }} />
      </View>
    </Page>
  );
}
