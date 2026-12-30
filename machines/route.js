/* ================================================================ route.js: tidy wiring for hand-made floorplans
   Everything here keeps to the same rule as wires(): across on the top copper, down on the bottom copper, a via where
   they meet, and never over a part. */
const isSup = (n) => n === R('VDD') || n === R('GND');
/* a first-come packing of intervals [a, b] into lanes; returns the number of lanes and sets q.lane */
function packLanes(list, gap) { const ends = []; list.sort((p, q) => p.a - q.a || p.b - q.b); for (const q of list) { let k = ends.findIndex((e) => e + gap <= q.a); if (k < 0) k = ends.push(0) - 1; ends[k] = q.b; q.lane = k; } return ends.length; }

/* parts in rows, with a channel for wires above, between and below them.  A row is a list of part names; 'g+d' is a gate
   with a diode soldered straight to its output.  Every line gets a lane in the channel it is needed in, and a line
   needed in several channels runs down past the rows at one side.
   o: left / right / both = names of ports to bring out there (else inputs leave at the left and outputs at the right);
   top / bottom = { port: x } to bring out there; at = { part: x }; w = width; title = size of the block's own name;
   flow = what to draw besides, given the finished positions */
function stack(I, items, ports, tier, pad, rows, o = {}) {
  const W = wires(), by = (n) => { const it = items.find((x) => x.name === n); if (!it) throw new Error(I.type + ' has no ' + n); return it; }, net = (l) => R(I.n(l)), N = rows.length, nets = new Map(), out = [];
  const get = (n) => { let q = nets.get(n); if (!q) nets.set(n, (q = { n, pins: [], ch: new Set(), side: '' })); return q; }, units = [];
  const used = new Set(rows.flat().flatMap((s) => s.split('+'))); for (const it of items) if (!used.has(it.name)) throw new Error(`${I.type}: ${it.name} is in no row`);
  const sup = (n) => isSup(n) && !(o.sig || []).some((l) => net(l) === n), rowH = rows.map(() => 0);   // o.sig: treat these as lines even if they carry a plain 0 or 1
  const grid = rows.map((row, r) => row.map((s) => {
    const [g, d] = s.split('+').map(by), pins = [], fix = []; let w = g.w, dy = 0;
    for (const p of g.pins) if (!d || p.dir !== 'out') (sup(p.net) ? fix : pins).push({ net: p.net, px: p.x, py: p.y, L: p.x === 0 });
    if (d) { dy = g.pins.find((p) => p.dir === 'out').y - d.pins[0].y; pins.push({ net: d.pins[1].net, px: g.w + d.pins[1].x, py: dy + d.pins[1].y, L: false }); w += d.w; }
    const l = pins.filter((p) => p.L), rr = pins.filter((p) => !p.L), e = fix.some((p) => p.L) ? 4 : 0, u = { s, r, g, d, dy, w, sup: fix, e, l, rr }; units.push(u);
    l.forEach((p, k) => (p.off = -6 - e - k * 5)); rr.forEach((p, k) => (p.off = w + 6 + k * 5)); for (const p of pins) { p.u = u; p.r = r; get(p.net).pins.push(p); } rowH[r] = Math.max(rowH[r], g.h, d ? dy + d.h : 0); return u; }));
  const mark = (list, c) => { for (const l of list || []) get(net(l)).side += c; };
  mark(o.left, 'L'); mark(o.right, 'R'); mark(o.both, 'LR'); for (const l in o.top || {}) { const q = get(net(l)); q.top = o.top[l]; q.ch.add(0); } for (const l in o.bottom || {}) { const q = get(net(l)); q.bot = o.bottom[l]; q.ch.add(N); }
  for (const p of ports) { const q = get(p.net); q.port = p; if (!q.side && q.top == null && q.bot == null) q.side = p.dir === 'in' ? 'L' : 'R'; }
  // which channels a line uses
  const load = Array(N + 1).fill(0), list = [...nets.values()].filter((q) => q.pins.length + (q.port ? 1 : 0) + (q.top != null && q.bot != null ? 1 : 0) > 1);
  for (const q of list.sort((a, b) => b.pins.length - a.pins.length)) {
    const rs = [...new Set(q.pins.map((p) => p.r))].sort((a, b) => a - b); for (const r of rs) if (!q.ch.has(r) && !q.ch.has(r + 1)) q.ch.add(rs.includes(r + 1) ? r + 1 : load[r] <= load[r + 1] ? r : r + 1);
    if (!q.ch.size) q.ch.add(o.chan && o.chan[q.port.label] || 0); for (const c of q.ch) load[c]++;
    for (const p of q.pins) p.c = q.ch.has(p.r) ? p.r : p.r + 1;
  }
  // places along the rows: a part moves on a little where a wire of it would meet another line coming from across the channel
  let xl = (o.x0 || 0) + 10, wide = 0; const live = new Set(list);
  for (let turn = 0; turn < 5; turn++) {
    wide = 0; grid.forEach((row, r) => {
      const other = []; if (r) for (const u of grid[r - 1]) for (const p of [...u.l, ...u.rr]) if (p.c === r && live.has(get(p.net))) other.push([xl + u.x + p.off, p.net, r]);
      if (!r) for (const l in o.top || {}) other.push([o.top[l], net(l), 0]); if (r === N - 1) for (const l in o.bottom || {}) other.push([o.bottom[l], net(l), N]);
      let x = 0; for (const u of row) { x += u.l.length * 5 + 2 + u.e; if (o.at && o.at[u.s] != null) x = Math.max(x, o.at[u.s]); const pins = [...u.l, ...u.rr];
        const hit = () => pins.some((p) => live.has(get(p.net)) && other.some(([ox, n, c]) => c === p.c && n !== p.net && Math.abs(ox - xl - x - p.off) < 4.4)); let t = 0; while (hit() && t++ < 4000) x += 1;
        u.x = x; for (const p of pins) p.sx = x + p.off; x += u.w + u.rr.length * 5 + 5 + (o.gap || 0); } wide = Math.max(wide, x); });
    const by2 = { L: [], R: [] }; for (const q of list) if (q.ch.size > 1) { const c = [...q.ch], mx = q.pins.reduce((s, p) => s + p.sx, 0) / Math.max(1, q.pins.length); if (!q.pass) q.pass = q.side === 'L' ? 'L' : q.side === 'R' ? 'R' : mx < wide / 2 ? 'L' : 'R'; by2[q.pass].push(Object.assign(q, { a: Math.min(...c), b: Math.max(...c) })); }
    const nl = packLanes(by2.L, 1), was = xl; xl = (o.x0 || 0) + 10 + nl * 5; for (const q of by2.L) q.tx = xl - 6 - q.lane * 5; stack.nr = packLanes(by2.R, 1); for (const q of by2.R) q.tx = xl + wide + 2 + q.lane * 5; if (was === xl) break;
  }
  const nr = stack.nr;
  const w = Math.max(o.w || 0, xl + wide + nr * 5 + 8);
  // lanes, then heights
  const lanes = [], laneY = []; let y = 4 + (o.title ? o.title * 1.25 : 0); const rowY = [];
  for (let c = 0; c <= N; c++) {
    const L = []; for (const q of list) if (q.ch.has(c)) { const xs = q.pins.filter((p) => p.c === c).map((p) => p.sx + xl); if (q.tx != null) xs.push(q.tx); if (c === 0 && q.top != null) xs.push(q.top); if (c === N && q.bot != null) xs.push(q.bot); if (q.side && c === Math.min(...q.ch)) { if (q.side.includes('L')) xs.push(0); if (q.side.includes('R')) xs.push(w); } const real = o.noLeft && q.side === 'LR' ? xs.filter((v) => v !== 0) : xs; L.push({ q, a: Math.min(...xs), b: Math.max(...xs), from: Math.min(...real) }); }
    const k = packLanes(L, 7); lanes.push(L); laneY.push(y + 6); y += k ? 6 + (k - 1) * 5 + 7 : 8; if (c < N) { rowY.push(y); y += rowH[c]; }
  }
  const H = Math.max(y + 2, o.h || 0);
  for (const u of units) { u.g.x = xl + u.x; u.g.y = rowY[u.r]; if (u.d) { u.d.x = u.g.x + u.g.w; u.d.y = u.g.y + u.dy; } for (const p of u.sup) W.supply(p.net, u.g.x + p.px, u.g.y + p.py); }
  for (let c = 0; c <= N; c++) for (const { q, b, lane, from: a } of lanes[c]) {
    const ly = laneY[c] + lane * 5, i = nidx(q.n); (q.y || (q.y = [])).push(ly); if (b > a) W.segs.push([a, ly, b, ly, 0, i, 0]);
    for (const p of q.pins) if (p.c === c) { const x = xl + p.sx, py = rowY[p.r] + p.py; W.segs.push([x, ly, x, py, 1, i, 1], [x, py, xl + p.u.x + p.px, py, 0, i, 2]); W.vias.push([x, ly, i], [x, py, i]); }
    if (c === 0 && q.top != null) { W.segs.push([q.top, 0, q.top, ly, 1, i, 0]); W.vias.push([q.top, ly, i]); out.push({ net: q.n, x: q.top, y: 0, dir: q.port ? q.port.dir : 'in', label: q.port ? q.port.label : '' }); }
    if (c === N && q.bot != null) { W.segs.push([q.bot, ly, q.bot, H, 1, i, 0]); W.vias.push([q.bot, ly, i]); out.push({ net: q.n, x: q.bot, y: H, dir: 'out', label: q.port ? q.port.label : '' }); }
    if (q.side && c === Math.min(...q.ch)) for (const s of q.side) if (!(s === 'L' && o.noLeft && q.side === 'LR')) out.push({ net: q.n, x: s === 'L' ? 0 : w, y: ly, dir: q.port ? q.port.dir : 'in', label: q.port ? q.port.label : '' });
  }
  for (const q of list) if (q.tx != null) { W.segs.push([q.tx, Math.min(...q.y), q.tx, Math.max(...q.y), 1, nidx(q.n), 0]); for (const v of q.y) W.vias.push([q.tx, v, nidx(q.n)]); }
  finish(I, W, w, H, items, out, tier, pad, o.title || 20, Object.assign({ titleAt: o.title ? [12, o.title, o.title] : [0, 0, 0] }, o.notes ? { notes: o.notes } : {}));
  if (o.flow) o.flow(I.L, W, by);
}

