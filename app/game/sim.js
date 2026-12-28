// Tied Together: the rules. No drawing in here, so the same code runs on the page and in the level tests.
(function (root) {
const T = 30, R = 10, N = 24, DT = 1 / 60, SPEED = 128;
const solidAll = '#', key = (c, r) => r * 100 + c;
function parse(L) {
  const g = L.map.map((r) => r.split('')), P = { w: 12, h: g.length, g, start: [], plates: {}, gates: {}, hearts: [], posts: [], fires: [], finish: [], cps: [], toks: [], vents: [] };
  g.forEach((row, r) => { if (row.length !== 12) throw Error(L.name + ' row ' + r + ' is ' + row.length + ' wide');
    row.forEach((ch, c) => { const x = (c + .5) * T, y = (r + .5) * T;
      if (ch === '@') P.start[0] = [x, y]; else if (ch === '%') P.start[1] = [x, y];
      else if (/[a-d]/.test(ch)) (P.plates[ch] = P.plates[ch] || []).push([x, y]);
      else if (/[A-DH]/.test(ch)) (P.gates[ch] = P.gates[ch] || []).push([c, r]);
      else if (ch === 'h') P.hearts.push([x, y]); else if (ch === 'o') P.posts.push([x, y]); else if (ch === 'w') P.fires.push([x, y]);
      else if (ch === 'F') P.finish.push([c, r]); else if (ch === 'k') P.cps.push([x, y]); else if (ch === 's' || ch === 'l') P.toks.push([x, y, ch]); }); });
  // what lies under hearts, tokens: the same as the floor beside them
  g.forEach((row, r) => row.forEach((ch, c) => { if (ch === 'h' || ch === 's' || ch === 'l') { const n = [row[c - 1], row[c + 1], g[r - 1]?.[c], g[r + 1]?.[c]]; row[c] = ch === 'h' && n.filter((q) => q === '~' || q === 'h').length >= 2 && n.includes('~') ? '~' : n.includes('i') ? 'i' : '.'; } }));
  return P;
}
function make(L) {
  const P = parse(L), s = { L, P, t: 0, T: P.start.map(([x, y]) => ({ x, y, vx: 0, vy: 0, face: 1 })), len: (L.rope || 6) * T, latch: {}, open: {}, got: P.hearts.map(() => 0), crack: {}, fill: {}, burn: 0, cp: null, cpi: -1, dead: 0, why: '', falls: 0, won: 0, ev: [], taut: 0,
    crates: (L.crates || []).map(([c, r, heavy]) => ({ x: (c + .5) * T, y: (r + .5) * T, heavy: !!heavy, touch: 0 })), geese: (L.geese || []).map(([c, r, sp = 88, range = 5]) => ({ x: (c + .5) * T, y: (r + .5) * T, hx: (c + .5) * T, hy: (r + .5) * T, sp, range: range * T, tied: 0, face: 1 })), tok: P.toks.map(() => 0) };
  lay(s); return s;
}
function lay(s) { const [a, b] = s.T; s.rx = []; s.ry = []; s.px = []; s.py = []; for (let i = 0; i <= N; i++) { const u = i / N, sag = Math.sin(u * Math.PI) * 14; s.rx[i] = s.px[i] = a.x + (b.x - a.x) * u; s.ry[i] = s.py[i] = a.y + (b.y - a.y) * u + (s.L.flat ? 0 : sag * .2); } }
const clone = (s) => ({ ...s, T: s.T.map((a) => ({ ...a })), latch: { ...s.latch }, open: { ...s.open }, got: s.got.slice(), crack: { ...s.crack }, fill: { ...s.fill }, crates: s.crates.map((a) => ({ ...a })), geese: s.geese.map((a) => ({ ...a })), tok: s.tok.slice(), rx: s.rx.slice(), ry: s.ry.slice(), px: s.px.slice(), py: s.py.slice(), ev: [] });
const at = (s, x, y) => { const c = Math.floor(x / T), r = Math.floor(y / T); return s.P.g[r]?.[c] ?? '#'; };
// Is this tile a wall for tiger k (0 gold, 1 green)? k = -1 asks for the rope, -2 for crates and geese
function wall(s, c, r, k) { const ch = s.P.g[r]?.[c]; if (ch === undefined || ch === '#') return true; if (k === -1) return false; if (/[A-DH]/.test(ch)) return !s.open[ch]; if (ch === '=' || ch === 'w') return true; if (ch === 'G') return k !== 0; if (ch === 'P') return k !== 1; if (k === -2 && ch === 'o') return true; return false; }
// Where things that move by themselves are at time t
const along = (m, t) => { const p = m.pts, n = p.length, seg = []; let tot = 0; const loop = m.loop, cnt = loop ? n : n - 1; for (let i = 0; i < cnt; i++) { const a = p[i], b = p[(i + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push(d); tot += d; } let u = (t * m.sp + (m.ph || 0) * tot * (loop ? 1 : 2)) % (loop ? tot : tot * 2); if (!loop && u > tot) u = 2 * tot - u; for (let i = 0; i < cnt; i++) { if (u <= seg[i] || i === cnt - 1) { const a = p[i], b = p[(i + 1) % n], f = seg[i] ? u / seg[i] : 0; return [(a[0] + (b[0] - a[0]) * f + .5) * T, (a[1] + (b[1] - a[1]) * f + .5) * T]; } u -= seg[i]; } };
const angle = (m, t) => (m.a || 0) + t * m.sp;
const vent = (ch, t, L) => { const p = L.steam || 2.6, u = (t + (ch === 'u' ? p / 2 : 0)) % p; return u < p * .42 ? 2 : u > p * .84 ? 1 : 0; };
const gust = (m, t) => { if (!m.every) return 1; const u = (t + (m.ph || 0)) % m.every, on = m.every * .5; return u < on ? Math.min(1, u * 3, (on - u) * 3) : 0; };
const segd = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)); return Math.hypot(x - ax - dx * u, y - ay - dy * u); };
function pushOut(s, o, rad, k) { for (let pass = 0; pass < 2; pass++) { const c0 = Math.floor((o.x - rad) / T), c1 = Math.floor((o.x + rad) / T), r0 = Math.floor((o.y - rad) / T), r1 = Math.floor((o.y + rad) / T);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (wall(s, c, r, k)) { const nx = Math.max(c * T, Math.min(o.x, c * T + T)), ny = Math.max(r * T, Math.min(o.y, r * T + T)); let dx = o.x - nx, dy = o.y - ny, d = Math.hypot(dx, dy); if (d >= rad) continue;
    if (d < 1e-6) { const l = o.x - c * T, q = c * T + T - o.x, u = o.y - r * T, b = r * T + T - o.y, m = Math.min(l, q, u, b); if (m === l) o.x = c * T - rad; else if (m === q) o.x = c * T + T + rad; else if (m === u) o.y = r * T - rad; else o.y = r * T + T + rad; continue; }
    o.x = nx + dx / d * rad; o.y = ny + dy / d * rad; if (o.vx !== undefined) { const vn = (o.vx * dx + o.vy * dy) / d; if (vn < 0) { o.vx -= vn * dx / d; o.vy -= vn * dy / d; } } }
  if (k !== -1) for (const [x, y] of s.P.posts) { const dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy) || 1, m = rad + 8; if (d < m) { o.x = x + dx / d * m; o.y = y + dy / d * m; } } } }
