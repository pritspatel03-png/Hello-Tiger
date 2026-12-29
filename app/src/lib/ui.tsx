import * as Haptics from 'expo-haptics';
import { useCanGoBack, useRouter } from 'expo-router';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import { Icon } from '@/empty/Icon';
import type { IconName } from '@/empty/icons';
import { MARK } from './mark';
import { useMe } from './me';
import { usePress } from './PageChange';
import { c, font } from './theme';

export { c, font, look } from './theme';
export { Icon, type IconName };

/** True on the five pages with the bar at the bottom: the bar already keeps clear of the phone's edge. */
export const InTab = createContext(false);

/** During set-up there is no account page yet, so the way out sits on every step. */
function Leave() { const router = useRouter(), { onboarded } = useMe(); return onboarded ? null : <Tap label="Leave" color={c.sand} onPress={() => router.push('/log-out')} />; }

/** `hero` runs edge to edge at the top, under the clock. `foot` stays at the bottom. */
export function Page({ children, title, back, bar, right, scroll = true, bg = c.night, ink = c.cream, foot, hero, behind, step, close }: { children?: ReactNode; title?: string; back?: boolean; bar?: string; right?: ReactNode; scroll?: boolean; bg?: string; ink?: string; foot?: ReactNode; hero?: ReactNode; behind?: ReactNode; step?: number; close?: boolean }) {
  const safe = useSafeAreaInsets(), tab = useContext(InTab), Body = scroll ? ScrollView : View;
  const pad = { paddingTop: hero ? 20 : safe.top + 10, paddingHorizontal: 22, paddingBottom: tab ? 18 : Math.max(26, safe.bottom + 10) };
  return (
    <View style={[s.fill, { backgroundColor: bg }]}>
      {behind}
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Body style={s.fill} {...(scroll ? { contentContainerStyle: { flexGrow: 1 }, keyboardShouldPersistTaps: 'handled' as const } : {})}>
          {hero}
          <View style={[s.column, pad, scroll ? { flexGrow: 1 } : s.fill]}>
            {back || bar || right ? <Bar back={back} bar={bar} right={right ?? (step ? <Leave /> : null)} ink={ink} close={close} /> : null}
            {step ? <Steps at={step} /> : null}
            {title ? <Title>{title}</Title> : null}
            {children}
            {foot ? <View style={s.foot}>{foot}</View> : null}
          </View>
        </Body>
      </KeyboardAvoidingView>
    </View>
  );
}
export function Bar({ back, bar, right, ink = c.cream, close, solid }: { back?: boolean; bar?: string; right?: ReactNode; ink?: string; close?: boolean; solid?: boolean }) {
  const canGoBack = useCanGoBack();
  return (
    <View style={s.bar}>
      {back && canGoBack ? <BackButton ink={ink} close={close} solid={solid} /> : null}
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.bold, fontSize: 17, color: ink }}>{bar}</Text>
      {right}
    </View>
  );
}
export function BackButton({ ink = c.cream, close, solid }: { ink?: string; close?: boolean; solid?: boolean }) {
  const router = useRouter();
  return <Square icon={close ? 'x' : 'back'} label={close ? 'Close' : 'Back'} onPress={() => router.back()} ink={solid ? c.onDark : ink} solid={solid} />;
}
/** The 46 point icon button */
export function Square({ icon, label, onPress, ink = c.cream, solid, size = 46, bg }: { icon: IconName; label: string; onPress: (e: { nativeEvent: { pageX: number; pageY: number } }) => void; ink?: string; solid?: boolean; size?: number; bg?: string }) {
  const press = usePress();
  return (
    <Animated.View style={press.style}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}
        style={{ width: size, height: size, borderRadius: size / 3, borderWidth: solid || bg ? 0 : 2, borderColor: ink === c.cream ? c.line : ink, backgroundColor: bg ?? (solid ? '#14110a' : 'transparent'), alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={size * 0.46} color={ink} /></Pressable>
    </Animated.View>
  );
}
/** Seven short bars at the top of the sign-up pages */
const Steps = ({ at }: { at: number }) => <View accessible accessibilityLabel={`Step ${at} of 7`} style={{ flexDirection: 'row', gap: 6, marginTop: 4, marginBottom: 8 }}>{[1, 2, 3, 4, 5, 6, 7].map((n) => <View key={n} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: n <= at ? c.gold : c.raised }} />)}</View>;