/* blocks one under the other, all as wide as the board they stand on; their lines meet at the edges between them */
function pile(I, items, ports, tier, pad, order, w, G, more) {
  const W = wires(), E = 6, out = []; let y = G; const port = (n, x, yy, dir) => out.push({ net: n, x, y: yy, dir, label: (ports.find((p) => p.net === n) || {}).label || '' });
  order.forEach((b, k) => { b.x = E; b.y = y; const nxt = order[k + 1];
    for (const p of b.pins) { if (p.x === 0) { W.run(p.net, [[0, y + p.y], [E, y + p.y]]); port(p.net, 0, y + p.y, p.dir); } else if (p.x === b.w) { W.run(p.net, [[E + w, y + p.y], [E + w + E, y + p.y]], false); port(p.net, w + 2 * E, y + p.y, p.dir); } else if (p.y === b.h && nxt) W.run(p.net, [[E + p.x, y + b.h], [E + p.x, y + b.h + G]], false); }
    y += b.h + G; });
  finish(I, W, w + 2 * E, y - G + 6, items, out, tier, pad, 20, Object.assign({ titleAt: [0, 0, 0] }, more ? more(order) : {}));
}

/* blocks in columns, with a channel for wires beside every column.  A line that is needed in several channels crosses
   over the top of the board or under the bottom.
   o: left / right = ports to bring out there; titles = size of the names printed above the blocks, with name(block);
   align = 'l' or 'r' for each column; gap; top = free room above */