function crateFree(s, me, x, y) { const h = 12; for (const [dx, dy] of [[-h, -h], [h, -h], [-h, h], [h, h]]) if (wall(s, Math.floor((x + dx) / T), Math.floor((y + dy) / T), -2)) return false; for (const o of s.crates) if (o !== me && !o.gone && Math.abs(o.x - x) < 25 && Math.abs(o.y - y) < 25) return false; return true; }
function fail(s, why) { if (s.dead || s.won) return; s.dead = .7; s.why = why; s.falls++; s.ev.push('fall'); }
function respawn(s) { const p = s.cp; s.T.forEach((a, i) => { const q = p ? [p[0] + (i ? 11 : -11), p[1]] : s.P.start[i]; a.x = q[0]; a.y = q[1]; a.vx = a.vy = 0; }); s.dead = 0; s.burn = 0; s.crack = {}; s.geese.forEach((g) => { g.x = g.hx; g.y = g.hy; g.tied = 0; }); if (!p) { s.crates.forEach((c, i) => { c.x = (s.L.crates[i][0] + .5) * T; c.y = (s.L.crates[i][1] + .5) * T; c.gone = 0; }); s.fill = {}; s.latch = {}; s.got = s.got.map(() => 0); s.tok = s.tok.map(() => 0); s.len = (s.L.rope || 6) * T; } lay(s); s.ev.push('back'); }
// One tick. inp = [[x, y], [x, y]], each at most 1 long
function step(s, inp) {
  if (s.won) return; if (s.dead) { s.dead -= DT; if (s.dead <= 0) respawn(s); return; }
  const L = s.L, P = s.P, t0 = s.t; s.t += DT; const t = s.t;
  if (L.link) { let x = inp[0][0] + inp[1][0], y = inp[0][1] + inp[1][1]; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } inp = [[x, y], [L.link === 'mirror' ? -x : x, y]]; }
  // tigers
  s.T.forEach((a, k) => { let [ix, iy] = inp[k]; const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; } const ch = at(s, a.x, a.y), slip = ch === 'i', sp = SPEED, ac = (slip ? 2.1 : 15) * DT; a.vx += (ix * sp - a.vx) * Math.min(1, ac); a.vy += (iy * sp - a.vy) * Math.min(1, ac); if (Math.abs(ix) > .1) a.face = Math.sign(ix); a.go = m;
    let ex = 0, ey = 0; const belt = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], 'v': [0, 1] }[ch]; if (belt) { ex += belt[0] * (L.belt || 72); ey += belt[1] * (L.belt || 72); }
    for (const w of L.wind || []) if (a.x > w.x * T && a.x < (w.x + w.w) * T && a.y > w.y * T && a.y < (w.y + w.h) * T) { const f = gust(w, t); ex += w.fx * f; ey += w.fy * f; }
    a.raft = 0; for (const r of L.rafts || []) { const [x0, y0] = along(r, t0), [x1, y1] = along(r, t); if (Math.abs(a.x - x0) < r.w * T / 2 && Math.abs(a.y - y0) < r.h * T / 2) { a.x += x1 - x0; a.y += y1 - y0; a.raft = 1; break; } }
    a.x += (a.vx + ex) * DT; a.y += (a.vy + ey) * DT; });
  // crates
  for (const c of s.crates) { if (c.gone) continue; const hit = s.T.map((a) => { const nx = Math.max(c.x - 13, Math.min(a.x, c.x + 13)), ny = Math.max(c.y - 13, Math.min(a.y, c.y + 13)), d = Math.hypot(a.x - nx, a.y - ny); return d < R + (c.heavy ? .6 : 0) ? [a, a.x - nx, a.y - ny, d] : null; }).filter(Boolean);
    for (const [a, , , d] of hit) { const ox = R + 13 - Math.abs(a.x - c.x), oy = R + 13 - Math.abs(a.y - c.y); if (d >= R) continue; const hor = ox < oy, sgn = hor ? Math.sign(c.x - a.x) : Math.sign(c.y - a.y); let amt = Math.max(0, hor ? ox : oy); const both = !c.heavy || (hit.length > 1 && hit.every(([b]) => hor ? Math.abs(b.x - c.x) > Math.abs(b.y - c.y) && Math.sign(c.x - b.x) === sgn : Math.abs(b.y - c.y) > Math.abs(b.x - c.x) && Math.sign(c.y - b.y) === sgn));
      const mv = Math.min(amt, 1.2), nx = c.x + (hor ? sgn * mv : 0), ny = c.y + (hor ? 0 : sgn * mv); if (both && crateFree(s, c, nx, ny)) { c.x = nx; c.y = ny; amt -= mv; c.touch = t; const g = T; if (hor) { const cy = (Math.floor(c.y / g) + .5) * g; c.y += Math.max(-.3, Math.min(.3, cy - c.y)); } else { const cx = (Math.floor(c.x / g) + .5) * g; c.x += Math.max(-.3, Math.min(.3, cx - c.x)); } }
      if (hor) { a.x -= sgn * amt; a.vx *= .5; } else { a.y -= sgn * amt; a.vy *= .5; } }
    if (at(s, c.x, c.y) === '~' && !s.fill[key(Math.floor(c.x / T), Math.floor(c.y / T))]) { const cc = Math.floor(c.x / T), cr = Math.floor(c.y / T); if (Math.abs(c.x - (cc + .5) * T) < 6 && Math.abs(c.y - (cr + .5) * T) < 6) { s.fill[key(cc, cr)] = 1; c.gone = 1; s.ev.push('splash'); } } }
  s.T.forEach((a, k) => pushOut(s, a, R, k));
  { const [a, b] = s.T, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; if (d < 2 * R) { const m = (2 * R - d) / 2; a.x -= dx / d * m; a.y -= dy / d * m; b.x += dx / d * m; b.y += dy / d * m; } }
  // rope
  const rx = s.rx, ry = s.ry, rest = s.len / N, [A, B] = s.T, o = { x: 0, y: 0 };
  for (let i = 1; i < N; i++) { const vx = (rx[i] - s.px[i]) * .86, vy = (ry[i] - s.py[i]) * .86; s.px[i] = rx[i]; s.py[i] = ry[i]; rx[i] += vx; ry[i] += vy; }
  rx[0] = A.x; ry[0] = A.y; rx[N] = B.x; ry[N] = B.y;
  for (let it = 0; it < 26; it++) { for (let i = 0; i < N; i++) { const dx = rx[i + 1] - rx[i], dy = ry[i + 1] - ry[i], d = Math.hypot(dx, dy) || 1e-6; if (d <= rest) continue; const f = (d - rest) / d, wa = i === 0 ? 0 : 1, wb = i === N - 1 ? 0 : 1, w = wa + wb || 1; rx[i] += dx * f * wa / w; ry[i] += dy * f * wa / w; rx[i + 1] -= dx * f * wb / w; ry[i + 1] -= dy * f * wb / w; }
    if (it % 3 === 2 || it === 25) for (let i = 1; i < N; i++) { for (const [x, y] of P.posts) { const dx = rx[i] - x, dy = ry[i] - y, d = Math.hypot(dx, dy) || 1; if (d < 10) { rx[i] = x + dx / d * 10; ry[i] = y + dy / d * 10; } } const c = Math.floor(rx[i] / T), r = Math.floor(ry[i] / T); if (wall(s, c, r, -1) || wall(s, Math.floor((rx[i] - 2) / T), r, -1) || wall(s, Math.floor((rx[i] + 2) / T), r, -1) || wall(s, c, Math.floor((ry[i] - 2) / T), -1) || wall(s, c, Math.floor((ry[i] + 2) / T), -1)) { o.x = rx[i]; o.y = ry[i]; pushOut(s, o, 2, -1); rx[i] = o.x; ry[i] = o.y; } } }
  let tot = 0; for (let i = 0; i < N; i++) tot += Math.hypot(rx[i + 1] - rx[i], ry[i + 1] - ry[i]);
  const over = tot - s.len * 1.01; s.taut = Math.max(0, Math.min(1, (tot / s.len - .93) / .08));
  if (over > 0) { const pull = Math.min(over, 5) * .5; [[A, 1, 0], [B, N - 1, N]].forEach(([a, i, j]) => { const dx = rx[i] - rx[j], dy = ry[i] - ry[j], d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d; a.x += ux * pull; a.y += uy * pull; const vn = a.vx * ux + a.vy * uy; if (vn < 0) { a.vx -= vn * ux * .5; a.vy -= vn * uy * .5; } }); s.T.forEach((a, k) => pushOut(s, a, R, k)); }
  // plates and gates
  const heavyOn = (x, y) => s.T.some((a) => Math.abs(a.x - x) < 17 && Math.abs(a.y - y) < 17) || s.crates.some((c) => !c.gone && Math.abs(c.x - x) < 16 && Math.abs(c.y - y) < 16);
  s.down = {}; for (const l in P.plates) { const on = P.plates[l].map(([x, y]) => heavyOn(x, y)); s.down[l] = on; const all = (L.both || '').includes(l), yes = all ? on.every(Boolean) : on.some(Boolean); if (yes && (all || (L.latch || '').includes(l))) { if (!s.latch[l]) s.ev.push('latch'); s.latch[l] = 1; } const G = l.toUpperCase(), was = s.open[G]; const want = yes || s.latch[l]; if (want) { if (!was) s.ev.push('gate'); s.open[G] = 1; } else if (was && !(P.gates[G] || []).some(([c, r]) => s.T.some((a) => a.x > c * T - R && a.x < c * T + T + R && a.y > r * T - R && a.y < r * T + T + R))) s.open[G] = 0; }
  P.hearts.forEach(([x, y], i) => { if (s.got[i]) return; for (let k = 1; k < N; k++) if (Math.hypot(rx[k] - x, ry[k] - y) < 10) { s.got[i] = 1; s.ev.push('heart'); break; } }); if (P.hearts.length && s.got.every(Boolean)) { if (!s.open.H && P.gates.H) s.ev.push('gate'); s.open.H = 1; } else s.open.H = 0;
  P.toks.forEach(([x, y, k], i) => { if (!s.tok[i] && s.T.some((a) => Math.hypot(a.x - x, a.y - y) < 18)) { s.tok = s.tok.map(() => 0); s.tok[i] = 1; s.len = (k === 's' ? 2.6 : 9) * T; s.ev.push('rope'); } });
  P.cps.forEach(([x, y], i) => { if (i !== s.cpi && i > s.cpi && s.T.some((a) => Math.hypot(a.x - x, a.y - y) < 20)) { s.cpi = i; s.cp = [x, y]; s.ev.push('flag'); } });
  // things that hurt
  let near = 99; const hurt = (d, why) => { if (d < near) near = d; if (d < 0) fail(s, why); };
  s.T.forEach((a) => { const c = Math.floor(a.x / T), r = Math.floor(a.y / T), ch = P.g[r]?.[c], id = key(c, r), lx = a.x - c * T, ly = a.y - r * T, inside = Math.min(lx, T - lx, ly, T - ly) > 3;
    if (ch === 'x') { if (!s.crack[id]) { s.crack[id] = t; s.ev.push('crack'); } }
    if (!a.raft && ((ch === '~' && !s.fill[id] && (inside || [[-1, 0], [1, 0], [0, -1], [0, 1]].every(([i, j]) => at(s, a.x + i * 4, a.y + j * 4) === '~'))) || (ch === 'x' && s.crack[id] && t - s.crack[id] > (L.thin || 1)))) fail(s, 'Brr. Straight in.');
    if ((ch === 't' || ch === 'u') && inside && vent(ch, t, L) === 2) fail(s, 'Steamed.');
    for (const b of L.balls || []) { const [x, y] = along(b, t); hurt(Math.hypot(a.x - x, a.y - y) - b.r - R * .72, 'Snowball to the face.'); }
    for (const b of L.bars || []) { const x = (b.x + .5) * T, y = (b.y + .5) * T, g = angle(b, t); for (let i = 0; i < b.arms; i++) { const h = g + i * Math.PI * 2 / b.arms; hurt(segd(a.x, a.y, x, y, x + Math.cos(h) * b.len * T, y + Math.sin(h) * b.len * T) - 4 - R * .72, 'Swept off your feet.'); } }
    for (const b of L.plows || []) { const [x, y] = along(b, t), dx = Math.max(0, Math.abs(a.x - x) - b.w * T / 2), dy = Math.max(0, Math.abs(a.y - y) - b.h * T / 2); hurt(Math.hypot(dx, dy) - R * .72, 'Plowed.'); }
    for (const g of s.geese) if (!g.tied) hurt(Math.hypot(a.x - g.x, a.y - g.y) - 9 - R * .72, 'Goose: 1. You: 0.'); });
  for (const w of L.saws || []) { const [x, y] = along(w, t); for (let k = 1; k < N; k++) if (Math.hypot(rx[k] - x, ry[k] - y) < w.r + 1) { fail(s, 'Snip.'); break; } s.T.forEach((a) => hurt(Math.hypot(a.x - x, a.y - y) - w.r - R * .72, 'Snip.')); }
  let hot = 0; for (const [x, y] of P.fires) for (let k = 1; k < N; k++) if (Math.hypot(rx[k] - x, ry[k] - y) < 12) { hot = 1; break; } s.burn = hot ? s.burn + DT : Math.max(0, s.burn - DT * 2); if (s.burn > .3) fail(s, 'The rope burned through.');
  // geese run at whoever is closest, and get tangled in a tight rope
  for (const g of s.geese) { if (g.tied) { g.tied -= DT; if (g.tied < 0) g.tied = 0; continue; } let b = null, bd = g.range; for (const a of s.T) { const d = Math.hypot(a.x - g.x, a.y - g.y); if (d < bd) { bd = d; b = a; } } const tx = b ? b.x : g.hx, ty = b ? b.y : g.hy, d = Math.hypot(tx - g.x, ty - g.y); g.mad = !!b; if (d > 2) { const v = (b ? g.sp : 60) * DT; g.x += (tx - g.x) / d * Math.min(v, d); g.y += (ty - g.y) / d * Math.min(v, d); g.face = Math.sign(tx - g.x) || 1; } pushOut(s, g, 9, -2); for (let k = 2; k < N - 1; k++) if (Math.hypot(rx[k] - g.x, ry[k] - g.y) < 14) { g.tied = L.tied || 5; s.ev.push('goose'); break; } }
  s.near = near;
  if (P.finish.length && s.T.every((a) => at(s, a.x, a.y) === 'F')) { s.won = 1; s.ev.push('win'); }
}
// ---- the robot player: walks a list of places, and waits for a gap when the way is dangerous ----
// step = [goldCol, goldRow, greenCol, greenRow] or ['m', x, y, tiles] for levels with one control
function path(s, k, tc, tr) { const a = s.T[k], sc = Math.floor(a.x / T), sr = Math.floor(a.y / T), W = 12, H = s.P.h, D = new Float64Array(W * H).fill(1e9), from = new Int32Array(W * H).fill(-1), Q = [[0, sc + sr * W]]; D[sc + sr * W] = 0; const rafts = (s.L.rafts || []).length;
  const bad = (c, r) => { if (wall(s, c, r, k)) return 1e9; const ch = s.P.g[r][c]; if (ch === 'o') return 1e9; if (s.crates.some((q) => !q.gone && Math.floor(q.x / T) === c && Math.floor(q.y / T) === r)) return 1e9; if (ch === '~' && !s.fill[key(c, r)]) return 1e9; if (ch === 'x' && s.crack[key(c, r)]) return 1e9; return ch === 'x' ? 3 : 1; };
  while (Q.length) { Q.sort((p, q) => q[0] - p[0]); const [d, i] = Q.pop(); if (d > D[i]) continue; const c = i % W, r = (i / W) | 0; if (c === Math.floor(tc) && r === Math.floor(tr)) break; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const nc = c + x, nr = r + y; if (nc < 0 || nr < 0 || nc >= W || nr >= H) continue; const b = bad(nc, nr); if (b > 1e8 || (x && y && (bad(c + x, r) > 1e8 || bad(c, r + y) > 1e8))) continue; const e = d + b * Math.hypot(x, y), j = nc + nr * W; if (e < D[j] - 1e-9) { D[j] = e; from[j] = i; Q.push([e, j]); } } }
  let i = Math.floor(tc) + Math.floor(tr) * W; if (from[i] < 0) return [[(tc + .5) * T, (tr + .5) * T]]; const out = [[(tc + .5) * T, (tr + .5) * T]]; i = from[i]; while (i >= 0 && i !== sc + sr * W) { out.unshift([(i % W + .5) * T, (((i / W) | 0) + .5) * T]); i = from[i]; } return out; }
