/* neat.js: the last step before a board is drawn, for all boards of the series.
   1. Lines take the shorter ways that hp35/router.js found for them (ROUTES).  A block that has changed since then keeps
      the wiring its floorplan gave it, which is just as right, only longer.
   2. Copper as a board house would make it: a line stays on top of the board where nothing is in its way, there is a hole only
      where it changes sides, and a corner without a hole is cut at 45 degrees. */
function neatKey(L) {   // the shape of a block: its parts and its wiring as the floorplan made it
  let h = 2166136261; const nets = new Map(), add = (v) => { h = Math.imul(h ^ (Math.round(v * 100) | 0), 16777619); }; add(L.w); add(L.h);
  for (const it of L.items) { add(it.x); add(it.y); add(it.w); add(it.h); }
  for (const g of L.segs) { let k = nets.get(g[5]); if (k == null) nets.set(g[5], (k = nets.size)); add(g[0]); add(g[1]); add(g[2]); add(g[3]); add(k); }
  return [(h >>> 0).toString(36), [...nets.keys()]];
}
const PACK = { num: (v) => Math.round(v * 100).toString(36), val: (s) => parseInt(s, 36) / 100 };
/* one line's runs, written small: h or v, then where it lies, its two ends, and + if it goes into something at its second end */
function packLine(k, segs) { return k.toString(36) + ':' + segs.map(([a, b, c, d, into]) => (b === d ? 'H' + [b, a, c] .map(PACK.num).join() : 'V' + [a, b, d].map(PACK.num).join()) + (into ? '!' : '')).join(''); }
function takeRoutes(L) {
  const [key, nets] = neatKey(L), R = ROUTES[key]; if (!R) return; const now = new Map();
  for (const t of R.split(';')) { const [k, s] = t.split(':'), i = nets[parseInt(k, 36)]; now.set(i, [...s.matchAll(/([HV])([^HV!]+)(!?)/g)].map(([, t1, n, into]) => { const [p, a, b] = n.split(',').map(PACK.val); return t1 === 'H' ? [a, p, b, p, 0, i, into ? 2 : 0] : [p, a, p, b, 1, i, into ? 2 : 0]; })); }
  L.segs = L.segs.filter((g) => !now.has(g[5])).concat(...now.values()); L.vias = L.vias.filter((v) => v[3] || !now.has(v[2]));
}
/* 45 degree corners: where just two runs on the same side of the board meet end to end */
function bevel(segs, holes, key, most = 3.2) {
  const lens = (a, b) => Math.min(a, b) * 0.45;
  const at = new Map(), name = (x, y, g) => Math.round(x * 20) + ',' + Math.round(y * 20) + ',' + g[4] + ',' + key(g), H = new Map(), cell = (x, y) => Math.floor(x / 6) + ',' + Math.floor(y / 6), n = segs.length;
  const round = (x, y) => { const out = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) out.push(...(H.get(cell(x + 6 * i, y + 6 * j)) || [])); return out; };
  for (const v of holes) { const k = cell(v[0], v[1]); if (!H.has(k)) H.set(k, []); H.get(k).push(v); }
  for (let i = 0; i < n; i++) { const g = segs[i]; for (const e of [0, 2]) { const k = name(g[e], g[e + 1], g); if (!at.has(k)) at.set(k, []); at.get(k).push([g, e]); } }
  const L = segs.map((g) => Math.abs(g[2] - g[0]) + Math.abs(g[3] - g[1])), len = new Map(segs.map((g, i) => [g, L[i]]));
  for (const [k, two] of at) {
    if (two.length !== 2) continue; const [[a, i], [b, j]] = two, x = a[i], y = a[i + 1]; if ((a[1] === a[3]) === (b[1] === b[3]) || lens(len.get(a), len.get(b)) < 0.5) continue;
    const by = round(x, y).map((v) => [v[0] - x, v[1] - y]); if (by.some(([p, q]) => Math.abs(p) < 1.6 && Math.abs(q) < 1.6)) continue;
    // the cut may not take away a place where the line branches, nor come too close to a hole
    const [h, v] = a[1] === a[3] ? [a, b] : [b, a], sx = Math.sign(h[0] + h[2] - 2 * x), sy = Math.sign(v[1] + v[3] - 2 * y), c = [most, 2.2, 1.4, 0.8].map((c) => Math.min(c, lens(len.get(a), len.get(b)))).find((c) => by.every(([p, q]) => { p *= sx; q *= sy; const t = Math.max(0, Math.min(1, (p - q + c) / (2 * c))); return Math.hypot(p - t * c, q - (1 - t) * c) > 1.65 && !(Math.abs(q) < 0.1 && p > 0 && p < c + 0.2) && !(Math.abs(p) < 0.1 && q > 0 && q < c + 0.2); })); if (!c) continue; const mv = (g, e) => { if (g[1] === g[3]) g[e] += Math.sign(g[2 - e] - g[e]) * c; else g[e + 1] += Math.sign(g[3 - e] - g[e + 1]) * c; }; mv(a, i); mv(b, j);
    const d = a.slice(); d[0] = a[i]; d[1] = a[i + 1]; d[2] = b[j]; d[3] = b[j + 1]; if (d.length > 6 && typeof d[6] === 'number' && d[6] === 2) d[6] = 0; segs.push(d);
  }
}
function copper(L) {
  const E = 0.06, S1 = L.segs, V = S1.filter((g) => g[1] !== g[3]), H = S1.filter((g) => g[1] === g[3]), B = 60, rows = new Map(), lo = (g) => Math.min(g[0], g[2]), hi = (g) => Math.max(g[0], g[2]);
  for (const g of H) { const r = Math.floor(g[1] / B); if (!rows.has(r)) rows.set(r, []); rows.get(r).push(g); }
  const crossing = function* (g, m) { const a = Math.min(g[1], g[3]) - m, b = Math.max(g[1], g[3]) + m; for (let r = Math.floor(a / B); r <= Math.floor(b / B); r++) for (const h of rows.get(r) || []) if (h[1] >= a && h[1] <= b && g[0] >= lo(h) - m && g[0] <= hi(h) + m) yield h; };
  const holes = [], pw = L.vias.filter((v) => v[3]), seen = new Set(pw.map((v) => Math.round(v[0] * 2) + ',' + Math.round(v[1] * 2)));
  for (const g of H) g[4] = 0;
  for (const g of V) { g[4] = 1; let clear = true; for (const h of crossing(g, 1.9)) if (h[5] !== g[5]) { clear = false; break; } if (clear) for (const w of V) if (w !== g && w[4] === 0 && w[5] !== g[5] && Math.abs(w[0] - g[0]) < 1.9 && Math.min(Math.max(w[1], w[3]), Math.max(g[1], g[3])) > Math.max(Math.min(w[1], w[3]), Math.min(g[1], g[3])) - 1.9) { clear = false; break; } if (clear) g[4] = 0; }
  const tees = [], mid = (v, a, b) => v > Math.min(a, b) + E && v < Math.max(a, b) - E; for (const g of V) for (const h of crossing(g, E)) if (h[5] === g[5] && (mid(h[1], g[1], g[3]) || mid(g[0], h[0], h[2]))) tees.push([g[0], h[1]]);   // where a line branches, its corner stays
  for (const g of V) if (g[4]) for (const h of crossing(g, E)) if (h[5] === g[5]) { const k = Math.round(g[0] * 2) + ',' + Math.round(h[1] * 2); if (!seen.has(k)) { seen.add(k); holes.push([g[0], h[1], g[5]]); } }
  for (const g of V) if (g[4]) for (const w of V) if (!w[4] && w[5] === g[5] && Math.abs(w[0] - g[0]) < E) for (const y of [w[1], w[3]]) if (Math.abs(y - g[1]) < E || Math.abs(y - g[3]) < E) { const k = Math.round(g[0] * 2) + ',' + Math.round(y * 2); if (!seen.has(k)) { seen.add(k); holes.push([g[0], y, g[5]]); } }
  L.vias = pw.concat(holes); return tees;
}
const pinsOf = (L) => L.items.flatMap((it) => (it.pins || []).map((p) => [it.x + p.x, it.y + p.y]));
function neat(I) {
  const done = new Set(); (function go(I) { const L = I.L; if (done.has(L)) return; done.add(L); if (L.segs.length && !L.cables) { takeRoutes(L); const tees = copper(L); bevel(L.segs, L.vias.concat(tees, pinsOf(L)), (g) => g[5]); } for (const it of L.items) if (it.kind === 'inst') go(it.obj); })(I);
}
