/* ================================================================ the floorplan of the microcontroller, its screen and its buttons
   Three boards.  On the big one, from left to right: the connectors for the screen and the buttons with the ports behind
   them; the processor core, whose three buses run down through every row, a column for each bit; the program memory with
   the control unit; the data memory.  To the left of it the screen, bought ready-made, and the board with the buttons. */
const P = 300, CX0 = 10, MX = CX0 + 8 * P, CW = MX + 510, ZA = 279, ZB = 286, ZD = 293;   // the core: column width, first column, margin with the gates of each row (on the right), whole width; the three bus lines within a column
const colX = (i) => CX0 + (7 - i) * P, hex2 = (v) => '0x' + v.toString(16).toUpperCase().padStart(2, '0');
/* the start of a hand-placed block */
function bench(I, items, ports) {
  const W = wires(), by = (n) => { const it = items.find((x) => x.name === n); if (!it) throw new Error(I.type + ' has no ' + n); return it; }, net = (l) => R(I.n(l)), out = [];
  const port = (n, x, y, dir = 'in', label) => out.push({ net: n, x, y, dir, label: label == null ? (ports.find((p) => p.net === n) || {}).label || '' : label });
  const J = (n, pts, a = 1, b = 0) => { W.run(n, pts, !b); if (a) W.dot(n, ...pts[0]); if (b) W.dot(n, ...pts[pts.length - 1]); };   // a: starts on another run of its line, b: ends on one
  const lane = (n, y, x1, x2) => W.run(n, [[x1, y], [x2, y]], false), fall = (n, x, y1, y2) => W.run(n, [[x, y1], [x, y2]], false);
  return { I, W, by, net, out, port, J, lane, fall, put: (it, x, y) => { it.x = x; it.y = y; } };
}
/* bus lines through a row of the core: which = { A: 1, B: 1, D: y } (1 = right through, a number = down to there) */
function busLines(K, H, which, top = 0) { for (let i = 0; i < 8; i++) for (const [b, off] of [['A', ZA], ['B', ZB], ['D', ZD]]) if (which[b]) { const n = R(K.I.parent.n(b + i)), x = colX(i) + off, end = which[b] === 1 ? H : which[b]; if (!top) K.port(n, x, 0, 'in', ''); if (which[b] === 1) K.port(n, x, H, 'out', ''); K.fall(n, x, top, end); } }
/* the cells of a row: each takes its bit from the result bus.  Lanes above them: write at y + 5, the bits at y + 10 */
function cells(K, y, load, clr) {
  for (let i = 0; i < 8; i++) { const f = K.by('c' + i), x = colX(i), n = K.net('D' + i), y0 = y + (clr ? 20 : 15), py = (k) => y0 + f.pins[k].y; K.put(f, x + 20, y0);
    K.J(n, [[x + ZD, y + 10], [x + 15, y + 10], [x + 15, py(0)], [x + 20, py(0)]]); K.J(load, [[x + 10, y + 5], [x + 10, py(1)], [x + 20, py(1)]]); if (clr) K.J(clr, [[x + 5, y + 15], [x + 5, py(2)], [x + 20, py(2)]]); else K.W.supply(f.pins[2].net, x + 20, py(2)); }
  return y + (clr ? 5 : 0);
}
/* a gate and a diode that put a bit on a bus: slot 0 at the left of the column, slot 1 beside it */
function speak(K, i, gate, dio, slot, y, src, ySrc, xSrc, en, yEn, bus, off, yOut) {
  const x = colX(i) + (slot ? 147 : 14), g = K.by(gate), d = K.by(dio), sx = x - 10; K.put(g, x, y); K.put(d, x + g.w, y + g.pins[2].y - 6); const ey = d.y + 6, ex = d.x + 28;
  K.J(src, [[xSrc, ySrc], [sx, ySrc], [sx, y + g.pins[0].y], [x, y + g.pins[0].y]]); K.J(en, [[x - 5, yEn], [x - 5, y + g.pins[1].y], [x, y + g.pins[1].y]]);
  if (slot) K.J(bus, [[ex, ey], [colX(i) + off, ey]], 0, 1); else K.J(bus, [[ex, ey], [ex + 4, ey], [ex + 4, yOut], [colX(i) + off, yOut]], 0, 1);
}