/** Pushes what follows to the bottom of the page */
export const Push = () => <View style={{ flexGrow: 1 }} />;
export const Title = ({ children, size = 54, color = c.cream, center }: { children: ReactNode; size?: number; color?: string; center?: boolean }) => (
  <Animated.Text accessibilityRole="header" entering={FadeInDown.duration(500).reduceMotion(ReduceMotion.System)} style={{ fontFamily: font.title, fontSize: size, lineHeight: size * 1.1, textTransform: 'uppercase', color, textAlign: center ? 'center' : 'left' }}>{children}</Animated.Text>
);
export const Gold = ({ children }: { children: ReactNode }) => <Text style={{ color: c.hot }}>{children}</Text>;
export const P = ({ children, dim, small, bold, center, color }: { children: ReactNode; dim?: boolean; small?: boolean; bold?: boolean; center?: boolean; color?: string }) => <Text style={[s.text, dim && { color: c.sand }, small && { fontSize: 14, lineHeight: 20 }, bold && { fontFamily: font.bold }, center && { textAlign: 'center' }, color ? { color } : null]}>{children}</Text>;
/** Words you can tap. Always 44 points tall. */
export const Tap = ({ label, onPress, color = c.hot, icon, center, disabled }: { label: string; onPress: () => unknown; color?: string; icon?: IconName; center?: boolean; disabled?: boolean }) => (
  <Pressable accessibilityRole="button" disabled={disabled} onPress={() => void onPress()} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: center ? 'center' : 'auto', paddingHorizontal: center ? 12 : 0, opacity: disabled ? 0.5 : 1 }}>
    {icon && <Icon name={icon} size={18} color={color} />}<Text style={{ fontFamily: font.bold, fontSize: 16, color }}>{label}</Text>
  </Pressable>
);

const KINDS = {
  gold: { bg: c.gold, line: c.gold, ink: c.onGold }, plain: { bg: 'transparent', line: c.edge, ink: c.cream }, clear: { bg: 'transparent', line: c.edge, ink: c.cream }, danger: { bg: 'transparent', line: '#7a3b26', ink: c.soft }, pine: { bg: c.pine, line: c.pine, ink: c.onDark },
  off: { bg: c.raised, line: c.raised, ink: c.sand }, onPine: { bg: 'transparent', line: '#7fb8a5', ink: c.onDark }, quiet: { bg: 'transparent', line: 'transparent', ink: c.soft },
  dark: { bg: c.onGold, line: c.onGold, ink: c.onDark }, darkLine: { bg: 'transparent', line: c.onGold, ink: c.onGold }, // these two sit on gold
};
export function Button({ label, onPress, onPressIn, kind = 'gold', busy, disabled, icon, tall }: { label: string; onPress: () => unknown; onPressIn?: () => void; kind?: keyof typeof KINDS; busy?: boolean; disabled?: boolean; icon?: IconName; tall?: number }) {
  const press = usePress(), [working, setWorking] = useState(false), off = disabled || busy || working, k = KINDS[kind];
  const run = async () => { setWorking(true); try { await onPress(); } finally { setWorking(false); } };
  return (
    <Animated.View style={press.style}>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!off }} disabled={off} onPress={run} onPressIn={() => { press.onPressIn(); onPressIn?.(); }} onPressOut={press.onPressOut}
        style={[s.button, { backgroundColor: k.bg, borderColor: k.line }, tall ? { minHeight: tall } : null, off && { opacity: 0.5 }]}>
        {busy || working ? <ActivityIndicator color={k.ink} /> : <>{icon && <Icon name={icon} size={20} color={k.ink} hole={k.bg} />}<Text style={[s.buttonText, { color: k.ink }]}>{label}</Text></>}
      </Pressable>
    </Animated.View>
  );
}
/** Buttons side by side */
export const Side = ({ children, wide }: { children: ReactNode[]; wide?: number }) => <View style={{ flexDirection: 'row', gap: 10 }}>{children.map((x, i) => (x ? <View key={i} style={{ flex: i === 1 && wide ? wide : 1 }}>{x}</View> : null))}</View>;

