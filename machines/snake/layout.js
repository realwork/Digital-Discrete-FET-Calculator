/* ================================================================ the Snake machine's floorplan
   From left to right: the screen with the score, the buttons and the clock under it; the processor core, whose three
   buses run down through every row, a column for each bit; the program with the control unit; the snake's memory. */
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
  const pass = (n, x, end) => { K.port(n, x, 0, 'in', ''); if (!last) K.port(n, x, RH, 'out', ''); K.fall(n, x, 0, last ? end : RH); };
  for (const [b, g] of [['a', na], ['b', nb]]) for (let i = 0; i < 4; i++) for (const inv of [0, 1]) { const n = net((b === 'a' ? 'sa' : 'sb') + (inv ? 'n' : '') + i), x = trunkOf(b, i, inv), use = !!((k >> i) & 1) !== !!inv; pass(n, x, use ? Y(g, i) : 3); if (use) J(n, [[x, Y(g, i)], [g.x, Y(g, i)]]); }
  pass(net('rb'), XRB, Y(nb, 4)); J(net('rb'), [[XRB, Y(nb, 4)], [nb.x, Y(nb, 4)]]); pass(net('ra'), XRA, Y(oa, 1)); J(net('ra'), [[XRA, Y(oa, 1)], [oa.x, Y(oa, 1)]]); pass(net('wc'), XWC, Y(wr, 1)); J(net('wc'), [[XWC, Y(wr, 1)], [wr.x, Y(wr, 1)]]);
  const ro = net('rowa'), xo = XR(na) + 6; W.run(ro, [[XR(na), Y(na, 4)], [xo, Y(na, 4)], [xo, 10], [wr.x - 5, 10], [wr.x - 5, Y(wr, 0)], [wr.x, Y(wr, 0)]]); J(ro, [[oa.x - 5, 10], [oa.x - 5, Y(oa, 0)], [oa.x, Y(oa, 0)]]);
  const w = net('write'); W.run(w, [[XR(wr), Y(wr, 2)], [XR(wr) + 6, Y(wr, 2)], [XR(wr) + 6, 5], [colX(7) + 10, 5]], false); const a = net('reada'); W.run(a, [[XR(oa), Y(oa, 2)], [XR(oa) + 5, Y(oa, 2)], [XR(oa) + 5, 101], [colX(7) + 9, 101]], false);
  const b = net('readb'); W.run(b, [[XR(nb), Y(nb, 5)], [XR(nb) + 5, Y(nb, 5)], [XR(nb) + 5, 106], [colX(7) + 142, 106]], false);
  busLines(K, RH, { A: 1, B: 1, D: last ? 10 : 1 }); const nm = (PROGRAM.names || {})[r] || ''; finish(I, W, CW, RH, items, K.out, tier, pad, 17, { titleAt: [0, 0, 0], notes: [['r' + r, MX + 284, 176, 40], [nm.toUpperCase(), MX + 352, 176, 40]] });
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
const WP = 152, PX = 236, BITH = 16, BX = PX + 16 * WP + 14, ROMW = BX + 16 * 5 + 14, romX = (k) => PX + k * WP, trunkH = (i, inv) => 12 + (3 - i) * 10 + (inv ? 5 : 0);
HINTS.ROMHEAD = { custom(I, items, ports, tier, pad) {
  const lo = Object.fromEntries(range(16).map((k) => ['lo' + k, romX(k) - 11])), h = Object.fromEntries(range(4).flatMap((i) => [['H' + i, trunkH(i, 0)], ['Hn' + i, trunkH(i, 1)]]));
  stack(I, items, ports, tier, pad, [range(8).map((i) => 'n' + i), range(8).map((i) => 'lo' + i * 2), range(8).map((i) => 'lo' + (i * 2 + 1))], { bottom: { ...h, ...lo }, left: nn('P', 8), x0: 90, w: ROMW, gap: 100 });
} };
function romPage(g) { return { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W, J } = K, words = PROGRAM.words.slice(g * 16, g * 16 + 16), last = g === Math.ceil(PROGRAM.words.length / 16) - 1, y0 = 14, yd = (b) => 122 + (15 - b) * BITH, H = 122 + 16 * BITH + 6, notes = [], hi = by('page'), h = net('h'), used = Array(16).fill(Infinity);
  const pass = (n, x, end) => { K.port(n, x, 0, 'in', ''); if (!last) K.port(n, x, H, 'out', ''); if (!last || end) K.fall(n, x, 0, last ? end : H); };
  K.put(hi, 66, y0); for (let i = 0; i < 4; i++) for (const inv of [0, 1]) { const n = net((inv ? 'Hn' : 'H') + i), x = trunkH(i, inv), use = !!((g >> i) & 1) !== !!inv, y = y0 + hi.pins[i].y; pass(n, x, use ? y : 4); if (use) J(n, [[x, y], [66, y]]); }
  W.run(h, [[66 + hi.w, y0 + hi.pins[4].y], [198, y0 + hi.pins[4].y], [198, 8], [romX(words.length - 1) - 6, 8]], false);
  words.forEach((v, k) => { const x = romX(k), a = by('s' + k), w = net('w' + k), bits = range(16).filter((b) => (v >> b) & 1); K.put(a, x, y0); J(h, [[x - 6, 8], [x - 6, y0 + a.pins[0].y], [x, y0 + a.pins[0].y]]); J(net('lo' + k), [[x - 11, y0 + a.pins[1].y], [x, y0 + a.pins[1].y]]);
    if (bits.length) W.run(w, [[x + a.w, y0 + a.pins[2].y], [x + a.w + 6, y0 + a.pins[2].y], [x + a.w + 6, 91], [x + 6, 91], [x + 6, yd(bits[0]) + 6]], false);
    for (const b of bits) { const d = by(`d${k}_${b}`), y = yd(b), o = net('o' + b); K.put(d, x + 14, y); J(w, [[x + 6, y + 6], [x + 14, y + 6]]); W.run(o, [[x + 42, y + 6], [x + 48, y + 6], [x + 48, y + 14]], false); W.dot(o, x + 48, y + 14); used[b] = Math.min(used[b], x + 48); }
    const l = (PROGRAM.lines || [])[g * 16 + k]; if (l) notes.push([(l.op + ' ' + l.args.join(', ')).trim(), x + 12, 107, 14.5, 'left', 600], [String(g * 16 + k), x + 60, 121, 11, 'left', 500]); });
  for (let k = 0; k < 16; k++) if (!last || k < words.length) pass(net('lo' + k), romX(k) - 11, y0 + 9.5);
  for (let b = 0; b < 16; b++) { const n = net('o' + b), x = BX + b * 5; if (g) K.port(n, x, 0, 'in', ''); K.port(n, x, H, 'out', ''); if (used[b] < Infinity) { K.lane(n, yd(b) + 14, used[b], x); W.dot(n, x, yd(b) + 14); K.fall(n, x, g ? 0 : yd(b) + 14, H); } else if (g) K.fall(n, x, 0, H); }
  finish(I, W, ROMW, H, items, K.out, tier, pad, 20, { titleAt: [0, 0, 0], notes });
} }; }
for (let g = 0; g < 16; g++) HINTS['ROMPAGE' + g] = romPage(g);
HINTS.ROMFOOT = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [range(16).map((k) => 15 - k).flatMap((b) => ['p' + b, 'b' + b])], { top: Object.fromEntries(range(16).map((b) => ['o' + b, BX + b * 5])), right: nn('O', 16), w: ROMW, x0: 60 }); } };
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
HINTS.MEMSEL = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [['en', 'w', ...range(8).map((i) => 'n' + i), 'er', 'es'], range(8).map((i) => 'l' + i), [...range(8).map((i) => 'r' + i)], range(4).map((i) => 's' + i)], { left: nn('sc', 4), right: [...nn('B', 8), 'mr', 'mw', 'clk', ...nn('ra', 8)], both: [...nn('lo', 8), 'wp'], w: CW, gap: 60 }); } };
const MP = 399, MM = 380, mx = (i) => MM + (7 - i) * MP, MW = MM + 8 * MP + 70, MH = 110, XLO = (k) => 12 + k * 5, XRD = 12 + 80, XWP = 12 + 85;
HINTS.MWORD = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W, J } = K, k = +I.name.slice(1), last = k === 63, rd = by('rd'), wr = by('wr'), y0 = 20;
  for (let i = 0; i < 8; i++) { const x = mx(i), f = by('c' + i), a = by('a' + i), d = by('d' + i), M = net('M' + i), D = net('D' + i), q = net('q' + i); K.put(f, x + 20, y0); K.put(a, x + 257, y0); K.put(d, x + 257 + a.w, y0 + a.pins[2].y - 6); W.run(q, [[x + 243, y0 + 5], [x + 257, y0 + 5]]);
    J(M, [[x + 392, 10], [x + 15, 10], [x + 15, y0 + 5], [x + 20, y0 + 5]]); J(net('write'), [[x + 10, 5], [x + 10, y0 + 9.5], [x + 20, y0 + 9.5]]); W.supply(f.pins[2].net, x + 20, y0 + 14); J(net('read'), [[x + 252, 15], [x + 252, y0 + 9.5], [x + 257, y0 + 9.5]]); J(D, [[d.x + 28, d.y + 6], [x + 385, d.y + 6]], 0, 1);
    for (const [n, off, e] of [[D, 385, d.y + 6], [M, 392, 10]]) { K.port(n, x + off, 0, 'in', ''); if (!last) K.port(n, x + off, MH, 'out', ''); K.fall(n, x + off, 0, last ? e : MH); } }
  K.put(rd, 122, y0); K.put(wr, 254, y0); const lo = k & 7, hi = k >> 3, Y = (g, j) => y0 + g.pins[j].y, nets = [[0, lo, net('lo')], [1, hi, net('hi')]];
  J(net('lo'), [[XLO(lo), Y(rd, 0)], [rd.x, Y(rd, 0)]]); J(net('hi'), [[XLO(8 + hi), Y(rd, 1)], [rd.x, Y(rd, 1)]]); J(net('mr'), [[XRD, Y(rd, 2)], [rd.x, Y(rd, 2)]]);
  const lines = [...range(8).map((j) => ['lo' + j, XLO(j)]), ...range(8).map((j) => ['ra' + j, XLO(8 + j)]), ['mr', XRD], ['wp', XWP]];
  for (const [l, x] of lines) { const n = R(I.parent.n(l)); K.port(n, x, 0, 'in', ''); if (!last) K.port(n, x, MH, 'out', ''); K.fall(n, x, 0, last ? y0 + 14 : MH); }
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
/* the screen: a tile is a cell, the gate that reads it, and its light; in the first two tiles of eight, under the gate,
   there is also room for the two gates that pick these eight */
