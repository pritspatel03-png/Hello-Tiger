import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Image } from 'expo-image';
import { memo, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import { SITE } from './api';
import { REACTIONS } from './art';
import type { Message } from './chat';
import { readPlan } from './data';
import { addToGoogle } from './plan';
import { link } from './files';
import { Drawing } from './play/draw';
import { Song } from './song';
import { clock, longDay } from './time';
import { Button, c, font, Icon, P, Title } from './ui';

const KLIPY = 'https://static.klipy.com/';
/** A GIF comes through our own website, so the GIF company never sees who is looking */
export const gifAddress = (url: string) => `${SITE}/gif/${url.slice(KLIPY.length)}`;

function Voice({ body, mine }: { body: string; mine: boolean }) {
  const [path, secs] = body.split(' ') as [string, string], player = useAudioPlayer(null), s = useAudioPlayerStatus(player), ink = mine ? c.onGold : c.cream, got = useRef(false);
  const tap = async () => {
    if (s.playing) return player.pause();
    if (!got.current) { const url = await link('voice', path); if (!url) return; player.replace(url); got.current = true; }
    if (s.didJustFinish || (s.duration && s.currentTime >= s.duration - 0.05)) await player.seekTo(0);
    player.play();
  };
  // bars from the file's own name: always the same for one note, without measuring the sound
  const bars = [...path.slice(-28, -5)].map((x) => 6 + (x.charCodeAt(0) % 9) * 2.4), at = s.duration ? s.currentTime / s.duration : 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, paddingRight: 16, borderRadius: 22, backgroundColor: mine ? c.gold : c.raised }}>
      <Pressable accessibilityRole="button" accessibilityLabel={s.playing ? 'Pause voice note' : `Play voice note, ${secs} seconds`} onPress={() => void tap()} style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: mine ? c.onGold : c.gold, alignItems: 'center', justifyContent: 'center' }}>
        {s.playing ? <View style={{ flexDirection: 'row', gap: 4 }}>{[0, 1].map((x) => <View key={x} style={{ width: 5, height: 16, borderRadius: 2, backgroundColor: mine ? c.gold : c.onGold }} />)}</View> : <Icon name="play" size={20} color={mine ? c.gold : c.onGold} />}
      </Pressable>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>{bars.map((h, i) => <View key={i} style={{ width: 3, height: h, borderRadius: 2, backgroundColor: ink, opacity: i / bars.length <= at ? 1 : 0.45 }} />)}</View>
      <Text style={{ fontFamily: font.bold, fontSize: 14, color: ink }}>0:{secs.padStart(2, '0')}</Text>
    </View>
  );
}

type Props = { m: Pick<Message, 'kind' | 'body'> & { id?: number; hearted?: boolean }; mine: boolean; name: string; onHeart?: (id: number, yes: boolean) => void };
function Body({ m, mine, name, onHeart }: Props) {
  if (m.kind === 'gif') {
    if (m.body.startsWith(KLIPY)) return <Image source={gifAddress(m.body)} cachePolicy="memory" contentFit="cover" accessibilityLabel="A GIF" style={{ width: 210, height: 160, borderRadius: 22, backgroundColor: c.raised }} />;
    return REACTIONS[m.body] ? <View accessible accessibilityLabel={`Tiger: ${m.body.replace(/-/g, ' ')}`} style={{ borderRadius: 22, overflow: 'hidden' }}><SvgXml xml={REACTIONS[m.body]} width={200} height={150} /></View> : <P dim>A tiger you don’t have yet</P>;
  }
  if (m.kind === 'song') return <Song song={m.body} />;
  if (m.kind === 'drawing') return <Drawing path={m.body} />;
  if (m.kind === 'voice') return <Voice body={m.body} mine={mine} />;
  if (m.kind === 'plan') {
    const p = readPlan(m.body);
    if (!p) return <P dim>A plan that didn’t load</P>;
    return (
      <View style={{ minWidth: 250, borderRadius: 26, padding: 18, gap: 6, backgroundColor: c.pine }}>
        <Text style={{ fontFamily: font.bold, fontSize: 15, color: c.onDark }}>{longDay(p.at)}, {clock(p.at)}</Text><Title size={32} color={c.onDark}>{p.idea}</Title><Text style={{ fontFamily: font.body, fontSize: 15, color: c.onDark }}>{p.place}</Text>
        <View style={{ height: 4 }} />
        {m.hearted ? <><View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="check" size={20} color="#ffc233" line={2.6} /><Text style={{ fontFamily: font.heavy, fontSize: 17, color: '#ffc233' }}>It’s a date.</Text></View><Button kind="onPine" icon="cal" tall={48} label="Add to Google Calendar" onPress={() => addToGoogle(p)} /></>
          : mine ? <Text style={{ fontFamily: font.semi, fontSize: 15, color: c.onDark }}>Waiting for {name}</Text> : m.id ? <Button label="I’m in" onPress={() => onHeart?.(m.id!, true)} /> : null}
      </View>
    );
  }
  return <View style={{ paddingHorizontal: 16, paddingVertical: 11, borderRadius: 22, borderBottomRightRadius: mine ? 6 : 22, borderBottomLeftRadius: mine ? 22 : 6, backgroundColor: mine ? c.gold : c.raised }}><Text style={{ fontFamily: font.semi, fontSize: 16, lineHeight: 23, color: mine ? c.onGold : c.cream }}>{m.body}</Text></View>;
}

/** One message. Double tap one of theirs to heart it. */
export const Bubble = memo(function Bubble(p: Props) {
  const last = useRef(0), { m, mine, onHeart } = p, can = !mine && !!m.id && m.kind !== 'plan';
  const heart = () => onHeart?.(m.id!, !m.hearted);
  return (
    <Pressable disabled={!can} accessibilityActions={can ? [{ name: 'activate', label: m.hearted ? 'Take back the heart' : 'Heart this message' }] : undefined} onAccessibilityAction={heart}
      onPress={() => { const now = Date.now(); if (now - last.current < 320) { last.current = 0; heart(); } else last.current = now; }}
      style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', marginBottom: m.hearted && m.kind !== 'plan' ? 14 : 0 }}>
      <Body {...p} />
      {m.hearted && m.kind !== 'plan' && <Animated.View accessible accessibilityLabel="Hearted" entering={ZoomIn.duration(260).reduceMotion(ReduceMotion.System)} style={{ position: 'absolute', bottom: -14, ...(mine ? { left: -10 } : { right: -10 }), width: 34, height: 34, borderRadius: 12, borderWidth: 3, borderColor: c.night, backgroundColor: c.ember, alignItems: 'center', justifyContent: 'center' }}><Icon name="heart" size={15} color="#fff3d6" on /></Animated.View>}
    </Pressable>
  );
});
