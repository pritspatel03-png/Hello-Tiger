import assert from 'node:assert/strict';
import { match, MAX, type Student } from './match.ts';

let seed = 7;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const GENDERS = ['Man', 'Woman', 'Man', 'Woman', 'Non-binary', 'Rather not say'];
const WANTS = [['Men'], ['Women'], ['Everyone'], ['Men', 'Women'], ['Non-binary people', 'Women']];
const people: Student[] = Array.from({ length: 1500 }, (_, i) => ({
  id: 's' + String(i).padStart(4, '0'), year: ['1st', '2nd', '3rd', '4th'][rand(4)], gender: GENDERS[rand(6)], wants: WANTS[rand(5)],
  hopingFor: ['Something real', 'Something casual', 'New friends', 'Not sure yet'][rand(4)], free: [rand(21), rand(21), rand(21)],
  answers: Object.fromEntries(Array.from({ length: 20 }, (_, q) => [q + 1, [rand(4), 1] as [number, number]])),
}));
const blocked: [string, string][] = Array.from({ length: 3000 }, () => [people[rand(1500)].id, people[rand(1500)].id]);
const [x, y] = [people[0].id, people[1].id];
const isBlocked = (a: string, b: string) => blocked.some(([p, q]) => (p === a && q === b) || (p === b && q === a));

const t = Date.now();
const out = match(people, blocked, isBlocked(x, y) ? [] : [[x, y]]);
const took = Date.now() - t;
const count = new Map<string, number>();
for (const p of out) for (const u of [p.a, p.b]) count.set(u, (count.get(u) ?? 0) + 1);

assert.ok([...count.values()].every((n) => n <= MAX), 'nobody gets more than 20');
assert.ok(out.every((p) => !isBlocked(p.a, p.b)), 'blocked pairs never match');
assert.equal(new Set(out.map((p) => [p.a, p.b].sort().join())).size, out.length, 'no pair twice');
const by = new Map(people.map((p) => [p.id, p]));
const likes = (a: Student, b: Student) => a.wants.includes('Everyone') || a.wants.includes(({ Man: 'Men', Woman: 'Women', 'Non-binary': 'Non-binary people' } as Record<string, string>)[b.gender!] ?? '-');
assert.ok(out.every((p) => p.crush || (likes(by.get(p.a)!, by.get(p.b)!) && likes(by.get(p.b)!, by.get(p.a)!))), 'both want each other');
assert.ok(isBlocked(x, y) || out.some((p) => p.crush), 'mutual crush is matched');
assert.ok(out.every((p) => p.reasons.length <= 3));

// run it again after a release: nobody meets the same person twice, and the limits hold each time
const past: Record<string, string[]> = {}, met = new Set<string>();
for (const run of [1, 2]) {
  const now = run === 1 ? out : match(people, blocked, [[x, y]], [], past), n = new Map<string, number>();
  for (const p of now) {
    const k = [p.a, p.b].sort().join();
    assert.ok(!met.has(k), 'no pair comes back in a later run'); met.add(k); (past[p.a] ??= []).push(p.b);
    for (const u of [p.a, p.b]) n.set(u, (n.get(u) ?? 0) + 1);
  }
  assert.ok(now.length && Math.max(...n.values()) <= MAX && now.every((p) => !isBlocked(p.a, p.b)), `run ${run} keeps the limits`);
  console.log(`run ${run}: ${now.length} new pairs, ${people.length - n.size} with nobody new`);
}

const twin = (id: string, gender: string, wants: string[]): Student => ({ id, gender, wants, year: '1st', hopingFor: 'Something real', free: [1], answers: { 20: [0, 1], 16: [1, 1] } });
const two = (quiz: Parameters<typeof match>[3]) => match([twin('a', 'Man', ['Women']), twin('b', 'Woman', ['Men'])], [], [], quiz)[0].reasons;
assert.ok(two([]).includes('The same thing matters most to you both') && !two([{ id: 20, weight: 3, edited: true }]).includes('The same thing matters most to you both'), 'a rewritten question loses its old reason');

console.log(`ok: ${out.length} pairs, ${people.length - count.size} of ${people.length} with nobody, ${[...count.values()].filter((n) => n === MAX).length} with ${MAX}, ${took} ms, ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
