import { useQuery } from '@tanstack/react-query';
import { Image, type ImageStyle } from 'expo-image';
import { Text, View, type StyleProp } from 'react-native';
import { link, small } from './files';
import { c, font } from './theme';

const useLink = (bucket: 'photos' | 'blurs', path?: string | null) => useQuery({ queryKey: ['link', bucket, path], enabled: !!path, staleTime: 50_000, gcTime: 60_000, queryFn: async () => { const url = await link(bucket, path!); if (!url) throw new Error('no link'); return url; } }).data;
/** Someone's photo. Kept in memory only, never on the phone, so it is gone after unmatching or closing the app.
 *  The link lasts 60 seconds, so it is asked for again when the photo is. The path never changes, so it keys the memory copy.
 *  `soft` is the path of its blurry copy, shown while a big one loads. */
export function PrivatePhoto({ bucket, path, label, style, blur, soft }: { bucket: 'photos' | 'blurs'; path?: string | null; label: string; style?: StyleProp<ImageStyle>; blur?: number; soft?: string }) {
  const url = useLink(bucket, path), first = useLink('blurs', soft);
  return <Image source={url ? { uri: url, cacheKey: path! } : undefined} placeholder={first ? { uri: first, cacheKey: soft } : undefined} placeholderContentFit="cover" cachePolicy="memory" transition={600} recyclingKey={path ?? undefined} blurRadius={blur ?? (bucket === 'blurs' ? 6 : 0)} contentFit="cover" accessibilityLabel={label} style={[{ backgroundColor: '#4a2a10' }, style]} />;
}
/** Their blurry photo, or the first letter of their name */
export function Face({ path, name, size, clear }: { path?: string | null; name: string; size: number; clear?: boolean }) {
  const box = { width: size, height: size, borderRadius: size / 3 };
  if (path) return <PrivatePhoto bucket={clear ? 'photos' : 'blurs'} path={clear && size <= 130 ? small(path) : path} label={`${name}’s photo`} style={box} blur={clear ? 0 : 3} />;
  return <View style={[box, { backgroundColor: '#8a4f16', alignItems: 'center', justifyContent: 'center' }]}><Text style={{ fontFamily: font.bold, fontSize: size / 3, color: c.onDark }}>{name[0]}</Text></View>;
}
