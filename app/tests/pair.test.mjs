// The rope game on two phones: green gets the same world back, and nonsense from the other phone changes nothing.
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { test } from 'node:test';
const need = createRequire(import.meta.url);
for (const f of ['sim', 'levels', 'endless', 'pair']) need(`../game/${f}.js`);
const { TT: { make, step }, LEVELS, ENDLESS: E, PAIR } = globalThis, wire = (x) => JSON.parse(JSON.stringify(x));
const sticks = (i) => [[Math.sin(i / 20), -0.9], [Math.cos(i / 31), -0.9]];

test('every level survives the trip', () => {
  LEVELS.forEach((L, n) => {
    const gold = make(L), green = make(L);
    for (let i = 0; i < 400; i++) { step(gold, sticks(i)); if (i % 12 === 0) { const p = wire(PAIR.pack(gold)); assert.ok(PAIR.unpack(green, p), `level ${n + 1} step ${i}`); assert.ok(JSON.stringify(p).length < 7000, `level ${n + 1} is too big to send`); step(green, sticks(i)); } }
    PAIR.unpack(green, wire(PAIR.pack(gold)));
    gold.T.forEach((a, k) => assert.ok(Math.abs(a.x - green.T[k].x) < 0.1 && Math.abs(a.y - green.T[k].y) < 0.1));
  });
});
test('endless stays the same on both phones', () => {
  const gold = E.start(77), green = E.start(gold.seed0);
  for (let i = 0; i < 900 && !gold.over; i++) { E.tick(gold, sticks(i)); if (i % 12 === 0) assert.ok(PAIR.unpack(green, wire(PAIR.pack(gold)))); E.tick(green, sticks(i)); }
  PAIR.unpack(green, wire(PAIR.pack(gold)));
  assert.strictEqual(green.score, gold.score);
});
test('nonsense is refused and changes nothing', () => {
  const s = make(LEVELS[0]), before = JSON.stringify(s), good = wire(PAIR.pack(s));
  for (const bad of [null, 1, 'x', {}, { ...good, T: [1] }, { ...good, T: good.T.map(() => 'a') }, { ...good, rx: null }, { ...good, cpi: 99 }, { ...good, len: 1e9 }, { ...good, la: { constructor: 1 } }, { ...good, ck: { 1: 'x' } }, { ...good, got: 'hey' }]) { assert.strictEqual(PAIR.unpack(s, bad), false); assert.strictEqual(JSON.stringify(s), before); }
});
