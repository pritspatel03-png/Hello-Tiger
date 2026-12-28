// Two phones, one world. pack() is what gold's phone sends. unpack() checks every value first: it comes from someone else's phone.
(function (root) {
const { N, T } = root.TT, r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, HUGE = 1e7;
const num = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi, nums = (a, n, lo, hi) => Array.isArray(a) && a.length === n && a.every((v) => num(v, lo, hi));
const bag = (o, ok) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length <= 400 && Object.keys(o).every((k) => ok.test(k) && num(o[k], 0, 1e6));
const on = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v).map(([k]) => [k, 1]));
// in the endless game the map grows at the top, so heights are counted from the start line
const zero = (s) => (s.L.endless ? s.y0 : 0);
function pack(s) { const y = zero(s); return { t: r2(s.t), T: s.T.flatMap((a) => [r1(a.x), r1(a.y - y), r1(a.vx), r1(a.vy)]), rx: s.rx.map(r1), ry: s.ry.map((v) => r1(v - y)), len: s.len, got: s.got.map(Number), tok: s.tok.map(Number), cpi: s.cpi, dead: r2(Math.max(0, s.dead)), falls: s.falls, won: +!!s.won, burn: r2(s.burn),
  cr: s.crates.flatMap((c) => [r1(c.x), r1(c.y), +!!c.gone]), ge: s.geese.flatMap((g) => [r1(g.x), r1(g.y - y), r2(g.tied)]), la: on(s.latch), op: on(s.open), fi: on(s.fill), ck: s.L.endless ? {} : Object.fromEntries(Object.entries(s.crack).map(([k, v]) => [k, r2(v)])), ...(s.L.endless && { hearts: s.hearts, over: +!!s.over, b: r1(s.bottom - y), m: s.metres || 0 }) }; }
function unpack(s, p) {
  const E = s.L.endless, y = zero(s), lo = E ? -HUGE : -99, hi = E ? HUGE : s.P.h * T + 99;
  if (!p || typeof p !== 'object' || !num(p.t, 0, 1e6) || !nums(p.T, 8, -HUGE, HUGE) || !nums(p.rx, N + 1, -99, 459) || !nums(p.ry, N + 1, lo, hi) || !num(p.len, T, 12 * T) || !num(p.dead, 0, 1) || !num(p.falls, 0, 1e6) || !num(p.won, 0, 1) || !num(p.burn, 0, 1) || !bag(p.la, /^[a-d]$/) || !bag(p.op, /^[A-DH]$/) || !bag(p.fi, /^\d{1,6}$/) || !bag(p.ck, /^\d{1,6}$/)) return false;
  if (!E && (!nums(p.got, s.got.length, 0, 2) || !nums(p.tok, s.tok.length, 0, 1) || !nums(p.cr, s.crates.length * 3, -99, 9999) || !nums(p.ge, s.geese.length * 3, -99, 9999) || !Number.isInteger(p.cpi) || p.cpi < -1 || p.cpi >= s.P.cps.length)) return false;
  if (E && (!num(p.hearts, 0, 1e6) || !num(p.over, 0, 1) || !num(p.b, -HUGE, HUGE) || !num(p.m, 0, 1e6))) return false;
  if (p.dead && !s.dead) s.ev.push('fall');
  s.t = p.t; s.T.forEach((a, k) => { [a.x, a.y, a.vx, a.vy] = p.T.slice(k * 4, k * 4 + 4); a.y += y; }); s.rx = p.rx.slice(); s.ry = p.ry.map((v) => v + y); s.px = s.rx.slice(); s.py = s.ry.slice();
  s.len = p.len; s.dead = p.dead; s.falls = Math.floor(p.falls); s.won = p.won; s.burn = p.burn; s.latch = { ...p.la }; s.open = { ...p.op }; s.fill = { ...p.fi };
  if (E) { s.hearts = Math.floor(p.hearts); s.over = p.over; s.bottom = p.b + y; s.metres = Math.floor(p.m); s.score = s.metres + s.hearts * 5; if (p.ge?.length === s.geese.length * 3 && nums(p.ge, p.ge.length, -HUGE, HUGE)) geese(s, p, y); return true; }
  s.crack = { ...p.ck }; s.got = p.got.slice(); s.tok = p.tok.slice(); s.cpi = p.cpi; s.cp = p.cpi < 0 ? null : s.P.cps[p.cpi]; s.crates.forEach((c, i) => { [c.x, c.y, c.gone] = p.cr.slice(i * 3, i * 3 + 3); }); geese(s, p, 0); return true;
}
function geese(s, p, y) { s.geese.forEach((g, i) => { [g.x, g.y, g.tied] = p.ge.slice(i * 3, i * 3 + 3); g.y += y; }); }
root.PAIR = { pack, unpack, num, nums };
})(typeof window === 'undefined' ? globalThis : window);