const SP = 300, SX = 10, SW = SX + 16 * SP + 14 * 5 + 30, laneS = ['lo', 'hi', 'mr', 'wp'];
HINTS.PWORD = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W, J } = K, k = +I.name.slice(1), right = k & 1, row = k >> 1, foot = row === 15, H = SP, w = 8 * SP, yl = { lo: right ? 293 : 273, hi: 278, mr: 283, wp: 288 }, y1 = 114, rd = by('rd'), wr = by('wr');
  for (let i = 0; i < 8; i++) { const x = i * SP, f = by('c' + i), a = by('a' + i), d = by('d' + i), l = by('l' + i), M = net('M' + i), D = net('D' + i), q = net('q' + i); K.put(f, x + 20, 15); K.put(l, x + 8, y1); K.put(a, x + 154, y1); K.put(d, x + 154 + a.w, y1 + a.pins[2].y - 6);
    J(M, [[x + 285, 10], [x + 15, 10], [x + 15, 20], [x + 20, 20]]); J(net('write'), [[x + 10, 5], [x + 10, 24.5], [x + 20, 24.5]]); W.supply(f.pins[2].net, x + 20, 29); W.run(q, [[x + 243, 20], [x + 262, 20], [x + 262, 103], [x + 3, 103], [x + 3, y1 + 10], [x + 8, y1 + 10]]); J(q, [[x + 148, 103], [x + 148, y1 + 5], [x + 154, y1 + 5]]); J(net('read'), [[x + 143, 108], [x + 143, y1 + 9.5], [x + 154, y1 + 9.5]]); J(D, [[d.x + 28, d.y + 6], [x + 292, d.y + 6]], 0, 1);
    for (const [n, off, e] of [[D, 292, d.y + 6], [M, 285, 10]]) { if (row) K.port(n, x + off, 0, 'in', ''); K.port(n, x + off, H, 'out', ''); K.fall(n, x + off, row ? 0 : e, H); } }
  K.put(rd, 162, 189); K.put(wr, SP + 162, 189); [[rd, ['lo', 'hi', 'mr']], [wr, ['lo', 'hi', 'wp']]].forEach(([g, ls]) => ls.forEach((l, j) => { const sx = g.x - 6 - j * 5, y = 189 + g.pins[j].y; J(net(l), [[sx, yl[l]], [sx, y], [g.x, y]]); }));
  const rx = 162 + rd.w + 5, wx = SP + 162 + wr.w + 5; W.run(net('read'), [[162 + rd.w, 189 + rd.pins[3].y], [rx, 189 + rd.pins[3].y], [rx, 108]], false); W.dot(net('read'), rx, 108); K.lane(net('read'), 108, 143, 7 * SP + 143); W.run(net('write'), [[SP + 162 + wr.w, 189 + wr.pins[3].y], [wx, 189 + wr.pins[3].y], [wx, 5]], false); W.dot(net('write'), wx, 5); K.lane(net('write'), 5, 10, 7 * SP + 10);
  const end = { lo: 156, hi: 151, mr: 146, wp: SP + 146 }; for (const l of laneS) { K.lane(net(l), yl[l], right && l !== 'lo' ? 0 : end[l], w); K.port(net(l), w, yl[l]); if (right && l !== 'lo') K.port(net(l), 0, yl[l], 'out'); } if (right) { const n = R(I.parent.n('lo' + ((k & 7) - 1))); K.lane(n, 273, 0, w); K.port(n, w, 273, 'in', ''); K.port(n, 0, 273, 'out', ''); }
  finish(I, W, w, H, items, K.out, tier, pad, 20, { titleAt: [0, 0, 0] });
} };
HINTS.SCREEN = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W } = K, order = [...range(4).map((i) => 'sc' + i), 'mr', 'wp', ...range(8).map((i) => 'lo' + i)], top = 8 + 14 * 5 + 8, tx = (j) => SX + 16 * SP + 12 + j * 5, foot = top + 16 * SP, xe = SX + 16 * SP, H = foot + 8 + 16 * 5 + 6, trunk = {};
  order.forEach((l, j) => { trunk[net(l)] = { x: tx(j), y: 8 + (13 - j) * 5, e: 0 }; });
  for (let k = 0; k < 32; k++) { const p = by('p' + k); K.put(p, SX + (k & 1) * 8 * SP, top + (k >> 1) * SP); p.inset = 1; if (k & 1) for (const q of p.pins) if (q.x === p.w) { const t = trunk[q.net], y = p.y + q.y; W.run(q.net, [[xe, y], [t.x, y]], false); W.dot(q.net, t.x, y); t.e = y; } }
  for (const l of order) { const t = trunk[net(l)]; W.run(net(l), [[SW, t.y], [t.x, t.y], [t.x, t.e]], false); K.port(net(l), SW, t.y); }
  for (const [b, o] of [['M', 0], ['D', 8]]) for (let i = 0; i < 8; i++) { const n = net(b + i), y = foot + 8 + (o + i) * 5, xs = [0, 8].map((c) => SX + (c + i) * SP + (b === 'M' ? 285 : 292)); for (const x of xs) { K.fall(n, x, foot, y); W.dot(n, x, y); } K.lane(n, y, xs[0], SW); K.port(n, SW, y, b === 'M' ? 'in' : 'out'); }
  finish(I, W, SW, H, items, K.out, tier, pad, 20, { titleAt: [0, 0, 0] });
} };

