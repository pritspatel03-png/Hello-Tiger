'use client';
import { useEffect, useRef, useState } from 'react';
import type { DailyCall } from '@daily-co/daily-js';

// The app opens this page inside itself for a call, and hands over the key to the room. Opened any other way, it does nothing.
type Ticket = { url: string; token: string; kind: 'voice' | 'video'; name: string; photo?: string };
declare global { interface Window { helloCall?: Ticket; ReactNativeWebView?: { postMessage: (m: string) => void } } }
const tell = (m: object) => window.ReactNativeWebView?.postMessage(JSON.stringify(m));

/** Draws the camera tiny and stretches it, so only soft shapes ever leave the phone while "Blur me" is on. */
async function camera(blurry: { current: boolean }) {
  const real = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } });
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = real; await v.play();
  const big = document.createElement('canvas'), tiny = document.createElement('canvas'); big.width = v.videoWidth; big.height = v.videoHeight; tiny.width = 14; tiny.height = Math.round((14 * v.videoHeight) / v.videoWidth);
  const b = big.getContext('2d')!, t = tiny.getContext('2d')!; b.imageSmoothingQuality = 'high';
  const draw = () => { if (blurry.current) { t.drawImage(v, 0, 0, tiny.width, tiny.height); b.drawImage(tiny, 0, 0, big.width, big.height); } else b.drawImage(v, 0, 0); };
  draw(); const timer = setInterval(draw, 40), track = big.captureStream(25).getVideoTracks()[0];
  return { track, stop: () => { clearInterval(timer); real.getTracks().forEach((x) => x.stop()); track.stop(); } };
}

export default function Call() {
  const [me, setMe] = useState<Ticket>();
  const [say, setSay] = useState('Connecting');
  const [mic, setMic] = useState(true), [cam, setCam] = useState(false), [blur, setBlur] = useState(true), [theirs, setTheirs] = useState(false), [secs, setSecs] = useState(0), [here, setHere] = useState(false);
  const call = useRef<DailyCall>(null), blurry = useRef(true), mine = useRef<Awaited<ReturnType<typeof camera>>>(null), them = useRef<HTMLVideoElement>(null), self = useRef<HTMLVideoElement>(null), sound = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const t = window.helloCall; if (!t) return;
    let gone = false;
    void (async () => {
      setMe(t);
      const Daily = (await import('@daily-co/daily-js')).default; // only loads when there is a call
      if (gone) return;
      const c = Daily.createCallObject({ url: t.url, token: t.token, videoSource: false, dailyConfig: { avoidEval: true } }); call.current = c;
      c.on('track-started', (e) => { if (e.participant?.local) return; if (e.type === 'audio' && sound.current) { sound.current.srcObject = new MediaStream([e.track]); void sound.current.play().catch(() => {}); } if (e.type === 'video' && them.current) { them.current.srcObject = new MediaStream([e.track]); setTheirs(true); } });
      c.on('track-stopped', (e) => { if (!e.participant?.local && e.type === 'video') setTheirs(false); });
      c.on('participant-joined', () => { setHere(true); setSay(''); });
      c.on('participant-left', () => { tell({ end: true }); });
      c.on('left-meeting', () => tell({ end: true }));
      c.on('error', () => setSay('The call dropped.'));
      await c.join();
      if (Object.keys(c.participants()).length > 1) { setHere(true); setSay(''); } else setSay(`Waiting for ${t.name}`);
    })().catch(() => setSay('The call didn’t connect.'));
    return () => { gone = true; mine.current?.stop(); void call.current?.destroy(); };
  }, []);
  useEffect(() => { if (!here) return; const i = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(i); }, [here]);
  useEffect(() => { if (here) tell({ secs }); }, [here, secs]);

  const toggleCam = async () => {
    const c = call.current; if (!c) return;
    if (cam) { c.setLocalVideo(false); mine.current?.stop(); mine.current = null; return setCam(false); }
    try {
      blurry.current = blur; mine.current = await camera(blurry);
      await c.setInputDevicesAsync({ videoSource: mine.current.track }); c.setLocalVideo(true); setCam(true);
      if (self.current) self.current.srcObject = new MediaStream([mine.current.track]);
    } catch { setSay('Allow the camera in your phone’s settings.'); }
  };
  if (!me) return <main><h1>Calls open in the app</h1><p>Open Hello Tiger on your phone.</p></main>;
  const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  return (
    <div className="call">
      <video ref={them} className="them" autoPlay playsInline muted hidden={!theirs} />
      <audio ref={sound} autoPlay />
      <header><button className="sq" aria-label="Back to chat" onClick={() => tell({ chat: true })}>Chat</button><b className="time">{time}</b><button className="sq" onClick={() => tell({ report: true })}>Report</button></header>
      <video ref={self} className="self" autoPlay playsInline muted hidden={!cam} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {!theirs && <section>{me.photo && <img src={me.photo} alt="" />}<h1>{me.name}</h1><p role="status">{say || 'Say hi'}</p></section>}
      <footer>
        {cam && <button className="gold" aria-pressed={blur} onClick={() => { blurry.current = !blur; setBlur(!blur); }}>{blur ? 'Stop blurring me' : 'Blur me'}</button>}
        <div><button aria-pressed={!mic} onClick={() => { call.current?.setLocalAudio(!mic); setMic(!mic); }}>{mic ? 'Mute' : 'Unmute'}</button><button aria-pressed={cam} onClick={toggleCam}>{cam ? 'Camera off' : 'Camera'}</button><button className="bad" onClick={() => tell({ end: true })}>Hang up</button></div>
        <small>Never recorded.</small>
      </footer>
    </div>
  );
}
