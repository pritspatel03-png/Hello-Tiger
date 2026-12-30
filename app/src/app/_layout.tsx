import { Anton_400Regular } from '@expo-google-fonts/anton';
import { Inter_400Regular, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, useFonts } from '@expo-google-fonts/inter';
import * as Sentry from '@sentry/react-native';
import { useQuery } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Delete from './delete';
import { EmptyState } from '@/empty/EmptyState';
import { pickGate, pickState } from '@/empty/pickState';
import { CacheProvider, logOut } from '@/lib/cache';
import { loadConfig } from '@/lib/config';
import { useOnline } from '@/lib/data';
import { useLive } from '@/lib/live';
import { MeProvider, useMe } from '@/lib/me';
import { Notice } from '@/lib/Notice';
import { PageChangeProvider } from '@/lib/PageChange';
import { SUPPORT_EMAIL } from '@/lib/quiz';
import { c, look } from '@/lib/theme';
import { longDay } from '@/lib/time';
import { trouble } from '@/lib/trouble';
import { Mark, Page } from '@/lib/ui';

SplashScreen.preventAutoHideAsync();

// Off until a DSN is set. No names, emails, messages, addresses or screenshots ever leave the phone.
Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN, enabled: !!process.env.EXPO_PUBLIC_SENTRY_DSN, sendDefaultPii: false, maxBreadcrumbs: 0, attachScreenshot: false,
  beforeSend: (e) => ({ ...e, user: undefined, request: undefined, extra: undefined, server_name: undefined }),
});

const VERSION = Constants.expoConfig?.version ?? '1.0.0', STORE = Platform.OS === 'ios' ? 'https://apps.apple.com/' : `market://details?id=${Constants.expoConfig?.android?.package ?? ''}`;
const SHEETS = ['crush', 'why/[id]', 'call-ask', 'report', 'add-event', 'plan', 'checkin', 'connect-calendar', 'share-calendar'];
const PAGES = ['chat/[id]', 'privacy', 'safety', 'account', 'devices', 'look', 'blocked', 'games/[id]', 'play/[game]', 'week', 'calendar', 'together', 'fakecall', 'help', 'feedback', 'music', 'alerts', 'alert-settings', 'events', 'event/[id]', 'idea/[id]', 'profile', 'edit-profile', 'call/[id]', 'done'];
// These arrive under a colour from PageChange, so they must not slide as well
const FADES = ['mutual', 'match/[id]'];

function Live() { useLive(); return null; }

function Screens() {
  const { loading, uid, onboarded, me, error, refresh } = useMe(), online = useOnline();
  const [leaving, setLeaving] = useState(false), config = useQuery({ queryKey: ['config'], queryFn: loadConfig, refetchInterval: 5 * 60_000 }); // so an open app notices when we close it
  const gate = pickGate({ closedMessage: config.data?.closed_message, appVersion: VERSION, minVersion: config.data?.min_version ?? '0', status: me?.status });
  if ((gate === 'removed' || gate === 'suspended') && leaving && uid) return <Delete stay={() => setLeaving(false)} />;
  if (gate) return <EmptyState state={gate} reason={gate === 'suspended' ? (me?.suspended_until ? longDay(new Date(me.suspended_until)) : 'we’ve looked into it') : gate === 'repairs' ? config.data!.closed_message! : undefined} on={{ retry: () => void config.refetch(), openStore: () => void Linking.openURL(STORE), appeal: SUPPORT_EMAIL ? () => void Linking.openURL('mailto:' + SUPPORT_EMAIL) : undefined, deleteMe: () => setLeaving(true), logOut: () => void logOut() }} />;
  if (error) { const s = pickState({ data: undefined, isPending: false, error }, { online, empty: 'error' }); return <EmptyState state={s === 'offline' ? 'offline' : 'error'} on={{ retry: () => void refresh() }} />; }
  if (loading) return <Page scroll={false}><Mark /></Page>;

  const inApp = !!uid;
  return (
    <>
      {onboarded && <Live />}
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: c.night } }}>
        <Stack.Protected guard={!inApp}><Stack.Screen name="welcome" /><Stack.Screen name="signup" /><Stack.Screen name="login" /></Stack.Protected>
        <Stack.Screen name="forgot" />
        {/* redirectTo: without it, logging out left a blank page */}
        <Stack.Protected guard={inApp && onboarded} redirectTo="welcome">
          <Stack.Screen name="(tabs)" />
          {SHEETS.map((name) => <Stack.Screen key={name} name={name} options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />)}
          {FADES.map((name) => <Stack.Screen key={name} name={name} options={{ animation: 'fade', animationDuration: 80 }} />)}
          {PAGES.map((name) => <Stack.Screen key={name} name={name} />)}
        </Stack.Protected>
        <Stack.Protected guard={inApp} redirectTo="welcome">
          {['log-out', 'delete'].map((name) => <Stack.Screen key={name} name={name} options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />)}
          {['age', 'prefs', 'photos', 'selfie', 'prompts', 'quiz', 'free'].map((n) => <Stack.Screen key={n} name={`setup/${n}`} />)}
        </Stack.Protected>
      </Stack>
      <Notice />
    </>
  );
}

/** A page that crashes shows this, never a white screen */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { void SplashScreen.hideAsync(); trouble('page crash', error); }, [error]);
  return <EmptyState state="error" on={{ retry: () => void retry() }} />;
}
export default Sentry.wrap(Layout);
function Layout() {
  const [fonts, failed] = useFonts({ Anton: Anton_400Regular, 'Inter-Regular': Inter_400Regular, 'Inter-Semi': Inter_600SemiBold, 'Inter-Bold': Inter_700Bold, 'Inter-ExtraBold': Inter_800ExtraBold });
  useEffect(() => { if (fonts || failed) SplashScreen.hideAsync(); }, [fonts, failed]);
  if (!fonts && !failed) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.night }}>
      <StatusBar style={look === 'butter' ? 'dark' : 'light'} />
      <CacheProvider version={VERSION}>
        <MeProvider><PageChangeProvider><Screens /></PageChangeProvider></MeProvider>
      </CacheProvider>
    </GestureHandlerRootView>
  );
}
