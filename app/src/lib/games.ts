import { useCallback, useEffect, useState } from 'react';
import type { IconName } from '@/empty/icons';
import { ring } from './api';
import { cache } from './cache';
import { useMe } from './me';
import { supabase } from './supabase';

export type GameId = 'rope' | 'half' | 'flags' | 'guess' | 'draw' | 'hot' | 'deep' | 'bingo' | 'this' | 'dare' | 'truths' | 'finish' | 'wheel';
export const GAMES: { id: GameId; name: string; note: string; icon: IconName; rounds?: number }[] = [
  { id: 'rope', name: 'Tied together', note: '40 levels', icon: 'link' }, { id: 'half', name: 'Half a photo', note: 'In person', icon: 'cut' },
  { id: 'flags', name: 'Flag it', note: '2 min', icon: 'flag', rounds: 6 }, { id: 'guess', name: 'Guess me', note: '3 min', icon: 'heart', rounds: 5 },
  { id: 'draw', name: 'Bad art', note: '1 min', icon: 'pen', rounds: 4 }, { id: 'hot', name: 'Hot takes', note: '2 min', icon: 'swap', rounds: 5 },
  { id: 'deep', name: 'Go deeper', note: '20 min', icon: 'chat' }, { id: 'bingo', name: 'Date bingo', note: 'In person', icon: 'pin' },
  { id: 'this', name: 'This or that', note: '2 min', icon: 'split', rounds: 5 }, { id: 'dare', name: 'Truth or dare', note: 'Campus edition', icon: 'cards' },
  { id: 'truths', name: 'Two truths', note: 'And one lie', icon: 'eye', rounds: 2 }, { id: 'finish', name: 'Finish mine', note: 'You write half', icon: 'pen', rounds: 2 },
  { id: 'wheel', name: 'Date wheel', note: 'Let it decide', icon: 'spin' },
];

// Answers are saved by round number. Add new ones at the end, never reorder. Keep `rounds` above in step.
export const THIS = [['Hot chocolate', 'Double double'], ['Oval at night', 'Ferry at sunset'], ['Snow day in bed', 'Snowball fight'], ['Donair', 'Garlic fingers'], ['Text first', 'Wait and suffer']];
export const FLAGS = ['claps when the plane lands', 'reheats fish in the shared microwave', 'texts “home safe?”', 'studies with music out loud', 'is always ten minutes early', 'orders for the whole table'];
export const GUESS: [string, string[]][] = [
  ['A perfect Sunday', ['Sleep till noon', 'Farmers’ market', 'Long run', 'Call home']], ['Exam week food', ['Instant noodles', 'Double double', 'Real vegetables', 'Whatever is free']],
  ['Worst habit', ['Always late', 'Steals hoodies', 'Talks in movies', 'Leaves on read']], ['First thing on a snow day', ['Back to sleep', 'Build something', 'Finally study', 'Find people']],
  ['Karaoke move', ['Goes first', 'Duets only', 'Holds the coats', 'Already left']],
];
export const HOT = ['The Killam is a date spot', 'Pineapple on donair', '8:30 classes build character', 'Tunnels beat walking outside', 'Phone calls beat texting'];
export const DRAW = ['A tiger late for class', 'The Killam in a snowstorm', 'A donair on a first date', 'You two, skating'];
export const TRUTH = ['What did you think when you first read my prompts?', 'What’s the longest you’ve gone without doing laundry this term?', 'Which class would you drop tomorrow?', 'What do people get wrong about you?'];
export const DARE = ['Describe the last photo of food on your phone.', 'Write the first line of a song about today.', 'Text me your walk to class using only sounds.', 'Pick where we meet. You have ten seconds.'];
export const DEEP = [
  ['What’s a small thing that makes your whole day?', 'Who on campus deserves a statue?', 'What could you talk about for an hour?'],
  ['What did you almost study instead?', 'When did you last change your mind about something big?', 'What do people get wrong about you?'],
  ['What are you proud of that nobody asks about?', 'What does feeling at home mean to you?', 'What would you like me to know before we meet?'],
];
export const BINGO = ['Someone slips on ice', 'You both say sorry', 'Spot a tiger hoodie', 'Order the same thing', 'Laugh too loud', 'Talk about a prof', 'See a dog', 'One of you is late', 'Hum the same song'];
export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

const polls = new Set<() => Promise<unknown>>();
/** The other phone just played: ask now, don't wait for the next poll */
export const pollNow = () => polls.forEach((f) => void f());
// Runs work now, every few seconds while the screen is open, and when the other phone plays
export function usePoll(work: () => Promise<unknown>, ms = 4000) {
  useEffect(() => { void work(); polls.add(work); const t = setInterval(work, ms); return () => { polls.delete(work); clearInterval(t); }; }, [work, ms]);
}

// The server only hands over their answer to a round once mine is in
export function useRounds(match: string, game: GameId) {
  const uid = useMe().uid!;
  const [rows, setRows] = useState<{ round: number; user_id: string; answer: string }[] | null>(null), [theirCount, setTheirCount] = useState(0), [err, setErr] = useState('');
  const load = useCallback(async () => {
    const [a, n] = await Promise.all([
      supabase.from('game_answers').select('round, user_id, answer').eq('match_id', match).eq('game', game),
      supabase.rpc('game_counts', { mid: match }),
    ]);
    if (a.error || n.error) return setErr('Check your internet.');
    setErr(''); setRows(a.data);
    setTheirCount((n.data as { game: string; theirs: number }[]).find((x) => x.game === game)?.theirs ?? 0);
  }, [match, game]);
  usePoll(load);
  const answer = async (round: number, text: string) => {
    const { error } = await supabase.from('game_answers').insert({ match_id: match, game, round, user_id: uid, answer: text });
    if (error) setErr('That didn’t send. Try again.'); else { ring(); void cache.invalidateQueries({ queryKey: ['turns'] }); await load(); }
    return !error;
  };
  const get = (round: number, mine: boolean) => rows?.find((r) => r.round === round && (r.user_id === uid) === mine)?.answer;
  return { ready: !!rows, done: rows?.filter((r) => r.user_id === uid).length ?? 0, theirCount, mine: (r: number) => get(r, true), theirs: (r: number) => get(r, false), answer, err };
}
