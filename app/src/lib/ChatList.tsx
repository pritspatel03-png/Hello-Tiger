import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { memo, useEffect, useRef, type ReactNode } from 'react';
import { ActivityIndicator } from 'react-native';
import type { Message, Waiting } from './chat';

export type Row = { key: string; message?: Message; waiting?: Waiting };
type Props = { messages: Message[]; waiting: Waiting[]; older: () => void; loadingOlder: boolean; bubble: (row: Row) => ReactNode; top?: ReactNode };
/** Draws only the messages near the screen, starts at the bottom, and loads 50 older ones when you scroll up. Bubbles should be wrapped in memo(). */
export const ChatList = memo(function ChatList({ messages, waiting, older, loadingOlder, bubble, top }: Props) {
  const rows: Row[] = [...messages.map((message) => ({ key: String(message.id), message })), ...waiting.map((w) => ({ key: w.key, waiting: w }))];
  const list = useRef<FlashListRef<Row>>(null), mine = waiting.at(-1)?.key;
  // what I just sent must be on screen, even if I had scrolled up to read
  useEffect(() => { if (mine) list.current?.scrollToEnd({ animated: false }); }, [mine]);
  return <FlashList ref={list} data={rows} keyExtractor={(r) => r.key} renderItem={({ item }) => <>{bubble(item)}</>} getItemType={(r) => r.message?.kind ?? r.waiting!.kind}
    maintainVisibleContentPosition={{ startRenderingFromBottom: true, autoscrollToBottomThreshold: 0.2 }} onStartReached={older} onStartReachedThreshold={0.5}
    ListHeaderComponent={<>{loadingOlder ? <ActivityIndicator color="#ffc233" style={{ padding: 16 }} accessibilityLabel="Loading older messages" /> : top}</>} />;
});