function columns(I, items, ports, tier, pad, cols, o = {}) {
  const W = wires(), by = (n) => { const it = items.find((x) => x.name === n); if (!it) throw new Error(I.type + ' has no ' + n); return it; }, net = (l) => R(I.n(l)), n = cols.length, TS = o.titles || 0, gap = (o.gap || 18) + TS, C = cols.map((c) => c.map(by)), notes = [], out = [];
  const nets = new Map(), get = (k) => { let q = nets.get(k); if (!q) nets.set(k, (q = { n: k, ch: new Map() })); return q; };
  // heights: a block moves down a little if a pin of it would meet a different line of its neighbour across the channel
  let foot = 0; const right = C.map(() => []);
  C.forEach((col, c) => { let y = TS + (o.drop && o.drop[c] || 0); for (const b of col) {
    const mine = b.pins.filter((p) => p.x === 0), hit = (v) => c && mine.some((p) => right[c - 1].some(([t, m]) => m !== p.net && Math.abs(t - v - p.y) < 4.4)); let t = 0; while (hit(y) && t++ < 3000) y += 0.5; b.y = y;
    for (const p of b.pins) if (p.x === b.w) right[c].push([y + p.y, p.net]); y += b.h + gap; } foot = Math.max(foot, y - gap); });
  C.forEach((col, c) => { for (const b of col) for (const p of b.pins) { if (p.x !== 0 && p.x !== b.w) continue; const k = p.x ? c + 1 : c, q = get(p.net); if (!q.ch.has(k)) q.ch.set(k, []); q.ch.get(k).push({ b, p, y: b.y + p.y }); } });
  const L = new Set((o.left || []).map(net)), Rr = new Set((o.right || []).map(net)); for (const p of ports) { const q = get(p.net); q.port = p; if (L.has(p.net) || (!Rr.has(p.net) && p.dir === 'in')) q.L = 1; if (Rr.has(p.net) || (!L.has(p.net) && p.dir === 'out')) q.R = 1; }
  const list = [...nets.values()].filter((q) => [...q.ch.values()].flat().length + (q.port ? 1 : 0) > 1), top = [], bot = [];
  for (const q of list) { if (q.L && !q.ch.has(0)) q.ch.set(0, []); if (q.R && !q.ch.has(n)) q.ch.set(n, []); const cs = [...q.ch.keys()]; if (cs.length < 2) continue; const ys = [...q.ch.values()].flat().map((e) => e.y), m = ys.reduce((s, v) => s + v, 0) / ys.length; Object.assign(q, { a: Math.min(...cs), b: Math.max(...cs) }); (m < foot * (o.split == null ? 0.5 : o.split) ? top : bot).push(q); }
  const nt = packLanes(top, 1), nb = packLanes(bot, 1), y0 = (o.top || 0) + 8 + nt * 5 + (nt ? 8 : 0), yb = y0 + foot + 12; for (const q of top) q.cy = (o.top || 0) + 8 + (nt - 1 - q.lane) * 5; for (const q of bot) q.cy = yb + q.lane * 5;
  const H = yb + nb * 5 + 10; for (const b of C.flat()) b.y += y0;
  // tracks in each channel, then the widths
  const tracks = []; for (let c = 0; c <= n; c++) { const T = []; for (const q of list) { const e = q.ch.get(c); if (!e) continue; for (const x of e) x.y = x.b.y + x.p.y; const ys = e.map((x) => x.y); if (q.cy != null) ys.push(q.cy); if (ys.length > 1 && Math.max(...ys) > Math.min(...ys)) T.push({ q, e, a: Math.min(...ys), b: Math.max(...ys) }); } tracks.push([T, packLanes(T, 7)]); }
  let x = o.pad || 0; const chX = []; for (let c = 0; c <= n; c++) { chX.push(x); x += tracks[c][1] ? tracks[c][1] * 5 + 18 : 10; if (c < n) { const cw = Math.max(...C[c].map((b) => b.w)); for (const b of C[c]) b.x = (o.align || '')[c] === 'r' ? x + cw - b.w : x; x += cw; } } const w = x + (o.pad || 0);
  for (let c = 0; c <= n; c++) for (const q of list) {
    const e = q.ch.get(c); if (!e) continue; const T = tracks[c][0].find((t) => t.q === q), i = nidx(q.n), edge = c === 0 && q.L ? 0 : c === n && q.R ? w : null, port = (yy) => out.push({ net: q.n, x: edge, y: yy, dir: q.port.dir, label: q.port.label });
    const tx = T ? chX[c] + 12 + T.lane * 5 : null; if (T) W.segs.push([tx, T.a, tx, T.b, 1, i, 0]);
    for (const { b, p, y } of e) { const bx = b.x + p.x; if (T) { W.segs.push([bx, y, tx, y, 0, i, 2]); W.vias.push([tx, y, i]); } else if (edge != null) { W.segs.push([bx, y, edge, y, 0, i, 0]); port(y); } else { const z = e.find((k) => k.b !== b); if (z) W.segs.push([bx, y, z.b.x + z.p.x, y, 0, i, 2]); } }
    if (T && q.cy != null) W.vias.push([tx, q.cy, i]); if (T && edge != null) { const yy = e.length ? e[0].y : q.cy; W.segs.push([tx, yy, edge, yy, 0, i, 0]); W.vias.push([tx, yy, i]); port(yy); }
    q.tx = Object.assign(q.tx || {}, { [c]: T ? tx : edge });
    if (!T && !e.length && q.cy != null && edge != null) port(q.cy);
  }
  for (const q of list) if (q.cy != null) { const xs = Object.values(q.tx).filter((v) => v != null); W.segs.push([Math.min(...xs), q.cy, Math.max(...xs), q.cy, 0, nidx(q.n), 0]); }
  if (TS) for (const b of C.flat()) notes.push([o.name(b), b.x + 6, b.y - TS * 0.22, TS]);
  finish(I, W, w, H, items, out, tier, pad, 20, { titleAt: [0, 0, 0], notes, titles: TS }); if (o.flow) o.flow(I.L, W, by);
}
