import { P, Page, Title } from './ui';

export default function CallRoom(_: { id: string; name: string; photo?: string; onEnd: () => void; onChat: () => void; onReport: () => void }) { return <Page back><Title>Calls work on your phone.</Title><P dim>Open the app there.</P></Page>; }
