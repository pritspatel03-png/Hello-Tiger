import type { SceneName } from '@/empty/scenes';
import type { IconName } from '@/empty/icons';

export type Idea = { id: string; name: string; short: string; about: string; icon: IconName; facts: [IconName, string, string?][]; scene?: SceneName; place: string };
const BUSY: [IconName, string, string] = ['shield', 'Public and busy', 'A good pick for a first meeting'];
export const IDEA_LIST: Idea[] = [
  { id: 'ferry', name: 'Ferry at sunset', short: 'UPass covers it', icon: 'boat', place: 'The Halifax ferry terminal', about: 'Halifax to Dartmouth and back. Stand outside, share a coffee, pretend you’re on a real trip.', facts: [['check', 'Free with your UPass'], ['clock', 'About an hour, there and back'], BUSY] },
  { id: 'killam', name: 'Killam coffee', short: 'Between classes', icon: 'cup', place: 'The Killam atrium', about: 'Between classes. Easy to leave, easy to stay.', facts: [['clock', 'As long as you like'], BUSY], scene: 'table' },
  { id: 'oval', name: 'Skating at the Oval', short: 'Free, outdoors', icon: 'skate', place: 'The front doors of the Oval', about: 'Free skate on the Halifax Common. Bring mittens and low expectations.', facts: [['check', 'Free to skate'], BUSY], scene: 'seesaw' },
  { id: 'market', name: 'Seaport market', short: 'Weekend mornings', icon: 'pin', place: 'The market’s main entrance', about: 'Walk the stalls, split something warm.', facts: [['clock', 'Best on a weekend morning'], BUSY], scene: 'plans' },
  { id: 'gardens', name: 'Gardens or Point Pleasant', short: 'A daytime walk', icon: 'sun', place: 'The main gates', about: 'A daytime walk where other people are around.', facts: [['clock', 'Go while it’s light'], BUSY], scene: 'bench' },
];
