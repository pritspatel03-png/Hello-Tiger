import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInRight, ReduceMotion } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { EmptyState } from '@/empty/EmptyState';
import type { Play } from '@/app/play/[game]';
import { FLAGS, GUESS, HOT, THIS, useRounds, type GameId } from '../games';
import { useLine } from '../together';
import { Button, c, Card, Err, Field, font, Gold, Icon, Option, P, Page, Push, Rings, Skeleton, Tap, Title } from '../ui';

type RoundProps = { i: number; mine?: string; theirs?: string; send: (a: string) => Promise<boolean> };
type FrameProps = Play & { game: GameId; title: string; count: number; play: (r: RoundProps) => React.ReactNode; hint?: (r: RoundProps) => string; /** did they agree? */ same: (mine: string, theirs: string) => boolean; tight?: boolean };
// Shared frame: which round we are on, what both said, and moving on. `play` draws one round.
function Frame({ id, name, game, title, count, play, hint, same, tight }: FrameProps) {
  const router = useRouter(), g = useRounds(id, game), [picked, setPicked] = useState<number | null>(null), [end, setEnd] = useState(false), { live, tell, hear } = useLine(), read = useRef(false);
  const now = picked ?? Math.min(g.done, count - 1), seen = g.mine(now) !== undefined && g.theirs(now) !== undefined;
  useEffect(() => { read.current = seen; }, [seen]);
  // once both answers are up, "Next one" on either phone turns the page on both
  useEffect(() => hear('round', (n) => { if (!read.current || !Number.isInteger(n) || (n as number) < 1 || (n as number) > count) return; if (n === count) setEnd(true); else setPicked(n as number); }), [hear, count]);
  if (!g.ready) return <Page back bar={title}>{g.err ? <Err>{g.err}</Err> : <Skeleton rows={2} height={180} />}</Page>;
  const i = now, mine = g.mine(i), theirs = g.theirs(i), last = i === count - 1, both = Array.from({ length: count }, (_, n) => [g.mine(n), g.theirs(n)]).filter((x): x is [string, string] => !!x[0] && !!x[1]), score = both.filter(([a, b]) => same(a, b)).length;
  // stay on this round after answering, so the result can be read
  const send = async (a: string) => { setPicked(i); return g.answer(i, a); }, r = { i, mine, theirs, send };
  if (end) return both.length ? (
    <Page close back behind={<Rings y={282} strong={[0, 0.85, 0.55, 0.35, 0.25]} />} foot={<><Button icon="chat" label="Talk about it" onPress={() => router.dismissTo({ pathname: '/chat/[id]', params: { id } })} /><Button kind="plain" label="Play another" onPress={() => router.back()} /></>}>
      <View accessible style={{ height: 330, marginTop: 24, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: font.title, fontSize: 124, lineHeight: 146, color: c.hot }}>{score}</Text><P bold>of {both.length} {game === 'guess' ? 'you guessed right' : 'the same'}</P></View>
      <Title size={42}>{score === both.length ? 'Same brain.' : score * 2 >= both.length ? 'Pretty close.' : 'Opposites attract.'}</Title><P dim>{both.length < count ? `${name} still has ${count - both.length} to play.` : score * 2 >= both.length ? 'Dangerous. You’ll never get any studying done.' : 'At least you’ll never run out of things to talk about.'}</P>
    </Page>
  ) : <EmptyState state="theirTurn" name={name} chatId={id} />;
  const line = hint?.(r) || (mine === undefined ? (g.theirCount > i ? `${name} picked already.` : 'You go first.') : theirs === undefined ? `Saved. We’ll show both once ${name} plays.` : '');
  return (
    <Page back bar={title} right={<Text accessibilityLabel={`Round ${i + 1} of ${count}`} style={{ fontFamily: font.title, fontSize: 22, lineHeight: 30, color: c.cream }}>{i + 1} <Text style={{ color: c.sand }}>OF {count}</Text></Text>}
      foot={<><P bold center>{line}</P><Err>{g.err}</Err>{mine !== undefined ? <Button label={last ? 'How did we do?' : 'Next one'} onPress={() => { if (live && seen) tell('round', i + 1); if (last) setEnd(true); else setPicked(i + 1); }} /> : tight ? null : <Button kind="off" label="Next one" disabled onPress={() => {}} />}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 44 }}>{i > 0 ? <Tap label="Look back" color={c.sand} onPress={() => setPicked(i - 1)} /> : <View />}{mine === undefined && !last ? <Tap label="Skip" color={c.sand} onPress={() => setPicked(i + 1)} /> : null}</View></>}>
      <Animated.View key={i} entering={picked === null ? undefined : FadeInRight.duration(280).reduceMotion(ReduceMotion.System)} style={{ gap: 14, flexGrow: 1 }}>{play(r)}</Animated.View>
    </Page>
  );
}
const who = (k: string, mine: string | undefined, theirs: string | undefined, name: string) => [mine === k && 'You', theirs === k && name].filter(Boolean).join(' and ');
const equal = (a: string, b: string) => a === b;

