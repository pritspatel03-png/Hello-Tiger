// Endless: short pieces of course are stacked for ever. The whole game also runs faster and faster.
(function (root) {
const { T, make, step, N } = root.TT;
// rows are top to bottom; go = how the robot crosses it, from the bottom up; from = how far you must be before it can appear
const PIECES = [
{ map: ['#######....#','#..........#','#....#######'], go: [[2,2,3,2],[8,0,7,0]] },
{ map: ['####....####'], go: [[5,0,6,0]] },
{ map: ['#..o..o..o.#','#..........#','#o..o..o..o#'], go: [[5,2,6,2],[4,0,5,0]] },
{ map: ['#~~~....~~~#','#~~~....~~~#'], go: [[5,1,6,1],[5,0,6,0]] },
{ map: ['#...~hh~...#','#...~~~~...#','#...~hh~...#'], go: [[3,2,8,2],[3,0,8,0]] },
{ map: ['#..==..==..#','#~~......~~#'], go: [[5,1,6,1],[5,0,6,0]] },
{ from: 20, map: ['#..........#','#..........#','#..........#'], balls: [{ pts: [[1,1],[10,1]], sp: 3, r: 11 }], go: [[5,2,6,2],[5,0,6,0]] },
{ from: 30, map: ['#tttttttttt#','#..........#'], go: [[5,1,6,1],[5,-1,6,-1]] },
{ from: 40, map: ['#iiiiiiiiii#','#iii~~~~iii#','#iiiiiiiiii#'], go: [[2,2,3,2],[2,-1,3,-1]] },
{ from: 40, map: ['#www....www#','#..........#','#ww....wwww#'], go: [[4,2,5,2],[5,0,6,0]] },
{ from: 55, map: ['#..........#','#..........#','#..........#','#..........#','#..........#'], bars: [{ x: 5.5, y: 2, len: 2, sp: 1.6, arms: 2 }], go: [[8,4,9,4],[8,0,9,0]] },
{ from: 60, map: ['#xxxxxxxxxx#','#xx~~xx~~xx#','#xxxxxxxxxx#'], go: [[5,2,6,2],[5,-1,6,-1]] },
{ from: 70, map: ['#vvvvvvvvvv#','#vvvvvvvvvv#'], go: [[5,1,6,1],[5,-1,6,-1]] },
{ from: 80, map: ['#..........#','#..........#','#..........#','#..........#'], geese: [[5.5,1,74,3]], go: [[2,3,8,3],[2,0,8,0]] },
{ from: 90, map: ['#~~~.~~~~~~#','#~~~......~#','#~~~~~~~~.~#'], go: [[9,3,9,2],[5,1,4,1],[4,0,4,-1]] },
{ from: 110, map: ['#tttt##uuuu#','#..........#','#uuuuuuuuuu#'], go: [[3,1,4,1],[3,-1,4,-1]] },
{ from: 120, map: ['#..........#','#..........#','#..........#','#..........#','#..........#'], balls: [{ pts: [[1,1],[10,1]], sp: 3.6, r: 11 }, { pts: [[10,3],[1,3]], sp: 3, r: 11 }], go: [[5,4,6,4],[5,2,6,2],[5,0,6,0]] },
{ from: 140, map: ['#iiiiiiiiii#','#iiwiiiiwii#','#iiiiiiiiii#'], balls: [{ pts: [[1,0],[10,0]], sp: 2.8, r: 10 }], go: [[5,2,6,2],[5,-1,6,-1]] },
];
const flip = (r) => r.split('').reverse().join('').replace(/[<>]/g, (c) => (c === '<' ? '>' : '<'));
const rnd = (s) => { s.seed = (s.seed * 16807) % 2147483647; return s.seed / 2147483647; };
function start(seed) { const L = { name: 'Endless', endless: 1, rope: 6, steam: 3.2, thin: .9, belt: 50, map: ['#..........#', '#..........#', '#...@..%...#', '#..........#', '############'], balls: [], bars: [], geese: [] }; const s = make(L); s.seed = s.seed0 = seed || 1 + Math.floor(Math.random() * 2e9); s.made = 0; s.hearts = 0; s.plan = []; s.y0 = s.T[0].y; s.shift = 0; s.bottom = 9e9; s.last = -1; while (s.P.h < 40) add(s); s.bottom = s.P.h * T + 40; return s; }
function add(s) {
  const L = s.L, ok = PIECES.map((p, i) => i).filter((i) => i !== s.last && (PIECES[i].from || 0) <= s.made), fresh = ok.slice(-6), pool = rnd(s) < .6 ? fresh : ok, i = pool[Math.floor(rnd(s) * pool.length)], p = PIECES[i], f = rnd(s) < .5; s.last = i;
  const rows = ['#..........#', '#..........#', ...p.map.map((r) => (f ? flip(r) : r))], n = rows.length, dy = n * T, fx = (c) => (f ? 11 - c : c);
  L.map = L.map.map((r) => r.replace(/[@%]/g, '.')); L.map = rows.concat(L.map);
  const mv = (m) => ({ ...m, pts: m.pts.map(([x, y]) => [x, y + n]) }); L.balls = L.balls.map(mv); L.bars = L.bars.map((b) => ({ ...b, y: b.y + n }));
  const ph = rnd(s); (p.balls || []).forEach((b) => L.balls.push({ ...b, ph, pts: b.pts.map(([x, y]) => [fx(x), y + 2]) })); (p.bars || []).forEach((b) => L.bars.push({ ...b, x: fx(b.x), y: b.y + 2, sp: f ? -b.sp : b.sp, a: ph * 6 }));
  const sh = (o) => { o.y += dy; if (o.hy !== undefined) o.hy += dy; }; s.T.forEach(sh); s.geese.forEach(sh); s.ry = s.ry.map((y) => y + dy); s.py = s.py.map((y) => y + dy); s.y0 += dy; s.bottom += dy; s.shift += dy;
  (p.geese || []).forEach(([c, r, sp, range]) => s.geese.push({ x: (fx(c) + .5) * T, y: (r + 2.5) * T, hx: (fx(c) + .5) * T, hy: (r + 2.5) * T, sp, range: range * T, tied: 0, face: 1 }));
  const cr = {}; for (const k in s.crack) cr[+k + n * 100] = s.crack[k]; s.crack = cr;
  s.plan.forEach((q) => { q[1] += n; q[3] += n; }); p.go.forEach(([a, b, c, d]) => s.plan.push(f ? [fx(c), d + 2, fx(a), b + 2] : [a, b + 2, c, d + 2])); s.made += n;
  const keep = Math.ceil(Math.min(s.bottom, 1e6) / T) + 6; if (L.map.length > keep) { L.map.length = Math.max(20, keep); L.balls = L.balls.filter((b) => b.pts[0][1] < keep + 4); L.bars = L.bars.filter((b) => b.y < keep + 4); s.geese = s.geese.filter((g) => g.hy < (keep + 4) * T); }
  s.P = root.TT.parse(L); s.got = s.P.hearts.map(() => 0); s.tok = [];
}
function tick(s, inp) {
  if (s.over) return; step(s, inp); if (s.dead) { s.over = 1; return; }
  s.got.forEach((g, i) => { if (g === 1) { s.got[i] = 2; s.hearts++; const [x, y] = s.P.hearts[i], c = Math.floor(x / T), r = Math.floor(y / T), row = s.L.map[r]; s.L.map[r] = row.slice(0, c) + '~' + row.slice(c + 1); } });
  const far = Math.max(s.T[0].y, s.T[1].y), lead = Math.min(s.T[0].y, s.T[1].y), v = Math.min(1.75, .9 + s.t / 100) * T; s.bottom = Math.min(s.bottom - v / 60, lead + 14 * T);
  s.metres = Math.max(s.metres || 0, Math.floor((s.y0 - (s.T[0].y + s.T[1].y) / 2) / T)); s.score = s.metres + s.hearts * 5;
  if (far > s.bottom + 4) { s.over = 1; s.why = 'Too slow. The snow got you.'; s.ev.push('fall'); return; }
  if (lead < 26 * T) add(s);
}
// The clock: one more tenth of speed every 12 seconds, with no limit
const pace = (sec) => 1 + sec / 120;
root.ENDLESS = { start, tick, pace, PIECES };
})(typeof window === 'undefined' ? globalThis : window);