/* ---------------------------------------------------------------- the core, row by row */
HINTS.BUSES = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, J, W } = K, h = by('lA0').h, ends = {}, notes = []; let y = 10;
  for (const [b, off, t] of [['A', ZA, 'BUS A'], ['B', ZB, 'BUS B'], ['D', ZD, 'RESULT BUS']]) { const yl = y + h + 6; ends[b] = yl;
    for (let i = 0; i < 8; i++) { const n = net(b + i), x = colX(i), l = by('l' + b + i), p = by('p' + b + i); K.put(l, x + 60, y); K.put(p, x + 200, y + 50); J(n, [[x + off, yl], [x + 50, yl], [x + 50, y + l.pins[0].y], [x + 60, y + l.pins[0].y]], 0); W.dot(n, x + off, yl); J(n, [[x + 192, yl], [x + 192, p.y + 5], [x + 200, p.y + 5]]); }
    notes.push([t, MX + 30, y + 76, 54]); y += h + 14; }
  let ye = y + 4; for (const [b, off, L, Rt] of [['A', ZA, 1, 0], ['D', ZD, 1, 1], ['B', ZB, 0, 1]]) for (let i = 0; i < 8; i++, ye += 5) { const n = net(b + i), x = colX(i) + off; W.dot(n, x, ye); K.lane(n, ye, L ? 0 : x, Rt ? CW : x); if (L) K.port(n, 0, ye, 'out'); if (Rt) K.port(n, CW, ye, 'out'); }
  const H = ye + 8; for (const [b, off] of [['A', ZA], ['B', ZB], ['D', ZD]]) for (let i = 0; i < 8; i++) { K.port(net(b + i), colX(i) + off, H, 'out', ''); K.fall(net(b + i), colX(i) + off, ends[b], H); }
  finish(I, W, CW, H, items, K.out, tier, pad, 20, { titleAt: [0, 0, 0], notes });
} };
HINTS.ALUBIT = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [['x', 'dz'], ['h1'], ['h2'], ['oc'], ['oo'], ['g0+d0'], ['g1+d1'], ['g2+d2'], ['g3+d3'], ['g4+d4']], { left: ['up', 'co'], right: ['a', 'b', 'ci', 'y'], both: ['inv', ...ALUOUT, 'any'], w: 266, sig: ['up'], noLeft: I.name === 'b7' }); } };
HINTS.FLAGS2 = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [['x', 'nz', 'pdz'], ['sel'], ['kc', 'kz'], ['c'], ['z']], { left: ['c8', 'a0', 'any'], right: ['inv', 'sum', 'shr', 'fz', 'fc', 'clk', 'rst_n', 'C', 'Z'], w: 430 }); } };
HINTS.ALU16 = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W } = K, b0 = by('b0'), H = b0.h + 40, y0 = 14, at = (it, n, x) => it.pins.filter((p) => p.net === n && (x == null || (x ? p.x > 0 : p.x === 0))), F = by('flags'); let xt = MX + 6;
  for (let i = 0; i < 8; i++) K.put(by('b' + i), colX(i) + 6, y0); K.put(F, CW - F.w - 6, y0 + 150);
  const through = ['inv', ...ALUOUT, 'any'].map(net), reach = new Map();
  for (let i = 0; i < 8; i++) { const b = by('b' + i), x = b.x, xr = x + b.w, X = colX(i);
    for (const [n, off] of [[net('A' + i), ZA], [net('B' + i), ZB], [net('D' + i), ZD]]) for (const p of at(b, n, 1)) { W.run(n, [[xr, y0 + p.y], [X + off, y0 + p.y]], false); W.dot(n, X + off, y0 + p.y); }
    if (i < 7) { const n = net('A' + (i + 1)), p = at(b, n, 0)[0]; W.run(n, [[x, y0 + p.y], [X - P + ZA, y0 + p.y]], false); W.dot(n, X - P + ZA, y0 + p.y);
      const c = net('c' + (i + 1)), o = at(b, c, 0)[0], q = at(by('b' + (i + 1)), c, 1)[0]; W.run(c, [[x, y0 + o.y], [X, y0 + o.y], [X, y0 + q.y], [X - P + 6 + b.w, y0 + q.y]]); }
    else for (const p of b.pins) if (p.x === 0 && isSup(p.net)) W.supply(p.net, x, y0 + p.y);
    for (const n of through) { const p = at(b, n, 1)[0]; if (i) W.run(n, [[xr, y0 + p.y], [X + P + 6, y0 + p.y]], false); }
  }
  // from the ones column into the margin: the control lines come in at the right, the flags sit in between
  const into = [...through, net('cin'), net('A0'), net('c8')], list = [];
  for (const n of through) list.push([n, y0 + at(b0, n, 1)[0].y]); list.push([net('cin'), y0 + at(b0, net('cin'), 1)[0].y]);
  const c8 = net('c8'), p8 = at(by('b7'), c8, 0)[0], yc8 = H - 8, ya0 = H - 14; W.run(c8, [[by('b7').x, y0 + p8.y], [CX0 - 5, y0 + p8.y], [CX0 - 5, yc8]], false); W.dot(c8, CX0 - 5, yc8); W.dot(net('A0'), colX(0) + ZA, ya0); list.push([c8, yc8, CX0 - 5], [net('A0'), ya0, colX(0) + ZA]);
  const busy = F.pins.filter((p) => p.x > 0).map((p) => [F.y + p.y, p.net]);
  for (const [n, y, from] of list) { const f = at(F, n, 0)[0], x0 = from == null ? colX(0) + 6 + b0.w : from, isPort = ports.some((p) => p.net === n) && n !== net('A0');
    if (!f && !isPort) continue; const xv = xt; xt += 5; let xe = xv; W.dot(n, xv, y); K.lane(n, y, x0, xv);
    if (f) K.J(n, [[xv, y], [xv, F.y + f.y], [F.x, F.y + f.y]], 0);
    if (isPort) { const fr = at(F, n, 1)[0]; if (fr) reach.set(n, [xv, y]); else { // straight on to the right edge where the flags are not in the way, else round above them
        let yy = y; if (yy > F.y - 6 && yy < F.y + F.h + 6) { yy = F.y - 12 - (K.k = (K.k || 0) + 1) * 5; W.run(n, [[xv, y], [xv, yy], [CW, yy]], false); } else K.lane(n, yy, xv, CW); K.port(n, CW, yy); } }
  }
  // lines that the flags need as well: they come in at the flags' right side and go on to the columns over the top of them
  let k2 = 0; for (const [n, [xv, y]] of reach) { const p = at(F, n, 1)[0], yy = F.y + F.h + 12 + k2++ * 5; if (y > F.y - 70 && y < F.y + F.h + 60) W.run(n, [[xv, y], [xv, yy], [CW, yy]], false); else { K.lane(n, y, xv, CW); K.port(n, CW, y); continue; } K.port(n, CW, yy); }
  for (const p of F.pins) if (p.x > 0) { K.lane(p.net, F.y + p.y, CW - 6, CW); K.port(p.net, CW, F.y + p.y, p.dir); }
  busLines(K, H, { A: 1, B: 1, D: 1 }); finish(I, W, CW, H, items, K.out, tier, pad, 20, { titleAt: [0, 0, 0] });
} };
HINTS.PC8 = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W } = K, clr = net('rst_n'), y = cells(K, 0, net('load'), clr), q = y + 103, ra = q + 5, yA = ra + 5, yo = yA + 76, ck = by('ck'), pa = net('pa'), H = yo + 52;
  for (let i = 0; i < 8; i++) { const n = net('P' + i), x = colX(i), yp = yo + 8 + i * 5; W.run(n, [[x + 243, y + 20], [x + 262, y + 20], [x + 262, yp]], false); W.dot(n, x + 262, q); W.dot(n, x + 262, yp); K.lane(n, yp, x + 262, CW); K.port(n, CW, yp, 'out'); speak(K, i, 'a' + i, 'd' + i, 0, yA, n, q, x + 262, pa, ra, net('A' + i), ZA, yo); }
  K.put(ck, MX + 200, 30); const py = (k) => 30 + ck.pins[k].y; K.lane(net('load'), 5, colX(7) + 10, MX + 200 + ck.w + 6); W.run(net('load'), [[MX + 200 + ck.w, py(2)], [MX + 206 + ck.w, py(2)], [MX + 206 + ck.w, 5]], false); W.dot(net('load'), MX + 206 + ck.w, 5);
  [['wpc', 0], ['clk', 1]].forEach(([l, k]) => { const yy = 118 + k * 6, sx = MX + 194 - k * 5; W.run(net(l), [[CW, yy], [sx, yy], [sx, py(k)], [MX + 200, py(k)]]); K.port(net(l), CW, yy); });
  K.lane(clr, 15, colX(7) + 5, CW); K.port(clr, CW, 15); K.lane(pa, ra, colX(7) + 9, CW); K.port(pa, CW, ra); busLines(K, H, { A: 1, B: 1, D: 1 }); finish(I, W, CW, H, items, K.out, tier, pad, 20, { titleAt: [0, 0, 0] });
} };
/* a register: under each cell the gates to bus A and to bus B; at the right the gates that know its number */
const TR = (k) => MX + 8 + k * 5, XRA = MX + 266, XWC = MX + 382, RH = 212, trunkOf = (b, i, inv) => TR((b === 'b' ? 8 : 0) + (3 - i) * 2 + (inv ? 1 : 0)), XRB = TR(16);
HINTS.RWORD = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W, J } = K, r = +I.name.slice(1), k = r - 16, last = r === 31; cells(K, 0, net('write'), null); const na = by('na'), nb = by('nb'), oa = by('oa'), wr = by('wr');
  for (let i = 0; i < 8; i++) { const n = net('q' + i), x = colX(i); W.run(n, [[x + 243, 20], [x + 262, 20], [x + 262, 111]], false); W.dot(n, x + 262, 111); speak(K, i, 'a' + i, 'da' + i, 0, 118, n, 111, x + 262, net('reada'), 101, net('A' + i), ZA, 196); speak(K, i, 'b' + i, 'db' + i, 1, 118, n, 111, x + 262, net('readb'), 106, net('B' + i), ZB); }
  K.put(na, MX + 112, 7.5); K.put(nb, MX + 112, 110.5); K.put(oa, MX + 278, 16); K.put(wr, MX + 394, 16); const Y = (g, j) => g.y + g.pins[j].y, XR = (g) => g.x + g.w;
  const pass = (n, x, end, to = 15) => { if (k > to) return; K.port(n, x, 0, 'in', ''); if (k < to) K.port(n, x, RH, 'out', ''); K.fall(n, x, 0, k < to ? RH : end); };   // down to the last register that needs the line
  for (const [b, g] of [['a', na], ['b', nb]]) for (let i = 0; i < 4; i++) for (const inv of [0, 1]) { const n = net((b === 'a' ? 'sa' : 'sb') + (inv ? 'n' : '') + i), x = trunkOf(b, i, inv), use = !!((k >> i) & 1) !== !!inv; pass(n, x, Y(g, i), 15 - (inv ? 1 << i : 0)); if (use) J(n, [[x, Y(g, i)], [g.x, Y(g, i)]]); }
  pass(net('rb'), XRB, Y(nb, 4)); J(net('rb'), [[XRB, Y(nb, 4)], [nb.x, Y(nb, 4)]]); pass(net('ra'), XRA, Y(oa, 1)); J(net('ra'), [[XRA, Y(oa, 1)], [oa.x, Y(oa, 1)]]); pass(net('wc'), XWC, Y(wr, 1)); J(net('wc'), [[XWC, Y(wr, 1)], [wr.x, Y(wr, 1)]]);
  const ro = net('rowa'), xo = XR(na) + 6; W.run(ro, [[XR(na), Y(na, 4)], [xo, Y(na, 4)], [xo, 10], [wr.x - 5, 10], [wr.x - 5, Y(wr, 0)], [wr.x, Y(wr, 0)]]); J(ro, [[oa.x - 5, 10], [oa.x - 5, Y(oa, 0)], [oa.x, Y(oa, 0)]]);
  const w = net('write'); W.run(w, [[XR(wr), Y(wr, 2)], [XR(wr) + 6, Y(wr, 2)], [XR(wr) + 6, 5], [colX(7) + 10, 5]], false); const a = net('reada'); W.run(a, [[XR(oa), Y(oa, 2)], [XR(oa) + 5, Y(oa, 2)], [XR(oa) + 5, 101], [colX(7) + 9, 101]], false);
  const b = net('readb'); W.run(b, [[XR(nb), Y(nb, 5)], [XR(nb) + 5, Y(nb, 5)], [XR(nb) + 5, 106], [colX(7) + 142, 106]], false);
  busLines(K, RH, { A: 1, B: 1, D: last ? 10 : 1 }); finish(I, W, CW, RH, items, K.out, tier, pad, 17, { titleAt: [0, 0, 0], notes: [['r' + r, MX + 284, 176, 40]] });
} };
HINTS.REGS16 = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W, J } = K, w = by('w'), yn = 52, top = 164;
  // the two register numbers come in at the right; each of their bits is also turned over
  for (const [b, base] of [['a', 0], ['b', 4]]) for (let i = 0; i < 4; i++) {
    const s = net('s' + b + i), n = net('s' + b + 'n' + i), g = by('n' + b + i), c = base + 3 - i, y = 8 + c * 5, x = colX(3 - (c >> 1)) + (c & 1 ? 150 : 25); K.put(g, x, yn);
    K.lane(s, y, x - 6, CW); K.port(s, CW, y); W.dot(s, x - 6, y); W.run(s, [[x - 6, y], [x - 6, yn + g.pins[0].y], [x, yn + g.pins[0].y]]); W.dot(s, trunkOf(b, i, 0), y); K.fall(s, trunkOf(b, i, 0), y, top);
    const ly = 120 + c * 5; W.run(n, [[x + g.w, yn + g.pins[1].y], [x + g.w + 6, yn + g.pins[1].y], [x + g.w + 6, ly], [trunkOf(b, i, 1), ly], [trunkOf(b, i, 1), top]], false);
  }
  K.put(w, MX + 290, 56); const Y = (j) => 56 + w.pins[j].y; [['wr', 0, 48], ['clk', 1, 53]].forEach(([l, j, y]) => { const sx = MX + 284 - j * 5; if (j) { W.run(net(l), [[CW, 136], [sx, 136], [sx, Y(1)], [MX + 290, Y(1)]]); K.port(net(l), CW, 136); } else { W.run(net(l), [[CW, 48], [sx, 48], [sx, Y(0)], [MX + 290, Y(0)]]); K.port(net(l), CW, 48); } });
  W.run(net('wc'), [[MX + 290 + w.w, Y(2)], [MX + 296 + w.w, Y(2)], [MX + 296 + w.w, 130], [XWC, 130], [XWC, top]], false); for (const [l, x, y] of [['ra', XRA, 142], ['rb', XRB, 148]]) { W.run(net(l), [[CW, y], [x, y], [x, top]], false); K.port(net(l), CW, y); }
  for (let k = 0; k < 16; k++) K.put(by('r' + (k + 16)), 0, top + k * RH); const H = top + 16 * RH + 4;
  for (let i = 0; i < 8; i++) for (const [b, off] of [['A', ZA], ['B', ZB], ['D', ZD]]) { const n = net(b + i), x = colX(i) + off; K.port(n, x, 0, 'in', ''); K.fall(n, x, 0, top); if (b !== 'D') { K.port(n, x, H, 'out', ''); K.fall(n, x, H - 4, H); } }
  finish(I, W, CW, H, items, K.out, tier, pad, 20, { titleAt: [0, 0, 0] });
} };
HINTS.OPERAND = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W } = K, yI = (b) => 8 + b * 5, ykb = 72, yjb = 77, y1 = 84, yo1 = y1 + 76, yb = yo1 + 8, y2 = yb + 6, yo2 = y2 + 76, H = yo2 + 8, far = Array(12).fill(Infinity);
  for (let i = 0; i < 8; i++) { const x = colX(i), s = [i < 4 ? i : i + 4, i, Math.min(i + 3, 9)], B = net('B' + i);
    [['k', 'kb', 0, y1, ykb, yo1], ['j', 'jb', 1, y1, yjb, 0], ['r', 'bb', 0, y2, yb, yo2]].forEach(([p, c, slot, y, ye, yo], j) => { const g = by(p + i), d = by('d' + p + i), n = net('I' + s[j]); far[s[j]] = Math.min(far[s[j]], x + (j === 2 ? -1 : slot ? 137 : 4));
      if (j < 2) speak(K, i, p + i, 'd' + p + i, slot, y, n, yI(s[j]), x + (slot ? 137 : 4), net(c), ye, B, ZB, yo);
      else { const gx = x + 14; K.put(g, gx, y); K.put(d, gx + g.w, y + g.pins[2].y - 6); K.J(n, [[x - 1, yI(s[j])], [x - 1, y + g.pins[0].y], [gx, y + g.pins[0].y]]); K.J(net(c), [[gx - 5, ye], [gx - 5, y + g.pins[1].y], [gx, y + g.pins[1].y]]); K.J(B, [[d.x + 28, d.y + 6], [x + ZB, d.y + 6]], 0, 1); } }); }
  for (let b = 0; b < 12; b++) if (far[b] < Infinity) { const n = net('I' + b); K.lane(n, yI(b), far[b], CW); K.port(n, CW, yI(b)); }
  for (const [l, y, x] of [['kb', ykb, 9], ['jb', yjb, 142], ['bb', yb, 9]]) { K.lane(net(l), y, colX(7) + x, CW); K.port(net(l), CW, y); }
  for (let i = 0; i < 8; i++) { const a = R(I.parent.n('A' + i)), x = colX(i); K.port(a, x + ZA, 0, 'in', ''); K.port(a, x + ZA, H, 'out', ''); K.fall(a, x + ZA, 0, H); K.port(net('B' + i), x + ZB, 0, 'out', ''); K.fall(net('B' + i), x + ZB, 0, y2 + 35.5); }
  finish(I, W, CW, H, items, K.out, tier, pad, 20, { titleAt: [0, 0, 0] });
} };
HINTS.MDATA = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W } = K, H = 146; for (let i = 0; i < 8; i++) { const g = by('m' + i), x = colX(i) + 60, a = net('A' + i), m = net('M' + i), ym = 100 + i * 5; K.put(g, x, 22); K.fall(a, colX(i) + ZA, 0, 8); K.port(a, colX(i) + ZA, 0, 'in', ''); W.run(a, [[colX(i) + ZA, 8], [x - 6, 8], [x - 6, 22 + g.pins[0].y], [x, 22 + g.pins[0].y]]); W.dot(a, colX(i) + ZA, 8); K.J(net('mw'), [[x - 11, 14], [x - 11, 22 + g.pins[1].y], [x, 22 + g.pins[1].y]]);
    W.run(m, [[x + g.w, 22 + g.pins[2].y], [x + g.w + 6, 22 + g.pins[2].y], [x + g.w + 6, ym]], false); W.dot(m, x + g.w + 6, ym); K.lane(m, ym, 0, CW); K.port(m, 0, ym, 'out'); K.port(m, CW, ym, 'out'); }
  K.lane(net('mw'), 14, colX(7) + 49, CW); K.port(net('mw'), CW, 14); finish(I, W, CW, H, items, K.out, tier, pad, 20, { titleAt: [0, 0, 0] });
} };
const CNAME = { buses: 'Buses', alu: 'Adder and logic', pc: 'Program counter', regs: 'Registers', num: 'Number out of the instruction', mdata: 'Byte to memory' };
HINTS.CORE = { custom(I, items, ports, tier, pad) { pile(I, items, ports, tier, pad, ['buses', 'alu', 'pc', 'regs', 'num', 'mdata'].map((n) => items.find((x) => x.name === n)), CW, 74, (order) => ({ notes: order.map((b) => [CNAME[b.name].toUpperCase(), MX + 20, b.y - 16, 46]) })); } };