export const ThisThat = (p: Play) => (
  <Frame {...p} game="this" title="This or that" count={THIS.length} same={equal} hint={(r) => (r.theirs === undefined ? '' : r.mine === r.theirs ? 'Same. That’s a good sign.' : 'Opposites. Somebody has to share.')} play={({ i, mine, theirs, send }) => (
    <View style={{ flexGrow: 1, marginHorizontal: -22 }}>
      {THIS[i]!.map((t, k) => (
        <Pressable key={t} accessibilityRole="button" disabled={mine !== undefined} onPress={() => void send(String(k))} style={{ flexGrow: 1, minHeight: 220, paddingHorizontal: 24, paddingVertical: 20, justifyContent: 'space-between', backgroundColor: k ? '#ffb03a' : '#ffe19a', opacity: mine !== undefined && mine !== String(k) && theirs !== String(k) ? 0.45 : 1 }}>
          <View style={{ maxWidth: 290 }}><Title size={58} color="#241a05">{t}</Title></View><Text style={{ fontFamily: font.heavy, fontSize: 17, color: '#241a05' }}>{who(String(k), mine, theirs, p.name)}</Text>
        </Pressable>
      ))}
    </View>
  )} />
);

export const Flags = (p: Play) => (
  <Frame {...p} game="flags" title="Flag it" count={FLAGS.length} same={equal} hint={(r) => (r.theirs === undefined ? '' : r.mine === r.theirs ? `${p.name} said the same. Suspicious.` : `${p.name} disagrees. Discuss.`)} play={({ i, mine, theirs, send }) => (
    <>
      <View style={{ minHeight: 240, justifyContent: 'center' }}><P dim bold>Someone who…</P><Title>{FLAGS[i]}</Title></View>
      <View style={{ flexDirection: 'row', flexGrow: 1, marginHorizontal: -22 }}>
        {['Green', 'Red'].map((t) => { const ink = t === 'Red' ? '#1c0a03' : c.onDark; return (
          <Pressable key={t} accessibilityRole="button" disabled={mine !== undefined} onPress={() => void send(t)} style={{ flex: 1, minHeight: 280, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: t === 'Red' ? c.ember : c.pine, opacity: mine !== undefined && mine !== t && theirs !== t ? 0.4 : 1 }}>
            <Icon name="flag" size={76} color={ink} /><Text style={{ fontFamily: font.title, fontSize: 34, lineHeight: 44, textTransform: 'uppercase', color: ink }}>{t}</Text><Text style={{ minHeight: 22, fontFamily: font.heavy, fontSize: 16, color: ink }}>{who(t, mine, theirs, p.name)}</Text>
          </Pressable>); })}
      </View>
    </>
  )} />
);

// one answer holds two picks: mine for me, and my guess for them. First you say yours, then you guess theirs
export function Guess(p: Play) {
  const [me, setMe] = useState<Record<number, number>>({});
  return (
    <Frame {...p} game="guess" title="Guess me" count={GUESS.length} same={(a, b) => a.split(',')[1] === b.split(',')[0]} hint={({ i, mine, theirs }) => (mine === undefined ? (me[i] === undefined ? 'Yours first. Be honest.' : 'One guess. No pressure.') : theirs === undefined ? '' : mine.split(',')[1] === theirs.split(',')[0] ? 'Nailed it. Were you watching?' : 'Nope. Now you have to ask why.')} play={({ i, mine, theirs, send }) => {
      const [q, options] = GUESS[i]!, a = mine?.split(',').map(Number), b = theirs?.split(',').map(Number), first = !a && me[i] === undefined;
      return (
        <>
          <View style={{ minHeight: 128, justifyContent: 'flex-end' }}><P dim bold>{first ? 'What about you?' : `What did ${p.name} say?`}</P><Title size={46}>{q}</Title></View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {options.map((t, k) => { const right = b?.[0] === k, on = right || a?.[1] === k; return (
              <Pressable key={t} accessibilityRole="button" disabled={!!a} onPress={() => { if (first) setMe({ ...me, [i]: k }); else void send(`${me[i]},${k}`); }} style={{ width: '47%', flexGrow: 1, height: 154, borderRadius: 32, borderWidth: 2, borderColor: on ? c.gold : c.line, backgroundColor: right ? c.gold : c.card, padding: 18, justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: font.bold, fontSize: 13, color: right ? c.onGold : c.sand }}>{[a?.[0] === k && 'You', a?.[1] === k && 'Your guess', right && p.name].filter(Boolean).join(', ')}</Text><Text style={{ fontFamily: font.heavy, fontSize: 20, lineHeight: 26, color: right ? c.onGold : c.cream }}>{t}</Text>
              </Pressable>); })}
          </View>
        </>
      );
    }} />
  );
}