type FieldProps = TextInputProps & { label?: string; end?: string; bad?: boolean; right?: ReactNode };
export function Field({ label, end, bad, right, secureTextEntry, multiline, ...props }: FieldProps) {
  const [on, setOn] = useState(false), [show, setShow] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      {label || right ? <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={s.label}>{label}</Text>{right}</View> : null}
      <View style={[s.box, multiline && { height: undefined, minHeight: 84, alignItems: 'stretch' }, { borderColor: bad ? c.ember : on ? c.gold : c.line }]}>
        <TextInput accessibilityLabel={label ?? props.accessibilityLabel} placeholderTextColor={c.faint} multiline={multiline} {...props} secureTextEntry={secureTextEntry && !show} onFocus={(e) => { setOn(true); props.onFocus?.(e); }} onBlur={(e) => { setOn(false); props.onBlur?.(e); }}
          style={[s.input, multiline && { textAlignVertical: 'top', paddingVertical: 14, fontSize: 16, fontFamily: font.body }]} />
        {end ? <Text style={{ fontFamily: font.bold, fontSize: 18, color: c.sand }}>{end}</Text> : null}
        {secureTextEntry ? <Pressable accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'} onPress={() => setShow(!show)} hitSlop={8} style={{ height: 46, justifyContent: 'center' }}><Text style={{ fontFamily: font.bold, fontSize: 15, color: c.hot }}>{show ? 'Hide' : 'Show'}</Text></Pressable> : null}
      </View>
    </View>
  );
}
/** ab123456 or first.last, with @dal.ca already written */
export const DalField = ({ value, onChange, label = 'Your Dal email' }: { value: string; onChange: (t: string) => void; label?: string }) => (
  <Field label={label} end="@dal.ca" value={value} onChangeText={onChange} onBlur={() => onChange(value.trim().replace(/@dal\.ca$/i, ''))} autoCapitalize="none" autoCorrect={false} autoComplete="username" placeholder="ab123456" maxLength={47} />
);