/* ---------------------------------------------------------------- the program and the control unit */
const BITH = 16, WP = 150, PX = 236, BX = PX + 16 * WP + 34, ROMW = BX + 16 * 5 + 14, romX = (k) => PX + k * WP, trunkH = (i, inv) => 12 + (3 - i) * 10 + (inv ? 5 : 0);
HINTS.PLUG = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [['prog', 'er', 'we', ...range(8).map((i) => 'x' + (7 - i)), ...range(16).map((i) => 'w' + (15 - i))]], { gap: 6, x0: 20 }); } };
HINTS.ASEL = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [['n', ...range(8).map((i) => 's' + (7 - i))]], { w: ROMW, gap: 12 }); } };
HINTS.ROMHEAD = { custom(I, items, ports, tier, pad) {
  const lo = Object.fromEntries(range(16).map((k) => ['lo' + k, romX(k) + 6])), h = Object.fromEntries(range(4).flatMap((i) => [['H' + i, trunkH(i, 0)], ['Hn' + i, trunkH(i, 1)]]));
  stack(I, items, ports, tier, pad, [range(8).map((i) => 'n' + i), range(8).map((i) => 'lo' + i * 2), range(8).map((i) => 'lo' + (i * 2 + 1))], { bottom: { ...h, ...lo }, left: nn('P', 8), x0: 90, w: ROMW, gap: 100 });
} };
/* a page of the flash memory.  Two rows of gates pick the words, those of the first sixteen above those of the second; each
   word is a double column of transistors, the odd bits left and the even ones right, on eight rows.  Two rows face each
   other over the source line they share, and beyond them run their bit lines, two for each row */
