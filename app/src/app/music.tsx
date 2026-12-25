import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { EmptyState } from '@/empty/EmptyState';
import { ring } from '@/lib/api';
import { addMessage, type Message } from '@/lib/chat';
import { cache } from '@/lib/cache';
import { got, useMatches, useShow } from '@/lib/data';
import { useMe } from '@/lib/me';
import { parseSong, Song } from '@/lib/song';
import { supabase } from '@/lib/supabase';
import { Button, Err, Field, P, Page, Skeleton, Square, Title } from '@/lib/ui';

export default function Music() {
  const router = useRouter(), uid = useMe().uid!, m = useMatches().matches?.find((x) => x.mutual), q = useQuery({ queryKey: ['mine', uid, 'songs'], queryFn: () => got(supabase.from('profile_songs').select('slot, song').eq('user_id', uid).order('slot').limit(3)) as Promise<{ slot: number; song: string }[]> }), show = useShow(q, 'noSongs', false), songs = q.data ?? [], [text, setText] = useState(''), [err, setErr] = useState('');
  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => void q.refetch() }} />;
  const again = () => Promise.all([cache.invalidateQueries({ queryKey: ['mine'] }), cache.invalidateQueries({ queryKey: ['person', uid] })]);
  const add = async () => {
    const song = parseSong(text.trim()), slot = [1, 2, 3].find((n) => !songs.some((s) => s.slot === n));
    if (!song) return setErr('That doesn’t look like a Spotify link yet.');
    const { error } = await supabase.from('profile_songs').insert({ user_id: uid, slot, song });
    if (error) return setErr('That didn’t save. Try again.');
    setText(''); setErr(''); await again();
  };
  const remove = async (slot: number) => { const { error } = await supabase.from('profile_songs').delete().eq('user_id', uid).eq('slot', slot); if (error) setErr('That didn’t work. Try again.'); else await again(); };
  const send = async () => {
    const { data, error } = await supabase.from('messages').insert({ match_id: m!.id, sender: uid, kind: 'song', body: songs[0]!.song }).select('id, match_id, sender, kind, body, created_at, hearted').single();
    if (error) return setErr('That didn’t send. Try again.');
    addMessage(data as Message); ring(); router.push({ pathname: '/chat/[id]', params: { id: m!.id } });
  };
  return (
    <Page back bar="Music" foot={<><Err>{err}</Err>{m && songs[0] && <Button icon="send" label={`Send the first one to ${m.name}`} onPress={send} />}<P dim small center>No Spotify login needed. Titles and covers come from Spotify.</P></>}>
      <Title size={45}>Three songs that explain you.</Title><P dim>Only your matches see these.</P>
      {show === 'loading' ? <Skeleton height={96} /> : songs.map((s, i) => <View key={s.slot} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ flex: 1 }}><Song song={s.song} gold={i === 0} /></View><Square icon="x" label="Take this song off" onPress={() => void remove(s.slot)} /></View>)}
      {q.data && (songs.length < 3 ? <><Field label="Paste a Spotify link" value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="open.spotify.com/track/" maxLength={300} /><Button kind="plain" label="Add it" disabled={!text.trim()} onPress={add} /></> : <P dim small>Take one off to swap it.</P>)}
    </Page>
  );
}