/** Looks like a field, opens a list */
export function Pick({ label, value, options, onPick, placeholder = 'Pick one' }: { label: string; value: string; options: (string | [string, string])[]; onPick: (v: string) => void; placeholder?: string }) {
  const [open, setOpen] = useState(false), safe = useSafeAreaInsets(), list = options.map((o) => (typeof o === 'string' ? [o, o] : o) as [string, string]), shown = list.find((x) => x[0] === value)?.[1];
  return (
    <View style={{ gap: 8, flex: 1 }}>
      <Text style={s.label}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${shown ?? 'not picked'}`} onPress={() => setOpen(true)} style={[s.box, { height: 58, borderColor: c.line }]}>
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.bold, fontSize: 16, color: shown ? c.cream : c.faint }}>{shown ?? placeholder}</Text>
        <View style={{ transform: [{ rotate: '90deg' }] }}><Icon name="next" size={16} color={c.sand} /></View>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel="Close the list" onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }} />
        <ScrollView style={{ maxHeight: '60%', flexGrow: 0, backgroundColor: c.card, borderTopLeftRadius: 26, borderTopRightRadius: 26 }} contentContainerStyle={{ padding: 16, paddingBottom: safe.bottom + 16, gap: 8 }}>
          {list.map(([v, t]) => <Option key={v} label={t} on={v === value} onPress={() => { onPick(v); setOpen(false); }} />)}
        </ScrollView>
      </Modal>
    </View>
  );
}

const feel = () => { Haptics.selectionAsync().catch(() => {}); };
export function Option({ label, note, on, onPress, role = 'radio', big }: { label: string; note?: string; on: boolean; onPress: () => void; role?: 'radio' | 'checkbox'; big?: number }) {
  return (
    <Pressable accessibilityRole={role} accessibilityState={{ checked: on }} onPress={() => { feel(); onPress(); }} style={[s.option, big ? { minHeight: big, borderRadius: 22, paddingHorizontal: 20 } : null, on && { backgroundColor: c.gold, borderColor: c.gold }]}>
      <Text style={{ fontFamily: font.bold, fontSize: big ? 18 : 16, color: on ? c.onGold : c.cream }}>{label}</Text>
      {note ? <Text style={{ fontFamily: font.body, fontSize: 15, color: on ? c.onGold : c.sand, marginTop: 2 }}>{note}</Text> : null}
    </Pressable>
  );
}
export const Check = ({ on, size = 32 }: { on: boolean; size?: number }) => <View style={{ width: size, height: size, borderRadius: size / 3.2, borderWidth: 2, borderColor: c.gold, backgroundColor: on ? c.gold : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on && <Icon name="check" size={size * 0.65} color={c.onGold} line={2.6} />}</View>;
export function Tick({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => { feel(); onPress(); }} style={{ minHeight: 76, borderRadius: 22, borderWidth: 2, borderColor: on ? c.gold : c.line, backgroundColor: c.card, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <Check on={on} /><Text style={{ flex: 1, fontFamily: font.bold, fontSize: 17, lineHeight: 23, color: c.cream }}>{label}</Text>
    </Pressable>
  );
}
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  const v = useSharedValue(on ? 1 : 0);
  useEffect(() => { v.set(withTiming(on ? 1 : 0, { duration: 180 })); }, [on, v]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: v.value * 24 }] }));
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} hitSlop={8} onPress={() => { feel(); onChange(!on); }} style={{ width: 58, height: 34, borderRadius: 14, padding: 4, backgroundColor: on ? c.gold : c.line }}>
      <Animated.View style={[{ width: 26, height: 26, borderRadius: 13, backgroundColor: on ? c.onGold : c.sand }, st]} />
    </Pressable>
  );
}

export function Row({ title, note, onPress, right }: { title: string; note?: string; onPress?: () => void; right?: ReactNode }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} onPress={onPress} disabled={!onPress} style={[s.card, { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 24 }]}>
      <View style={{ flex: 1 }}><Text style={{ fontFamily: font.bold, fontSize: 18, color: c.cream }}>{title}</Text>{note ? <Text style={s.note}>{note}</Text> : null}</View>
      {right}
    </Pressable>
  );
}
/** A thin row with an icon, for lists of facts and links */
export function Line({ icon, title, note, onPress, onPressIn, right, slim, tint = c.hot }: { icon?: IconName; title: string; note?: string; onPress?: () => void; onPressIn?: () => void; right?: ReactNode; slim?: boolean; tint?: string }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} onPress={onPress} onPressIn={onPressIn} disabled={!onPress} style={[s.line, slim && { minHeight: 53, paddingVertical: 5 }]}>
      {icon && <Icon name={icon} color={tint} />}
      <View style={{ flex: 1 }}><Text style={{ fontFamily: font.bold, fontSize: slim ? 16 : 17, color: c.cream }}>{title}</Text>{note ? <Text style={[s.note, slim && { fontSize: 14, marginTop: 0 }]}>{note}</Text> : null}</View>
      {right ?? (onPress ? <Icon name="next" size={18} color={c.sand} /> : null)}
    </Pressable>
  );
}
/** Holds thin rows together, with no gap between them */
export const Lines = ({ children }: { children: ReactNode }) => <View style={{ marginTop: 4 }}>{children}</View>;
/** The big red one. Only for real help. */
export const Urgent = ({ title, note, onPress }: { title: string; note?: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 84, borderRadius: 26, paddingHorizontal: 20, paddingVertical: 14, backgroundColor: c.ember }}>
    <View style={{ flex: 1 }}><Text style={{ fontFamily: font.title, fontSize: note ? 42 : 34, lineHeight: note ? 48 : 40, textTransform: 'uppercase', color: '#1c0a03' }}>{title}</Text>{note ? <Text style={{ fontFamily: font.bold, fontSize: 16, color: '#1c0a03' }}>{note}</Text> : null}</View>
    <Icon name="phone" size={27} color="#1c0a03" />
  </Pressable>
);
/** The small black tile that glows, with an icon in it */
export const Tile = ({ icon, size = 58 }: { icon: IconName; size?: number }) => <View style={{ width: size, height: size, borderRadius: size * 0.28, borderWidth: 1.5, borderColor: '#8a6a2a', backgroundColor: '#0f0b05', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 12px rgba(255, 180, 40, 0.4)' }}><Icon name={icon} size={size / 2} color="#ffe9b0" line={1.9} /></View>;
export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.card, style]}>{children}</View>;
export const Chips = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
export const Err = ({ children }: { children: string }) => (children ? <Text accessibilityLiveRegion="polite" style={[s.text, { color: c.soft }]}>{children}</Text> : null);
/** One choice out of a few, side by side */
export function Segments({ options, value, onChange, bg = c.card }: { options: string[]; value: number; onChange: (i: number) => void; bg?: string }) {
  return (
    <View accessibilityRole="radiogroup" style={[s.segments, { backgroundColor: bg }]}>
      {options.map((t, i) => (
        <Pressable key={t} accessibilityRole="radio" accessibilityState={{ checked: i === value }} onPress={() => { feel(); onChange(i); }} style={[s.segment, i === value && { backgroundColor: c.gold }]}>
          <Text style={{ fontFamily: font.bold, fontSize: 15, color: i === value ? c.onGold : bg === c.card ? c.cream : c.onDark }}>{t}</Text>
        </Pressable>
      ))}
    </View>
  );
}
/** Loading: grey shapes that breathe, never a spinner */
export function Skeleton({ rows = 3, height = 76 }: { rows?: number; height?: number }) {
  const v = useSharedValue(1), calm = useReducedMotion();
  useEffect(() => { if (!calm) v.set(withRepeat(withTiming(0.45, { duration: 700 }), -1, true)); }, [calm, v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value }));
  return <Animated.View accessibilityLabel="Loading" style={[{ gap: 14 }, st]}>{Array.from({ length: rows }, (_, i) => <View key={i} style={{ height, borderRadius: 26, backgroundColor: c.raised }} />)}</Animated.View>;
}
/** Gold rings that fade into the page. `y` is where their middle sits. Goes in Page's `behind`. */
export function Rings({ y, on = c.night, ink = '#c97f08', strong = [1, 0.75, 0.55, 0.4, 0.28], fade = true }: { y: number; on?: string; ink?: string; strong?: number[]; fade?: boolean }) {
  const end = y + 130;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: fade ? end : '100%', overflow: 'hidden', alignItems: 'center' }}>
      <Svg width={800} height={fade ? end : 900} viewBox={`0 0 800 ${fade ? end : 900}`}>
        <Defs><LinearGradient id="g" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={on} stopOpacity="0" /><Stop offset="1" stopColor={on} stopOpacity="1" /></LinearGradient></Defs>
        {strong.map((o, i) => <Circle key={i} cx={400} cy={y} r={60 + i * 78} fill="none" stroke={ink} strokeOpacity={o * 0.75} strokeWidth={30} />)}
        {fade && <Rect x={0} y={end - 110} width={800} height={112} fill="url(#g)" />}
      </Svg>
    </View>
  );
}
/** Dark at the bottom, so white words on a photo can always be read */
export const Shade = () => <Svg pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }} width="100%" height="70%"><Defs><LinearGradient id="s" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#14110a" stopOpacity="0" /><Stop offset="1" stopColor="#14110a" stopOpacity="0.92" /></LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#s)" /></Svg>;
/** Things that arrive one after another */
export const deal = (i: number) => FadeInDown.delay(i * 70).duration(450).reduceMotion(ReduceMotion.System);
/** Our tiger, alone in the middle while the app wakes up */
export const Mark = () => <View accessible accessibilityLabel="Hello Tiger" style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><SvgXml xml={MARK} width={120} height={120} /></View>;
export const Section = ({ children, right }: { children: string; right?: ReactNode }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 30 }}><Text accessibilityRole="header" style={{ fontFamily: font.bold, fontSize: 17, color: c.cream }}>{children}</Text>{right}</View>;

const s = StyleSheet.create({
  fill: { flex: 1 }, column: { gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' }, foot: { marginTop: 'auto', paddingTop: 10, gap: 10 },
  text: { fontFamily: font.body, fontSize: 16, lineHeight: 24, color: c.cream }, note: { fontFamily: font.body, fontSize: 15, lineHeight: 21, color: c.sand, marginTop: 2 },
  label: { fontFamily: font.bold, fontSize: 15, color: c.cream },
  box: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 62, borderWidth: 2, borderRadius: 18, backgroundColor: c.card, paddingHorizontal: 18 },
  input: { flex: 1, minWidth: 0, height: '100%', padding: 0, fontFamily: font.bold, fontSize: 18, color: c.cream, ...(Platform.OS === 'web' ? { outlineStyle: 'none' as never } : {}) },
  button: { minHeight: 58, borderRadius: 18, borderWidth: 2, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8 },
  buttonText: { fontFamily: font.heavy, fontSize: 17, flexShrink: 1, textAlign: 'center' },
  option: { minHeight: 48, borderRadius: 16, borderWidth: 2, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: 18, paddingVertical: 8, justifyContent: 'center' },
  card: { backgroundColor: c.card, borderRadius: 26, padding: 18, gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 70, paddingVertical: 10, borderTopWidth: 2, borderTopColor: c.line },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
  segments: { flexDirection: 'row', borderRadius: 20, padding: 6, gap: 6 }, segment: { flex: 1, minHeight: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
