import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { Play } from '@/app/play/[game]';
import { SvgXml } from 'react-native-svg';
import { ROPE } from '../art';
import { ROPES } from '../ferry';
import { useLine } from '../together';
import { Button, P, Page, Title } from '../ui';

// The whole game is inside the app. It can't load or open anything else.
// Both here: one tiger on each phone, app/game/index.html keeps them in step. One here: one phone, a thumb each.
// shortcut: about 20 live messages a second for each pair, and Supabase's free plan takes 100 a second for everyone. Move to Pro when more than a few pairs play at once.
export function Rope({ name }: Play) {
  const [on, setOn] = useState(false), { live, first, tell, hear } = useLine(), phone = useRef<WebView<object>>(null), web = useRef<HTMLIFrameElement>(null);
  if (live && !on) setOn(true);
  const post = useCallback((x: object) => { const t = JSON.stringify(x); if (Platform.OS === 'web') web.current?.contentWindow?.postMessage(t, '*'); else phone.current?.postMessage(t); }, []);
  const pair = useCallback(() => { if (live) post({ k: 'pair', me: first ? 0 : 1, name }); }, [live, first, name, post]);
  const got = useCallback((t: unknown) => { let x; try { x = JSON.parse(String(t)); } catch { return; } if (x?.k === 'ready') pair(); else if (x?.k === 'net') tell('net', x.x); }, [pair, tell]);
  useEffect(() => { pair(); return hear('net', (x) => post({ k: 'net', x })); }, [pair, hear, post]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const f = (e: MessageEvent) => { if (e.source === web.current?.contentWindow) got(e.data); };
    window.addEventListener('message', f); return () => window.removeEventListener('message', f);
  }, [got]);
  if (!on) return (
    <Page back bar="Tied together" foot={<><P dim small center>If {name} opens the app, you play on two phones. Until then: one phone, one thumb each.</P><Button icon="play" label="Play, 40 levels" onPress={() => setOn(true)} /></>}>
      <View style={{ height: 262, borderRadius: 32, overflow: 'hidden' }}><SvgXml xml={ROPES} width="100%" height="100%" /></View>
      <Title>Tied together.</Title><P dim>You steer one tiger, {name} steers the other.</P>
    </Page>
  );
  return (
    <Page back scroll={false} bar="Tied together">
      <P dim small>{live ? `You’re the ${first ? 'gold' : 'green'} tiger. ${name} has the other one.` : `One phone, one thumb each. You steer one tiger, ${name} steers the other.`}</P>
      <View style={{ flex: 1, borderRadius: 26, overflow: 'hidden' }}>
        {Platform.OS === 'web' ? <iframe ref={web} title="Tied together" srcDoc={ROPE} sandbox="allow-scripts" style={{ border: 0, width: '100%', height: '100%' }} />
          : <WebView ref={phone} onMessage={(e) => got(e.nativeEvent.data)} source={{ html: ROPE }} originWhitelist={['about:*']} onShouldStartLoadWithRequest={(r) => r.url.startsWith('about:') || r.url.startsWith('data:')} javaScriptEnabled domStorageEnabled allowFileAccess={false} setSupportMultipleWindows={false} overScrollMode="never" style={{ flex: 1, backgroundColor: '#14110a' }} />}
      </View>
    </Page>
  );
}
