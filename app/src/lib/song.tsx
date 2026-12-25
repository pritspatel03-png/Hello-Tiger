import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Linking, Pressable, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { c, font, Icon } from './ui';

// Only the kind and id are kept, so the address we fetch is always Spotify's
export const parseSong = (text: string) => text.match(/^https:\/\/open\.spotify\.com\/(?:intl-\w+\/)?((?:track|album|playlist)\/[A-Za-z0-9]{22})(?:\?\S*)?$/)?.[1] ?? null;

/** A record with its cover in the middle. Tapping it opens Spotify. */
export function Song({ song, gold }: { song: string; gold?: boolean }) {
  const url = `https://open.spotify.com/${song}`, ink = gold ? c.onGold : c.cream;
  const info = useQuery({ queryKey: ['song', song], retry: false, queryFn: async () => { const r = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`); if (!r.ok) throw new Error('song'); const x = await r.json(); return { title: String(x.title ?? '').slice(0, 120), cover: String(x.thumbnail_url ?? '') }; } }).data;
  return (
    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(url)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 96, minWidth: 250, paddingHorizontal: 14, borderRadius: 26, backgroundColor: gold ? c.gold : c.card }}>
      <View style={{ width: 68, height: 68, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={68} height={68} viewBox="0 0 68 68" style={{ position: 'absolute' }}><Circle cx={34} cy={34} r={34} fill="#17130a" />{[30, 26, 22, 18].map((r) => <Circle key={r} cx={34} cy={34} r={r} fill="none" stroke="#3b3322" />)}<Circle cx={34} cy={34} r={14} fill="#e4572e" /></Svg>
        {info?.cover.startsWith('https://') ? <Image source={info.cover} style={{ width: 30, height: 30, borderRadius: 15 }} accessibilityLabel="" /> : <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#17130a' }} />}
      </View>
      <View style={{ flex: 1 }}><Text numberOfLines={2} style={{ fontFamily: font.heavy, fontSize: 17, lineHeight: 22, color: ink }}>{info?.title || 'A song on Spotify'}</Text><Text style={{ fontFamily: font.body, fontSize: 14, color: gold ? c.onGold : c.sand, marginTop: 2 }}>Open in Spotify</Text></View>
      <Icon name="play" size={20} color={gold ? c.onGold : c.hot} />
    </Pressable>
  );
}
