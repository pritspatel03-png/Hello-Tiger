import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Play } from '@/app/play/[game]';
import { DRAW, useRounds } from '../games';
import { Button, c, Err, P, Page, Side, Skeleton, Title } from '../ui';

const W = 346, H = 400, LIMIT = 11800; // the database takes 12,000 letters
export const Drawing = ({ path, size = 220 }: { path: string; size?: number }) => (
  <View accessible accessibilityLabel="A drawing" style={{ width: size, height: (size * H) / W, borderRadius: 18, overflow: 'hidden', backgroundColor: c.cream }}>
    <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} fill="none" stroke={c.onGold} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round"><Path d={path} /></Svg>
  </View>
);

export function BadArt({ id, name }: Play) {
  const g = useRounds(id, 'draw'), [picked, setPicked] = useState<number | null>(null);
  const [lines, setLines] = useState<string[]>([]), [w, setW] = useState(W), [left, setLeft] = useState(30), started = lines.length > 0;
  useEffect(() => {
    if (!started) return;
    const t = setInterval(() => setLeft((x) => Math.max(0, x - 1)), 1000);
    return () => clearInterval(t);
  }, [started]);
  if (!g.ready) return <Page back bar="Bad art">{g.err ? <Err>{g.err}</Err> : <Skeleton rows={1} height={400} />}</Page>;
  const i = picked ?? Math.min(g.done, DRAW.length - 1), mine = g.mine(i), theirs = g.theirs(i);
  const point = (e: { nativeEvent: { locationX: number; locationY: number } }) => [e.nativeEvent.locationX, e.nativeEvent.locationY].map((n, k) => Math.round(Math.min(k ? H : W, Math.max(0, (n / w) * W)))).join(' ');
  const add = (e: Parameters<typeof point>[0], first: boolean) => {
    if (!left || lines.join('').length > LIMIT) return;
    const p = point(e);
    setLines((old) => (first ? [...old, `M${p}L${p}`] : old.map((l, k) => (k === old.length - 1 && !l.endsWith('L' + p) ? `${l}L${p}` : l))));
  };
  const clear = () => { setLines([]); setLeft(30); };
  if (mine) return (
    <Page back bar="Bad art">
      <Title>{DRAW[i]}</Title>
      <P dim>You</P><Drawing path={mine} size={300} />
      {theirs ? <><P dim>{name}</P><Drawing path={theirs} size={300} /><P dim small>Both are in your chat now.</P></> : <P>Sent. You swap once {name} draws too.</P>}
      {i < DRAW.length - 1 && <Button label="Next one" onPress={() => { clear(); setPicked(i + 1); }} />}
    </Page>
  );
  return (
    <Page back scroll={false} bar="Bad art" right={<Title size={24} color={c.hot}>0:{String(left).padStart(2, '0')}</Title>}
      foot={<><Err>{g.err}</Err>
      <Side>{[<Button key="u" tall={50} kind="plain" label="Undo" onPress={() => setLines(lines.slice(0, -1))} />, <Button key="s" tall={50} kind="plain" label="Start over" onPress={clear} />]}</Side>
      <Button icon="send" label={`Send it to ${name}`} disabled={!started} onPress={async () => { setPicked(i); if (await g.answer(i, lines.join(''))) clear(); }} /></>}>
      <P dim>You both draw this. Then you swap.</P><Title size={42}>{DRAW[i]}</Title>
      <View accessibilityLabel="Drawing area" onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: '100%', aspectRatio: W / H, flexShrink: 1, borderRadius: 26, overflow: 'hidden', backgroundColor: c.cream }}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false} onResponderGrant={(e) => add(e, true)} onResponderMove={(e) => add(e, false)}>
        <View pointerEvents="none"><Drawing path={lines.join('') || 'M0 0'} size={w} /></View>
      </View>
    </Page>
  );
}