export function HotTakes(p: Play) {
  const [v, setV] = useState(50), [w, setW] = useState(1);
  // my name sits under the line, theirs above it, so they never cover each other
  const mark = (n: number, label: string, color: string, above?: boolean) => (
    <View style={{ position: 'absolute', left: `${n}%`, marginLeft: -44, width: 88, height: 104, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: color, borderWidth: 5, borderColor: c.night }} />
      <Text numberOfLines={1} style={{ position: 'absolute', [above ? 'top' : 'bottom']: 2, fontFamily: font.bold, fontSize: 14, color: c.cream }}>{label}</Text>
    </View>
  );
  return (
    <Frame {...p} tight game="hot" title="Hot takes" count={HOT.length} same={(a, b) => Math.abs(Number(a) - Number(b)) < 20} hint={({ mine, theirs }) => { const gap = Math.abs(Number(mine) - Number(theirs)); return theirs === undefined ? '' : gap < 15 ? 'Same brain.' : gap < 40 ? 'Close enough to share fries.' : 'Oh no. You two need to talk.'; }} play={({ i, mine, theirs, send }) => {
      const me = mine === undefined ? v : Number(mine), slide = (x: number) => setV(Math.round(Math.min(100, Math.max(0, (x / w) * 100))));
      return (
        <>
          <View style={{ minHeight: 260, justifyContent: 'flex-end' }}><Title size={56}>{HOT[i]}</Title></View>
          <View accessible accessibilityRole="adjustable" accessibilityLabel="How much you agree" accessibilityValue={{ min: 0, max: 100, now: me }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => mine === undefined && setV(Math.min(100, Math.max(0, v + (e.nativeEvent.actionName === 'increment' ? 10 : -10))))}
            onLayout={(e) => setW(e.nativeEvent.layout.width)} onStartShouldSetResponder={() => mine === undefined} onMoveShouldSetResponder={() => mine === undefined} onResponderTerminationRequest={() => false}
            onResponderGrant={(e) => slide(e.nativeEvent.locationX)} onResponderMove={(e) => slide(e.nativeEvent.locationX)} style={{ height: 104, justifyContent: 'center', marginTop: 20 }}>
            <View pointerEvents="none" style={{ height: 104, justifyContent: 'center' }}>
              <Svg width="100%" height={20}><Defs><LinearGradient id="heat" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#1f5c4d" /><Stop offset="0.5" stopColor="#ffc233" /><Stop offset="1" stopColor="#e4572e" /></LinearGradient></Defs><Rect width="100%" height={20} rx={10} fill="url(#heat)" /></Svg>
              {theirs !== undefined && mark(Number(theirs), p.name, c.pine, true)}{mark(me, 'You', '#fff3d6')}
            </View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><P bold>Never</P><P bold>Fight me</P></View>
          {mine === undefined && <><Push /><Button label="Lock it in" onPress={() => send(String(v)).then((ok) => { if (ok) setV(50); })} /></>}
        </>
      );
    }} />
  );
}

