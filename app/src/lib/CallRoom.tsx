import { useQuery } from '@tanstack/react-query';
import { AudioModule } from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import { useRef } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { api, said, SITE } from './api';
import { link } from './files';
import { Button, P, Page, Skeleton, Title } from './ui';

type Ticket = { url: string; token: string; kind: 'voice' | 'video' };
type Props = { id: string; name: string; photo?: string; onEnd: () => void; onChat: () => void; onReport: () => void };
/** The call itself runs in our own web page, shown inside the app. Opened only after both said yes. */
export default function CallRoom({ id, name, photo, onEnd, onChat, onReport }: Props) {
  const ended = useRef(false), t = useQuery({ queryKey: ['ticket', id], gcTime: 0, staleTime: Infinity, retry: false, queryFn: async () => {
    if (!(await AudioModule.requestRecordingPermissionsAsync()).granted) throw new Error('mic');
    const x = await api<Ticket>('call', { id });
    if (x.kind === 'video') await ImagePicker.requestCameraPermissionsAsync().catch(() => {}); // saying no still leaves a voice call
    return { ...x, name, photo: photo ? await link('photos', photo).catch(() => null) ?? undefined : undefined };
  } });
  if (t.error) return <Page back foot={<Button label="Try again" onPress={() => t.refetch()} />}><View style={{ height: 120 }} /><Title>It didn’t connect.</Title><P dim>{(t.error as Error).message === 'mic' ? 'Allow the microphone for Hello Tiger in your phone settings.' : said(t.error)}</P></Page>;
  if (!t.data) return <Page><Skeleton rows={1} height={300} /></Page>;
  const end = () => { if (!ended.current) { ended.current = true; onEnd(); } };
  return (
    <WebView source={{ uri: `${SITE}/call` }} style={{ flex: 1, backgroundColor: '#14110a' }} originWhitelist={['https://*']} onShouldStartLoadWithRequest={(r) => r.url.startsWith(`${SITE}/call`) || r.isTopFrame === false}
      injectedJavaScriptBeforeContentLoaded={`window.helloCall = ${JSON.stringify(t.data).replace(/</g, '\\u003c')}; true;`} mediaPlaybackRequiresUserAction={false} allowsInlineMediaPlayback mediaCapturePermissionGrantType="grantIfSameHostElsePrompt" incognito
      onMessage={(e) => { try { const x = JSON.parse(e.nativeEvent.data); if (x.end) end(); else if (x.chat) onChat(); else if (x.report) onReport(); } catch { /* not ours */ } }} />
  );
}