function* drive(s, st, wait, noise) { // yields the input for each tick
  const jit = noise || (() => [0, 0]); for (let i = 0; i < wait * 60; i++) yield st[0] === 'm' ? [[0, 0], [0, 0]] : s.T.map((a, k) => hold(s, a, a.hx0 ??= a.x, a.hy0 ??= a.y, k));
  s.T.forEach((a) => { delete a.hx0; delete a.hy0; });
  if (st[0] === 'm') { const [, x, y, n] = st, a = s.T[st[4] || 0], x0 = a.x, y0 = a.y; let still = 0, lx = a.x, ly = a.y; for (let i = 0; i < 900; i++) { const g = Math.hypot(a.x - x0, a.y - y0) / T; if (g >= n - .06) break; still = Math.hypot(a.x - lx, a.y - ly) < .15 ? still + 1 : 0; lx = a.x; ly = a.y; if (still > 24) break; const j = jit(0); const f = Math.max(.35, Math.min(1, (n - g) * 2)); yield [[x * f + j[0], y * f + j[1]], [0, 0]]; } return; }
  if (st[0] === 'r') { const [, n, gx, gy, px, py, ax, val] = st, r = s.L.rafts[n], o = [[gx, gy], [px, py]]; for (let i = 0; i < 900; i++) { const c = along(r, s.t), near = Math.abs(c[ax] / T - .5 - val) < .12; if (near && s.T.every((a, k) => Math.hypot(a.x - c[0] - o[k][0] * T, a.y - c[1] - o[k][1] * T) < 12)) return; yield s.T.map((a, k) => { const h = hold(s, a, c[0] + o[k][0] * T, c[1] + o[k][1] * T, k), j = jit(k); return [h[0] + j[0], h[1] + j[1]]; }); } return; }
  const go = st[4] || {}, W = go.d ? [[[(st[0] + .5) * T, (st[1] + .5) * T]], [[(st[2] + .5) * T, (st[3] + .5) * T]]] : [path(s, 0, st[0], st[1]), path(s, 1, st[2], st[3])]; if (go.f) { const l = go.f - 1, o = 1 - l, g = s.T[l]; W[o] = path(s, o, Math.floor(g.x / T), Math.floor(g.y / T)).concat(W[l].slice(0, -1)); const e = [st[o * 2], st[o * 2 + 1]], q = W[o].findIndex((p) => Math.floor(p[0] / T) === Math.floor(e[0]) && Math.floor(p[1] / T) === Math.floor(e[1])); if (q >= 0) W[o] = W[o].slice(0, q + 1); W[o].push([(e[0] + .5) * T, (e[1] + .5) * T]); }
  const sh0 = s.shift || 0; const I = [0, 0]; let still = 0, last = [9e9, 9e9];
  for (let i = 0; i < (go.max || 1100); i++) { const out = [[0, 0], [0, 0]]; let ok = 0; s.T.forEach((a, k) => { const w = W[k], up = (s.shift || 0) - sh0; while (I[k] < w.length - 1 && Math.hypot(w[I[k]][0] - a.x, w[I[k]][1] + up - a.y) < 5) I[k]++; const x = w[I[k]][0], y = w[I[k]][1] + up, end = I[k] === w.length - 1, d = Math.hypot(x - a.x, y - a.y); if (end && d < (go.tol || 5)) ok++; out[k] = hold(s, a, x, y, k, !end); const j = jit(k); out[k][0] += j[0]; out[k][1] += j[1]; if (go.first !== undefined && go.first !== k && Math.hypot(W[go.first][W[go.first].length - 1][0] - s.T[go.first].x, W[go.first][W[go.first].length - 1][1] - s.T[go.first].y) > 12) out[k] = hold(s, a, a.hx1 ??= a.x, a.hy1 ??= a.y, k); });
    if (ok === 2) break; const m = Math.max(...s.T.map((a, k) => Math.abs(a.x - (last[k * 2] ?? 9e9)) + Math.abs(a.y - (last[k * 2 + 1] ?? 9e9)))); last = [s.T[0].x, s.T[0].y, s.T[1].x, s.T[1].y]; still = m < .12 ? still + 1 : 0; if (still > 40) break; yield out; }
  s.T.forEach((a) => { delete a.hx1; delete a.hy1; }); }