// Round 1: three statements each. Round 2: guess theirs and own up to yours, so the lie never arrives early.
export function Truths(p: Play) {
  const [t, setT] = useState(['', '', '']), [guess, setGuess] = useState(-1), [lie, setLie] = useState(-1), g = useRounds(p.id, 'truths');
  const read = (s?: string): string[] => s?.split('\n') ?? [];
  const mine = read(g.mine(0)), theirs = read(g.theirs(0)), after = g.theirs(1)?.split(',').map(Number), before = g.mine(1)?.split(',').map(Number);
  if (!g.ready) return <Page back bar="Two truths and a lie">{g.err ? <Err>{g.err}</Err> : <Skeleton rows={3} />}</Page>;
  return (
    <Page back bar="Two truths and a lie">
      {!mine.length ? (
        <>
          <Title>Two truths and a lie</Title><P dim>Write all three. Remember which one is the lie.</P>
          {t.map((x, i) => <Field key={i} label={`Number ${i + 1}`} value={x} maxLength={90} onChangeText={(v) => setT(t.map((y, k) => (k === i ? v.replace(/\n/g, ' ') : y)))} />)}
          <Button label={`Send to ${p.name}`} disabled={t.some((x) => !x.trim())} onPress={() => g.answer(0, t.map((x) => x.trim()).join('\n'))} />
        </>
      ) : !theirs.length ? <><Title>Sent.</Title>{mine.map((x) => <Card key={x}><P>{x}</P></Card>)}<P dim>You’ll see {p.name}’s once they write them.</P></> : !before ? (
        <>
          <Title size={48}>Which one is {p.name} <Gold>lying</Gold> about?</Title>{theirs.map((x, i) => <Option big={90} key={i} label={x} on={guess === i} onPress={() => setGuess(i)} />)}
          <P dim>And which of yours was the lie?</P>{mine.map((x, i) => <Option key={i} label={x} on={lie === i} onPress={() => setLie(i)} />)}
          <Button label="One guess. Lock it in" disabled={guess < 0 || lie < 0} onPress={() => g.answer(1, `${lie},${guess}`)} />
        </>
      ) : !after ? <><Title>Locked in.</Title><P dim>You’ll both see the answers once {p.name} guesses.</P></> : (
        <>
          <Title>{before[1] === after[0] ? 'Caught.' : 'Fooled you.'}</Title>
          {theirs.map((x, i) => <Card key={i} style={i === after[0] ? { backgroundColor: c.gold } : undefined}><P color={i === after[0] ? c.onGold : c.cream}>{x}</P><P small color={i === after[0] ? c.onGold : c.sand}>{i === after[0] ? 'The lie' : 'True'}</P></Card>)}
          <P>{after[1] === before[0] ? `${p.name} caught yours too.` : `${p.name} didn’t catch yours.`}</P>
        </>
      )}
      <Err>{g.err}</Err>
    </Page>
  );
}

export function Finish(p: Play) {
  const [text, setText] = useState(''), g = useRounds(p.id, 'finish');
  if (!g.ready) return <Page back bar="Finish mine">{g.err ? <Err>{g.err}</Err> : <Skeleton rows={2} />}</Page>;
  const start = g.mine(0), theirStart = g.theirs(0), end = g.mine(1), theirEnd = g.theirs(1), round = start === undefined ? 0 : theirStart !== undefined && end === undefined ? 1 : null;
  const send = async () => { if (round !== null && await g.answer(round, text.trim())) setText(''); };
  const first = (who: string, line: string) => <View style={{ borderRadius: 32, borderBottomLeftRadius: 8, backgroundColor: c.raised, padding: 22, gap: 8, marginRight: 14 }}><P small bold dim>{who}</P><Title size={34}>{line}</Title></View>;
  const second = (who: string, line: string) => <View style={{ borderRadius: 32, borderBottomRightRadius: 8, backgroundColor: c.gold, padding: 22, gap: 8, marginLeft: 26, marginTop: -20 }}><P small bold color={c.onGold}>{who}</P><Text style={{ fontFamily: font.heavy, fontSize: 24, lineHeight: 31, color: c.onGold }}>{line}</Text></View>;
  return (
    <Page back bar="Finish mine" foot={<><Err>{g.err}</Err>{round !== null && <Button icon="send" label="Send my half" disabled={!text.trim()} onPress={send} />}</>}>
      {round === 0 ? <><Title>Start one.</Title><P dim>Write half a sentence. {p.name} finishes it.</P><Field label="Your half" placeholder="If we get lost in the tunnels," value={text} onChangeText={setText} maxLength={140} multiline /></>
        : theirStart === undefined ? <><Title>Sent.</Title><View>{first('You started it', `${start}…`)}</View><P dim>{p.name} needs to start one too.</P></>
        : round === 1 ? <><View>{first(`${p.name} started it`, theirStart)}</View><Field label="You finish it" value={text} onChangeText={setText} maxLength={140} multiline /></>
        : <><Title>{theirEnd === undefined ? 'Done.' : 'Beautiful.'}</Title><View>{first(`${p.name} started it`, theirStart)}{second('You finished it', end!)}</View>
          {theirEnd === undefined ? <P dim>Waiting for {p.name} to finish yours.</P> : <View>{first('You started it', start!)}{second(`${p.name} finished it`, theirEnd)}</View>}</>}
    </Page>
  );
}