function flashPage(g) { return { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W, J } = K, last = g === WORDS / 32 - 1, yA = 14, yh = [8, 91], yG = [yA, 97], yl = [175, 180], yc = 200, H = yc + 220 + 6, notes = [], sl = net('sl'), er = net('er'), XE = 57, XS = PX - 8;
  const pass = (n, x, end) => { K.port(n, x, 0, 'in', ''); if (!last) K.port(n, x, H, 'out', ''); K.fall(n, x, 0, last ? end : H); };
  const need = {}; for (const q of [0, 1]) { const p = by('page' + q), n = g * 2 + q, y0 = q ? 109 : 8; K.put(p, 70, y0); for (let i = 0; i < 4; i++) { const inv = !((n >> i) & 1), k = i + (inv ? 4 : 0), y = y0 + p.pins[i].y; need[k] = Math.max(need[k] || 0, y); J(net((inv ? 'Hn' : 'H') + i), [[trunkH(i, inv), y], [70, y]]); }
    const h = net('h' + q), xo = 70 + p.w + 6; W.run(h, [[70 + p.w, y0 + p.pins[4].y], [xo, y0 + p.pins[4].y], [xo, yh[q]], [romX(15) + 11, yh[q]]], false); }
  for (let i = 0; i < 4; i++) for (const inv of [0, 1]) { const n = net((inv ? 'Hn' : 'H') + i), x = trunkH(i, inv), to = (WORDS / 16 - 1 - (inv ? 1 << i : 0)) >> 1; if (g > to) continue; K.port(n, x, 0, 'in', ''); if (g < to) K.port(n, x, H, 'out', ''); K.fall(n, x, 0, g < to ? H : need[i + (inv ? 4 : 0)]); }   // down to the last page that needs the line
  // the source line of this page, and the part that lifts it to erase
  const e = by('er'), ye = 230; K.put(e, 90, ye); if (g) K.port(er, XE, 0, 'in', ''); else { K.port(er, 0, 4, 'in'); W.run(er, [[0, 4], [XE, 4]], false); W.dot(er, XE, 4); } if (!last) K.port(er, XE, H, 'out', ''); K.fall(er, XE, g ? 0 : 4, last ? ye + 5 : H); J(er, [[XE, ye + 5], [90, ye + 5]]);
  const ys = (q) => yc + q * 55 + 27; W.run(sl, [[90 + e.w, ye + e.pins[1].y], [XS, ye + e.pins[1].y]], false); W.dot(sl, XS, ye + e.pins[1].y); K.fall(sl, XS, Math.min(ys(0), ye + e.pins[1].y), ys(3)); for (let q = 0; q < 4; q++) { W.dot(sl, XS, ys(q)); K.lane(sl, ys(q), XS, romX(15) + 138.6); }
  const yb = (b) => { const r = (15 - b) >> 1, q = r >> 1, far = b & 1; return yc + q * 55 + (r & 1 ? (far ? 52 : 47) : far ? 2 : 7); };
  for (let k = 0; k < 16; k++) { const X = romX(k); pass(net('lo' + k), X + 6, yG[1] + 9.5);
    for (const q of [0, 1]) { const n = q * 16 + k, a = by('s' + n), w = net('w' + n), xs = q ? [102, 126] : [30, 54], xo = X + (q ? 116 : 122), yo = yG[q] + a.pins[2].y; K.put(a, X + 16, yG[q]);
      J(net('h' + q), [[X + 11, yh[q]], [X + 11, yG[q] + 5], [X + 16, yG[q] + 5]]); J(net('lo' + k), [[X + 6, yG[q] + 9.5], [X + 16, yG[q] + 9.5]]);
      W.run(w, [[X + 16 + a.w, yo], [xo, yo], [xo, yl[q]]], false); W.dot(w, xo, yl[q]); K.lane(w, yl[q], X + xs[0], q ? X + xs[1] : xo);
      xs.forEach((dx, side) => { const x = X + dx, bits = range(8).map((r) => 15 - r * 2 - side); W.dot(w, x, yl[q]); let end = 0;
        for (const b of bits) { const f = by(`f${n}_${b}`), up = flashUp(f.obj), far = b & 1, m = yc + (((15 - b) >> 2)) * 55 + 27, y = up ? m - f.h : m; K.put(f, up ? x + 3 : x - 17, y); const gy = y + f.pins[0].y; J(w, [[x, gy], [up ? x + 3 : x - 3, gy]]); end = Math.max(end, gy); const o = net('bl' + b), cx = up ? x + 10 : x - 10; if (far) { W.dot(o, cx, up ? y : y + f.h); K.fall(o, cx, up ? y : y + f.h, yb(b)); W.dot(o, cx, yb(b)); } }
        K.fall(w, x, yl[q], end); });
      notes.push([hex2(g * 32 + n).slice(2), X + (q ? 116 : 44), 195, 11, 'center', 600]); } }
  for (let b = 0; b < 16; b++) { const n = net('bl' + b), x = BX + b * 5; if (g) K.port(n, x, 0, 'in', ''); K.port(n, x, H, 'out', ''); K.lane(n, yb(b), romX(0) + (b & 1 ? 40 : 64) - ((15 - b) & 2 ? 20 : 0), x); W.dot(n, x, yb(b)); K.fall(n, x, g ? 0 : yb(b), H); }
  finish(I, W, ROMW, H, items, K.out, tier, pad, 20, { titleAt: [0, 0, 0], notes });
} }; }
for (let g = 0; g < WORDS / 32; g++) HINTS['FPAGE' + g] = flashPage(g);
HINTS.FFOOT = { custom(I, items, ports, tier, pad) { const row = (a, b) => range(a - b + 1).flatMap((k) => ['z', 't', 'p', 's'].map((c) => c + (a - k))); stack(I, items, ports, tier, pad, [['n', ...row(15, 8)], row(7, 0)], { top: Object.fromEntries(range(16).map((b) => ['bl' + b, BX + b * 5])), left: [...nn('w', 16), 'we'], right: nn('O', 16), w: ROMW, x0: 10, gap: 1 }); } };
HINTS.ROM = { custom(I, items, ports, tier, pad) { const at = (n) => (n === 'head' ? -1 : n === 'foot' ? 99 : +n.slice(4)); pile(I, items, ports, tier, pad, items.slice().sort((a, b) => at(a.name) - at(b.name)), ROMW, 10); } };
HINTS.IR16 = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [['ck', ...range(8).map((i) => 'c' + (15 - i))], range(8).map((i) => 'c' + (7 - i))], { left: [...nn('I', 16), 'ii', 'clk', 'rst_n'], right: nn('O', 16), w: ROMW }); } };
HINTS.PHASE = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [['n', 'c']], { right: ['fe', 'ex'] }); } };
HINTS.BSEL = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [[...range(4).flatMap((i) => ['a' + i + '+d' + i, 'pd' + i]), 'dx1', 'dx3', 'dz1', 'dz2', 'dz3']], { left: [...nn('I', 4), ...nn('s', 4)], right: ['br', 'bx', 'bz'] }); } };
HINTS.AVRDEC = { custom(I, items, ports, tier, pad) {
  const N = [0, 1, 2, 3, 9, 10, 11, 12, 13, 14, 15];
  stack(I, items, ports, tier, pad, [[...N.map((i) => 'n' + i), 'fetch', 'fc', 'fz', 'ff', 'want'], [0, 1, 2, 3, 5, 6, 7, 9, 11, 12, 14, 15].map((k) => 't' + k), ['ADD', 'SUB', 'CP', 'AND', 'EOR', 'OR', 'MOV', 'LD', 'ST'].map((o) => 'o' + o), ['one', 'INC', 'LSR', 'DEC', 'IJMP', 'IN', 'OUT', 'BR'].map((o) => 'o' + o)], { left: [...nn('I', 16), 'C', 'Z'], right: ['fe', 'ex', ...OPN], w: ROMW });
} };
/* the control matrix: a word line comes down for each instruction; the control lines run across it, then down to their
   buffers and out at the left */
