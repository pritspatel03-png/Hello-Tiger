import * as Haptics from 'expo-haptics';
import { Tabs, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Text, View } from 'react-native';
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getCheckin } from '@/lib/checkin';
import { warm } from '@/lib/cache';
import { loadChats, loadMatches } from '@/lib/data';
import { c, font, Icon, InTab, type IconName } from '@/lib/ui';

const TABS: [string, string, IconName][] = [['you', 'You', 'you'], ['matches', 'Matches', 'heart'], ['home', 'Home', 'home'], ['dates', 'Dates', 'cal'], ['chat', 'Chat', 'chat']];
// Home sits in the middle, but it is still where the app opens and where Back goes
export const unstable_settings = { initialRouteName: 'home' };

export default function Layout() {
  const { bottom } = useSafeAreaInsets(), router = useRouter(), asked = useRef(0);
  // a check-in that is due opens by itself, whether they tapped the reminder or just opened the app
  useEffect(() => {
    const look = async () => {
      const x = await getCheckin();
      if (x && x.at <= Date.now() && asked.current !== x.at) { asked.current = x.at; router.push('/checkin'); }
    };
    void look();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void look(); });
    // the next two tabs people open are ready before they tap
    const t = setTimeout(() => { warm(['matches'], loadMatches); warm(['chats'], loadChats); }, 1500);
    return () => { sub.remove(); clearTimeout(t); };
  }, [router]);
  return (
    <InTab.Provider value={true}>
      <Tabs backBehavior="initialRoute" screenListeners={{ tabPress: () => { Haptics.selectionAsync().catch(() => {}); } }} screenOptions={{ headerShown: false, animation: 'shift', sceneStyle: { backgroundColor: c.night }, tabBarShowLabel: false, tabBarItemStyle: { height: 58 }, tabBarIconStyle: { width: 74, height: 56 }, tabBarStyle: { backgroundColor: c.bar, borderTopColor: c.line, borderTopWidth: 2, paddingTop: 8, paddingHorizontal: 8, height: 76 + Math.max(12, bottom) } }}>
        {TABS.map(([name, title, icon]) => <Tabs.Screen key={name} name={name} options={{ title, tabBarAccessibilityLabel: title, tabBarIcon: ({ focused }) => (
          <View style={{ width: 70, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: focused ? c.gold : 'transparent' }}>
            <Animated.View key={String(focused)} entering={focused ? ZoomIn.duration(300).reduceMotion(ReduceMotion.System) : undefined}><Icon name={icon} size={26} on={focused} color={focused ? c.onGold : c.sand} hole={c.gold} /></Animated.View>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontFamily: font.bold, fontSize: 12, color: focused ? c.onGold : c.sand }}>{title}</Text>
          </View>) }} />)}
      </Tabs>
    </InTab.Provider>
  );
}