// Steer to a point, allowing for ice, belts and wind
function hold(s, a, x, y, k, fast) { let dx = x - a.x, dy = y - a.y; const ch = at(s, a.x, a.y), slip = ch === 'i'; let ex = 0, ey = 0; const b = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], 'v': [0, 1] }[ch]; if (b) { ex = b[0] * (s.L.belt || 72); ey = b[1] * (s.L.belt || 72); } for (const w of s.L.wind || []) if (a.x > w.x * T && a.x < (w.x + w.w) * T && a.y > w.y * T && a.y < (w.y + w.h) * T) { const f = gust(w, s.t); ex += w.fx * f; ey += w.fy * f; }
  const d = Math.hypot(dx, dy) || 1, v = Math.min(SPEED, d * (slip ? 2.2 : 9)), wx = dx / d * (fast && !slip ? SPEED : v) - ex, wy = dy / d * (fast && !slip ? SPEED : v) - ey; let ix, iy; if (slip) { ix = (wx + (wx - a.vx) * 2.5) / SPEED; iy = (wy + (wy - a.vy) * 2.5) / SPEED; } else { ix = wx / SPEED; iy = wy / SPEED; } const m = Math.hypot(ix, iy); return m > 1 ? [ix / m, iy / m] : [ix, iy]; }
root.TT = { parse, T, R, N, DT, SPEED, make, clone, step, along, angle, vent, gust, drive, at, wall, key };
})(typeof window === 'undefined' ? globalThis : window);
