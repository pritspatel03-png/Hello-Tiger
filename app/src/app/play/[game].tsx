import { useLocalSearchParams } from 'expo-router';
import { EmptyState } from '@/empty/EmptyState';
import { useMatches } from '@/lib/data';
import { GAMES, type GameId } from '@/lib/games';
import { AfterMove, lazyPage } from '@/lib/Lazy';
import { useNoCapture } from '@/lib/noCapture';
import { Together } from '@/lib/together';
import { Page, Skeleton } from '@/lib/ui';

export type Play = { id: string; name: string };
const wait = <Page back><Skeleton /></Page>, broken = (again: () => void) => <EmptyState state="error" on={{ retry: again }} />;
const lazy = (load: () => Promise<React.ComponentType<Play>>) => lazyPage<Play>(async () => ({ default: await load() }), wait, broken);
const rounds = () => import('@/lib/play/rounds'), cards = () => import('@/lib/play/cards');
// each game's code loads when someone opens it, never before
const SCREENS: Record<GameId, React.ComponentType<Play>> = {
  this: lazy(async () => (await rounds()).ThisThat), flags: lazy(async () => (await rounds()).Flags), guess: lazy(async () => (await rounds()).Guess), hot: lazy(async () => (await rounds()).HotTakes), truths: lazy(async () => (await rounds()).Truths), finish: lazy(async () => (await rounds()).Finish),
  draw: lazy(async () => (await import('@/lib/play/draw')).BadArt), wheel: lazy(async () => (await import('@/lib/play/wheel')).Wheel), half: lazy(async () => (await import('@/lib/play/half')).HalfPhoto), rope: lazy(async () => (await import('@/lib/play/rope')).Rope),
  bingo: lazy(async () => (await cards()).Bingo), dare: lazy(async () => (await cards()).Dare), deep: lazy(async () => (await cards()).Deep),
};

export default function PlayScreen() {
  useNoCapture();
  const { game, sid, ...given } = useLocalSearchParams<{ game: string; id?: string; name?: string; /** they opened it: join them */ sid?: string }>(), mutual = useMatches().matches?.find((m) => (given.id ? m.id === given.id : m.mutual)), id = given.id ?? mutual?.id, name = given.name ?? mutual?.name ?? '';
  const Screen = GAMES.some((g) => g.id === game) ? SCREENS[game as GameId] : null;
  if (!Screen) return <EmptyState state="notFound" />;
  return id ? <Together id={id} game={game as GameId} name={name} sid={sid}><AfterMove waiting={wait}><Screen id={id} name={name} /></AfterMove></Together> : <EmptyState state="noGames" />;
}
