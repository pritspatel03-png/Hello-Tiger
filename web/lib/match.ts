// Who meets whom. Pure function: no database, so it can be tested on made-up people.
export type Student = {
  id: string; year: string | null; gender: string | null; wants: string[]; hopingFor: string | null;
  free: number[]; answers: Record<string, [value: number, weight: number]>;
};
export type Pair = { a: string; b: string; score: number; reasons: string[]; crush?: boolean };

export const MAX = 20; // new people in one run. The database refuses more
const FLOOR = 0.45; // below this we'd rather say "no match" than pretend

// Question ids match app/src/lib/quiz.ts. weight: how much it matters. scale: answers are ordered, so neighbours half count.
// say: what we tell both people when they answered alike. No say = never mentioned.
type Table = Record<number, { weight: number; scale?: boolean; say?: string }>;
const Q: Table = {
  1: { weight: 1, say: 'Same plan for a February Quad crossing' }, 2: { weight: 1, say: 'Same Killam habits' },
  3: { weight: 2, say: 'You say sorry the same way' }, 4: { weight: 2, say: 'Your Fridays look alike' },
  5: { weight: 2, scale: true, say: 'You text at the same pace' }, 6: { weight: 2, scale: true, say: 'You plan things the same way' },
  7: { weight: 1, say: 'Same idea of a good first date' }, 8: { weight: 1, scale: true, say: 'Your mornings line up' },
  9: { weight: 3, scale: true }, 10: { weight: 3, scale: true },
  11: { weight: 3, say: 'You handle disagreements alike' }, 12: { weight: 2, scale: true, say: 'You need the same amount of alone time' },
  13: { weight: 2, scale: true }, 14: { weight: 2, scale: true, say: 'School matters to you both about the same' },
  15: { weight: 2, say: 'You show you care the same way' }, 16: { weight: 2, say: 'You laugh at the same things' },
  17: { weight: 1, say: 'Same side on pets' }, 18: { weight: 1, scale: true, say: 'Similar energy for moving around' },
  19: { weight: 1, say: 'Similar plans after graduation' }, 20: { weight: 3, say: 'The same thing matters most to you both' },
};

const PLURAL: Record<string, string> = { Man: 'Men', Woman: 'Women', 'Non-binary': 'Non-binary people' };
const likes = (a: Student, b: Student) => a.wants.includes('Everyone') || a.wants.includes(PLURAL[b.gender ?? ''] ?? '-');

function hope(a: string | null, b: string | null) {
  if (a === b) return a ? 1 : 0.5;
  if (!a || !b || a === 'Not sure yet' || b === 'Not sure yet') return 0.6;
  const k = [a, b].sort().join('|');
  return k === 'New friends|Something casual' ? 0.4 : k === 'New friends|Something real' ? 0.3 : 0.1;
}
const YEARS = ['1st', '2nd', '3rd', '4th', '5th+', 'Grad'];

/** What an admin changed in the quiz editor. New words are a new question, so its old order and its old reason no longer fit. */
export type Quiz = { id: number; weight: number; edited: boolean }[];
const table = (quiz: Quiz): Table => ({ ...Q, ...Object.fromEntries(quiz.map((x) => [x.id, x.edited ? { weight: x.weight } : { ...Q[x.id], weight: x.weight }])) });

