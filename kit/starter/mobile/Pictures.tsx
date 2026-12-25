import { Image, type ImageStyle } from 'expo-image';
import type { StyleProp } from 'react-native';

/** Someone's photo. Kept in memory only, never on the phone, so it is gone after unmatching or closing the app.
 *  The link changes every time because it is signed. `cacheKey` stops the same photo downloading again.
 *  `small` is for lists (400 px file) and `blur` is the thumbhash saved with the photo, which shows at once. */
export function PrivatePhoto({ id, version, url, blur, small, label, style }: { id: string; version: number; url: string; blur?: string; small?: boolean; label: string; style?: StyleProp<ImageStyle> }) {
  const cacheKey = `${id}-${version}-${small ? 's' : 'l'}`;
  return <Image source={{ uri: url, cacheKey }} cachePolicy="memory" placeholder={blur ? { thumbhash: blur } : undefined} transition={180} recyclingKey={cacheKey} priority={small ? 'low' : 'high'} contentFit="cover" accessibilityLabel={label} style={style} />;
}
/** A GIF from the picker. Public, so it is saved on the phone. It moves only while it is on screen. */
export function Gif({ url, still, playing, label, style }: { url: string; still?: string; playing: boolean; label: string; style?: StyleProp<ImageStyle> }) {
  return playing || !still
    ? <Image source={url} cachePolicy="disk" autoplay={playing} placeholder={still} recyclingKey={url} contentFit="cover" accessibilityLabel={label} style={style} />
    : <Image source={still} cachePolicy="disk" recyclingKey={still} contentFit="cover" accessibilityLabel={label} style={style} />;
}
