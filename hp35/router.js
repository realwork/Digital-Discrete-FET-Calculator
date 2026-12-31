/* router.js: finds shorter ways for the lines of a finished board.  hp35/neaten.py runs it once in a browser with no window and
   keeps what it finds in routes.json; the pages only contain the result (hp35/neat.js puts it in place).

   A block's parts stay where they are.  One line after another is taken up and laid again: from pin to pin along a grid of
   possible tracks, by the way that costs least, where length costs, a turn costs, and crossing another line costs a little.
   It is kept only if it is really better.  Every way it may take is one that could be made: across on the top copper, down on
   the bottom copper with a hole where it turns, never over a part or a printed name, and never closer than NEAR to another
   line's copper or hole.  One unit is about 0.36 mm (a SOT-23 is 8 units long), so NEAR leaves some 0.2 mm around a hole. */
const reroute = (() => {
const NEAR = 2.4, CLEAROF = { gate: 2.6, part: 2.2, inst: 4.5 }, STUB = 1, EDGE = 7, TURNS = 30, XING = 0.8;

/* the lines of a block: { i: net, pins: [{ x, y, dx, dy, sink }], segs: [[x1, y1, x2, y2]], fixed } */
function linesOf(L) {
  const E = 0.06, nets = new Map(), get = (i) => { let q = nets.get(i); if (!q) nets.set(i, (q = { i, pins: [], segs: [], fixed: i < 2 })); return q; };
  for (const g of L.segs) { const q = get(g[5]); q.segs.push([Math.min(g[0], g[2]), Math.min(g[1], g[3]), Math.max(g[0], g[2]), Math.max(g[1], g[3])]); if (Math.abs(g[0] - g[2]) > E && Math.abs(g[1] - g[3]) > E) q.fixed = true; }
  const pin = (i, x, y, sink, it) => {
    const q = nets.get(i); if (!q) return; const d = new Set();
    for (const [a, b, c, e] of q.segs) { if (x < a - E || x > c + E || y < b - E || y > e + E) continue; if (b === e || c - a > e - b) { if (x > a + E) d.add('-1,0'); if (x < c - E) d.add('1,0'); } else { if (y > b + E) d.add('0,-1'); if (y < e - E) d.add('0,1'); } }
    if (d.size !== 1) { q.fixed = true; if (!d.size) q.loose = true; return; }   // a line that runs through a pin, or does not come to it, stays as it is
    const [dx, dy] = [...d][0].split(',').map(Number), p = { x, y, dx, dy, sink, ex: x, ey: y };
    if (it) {   // how far straight out before it is clear of its part
      const far = dx < 0 ? x - it.x : dx > 0 ? it.x + it.w - x : dy < 0 ? y - it.y : it.y + it.h - y; if (far < -E || far > 14) { q.fixed = true; return; }
      const run = Math.max(...q.segs.filter((s) => (dx ? s[1] === s[3] && Math.abs(s[1] - y) < E : s[1] !== s[3] && Math.abs(s[0] - x) < E) && x > s[0] - E && x < s[2] + E && y > s[1] - E && y < s[3] + E).map((s) => (dx < 0 ? x - s[0] : dx > 0 ? s[2] - x : dy < 0 ? y - s[1] : s[3] - y)), 0);
      const clear = far + CLEAROF[it.kind], out = Math.min(clear + STUB, run); if (out < clear) { if (run < far + 2.2) { q.fixed = true; return; } p.tight = true; } p.ex = x + dx * out; p.ey = y + dy * out;
    } else {   // a line comes in square to the edge of its block, past the name of the port, and never runs along the edge
      const run = Math.max(...q.segs.filter((s) => (dx ? s[1] === s[3] && Math.abs(s[1] - y) < E : s[1] !== s[3] && Math.abs(s[0] - x) < E) && x > s[0] - E && x < s[2] + E && y > s[1] - E && y < s[3] + E).map((s) => (dx < 0 ? x - s[0] : dx > 0 ? s[2] - x : dy < 0 ? y - s[1] : s[3] - y)), 0);
      const out = Math.min(EDGE, run); p.ex = x + dx * out; p.ey = y + dy * out;
    }
    q.pins.push(p);
  };
  for (const it of L.items) for (const p of it.pins || []) if (!p.cable) pin(nidx(p.net), it.x + p.x, it.y + p.y, p.dir !== 'out', it);
  for (const p of L.ports) pin(nidx(p.net), p.x, p.y, p.dir === 'out', null);
  for (const q of nets.values()) if (q.pins.length < 2) q.fixed = true;
  return [...nets.values()];
}
/* a line's runs joined where they lie on one another, and the places where it turns or branches */
function merged(segs) {
  const E = 0.06, H = [], V = [], out = [];
  for (const [a, b, c, d] of segs) if (Math.abs(b - d) < E) { if (c - a > E) H.push([b, a, c]); } else V.push([a, b, d]);
  for (const [list, h] of [[H, 1], [V, 0]]) {
    list.sort((p, q) => (Math.abs(p[0] - q[0]) < E ? p[1] - q[1] : p[0] - q[0])); let cur = null;
    for (const q of list) { if (cur && Math.abs(cur[0] - q[0]) < E && q[1] < cur[2] + E) cur[2] = Math.max(cur[2], q[2]); else { cur = q.slice(); out.push([h, cur]); } }
  }
  return out.map(([h, [k, a, b]]) => (h ? [a, k, b, k] : [k, a, k, b]));
}
function turns(segs) {
  const E = 0.06, H = segs.filter((s) => s[1] === s[3]), V = segs.filter((s) => s[1] !== s[3]), out = [];
  for (const v of V) for (const h of H) if (v[0] > h[0] - E && v[0] < h[2] + E && h[1] > v[1] - E && h[1] < v[3] + E) out.push([v[0], h[1]]);
  return out;
}

function reroute(L, budget = 60000) {
  const t0 = performance.now(), lines = linesOf(L), stat = { nets: lines.length, tried: 0, better: 0, before: 0, after: 0, turnsBefore: 0, turnsAfter: 0, ms: 0 };
  for (const q of lines) { q.segs = merged(q.segs); q.at = turns(q.segs); q.was = q.segs; }
  const free = lines.filter((q) => !q.fixed); if (!free.length) return { lines, stat };
  // what no line may cross: the parts, and the names printed on the board
  const rects = L.items.map((it) => { const c = CLEAROF[it.kind]; return [it.x - c, it.y - c, it.x + it.w + c, it.y + it.h + c]; });
  for (const it of L.items) if (it.kind === 'gate') rects.push([it.x + it.g.x0 - 1, it.y + it.h - 1, it.x + it.g.x0 + 2 + 3.1 * (it.g.b + (it.g.n > 1 ? it.g.n : '')).length, it.y + it.h + 6.2]);   // its name
  rects.push([-1e5, -1e5, EDGE - 1, 1e5], [L.w - EDGE + 1, -1e5, 1e5, 1e5], [-1e5, -1e5, 1e5, EDGE - 1], [-1e5, L.h - EDGE + 1, 1e5, 1e5]);   // along the edges
  const [tx, ty, tz] = L.titleAt || [L.pad, L.pad + L.fz, L.fz]; if (tz) rects.push([tx - 2, ty - tz, tx + L.name.length * tz * 0.6, ty + tz * 1.1]);
  for (const [text, x, y, fz, al] of L.notes || []) { const w = String(text).length * fz * 0.6, a = al === 'center' ? x - w / 2 : al === 'end' || al === 'right' ? x - w : x; rects.push([a - 1, y - fz * 0.85, a + w + 1, y + fz * 0.3]); }
  for (const v of L.vias) if (v[3]) rects.push([v[0] - 3.4, v[1] - 3.4, v[0] + 3.4, v[1] + 3.4]);
  const all = lines.flatMap((q) => q.segs), lim = [Math.min(...all.filter((s) => s[0] === s[2]).map((s) => s[0])), Math.min(...all.filter((s) => s[1] === s[3]).map((s) => s[1])), Math.max(...all.filter((s) => s[0] === s[2]).map((s) => s[0])), Math.max(...all.filter((s) => s[1] === s[3]).map((s) => s[1]))];
  const len = (segs) => segs.reduce((n, s) => n + s[2] - s[0] + s[3] - s[1], 0);
  const crossings = (q) => { let n = 0; for (const o of lines) if (o !== q) for (const s of o.segs) for (const r of q.segs) { if ((s[1] === s[3]) === (r[1] === r[3])) continue; if (Math.min(s[2], r[2]) - Math.max(s[0], r[0]) >= 0 && Math.min(s[3], r[3]) - Math.max(s[1], r[1]) >= 0) n++; } return n; };
  const price = (q) => len(q.segs) + TURNS * q.at.length + XING * crossings(q);
  const least = (q) => { const P = q.pins, D = P.map((p) => Math.abs(p.x - P[0].x) + Math.abs(p.y - P[0].y)), done = P.map(() => 0); let m = 0; done[0] = 1; for (let k = 1; k < P.length; k++) { let b = -1; P.forEach((_, j) => { if (!done[j] && (b < 0 || D[j] < D[b])) b = j; }); m += D[b]; done[b] = 1; P.forEach((p, j) => (D[j] = Math.min(D[j], Math.abs(p.x - P[b].x) + Math.abs(p.y - P[b].y)))); } return m; };
  for (const q of free) q.least = least(q);
  for (const q of lines) if (q.i > 1) { stat.before += len(q.segs); stat.turnsBefore += q.at.length; }

  function lay1(q) {
    // the part of the board this line may use, and the tracks in it
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const s of q.segs) { x0 = Math.min(x0, s[0]); y0 = Math.min(y0, s[1]); x1 = Math.max(x1, s[2]); y1 = Math.max(y1, s[3]); }
    const m = 40 + 0.06 * (x1 - x0 + y1 - y0); x0 -= m; y0 -= m; x1 += m; y1 += m;
    const near = rects.filter((r) => r[2] > x0 && r[0] < x1 && r[3] > y0 && r[1] < y1), other = [], holes = [];
    for (const o of lines) if (o !== q) { for (const s of o.segs) if (s[2] > x0 && s[0] < x1 && s[3] > y0 && s[1] < y1) other.push(s); for (const h of o.at) if (h[0] > x0 && h[0] < x1 && h[1] > y0 && h[1] < y1) holes.push(h); for (const p of o.pins) holes.push([p.x, p.y]); }
    const axis = (k, a, b, lo, hi) => {
      const own = new Set(), more = [], put = (v) => { if (v >= Math.max(a, lo) && v <= Math.min(b, hi)) more.push(v); };
      for (const p of q.pins) { own.add(k ? p.ey : p.ex); own.add(k ? p.y : p.x); }
      for (const s of q.segs) if (s[k] === s[k + 2]) own.add(s[k]);
      for (const s of other) if (s[k] === s[k + 2]) { put(s[k]); put(s[k] - 3); put(s[k] + 3); }
      for (const r of near) { put(r[k] - 1); put(r[k + 2] + 1); }
      const o = [...own].sort((p, r) => p - r), M = more.sort((p, r) => p - r), out = []; let i = 0, last = -1e9;
      for (const v of M) { while (i < o.length && o[i] <= v + 0.6) { if (o[i] > last) { out.push(o[i]); last = o[i]; } i++; } if (v - last > 0.6 && !(i < o.length && o[i] - v < 0.6)) { out.push(v); last = v; } }
      while (i < o.length) { if (o[i] > last) out.push((last = o[i])); i++; } return out;
    };
    const X = axis(0, x0, x1, lim[0], lim[2]), Y = axis(1, y0, y1, lim[1], lim[3]), nx = X.length, ny = Y.length, N = nx * ny; if (N > 4e6) return null;
    const from = (A, v) => { let i = 0, j = A.length; while (i < j) { const m = (i + j) >> 1; if (A[m] < v) i = m + 1; else j = m; } return i; };   // first index with A[i] >= v
    const hb = new Uint8Array(N), vb = new Uint8Array(N), nb = new Uint8Array(N), hx = new Uint8Array(N), vx = new Uint8Array(N);   // [y * nx + x]: the step to the right / down is blocked, no hole here, lines crossed on the step
    const above = (A, v) => from(A, v + 1e-6);
    const block = (r, h, v, n) => {   // the open rectangle r
      const i0 = above(X, r[0]), i1 = from(X, r[2]), j0 = above(Y, r[1]), j1 = from(Y, r[3]);   // grid lines strictly inside
      for (let j = j0; j < j1; j++) { const b = j * nx; if (h) for (let i = Math.max(0, i0 - 1); i < Math.min(i1, nx - 1); i++) hb[b + i] = 1; if (n) for (let i = i0; i < i1; i++) nb[b + i] = 1; }
      if (v) for (let j = Math.max(0, j0 - 1); j < Math.min(j1, ny - 1); j++) { const b = j * nx; for (let i = i0; i < i1; i++) vb[b + i] = 1; }
    };
    for (const r of near) block(r, 1, 1, 1);
    for (const s of other) {
      const h = s[1] === s[3]; block([s[0] - NEAR, s[1] - NEAR, s[2] + NEAR, s[3] + NEAR], h, !h, 1);
      if (h) { const j = from(Y, s[1]) - 1; if (j >= 0 && j < ny - 1) for (let i = from(X, s[0]), e = above(X, s[2]); i < e; i++) vx[j * nx + i]++; } else { const i = from(X, s[0]) - 1; if (i >= 0 && i < nx - 1) for (let j = from(Y, s[1]), e = above(Y, s[3]); j < e; j++) hx[j * nx + i]++; }
    }
    for (const [x, y] of holes) block([x - NEAR, y - NEAR, x + NEAR, y + NEAR], 1, 1, 1);
    // from pin to pin: each time the nearest one that is not joined yet, from anywhere on what is there
    const g = new Float64Array(2 * N).fill(Infinity), prev = new Int32Array(2 * N), heap = [], key = []; let touched = [];
    const push = (n, f) => { let i = heap.length; heap.push(n); key.push(f); while (i) { const p = (i - 1) >> 1; if (key[p] <= f) break; heap[i] = heap[p]; key[i] = key[p]; i = p; } heap[i] = n; key[i] = f; };
    const pop = () => { const r = heap[0], n = heap.pop(), f = key.pop(), L1 = heap.length; if (L1) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= L1) break; if (c + 1 < L1 && key[c + 1] < key[c]) c++; if (key[c] >= f) break; heap[i] = heap[c]; key[i] = key[c]; i = c; } heap[i] = n; key[i] = f; } return r; };
    const got = [], stub = (p) => { if (p.ex !== p.x || p.ey !== p.y) got.push([Math.min(p.x, p.ex), Math.min(p.y, p.ey), Math.max(p.x, p.ex), Math.max(p.y, p.ey)]); };
    const idx = (p) => [from(X, p.ex - 1e-6), from(Y, p.ey - 1e-6)], todo = q.pins.slice(), first = todo.findIndex((p) => !p.sink), p0 = todo.splice(Math.max(0, first), 1)[0]; stub(p0);
    const starts = [[...idx(p0), p0.dx ? 0 : 1]];
    const distTo = (p) => { let d = Math.abs(p.ex - p0.ex) + Math.abs(p.ey - p0.ey); for (const s of got) d = Math.min(d, Math.max(0, s[0] - p.ex, p.ex - s[2]) + Math.max(0, s[1] - p.ey, p.ey - s[3])); return d; };
    while (todo.length) {
      let b = 0, bd = Infinity; todo.forEach((p, k) => { const d = distTo(p); if (d < bd) { bd = d; b = k; } }); const p = todo.splice(b, 1)[0], [ti, tj] = idx(p), goal = 2 * (tj * nx + ti) + (p.dx ? 0 : 1), tx = X[ti], ty = Y[tj];
      for (const n of touched) g[n] = Infinity; touched = []; heap.length = key.length = 0;
      const seed = (i, j, a) => { const n = 2 * (j * nx + i) + a; if (g[n] === 0) return; g[n] = 0; prev[n] = -1; touched.push(n); push(n, Math.abs(X[i] - tx) + Math.abs(Y[j] - ty)); };
      for (const [i, j, a] of starts) seed(i, j, a);
      for (const s of got) if (s[1] === s[3]) { const j = from(Y, s[1] - 1e-6); for (let i = from(X, s[0] - 1e-6), e = above(X, s[2]); i < e; i++) seed(i, j, 0); } else { const i = from(X, s[0] - 1e-6); for (let j = from(Y, s[1] - 1e-6), e = above(Y, s[3]); j < e; j++) seed(i, j, 1); }
      let hit = false; const step = (n, m, c) => { const v = g[n] + c; if (v < g[m] - 1e-9) { if (g[m] === Infinity) touched.push(m); g[m] = v; prev[m] = n; const k = m >> 1; push(m, v + Math.abs(X[k % nx] - tx) + Math.abs(Y[(k / nx) | 0] - ty)); } };
      while (heap.length) {
        const f = key[0], n = pop(); if (n === goal) { hit = true; break; } const c = n >> 1, i = c % nx, j = (c / nx) | 0; if (f > g[n] + Math.abs(X[i] - tx) + Math.abs(Y[j] - ty) + 1e-6) continue;
        if (!nb[c]) step(n, n ^ 1, TURNS);
        if (n & 1) { if (j < ny - 1 && !vb[c]) step(n, n + 2 * nx, Y[j + 1] - Y[j] + XING * vx[c]); if (j && !vb[c - nx]) step(n, n - 2 * nx, Y[j] - Y[j - 1] + XING * vx[c - nx]); }
        else { if (i < nx - 1 && !hb[c]) step(n, n + 2, X[i + 1] - X[i] + XING * hx[c]); if (i && !hb[c - 1]) step(n, n - 2, X[i] - X[i - 1] + XING * hx[c - 1]); }
      }
      if (!hit) return null;
      let n = goal, e = goal; while (n >= 0) { const pn = prev[n]; if (pn < 0 || (pn ^ n) === 1) { const a = n >> 1, c = e >> 1; if (a !== c) got.push([Math.min(X[a % nx], X[c % nx]), Math.min(Y[(a / nx) | 0], Y[(c / nx) | 0]), Math.max(X[a % nx], X[c % nx]), Math.max(Y[(a / nx) | 0], Y[(c / nx) | 0])]); e = pn; } n = pn; }
      stub(p);
    }
    // no stub longer than it has to be
    const way = merged(got), at = turns(way), E = 0.06;
    for (const s of way) { const h = s[1] === s[3], on = [...at, ...q.pins.map((p) => [p.x, p.y])].filter(([x, y]) => (h ? Math.abs(y - s[1]) < E && x > s[0] - E && x < s[2] + E : Math.abs(x - s[0]) < E && y > s[1] - E && y < s[3] + E)).map((p) => p[h ? 0 : 1]); if (on.length > 1) { s[h ? 0 : 1] = Math.min(...on); s[h ? 2 : 3] = Math.max(...on); } }
    return way;
  }

  const worst = (q) => price(q) - q.least; let gain = 1;
  for (let pass = 0; pass < 5 && gain && performance.now() - t0 < budget; pass++) {
    gain = 0; const order = free.filter((q) => len(q.segs) > q.least * 1.01 + 4 || q.at.length > 2).map((q) => [worst(q), q]).sort((a, b) => b[0] - a[0]);
    for (const [, q] of order) {
      if (performance.now() - t0 > budget) break; stat.tried++; const segs = lay1(q); if (!segs) continue; const old = [q.segs, q.at], was = price(q); q.segs = segs; q.at = turns(segs); const now = price(q);
      if (now < was - Math.max(12, 0.04 * was)) { gain++; stat.better++; } else [q.segs, q.at] = old;
    }
    stat.passes = pass + 1;
  }
  for (const q of lines) if (q.i > 1) { stat.after += len(q.segs); stat.turnsAfter += q.at.length; }
  stat.ms = Math.round(performance.now() - t0); return { lines, stat };
}
return reroute; })();
