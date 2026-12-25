import { useState } from 'react';
import { Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { Play } from '@/app/play/[game]';
import { SvgXml } from 'react-native-svg';
import { ROPE } from '../art';
import { ROPES } from '../ferry';
import { Button, P, Page, Title } from '../ui';

// The whole game is inside the app. It can't load or open anything else.
export function Rope({ name }: Play) {
  const [on, setOn] = useState(false);
  if (!on) return (
    <Page back bar="Tied together" foot={<><P dim small center>One phone, one thumb each. Your best runs stay on this phone.</P><Button icon="play" label="Play, 40 levels" onPress={() => setOn(true)} /></>}>
      <View style={{ height: 262, borderRadius: 32, overflow: 'hidden' }}><SvgXml xml={ROPES} width="100%" height="100%" /></View>
      <Title>Tied together.</Title><P dim>You steer one tiger, {name} steers the other.</P>
    </Page>
  );
  return (
    <Page back scroll={false} bar="Tied together">
      <P dim small>One phone, one thumb each. You steer one tiger, {name} steers the other.</P>
      <View style={{ flex: 1, borderRadius: 26, overflow: 'hidden' }}>
        {Platform.OS === 'web' ? <iframe title="Tied together" srcDoc={ROPE} sandbox="allow-scripts" style={{ border: 0, width: '100%', height: '100%' }} />
          : <WebView source={{ html: ROPE }} originWhitelist={['about:*']} onShouldStartLoadWithRequest={(r) => r.url.startsWith('about:') || r.url.startsWith('data:')} javaScriptEnabled domStorageEnabled allowFileAccess={false} setSupportMultipleWindows={false} overScrollMode="never" style={{ flex: 1, backgroundColor: '#14110a' }} />}
      </View>
    </Page>
  );
}
