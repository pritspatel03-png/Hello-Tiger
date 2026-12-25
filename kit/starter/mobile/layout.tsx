import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Constants from 'expo-constants';
import { CacheProvider } from './cache';
import { PageChangeProvider } from './PageChange';

const SHEETS = ['crush', 'why', 'call-ask', 'report', 'add-event', 'plan', 'checkin', 'connect-calendar', 'share-calendar', 'log-out', 'delete'];

// Goes in app/_layout.tsx
export default function Layout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#14110a' }}>
      <StatusBar style="light" />
      <CacheProvider version={Constants.expoConfig?.version ?? '1'}>
      <PageChangeProvider>
        <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: '#14110a' } }}>
          <Stack.Screen name="(tabs)" />
          {SHEETS.map((name) => <Stack.Screen key={name} name={name} options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />)}
          {/* These arrive under a colour from PageChange, so they must not slide as well */}
          {['mutual', 'profile/[id]', 'game/[name]'].map((name) => <Stack.Screen key={name} name={name} options={{ animation: 'fade', animationDuration: 80 }} />)}
        </Stack>
      </PageChangeProvider>
      </CacheProvider>
    </GestureHandlerRootView>
  );
}