HINTS.AVRMAT = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W, J } = K, n = OPS.length, nc = CTL.length, XW = (k) => 40 + k * 99, top = 8 + n * 5 + 34, yl = (c) => top + c * BITH, yB = top + nc * BITH + 40, notes = [];
  OPS.forEach(([o, list], k) => { const w = net(o), x = XW(k), ys = 8 + k * 5, on = list.split(' ').map((c) => CTL.indexOf(c)); W.run(w, [[ROMW, ys], [x, ys], [x, yl(Math.max(...on)) + 6]], false); K.port(w, ROMW, ys); notes.push([o.toUpperCase(), x + 6, top - 9, 24]);
    for (const c of on) { const d = by(`d${o}_${CTL[c]}`), y = yl(c), l = net('l_' + CTL[c]); K.put(d, x + 7, y); J(w, [[x, y + 6], [x + 7, y + 6]]); W.run(l, [[x + 35, y + 6], [x + 41, y + 6], [x + 41, y + 14]], false); W.dot(l, x + 41, y + 14); } });
  CTL.forEach((c, k) => { const l = net('l_' + c), o = net(c), x = XW(k) + 53, y = yl(k) + 14, xs = OPS.map(([, s], j) => (s.split(' ').includes(c) ? XW(j) + 41 : null)).filter((v) => v != null), b = by('b_' + c), p = by('pd_' + c), bx = x + 6, yo = yB + b.h + 8 + k * 5; K.lane(l, y, Math.min(x, ...xs), Math.max(x, ...xs)); W.dot(l, x, y); K.put(b, bx, yB); K.put(p, bx, yB - 34); W.run(l, [[x, y], [x, yB + b.pins[0].y], [bx, yB + b.pins[0].y]]); J(l, [[x, yB - 29], [bx, yB - 29]]);
    W.run(o, [[bx + b.w, yB + b.pins[1].y], [bx + b.w + 5, yB + b.pins[1].y], [bx + b.w + 5, yo], [0, yo]], false); K.port(o, 0, yo, 'out'); });
  finish(I, W, ROMW, yB + by('b_pa').h + 8 + nc * 5 + 6, items, K.out, tier, pad, 20, { titleAt: [0, 0, 0], notes });
} };
HINTS.CONTROL16 = { custom(I, items, ports, tier, pad) { columns(I, items, ports, tier, pad, [['phase', 'dec', 'mat', 'bsel']], { left: [...nn('I', 16), 'C', 'Z', 'clk', 'rst_n', ...CTL, ...nn('s', 4)], align: 'l', titles: 30, name: (b) => niceName(b.obj).toUpperCase() }); } };