/* ---------------------------------------------------------------- score, buttons, clock */
HINTS.SCORE2 = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [['led1', 'led0', 'd1', 'd0'], range(8).map((i) => 'c' + (7 - i))], { right: ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'ld', 'rst_n'], w: SW, gap: 60 }); } };
HINTS.DIGIT9 = { bands: 1 };
HINTS.KEYS4 = { custom(I, items, ports, tier, pad) {
  const K = bench(I, items, ports), { by, net, W } = K, k0 = by('k0'), G = 70, x = (c) => 40 + c * (k0.w + G), y = (r) => 16 + r * (k0.h + 20), at = [[1, 0], [1, 1], [0, 1], [2, 1]], xd = x(3) + 40, Hd = y(2) + 20, foot = y(1) + k0.h + 14;
  at.forEach(([c, r], i) => K.put(by('k' + i), x(c), y(r)));
  KEY4.forEach((nm, i) => { const k = by('k' + i), d = by('db' + i), n = net('p' + i), py = k.y + k.pins[0].y, dy = 40 + i * 130, ly = i === 0 ? 0 : foot + (i - 1) * 6, vx = xd - 20 - i * 6; K.put(d, xd, dy); if (i === 0 || i === 3) W.run(n, [[k.x + k.w, py], [vx, py], [vx, dy + d.pins[0].y], [xd, dy + d.pins[0].y]]); else W.run(n, [[k.x + k.w, py], [k.x + k.w + 14, py], [k.x + k.w + 14, ly], [vx, ly], [vx, dy + d.pins[0].y], [xd, dy + d.pins[0].y]]); });
  const t = by('tm'); K.put(t, xd, 40 + 4 * 130); const w = xd + 230; for (let i = 0; i < 5; i++) { const d = i < 4 ? by('db' + i) : t, o = d.pins.find((p) => p.dir === 'out'), n = net('e' + i); K.lane(n, d.y + o.y, d.x + d.w, w); K.port(n, w, d.y + o.y, 'out'); }
  finish(I, W, w, Math.max(foot + 30, t.y + t.h + 20), items, K.out, tier, pad, 20, { titleAt: [0, 0, 0], notes: [['TIMER', xd + t.w + 12, t.y + t.h + 2, 26]] });
} };
HINTS.LATCH5 = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [['nr', 'np', 'w0', 'w1', 'x0', 'x1', 'x2', 'x3', 'x4'], ['y0', 'c0', 'y1', 'c1', 'y2', 'c2'], ['y3', 'c3', 'y4', 'c4'], range(5).map((i) => `a${i}+d${i}`)], { left: nn('e', 5), right: ['A0', 'A1', 'A2', 'A3', 'A7', 'D0', 'D1', 'D2', 'D3', 'D7', 'in', 'out', 'port', 'clk', 'rst_n', 'sc'], gap: 30 }); } };
HINTS.PORT5 = { custom(I, items, ports, tier, pad) { columns(I, items, ports, tier, pad, [['keys'], ['cells', 'clock']], { right: ['A0', 'A1', 'A2', 'A3', 'A7', 'D0', 'D1', 'D2', 'D3', 'D7', 'in', 'out', 'port', 'clk', 'rst_n', 'sc'], titles: 40, name: (b) => niceName(b.obj).toUpperCase() }); } };
HINTS.CLOCK9 = { custom(I, items, ports, tier, pad) { stack(I, items, ports, tier, pad, [['runsw', 'step', 'rk'], ['osc', 'ng', 'sel', 'ck', 'por', 'rs']], { gap: 50, at: { runsw: 50 } }); } };

/* ---------------------------------------------------------------- the whole board */
const NAMES9 = { screen: 'Screen', score: 'Score', port: 'Controls', core: 'Processor core', mem: 'Which byte of memory?', rom: 'Program: the game itself', ir: 'Instruction register', ctl: 'Control unit', ram: 'Memory: the snake' };
HINTS.SNAKE8 = { custom(I, items, ports, tier, pad) { columns(I, items, ports, tier, pad, [['screen', 'score', 'port'], ['core', 'mem'], ['rom', 'ir', 'ctl'], ['ram']], { titles: 84, gap: 44, top: 40, pad: 50, align: 'rlll', name: (b) => NAMES9[b.name].toUpperCase() }); } };