export function score(a: Student, b: Student, T = Q): { score: number; reasons: string[] } {
  let got = 0, total = 0;
  const same: { weight: number; say: string }[] = [];
  for (const id in a.answers) {
    const q = T[+id], x = a.answers[id], y = b.answers[id];
    if (!q || !y) continue;
    const gap = Math.abs(x[0] - y[0]);
    got += q.weight * (gap === 0 ? 1 : q.scale && gap === 1 ? 0.5 : 0);
    total += q.weight;
    if (gap === 0 && q.say) same.push({ weight: q.weight, say: q.say });
  }
  const quiz = (got + 3) / (total + 6); // few shared answers pull toward the middle
  const slots = new Set(b.free), overlap = a.free.filter((s) => slots.has(s)).length;
  const i = YEARS.indexOf(a.year ?? ''), j = YEARS.indexOf(b.year ?? '');
  const year = i < 0 || j < 0 ? 0.5 : 1 - Math.min(Math.abs(i - j), 3) / 3;
  const h = hope(a.hopingFor, b.hopingFor);
  const reasons = [
    ...(a.hopingFor && a.hopingFor === b.hopingFor && a.hopingFor !== 'Not sure yet' ? [`You're both looking for ${a.hopingFor.toLowerCase()}`] : []),
    ...same.sort((p, q) => q.weight - p.weight).map((s) => s.say),
    ...(overlap ? ['You have free time at the same time'] : []),
  ].slice(0, 3);
  return { score: 0.6 * quiz + 0.25 * h + 0.1 * Math.min(overlap, 4) / 4 + 0.05 * year, reasons };
}

const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

// Nobody gets more than 20 new people, so nobody is shown to more than 20. Blocked pairs never match, and neither do people who already met:
// `past` is what admin_past_pairs gives back, { someone: [everyone they met] }.
// Fairness: everyone gets a first match before anyone gets a second.
export function match(students: Student[], blocked: [string, string][] = [], crushes: [string, string][] = [], quiz: Quiz = [], past: Record<string, string[]> = {}): Pair[] {
  const T = table(quiz);
  const by = new Map(students.map((s) => [s.id, s]));
  const no = new Set(blocked.map(([a, b]) => key(a, b)));
  for (const a in past) for (const b of past[a]) no.add(key(a, b));
  const all: Pair[] = [];
  for (let i = 0; i < students.length; i++) {
    for (let j = i + 1; j < students.length; j++) {
      const a = students[i], b = students[j];
      if (!likes(a, b) || !likes(b, a) || no.has(key(a.id, b.id))) continue;
      const s = score(a, b, T);
      if (s.score >= FLOOR) all.push({ a: a.id, b: b.id, ...s });
    }
  }
  all.sort((p, q) => q.score - p.score || (key(p.a, p.b) < key(q.a, q.b) ? -1 : 1));

  const chosen = new Map<string, Pair>(), of = new Map<string, Set<Pair>>(students.map((s) => [s.id, new Set()]));
  const deg = (u: string) => of.get(u)!.size;
  const add = (p: Pair) => { chosen.set(key(p.a, p.b), p); of.get(p.a)!.add(p); of.get(p.b)!.add(p); };
  const drop = (p: Pair) => { chosen.delete(key(p.a, p.b)); of.get(p.a)!.delete(p); of.get(p.b)!.delete(p); };

  // a mutual secret crush goes in first, whatever the quiz says
  for (const [x, y] of crushes) {
    const a = by.get(x), b = by.get(y);
    if (a && b && x !== y && !no.has(key(x, y)) && !chosen.has(key(x, y)) && deg(x) < MAX && deg(y) < MAX)
      add({ a: x, b: y, ...score(a, b, T), reasons: ['You added each other as a secret crush'], crush: true });
  }
  for (let round = 1; round <= MAX; round++)
    for (const p of all) if (deg(p.a) < round && deg(p.b) < round && !chosen.has(key(p.a, p.b))) add(p);

  // anyone left with nobody: move a slot from someone who can spare it
  const lonely = new Set(students.filter((s) => !deg(s.id)).map((s) => s.id));
  for (const p of all) {
    for (const [u, v] of [[p.a, p.b], [p.b, p.a]]) {
      if (!lonely.has(u) || deg(u)) continue;
      if (deg(v) < MAX) { add(p); continue; }
      const spare = [...of.get(v)!].filter((q) => !q.crush && deg(q.a === v ? q.b : q.a) >= 2).sort((q, r) => q.score - r.score)[0];
      if (spare) { drop(spare); add(p); }
    }
  }
  return [...chosen.values()];
}
