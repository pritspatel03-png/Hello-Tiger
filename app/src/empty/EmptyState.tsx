import { useIsFocused, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { enter } from '@/lib/enter';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { c, font } from '@/lib/theme';
import { Icon } from './Icon';
import { Scene } from './Scene';
import { STATES, type Action, type StateButton, type StateName } from './states';

type Props = {
  state: StateName;
  /** match's first name, for {name} */
  name?: string;
  /** from admin, for {reason} */
  reason?: string;
  /** the open chat, for links to /chat/[id] */
  chatId?: string;
  /** true on a page with the bottom bar */
  inTab?: boolean;
  /** what the buttons without a page do */
  on?: Partial<Record<Action, () => void>>;
  /** new chat only: puts the line in the message box */
  onOpener?: (line: string) => void;
  /** anything extra under the words, like the locked page's timer */
  children?: ReactNode;
};

/** The phone's clock and battery, on a tab. Tabs stay open behind each other, so only the one on screen may choose. */
export function ClockColor({ style }: { style: 'light' | 'dark' }) { return useIsFocused() ? <StatusBar style={style} /> : null; }

export function EmptyState({ state, name = 'your match', reason = 'breaking the rules', chatId = '', inTab = false, on = {}, onOpener, children }: Props) {
  const s = STATES[state], router = useRouter(), safe = useSafeAreaInsets(), { height } = useWindowDimensions();
  const fill = (t: string) => { const x = t.replaceAll('{name}', name).replaceAll('{reason}', reason); return x[0].toUpperCase() + x.slice(1); };
  const press = (b: StateButton) => (b.act ? on[b.act]?.() : b.to && router.push((b.to.replace('[id]', chatId) + (chatId ? `?id=${chatId}&name=${encodeURIComponent(name)}` : '')) as Href));
  // Shorter phones get a shorter sky, never smaller words
  const tall = Math.round(Math.max(250, s.tall - Math.max(0, 844 - height) * 0.7));
  const back = s.back ?? (!inTab && (state === 'error' || state === 'offline') && router.canGoBack() ? '/home' : undefined);
  return (
    <ScrollView style={st.page} contentContainerStyle={st.grow} bounces={false}>
      {inTab ? <ClockColor style="light" /> : <StatusBar style="light" />}
      <View>
        <Scene name={s.scene} tall={tall} style={st.scene} />
        {!!s.heading && <Text style={[st.heading, { top: safe.top + 10 }]}>{s.heading}</Text>}
        {!!back && (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(back as Href))} style={[st.back, { top: safe.top + 8 }]}>
            <Icon name="back" size={21} color="#fff3d6" />
          </Pressable>
        )}
      </View>
      <View style={[st.words, { paddingBottom: inTab ? 16 : Math.max(26, safe.bottom + 8) }]}>
        <Animated.View entering={enter(FadeInDown.duration(420))} style={st.gap}>
          <Text accessibilityRole="header" style={st.title}>{fill(s.title)}</Text>
          <Text style={st.text}>{fill(s.text)}</Text>
          {!!s.small && <Text style={st.small}>{s.small}</Text>}
          {!!s.card && <View style={st.card}><Text style={st.cardTitle}>{s.card[0]}</Text><Text style={st.small}>{s.card[1]}</Text></View>}
          {!!s.openers && <View style={st.openers}>{s.openers.map((o) => <Pressable key={o} accessibilityRole="button" onPress={() => onOpener?.(o)} style={({ pressed }) => [st.opener, pressed && st.down]}><Text style={st.openerText}>{o}</Text></Pressable>)}</View>}
          {children}
        </Animated.View>
        <View style={st.buttons}>
          {s.buttons.filter((b) => b.to || (b.act && on[b.act])).map((b) => {
            const ink = b.kind === 'danger' ? c.soft : b.kind === 'quiet' ? c.cream : c.onGold;
            return (
              <Pressable key={b.label} accessibilityRole="button" onPress={() => press(b)} style={({ pressed }) => [st.button, b.kind === 'quiet' && st.quiet, b.kind === 'danger' && st.danger, pressed && st.down]}>
                {!!b.icon && <Icon name={b.icon} size={22} color={ink} />}
                <Text style={[st.buttonText, { color: ink }]}>{fill(b.label)}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.night }, grow: { flexGrow: 1 },
  scene: { borderBottomLeftRadius: 38, borderBottomRightRadius: 38 },
  heading: { position: 'absolute', left: 22, fontFamily: font.title, fontSize: 44, lineHeight: 54, color: '#fff6dd', textTransform: 'uppercase' },
  back: { position: 'absolute', left: 22, width: 46, height: 46, borderRadius: 15, backgroundColor: '#14110a', alignItems: 'center', justifyContent: 'center' },
  words: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 20 }, gap: { gap: 12 },
  title: { fontFamily: font.title, fontSize: 56, lineHeight: 62, color: c.cream, textTransform: 'uppercase' },
  text: { fontFamily: font.body, fontSize: 18, lineHeight: 27, color: c.cream },
  small: { fontFamily: font.body, fontSize: 15, lineHeight: 22, color: c.sand },
  card: { padding: 16, borderRadius: 22, backgroundColor: c.card, gap: 3 }, cardTitle: { fontFamily: font.heavy, fontSize: 17, color: c.cream },
  openers: { gap: 8, alignItems: 'flex-start' }, opener: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 23, borderBottomLeftRadius: 6, backgroundColor: c.raised }, openerText: { fontFamily: font.bold, fontSize: 16, color: c.cream },
  buttons: { marginTop: 'auto', paddingTop: 20, gap: 10 },
  button: { minHeight: 58, borderRadius: 18, paddingHorizontal: 20, paddingVertical: 10, backgroundColor: c.gold, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  buttonText: { fontFamily: font.heavy, fontSize: 17, flexShrink: 1, textAlign: 'center' },
  quiet: { backgroundColor: 'transparent', borderWidth: 2, borderColor: c.edge }, danger: { backgroundColor: 'transparent', borderWidth: 2, borderColor: '#7a3b26' }, down: { transform: [{ scale: 0.96 }] },
});