/* ---------------------------------------------------------------- memory and screen */
HINTS.MEMSEL = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [['en', 'w', ...[0, 1, 2, 3, 4, 5, 7].map((i) => 'n' + i), 'er', 'sr', 'sw'], range(8).map((i) => 'l' + i), range(8).map((i) => 'r' + i)], { left: ['sr', 'sw'], right: [...nn('B', 8), 'mr', 'mw', 'clk', ...nn('ra', 8), ...nn('lo', 8), 'wp'], w: CW, gap: 60 }); } };
const MP = 399, MM = 380, mx = (i) => MM + (7 - i) * MP, MW = MM + 8 * MP + 70, MH = 110, XLO = (k) => 12 + k * 5, XRD = 12 + 80, XWP = 12 + 85;
HINTS.MWORD = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W, J } = K, k = +I.name.slice(1), last = k === 63, rd = by('rd'), wr = by('wr'), y0 = 20;
  for (let i = 0; i < 8; i++) { const x = mx(i), f = by('c' + i), a = by('a' + i), d = by('d' + i), M = net('M' + i), D = net('D' + i), q = net('q' + i); K.put(f, x + 20, y0); K.put(a, x + 257, y0); K.put(d, x + 257 + a.w, y0 + a.pins[2].y - 6); W.run(q, [[x + 243, y0 + 5], [x + 257, y0 + 5]]);
    J(M, [[x + 392, 10], [x + 15, 10], [x + 15, y0 + 5], [x + 20, y0 + 5]]); J(net('write'), [[x + 10, 5], [x + 10, y0 + 9.5], [x + 20, y0 + 9.5]]); W.supply(f.pins[2].net, x + 20, y0 + 14); J(net('read'), [[x + 252, 15], [x + 252, y0 + 9.5], [x + 257, y0 + 9.5]]); J(D, [[d.x + 28, d.y + 6], [x + 385, d.y + 6]], 0, 1);
    for (const [n, off, e] of [[D, 385, d.y + 6], [M, 392, 10]]) { K.port(n, x + off, 0, 'in', ''); if (!last) K.port(n, x + off, MH, 'out', ''); K.fall(n, x + off, 0, last ? e : MH); } }
  K.put(rd, 122, y0); K.put(wr, 254, y0); const lo = k & 7, hi = k >> 3, Y = (g, j) => y0 + g.pins[j].y, nets = [[0, lo, net('lo')], [1, hi, net('hi')]];
  J(net('lo'), [[XLO(lo), Y(rd, 0)], [rd.x, Y(rd, 0)]]); J(net('hi'), [[XLO(8 + hi), Y(rd, 1)], [rd.x, Y(rd, 1)]]); J(net('mr'), [[XRD, Y(rd, 2)], [rd.x, Y(rd, 2)]]);
  const lines = [...range(8).map((j) => ['lo' + j, XLO(j), 56 + j, Y(rd, 0)]), ...range(8).map((j) => ['ra' + j, XLO(8 + j), 8 * j + 7, Y(rd, 1)]), ['mr', XRD, 63, Y(rd, 2)], ['wp', XWP, 63, 15]];   // each down to the last byte that needs it
  for (const [l, x, to, end] of lines) { if (k > to) continue; const n = R(I.parent.n(l)); K.port(n, x, 0, 'in', ''); if (k < to) K.port(n, x, MH, 'out', ''); K.fall(n, x, 0, k < to ? MH : end); }
  J(net('lo'), [[XLO(lo), 5], [wr.x - 6, 5], [wr.x - 6, Y(wr, 0)], [wr.x, Y(wr, 0)]]); J(net('hi'), [[XLO(8 + hi), 10], [wr.x - 11, 10], [wr.x - 11, Y(wr, 1)], [wr.x, Y(wr, 1)]]); J(net('wp'), [[XWP, 15], [wr.x - 16, 15], [wr.x - 16, Y(wr, 2)], [wr.x, Y(wr, 2)]]);
  const re = net('read'), we = net('write'), xe = rd.x + rd.w + 2; W.run(re, [[rd.x + rd.w, Y(rd, 3)], [xe, Y(rd, 3)], [xe, 104], [wr.x + wr.w + 11, 104], [wr.x + wr.w + 11, 15], [mx(0) + 252, 15]], false); W.run(we, [[wr.x + wr.w, Y(wr, 3)], [wr.x + wr.w + 5, Y(wr, 3)], [wr.x + wr.w + 5, 5], [mx(0) + 10, 5]], false);
  finish(I, W, MW, MH, items, K.out, tier, pad, 17, { titleAt: [0, 0, 0], notes: [[hex2(64 + k), MW - 66, 72, 26]] });
} };
HINTS.RAM64 = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W } = K, top = 8 + 34 * 5 + 12; let y = 8;
  for (const [l, x] of [...range(8).map((j) => ['lo' + j, XLO(j)]), ...range(8).map((j) => ['ra' + j, XLO(8 + j)]), ['mr', XRD], ['wp', XWP]].reverse()) { const n = net(l); W.run(n, [[0, y], [x, y], [x, top]], false); K.port(n, 0, y); y += 5; }
  for (const [b, off] of [['M', 392], ['D', 385]]) for (let i = 0; i < 8; i++) { const n = net(b + i), x = mx(i) + off; W.run(n, [[0, y], [x, y], [x, top]], false); K.port(n, 0, y, b === 'M' ? 'in' : 'out'); y += 5; }
  for (let k = 0; k < 64; k++) K.put(by('m' + k), 0, top + k * MH); finish(I, W, MW, top + 64 * MH + 6, items, K.out, tier, pad, 20, { titleAt: [0, 0, 0] });
} };

/* ---------------------------------------------------------------- ports, connectors, clock */
/* a connector: a row of pins one under the other; the cable comes from the left (or the right), the lines leave at the other side */
function header(right) { return { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { net, W } = K, n = items.length, w = 170, y0 = 10, seen = new Set(), vx = right ? 26 : w - 26;
  items.forEach((h, k) => { const y = y0 + k * HPH, p = h.pins[1].net, yy = y + HPH / 2; K.put(h, 10, y); h.pins[0].cable = true; if (isSup(p)) { W.segs.push([94, yy, 112, yy, 0, nidx(p), 0]); W.vias.push([112, yy, nidx(p), 1]); return; } W.run(p, [[94, yy], [w, yy]], false); K.port(p, w, yy, (ports.find((q) => q.net === p) || {}).dir); });
  finish(I, W, w, y0 * 2 + n * HPH, items, K.out, tier, pad, 20, { titleAt: [0, 0, 0] });
} }; }
HINTS.JLCD = HINTS.JKEY = header();
HINTS.OUT8 = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [range(4).map((i) => 'c' + (7 - i)), range(4).map((i) => 'c' + (3 - i))], { left: nn('sc', 8), right: [...nn('A', 8), 'ld', 'rst_n'], gap: 20 }); } };
HINTS.LATCH5 = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [['tm', 'nr', 'np', 'w0', 'w1', 'x0', 'x1', 'x2', 'x3', 'x4'], ['y0', 'c0', 'y1', 'c1', 'y2', 'c2'], ['y3', 'c3', 'y4', 'c4'], range(5).map((i) => `a${i}+d${i}`)], { left: nn('e', 4), right: ['A0', 'A1', 'A2', 'A3', 'A7', 'D0', 'D1', 'D2', 'D3', 'D7', 'in', 'out', 'port', 'clk', 'rst_n', 'sc'], gap: 30 }); } };
HINTS.CLOCK9 = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [['runsw', 'step', 'rk'], ['osc', 'ng', 'sel', 'ck', 'por', 'rs']], { gap: 50, at: { runsw: 50 } }); } };

