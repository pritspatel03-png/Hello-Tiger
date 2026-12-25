import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { c } from './theme';

// Cloudflare's robot check. Does nothing until a site key is set. The real check is our login server refusing a missing or used token.
const KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY, SITE = process.env.EXPO_PUBLIC_SITE_URL ?? 'http://localhost:3000';
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
type Turnstile = { render: (el: HTMLElement, o: { sitekey: string; theme: string; callback: (t: string) => void; 'expired-callback': () => void }) => string; reset: (id: string) => void };
const page = `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;background:${c.night}}</style><div id="t"></div><script>const say=(t)=>window.ReactNativeWebView.postMessage(t);window.go=()=>turnstile.render('#t',{sitekey:${JSON.stringify(KEY ?? '')},theme:'dark',callback:say,'expired-callback':()=>say('')})</script><script src="${SCRIPT}&onload=go"></script>`;

// Each token works once, so call again() after every try
export function useRobot() {
  const [token, setToken] = useState(''), [n, setN] = useState(0);
  return { ready: !KEY || !!token, token, again: () => { setToken(''); setN((x) => x + 1); }, box: KEY ? <Box key={n} onToken={setToken} /> : null };
}

function Box({ onToken }: { onToken: (t: string) => void }) {
  if (Platform.OS === 'web') return <WebBox onToken={onToken} />;
  return <View style={{ height: 70 }}><WebView source={{ html: page, baseUrl: SITE }} originWhitelist={['https://*', 'http://localhost*', 'about:*']} onMessage={(e) => onToken(e.nativeEvent.data)} scrollEnabled={false} style={{ backgroundColor: c.night }} /></View>;
}
function WebBox({ onToken }: { onToken: (t: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const draw = () => { const t = (window as unknown as { turnstile?: Turnstile }).turnstile; if (t && el.current) t.render(el.current, { sitekey: KEY!, theme: 'dark', callback: onToken, 'expired-callback': () => onToken('') }); };
    if ((window as unknown as { turnstile?: Turnstile }).turnstile) return draw();
    const s = document.createElement('script'); s.src = SCRIPT; s.onload = draw; document.head.append(s);
  }, [onToken]);
  return <div ref={el} />;
}