/* ---------------------------------------------------------------- the boards */
const NAMES9 = { mcu: '8-bit microcontroller', lcd: 'LCD screen', keys: 'Buttons', jlcd: 'To the screen', jkey: 'To the buttons', outp: 'Output port', inp: 'Input port and timer', clock: 'Clock and reset', core: 'Processor core', mem: 'Which byte of memory?', plug: 'Programming connector', asel: 'Whose address?', rom: 'Program memory (flash)', ir: 'Instruction register', ctl: 'Control unit', ram: 'Data memory' };
HINTS.MCU8 = { custom(I, items, ports, tier, pad) {
  columns(I, items, [], tier, pad, [['jlcd', 'outp', 'jkey', 'inp', 'clock', 'plug'], ['core', 'mem'], ['asel', 'rom', 'ir', 'ctl'], ['ram']], { titles: 84, gap: 44, top: 40, pad: 50, align: 'llll', drop: [640, 0, 150, 0], name: (b) => NAMES9[b.name].toUpperCase() });
  const L = I.L; for (const j of ['jlcd', 'jkey']) { const b = items.find((x) => x.name === j); for (const h of b.obj.L.items) { const net = h.pins[0].net; if (!isSup(net)) L.ports.push({ net, idx: nidx(net), x: b.x + h.x, y: b.y + h.y + HPH / 2, dir: (ports.find((p) => p.net === net) || {}).dir || 'in', label: '', cable: true }); } }
  ['8-BIT', 'MICRO-', 'CONTROLLER'].forEach((t, k) => L.notes.push([t, 76, L.h - 470 + k * 190, 186])); L.fz = 1000;
} };
/* a pad like a game controller's: a cross with its middle left open, through which the line of the left button gets out */
HINTS.KEYS4 = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W } = K, k0 = by('k0'), D = k0.w + 35, x = (c) => 40 + c * D, y = (r) => 30 + r * D, at = [[1, 0], [1, 2], [0, 1], [2, 1]], xd = x(3) + 60, foot = y(2) + k0.h - 10, xh = xd + 230, yh = 330;
  at.forEach(([c, r], i) => K.put(by('k' + i), x(c), y(r))); const po = k0.pins[0].y, order = [0, 2, 3, 1];   // the lines reach the debouncers in this order: up, left, right, down
  KEY4.forEach((nm, i) => { const k = by('k' + i), d = by('db' + i), n = net('p' + i), j = order.indexOf(i), py = k.y + po, iy = y(0) + po + j * 130, vx = xd - 40 + j * 6; K.put(d, xd, iy - d.pins[0].y);
    if (i === 0) W.run(n, [[k.x + k.w, py], [xd, iy]]); else if (i === 2) W.run(n, [[k.x + k.w, py], [x(2) - 17, py], [x(2) - 17, y(1) - 40], [vx, y(1) - 40], [vx, iy], [xd, iy]]); else W.run(n, [[k.x + k.w, py], [vx, py], [vx, iy], [xd, iy]]);
    const e = net('e' + i), hy = yh + (i + 2) * HPH + HPH / 2, o = d.pins.find((p) => p.dir === 'out'), tx = xh - 24 - i * 7; W.run(e, [[xd + d.w, d.y + o.y], [tx, d.y + o.y], [tx, hy], [xh, hy]]); });
  range(6).forEach((k) => { const h = by('h' + k), yy = yh + k * HPH + HPH / 2; K.put(h, xh, yh + k * HPH); h.pins[1].cable = true; if (k < 2) { const p = h.pins[0].net; W.segs.push([xh - 14, yy, xh, yy, 0, nidx(p), 0]); W.vias.push([xh - 14, yy, nidx(p), 1]); } else { K.port(h.pins[1].net, xh + 84, yy, 'out', ''); K.out[K.out.length - 1].cable = true; } });
  finish(I, W, xh + 94, foot + 30, items, K.out, tier, pad, 1000, { titleAt: [0, 0, 0] });
} };
/* the screen comes as a module: nothing of what is inside is laid out, only the pins it is plugged in with */
const LCD = { w: 2600, h: 2900 }, lcdI = MC.top.item('lcd'); Object.assign(lcdI, { kids: [], prims: [], cnt: { gates: 0, fets: 0, diodes: 0, cells: 0 } }); lcdI.items.clear();
HINTS.SCREEN = { custom(I, items, ports, tier, pad) { finish(I, wires(), LCD.w, LCD.h, [], [], tier, pad, 1000, { titleAt: [0, 0, 0], draw: drawModule }); } };
const GAPX = 640, HEADY = 360, CAPTION = 190;
HINTS.SNAKE8 = { custom(I, items, ports, tier, pad) {
  const by = (n) => items.find((x) => x.name === n), m = by('mcu'), l = by('lcd'), k = by('keys'), W = wires(), J = (n) => m.obj.item(n).L.items, at = (b, h) => b.y + h.y + HPH / 2, inBoard = (n) => m.obj.L.items.find((x) => x.name === n);
  l.x = 0; l.y = HEADY; m.x = l.w + GAPX; m.y = HEADY; k.x = l.w - k.w; k.y = l.y + l.h + 480;
  const jl = inBoard('jlcd'), jk = inBoard('jkey'), xr = l.w - 112, xl = m.x + jl.x + 24, plugs = J('jlcd').map((h) => ({ net: h.pins[0].net, mark: h.obj.mark, y: m.y + jl.y + at({ y: 0 }, h) }));
  LCD.pins = plugs.map((p) => ({ ...p, y: p.y - l.y })); const out = (net) => (m.obj.L.ports.find((p) => p.net === net) || {}).dir === 'in' ? 'out' : 'in';
  l.obj.L.ports = LCD.pins.filter((p) => !isSup(p.net)).map((p) => ({ net: p.net, idx: nidx(p.net), x: xr, y: p.y, dir: out(p.net), label: '', cable: true })); l.pins = l.obj.L.ports;
  const cables = [{ a: xr, b: xl, w: plugs.map((p) => [p.net, p.y, p.y]) }, { a: k.x + k.w - 24, b: xl, w: J('jkey').map((h, i) => [h.pins[0].net, k.y + k.obj.L.items.filter((x) => x.obj.kind === 'HP')[i].y + HPH / 2, m.y + jk.y + h.y + HPH / 2]) }];
  for (const c of cables) { c.x = l.w + GAPX * 0.42; c.w.forEach(([n, y1, y2], i) => { const xb = c.x + i * HPH; W.run(n, y1 === y2 ? [[c.a, y1], [c.b, y1]] : [[c.a, y1], [xb, y1], [xb, y2], [c.b, y2]], false); }); }
  finish(I, W, m.x + m.w, Math.max(m.y + m.h, k.y + k.h), items, [], tier, pad, 20, { titleAt: [0, 0, 0], titles: CAPTION, draw: drawDesk, cables });
} };
BOARDS = [MC.top.item('mcu'), MC.top.item('keys')];

/* ---------------------------------------------------------------- what is not a circuit of ours: the screen module, the cables, the captions */
const GLASS = { bg: ['#b3cc55', '#9cb846'], dot: '#1b2a0e', off: 'rgba(40,58,10,.055)' };
/* the picture on the glass: sixteen rows of two bytes, and the two digits above it.  c: any canvas, so the panel shows the same */
function lcdPicture(c, x, y, w, scr, port, s) {
  const g = c.createLinearGradient(x, y, x + w, y + w * 1.2); g.addColorStop(0, GLASS.bg[0]); g.addColorStop(1, GLASS.bg[1]); c.fillStyle = g; c.fillRect(x, y, w, w * 1.17);
  const m = w * 0.03, d = (w - 2 * m) / 16, y0 = y + w * 0.17, fine = d * s > 5, e = fine ? d * 0.05 : 0, path = (on) => { c.beginPath(); for (let r = 0; r < 16; r++) for (let k = 0; k < 16; k++) if (((scr[r * 2 + (k >> 3)] >> (k & 7)) & 1) === on) c.rect(x + m + k * d + e, y0 + r * d + e, d - 2 * e, d - 2 * e); };
  if (fine) { path(0); c.fillStyle = GLASS.off; c.fill(); c.save(); c.translate(d * 0.07, d * 0.09); path(1); c.fillStyle = 'rgba(40,58,10,.22)'; c.fill(); c.restore(); } path(1); c.fillStyle = GLASS.dot; c.fill();
  c.strokeStyle = GLASS.dot; c.lineWidth = w * 0.006; c.strokeRect(x + m - w * 0.006, y0 - w * 0.006, w - 2 * m + w * 0.012, 16 * d + w * 0.012);
  const h = w * 0.105, dw = h * 0.5, t = h * 0.13, bar = (px, py, bw, bh) => c.fillRect(px, py, bw, bh);
  [port >> 4, port & 15].forEach((v, k) => { const X = x + w - m - (2 - k) * (dw + h * 0.22) + h * 0.22, Y = y + w * 0.03, L = SEG16[v & 15], half = h / 2; [[t * 0.6, 0, dw - t * 1.2, t], [dw - t, t * 0.4, t, half - t * 0.6], [dw - t, half + t * 0.2, t, half - t * 0.6], [t * 0.6, h - t, dw - t * 1.2, t], [0, half + t * 0.2, t, half - t * 0.6], [0, t * 0.4, t, half - t * 0.6], [t * 0.6, half - t / 2, dw - t * 1.2, t]].forEach(([a, b, p, q], j) => { c.fillStyle = L.includes('abcdefg'[j]) ? GLASS.dot : GLASS.off; bar(X + a, Y + b, p, q); }); });
}
const SEG16 = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg', 'abcefg', 'cdefg', 'adef', 'bcdeg', 'adefg', 'aefg'];
let TITLE16 = 'SCORE';   // what the program counts, left of the digits
function lcdWords(c, x, y, w) { c.fillStyle = GLASS.dot; c.font = `700 ${w * 0.078}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`; c.fillText(TITLE16, x + w * 0.03, y + w * 0.114); }
const glass = () => { const I = MC.top.item('lcd'), gw = LCD.w - 510, gy = I.ay + 150 + (LCD.h - 300 - gw * 1.17) / 2; return { gx: I.ax + 180, gy, gw, y: gy + gw * 0.17, d: gw * 0.94 / 16 }; };   // where the glass is, its first row of dots, and how far apart the rows are
function drawModule(I, hl) {
  const s = S.s, x = I.ax, y = I.ay, { w, h } = LCD; ctx.fillStyle = '#1a2f5e'; rr(x - 30, y - 30, w + 60, h + 60, 40); ctx.strokeStyle = hl ? COL.hl : '#5b78b8'; ctx.lineWidth = Math.max(5, 0.8 / s); ctx.beginPath(); ctx.roundRect(x - 30, y - 30, w + 60, h + 60, 40); ctx.stroke();
  for (const [hx, hy] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]]) { ctx.beginPath(); ctx.arc(x + hx, y + hy, 26, 0, 6.29); ctx.fillStyle = '#071a10'; ctx.fill(); ctx.strokeStyle = COL.via; ctx.lineWidth = 9; ctx.stroke(); }
  const fx = x + 90, fy = y + 150, fw = w - 330, fh = h - 300; ctx.fillStyle = '#d3d6d9'; rr(fx, fy, fw, fh, 26); ctx.fillStyle = '#9aa0a6'; rr(fx + 14, fy + 14, fw - 28, fh - 28, 18); ctx.fillStyle = '#23282b'; rr(fx + 46, fy + 46, fw - 92, fh - 92, 14);   // the metal frame
  const { gx, gy, gw } = glass(); lcdPicture(ctx, gx, gy, gw, MC.screen(), MC.word(MC.nets.score) || 0, s); lcdWords(ctx, gx, gy, gw);
  ctx.fillStyle = 'rgba(255,255,255,.055)'; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + gw * 0.42, gy); ctx.lineTo(gx + gw * 0.1, gy + gw * 1.17); ctx.lineTo(gx, gy + gw * 1.17); ctx.fill();   // light on the glass
  const word = (t, X, Y, fz, a) => { if (fz * s < 5) return; ctx.fillStyle = '#e8edf7'; ctx.font = `700 ${fz}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`; ctx.textAlign = a || 'start'; ctx.fillText(t, X, Y); ctx.textAlign = 'start'; };
  word('LCD MODULE · 16 × 16 DOTS · 32 BYTES OF ITS OWN MEMORY', x + 100, y + 110, 62); const p0 = LCD.pins[0].y, n = LCD.pins.length, px = x + w - 112; ctx.fillStyle = '#141414'; ctx.fillRect(px - 14, y + p0 - HPH / 2, 40, n * HPH);
  if (HPH * s > 1.5) for (const p of LCD.pins) { goldPin(px, y + p.y, 0); word(p.mark, px - 36, y + p.y + 4, 12, 'end'); }
}
function drawDesk(I) {
  const s = S.s; for (const c of I.L.cables) {
    const n = c.w.length, hw = HPH / 2, up = c.w[0][1] !== c.w[0][2], y1 = c.w[0][1] - hw, y2 = c.w[0][2] - hw, H = n * HPH, r = 60, xa = c.x - hw, xb = c.x + n * HPH - hw;
    ctx.fillStyle = '#8f969c'; ctx.beginPath(); if (up) { ctx.moveTo(c.a, y1); ctx.lineTo(xa - r, y1); ctx.quadraticCurveTo(xa, y1, xa, y1 - r); ctx.lineTo(xa, y2 + r); ctx.quadraticCurveTo(xa, y2, xa + r, y2); ctx.lineTo(c.b, y2); ctx.lineTo(c.b, y2 + H); ctx.lineTo(xb + r, y2 + H); ctx.quadraticCurveTo(xb, y2 + H, xb, y2 + H + r); ctx.lineTo(xb, y1 + H - r); ctx.quadraticCurveTo(xb, y1 + H, xb - r, y1 + H); ctx.lineTo(c.a, y1 + H); ctx.closePath(); } else ctx.rect(c.a, y1, c.b - c.a, H); ctx.fill();
    if (HPH * s > 1.6) c.w.forEach(([net, a, b], i) => { const x = c.x + i * HPH, on = LOOK.traces && stateOf(nidx(net)) === 1; ctx.strokeStyle = nidx(net) === pinnedNet ? COL.pin : on ? COL.litTop : i ? '#6a7177' : '#b8453a'; ctx.lineWidth = Math.max(on ? 5 : 3, 0.7 / s); ctx.beginPath(); ctx.moveTo(c.a, a); if (a !== b) { const q = 30; ctx.lineTo(x - q, a); ctx.quadraticCurveTo(x, a, x, a - q); ctx.lineTo(x, b + q); ctx.quadraticCurveTo(x, b, x + q, b); } ctx.lineTo(c.b, b); ctx.stroke(); });
    for (const [x, y] of [[c.a, y1], [c.b, y2]]) { ctx.fillStyle = '#26292b'; rr(x - 26, y - 5, 52, H + 10, 6); ctx.fillStyle = '#3c4144'; rr(x - 20, y - 1, 12, H + 2, 4); }   // the plugs
  }
  for (const [b, t, u] of [['lcd', 'SCREEN', 'a ready-made LCD'], ['keys', 'BUTTONS', ''], ['mcu', '8-BIT MICROCONTROLLER', 'everything on this green board; in an Arduino all of it is one chip']]) {
    const B = MC.top.item(b), y = B.ay - 90; if (CAPTION * s < 6) continue; ctx.fillStyle = INK.big; ctx.font = `700 ${CAPTION}px ${ASIDE_FONT}`; ctx.fillText(t, B.ax - 20, y); const w = ctx.measureText(t).width; if (u && 110 * s >= 6) { ctx.fillStyle = INK.small; ctx.font = `500 110px ${ASIDE_FONT}`; ctx.fillText(u, B.ax + w + 60, y); }
  }
}
