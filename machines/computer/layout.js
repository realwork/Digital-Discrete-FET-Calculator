/* ================================================================ the computer's floorplan
   Right: the bus runs down the board, one column to a bit with bit 7 on the left, and everything that talks over it is a
   row hanging on it.  Left: the display and buttons, the display driver and the control unit.  Between them a channel
   carries the control lines to the left edge of their rows. */
const LM = 446, PITCH = 460, CX = 24, BL = 448, DW = LM + 8 * PITCH + 26;   // left margin of a row; width of a column; first part and bus line within it; width of a row
const colX = (i, n = 8) => LM + (n - 1 - i) * PITCH, busX = (i, n = 8) => colX(i, n) + BL;
let QX = 0;                                                          // where a cell's output comes out, from the left of its column
const pinOf = (it, net, dir) => it.pins.find((p) => p.net === net && (!dir || p.dir === dir));
/* the start of a custom block: finds its parts and ports, and makes ports for whatever has to pass through it */
function block(I, items, ports) {
  const W = wires(), by = (n) => { const it = items.find((x) => x.name === n); if (!it) throw new Error(I.type + ' has no ' + n); return it; }, net = (l) => R(I.n(l)), out = [], seen = new Map();
  const bus = (w) => range(w).map((i) => R(I.bind[I.t.ports.some((p) => p.name === 'D') ? 'D' : 'Y'][i]));
  /* a port at (x, y); the same net may have several (a line that goes in at the top and out at the bottom) */
  const port = (n, x, y, dir = 'in', label) => { const q = { net: n, x, y, dir, label: label == null ? (ports.find((p) => p.net === n) || {}).label || '' : label }; out.push(q); return q; };
  const J = (n, pts, a = 1, b = 0) => { W.run(n, pts, !b); if (a) W.dot(n, ...pts[0]); if (b) W.dot(n, ...pts[pts.length - 1]); };   // a: starts on another run of its line, b: ends on one
  return { W, by, net, out, port, J, bus, seen };
}
/* a row of register cells: for each bit its cell, and if it may speak an AND gate and a diode onto the bus.
   Lanes above the cells, from the top: load, clear, out. `dOf(i)` is the line a cell takes its bit from when that is not
   the bus; `down` / `up` say whether its output also leaves at the bottom or the top. */
const ROWH = 122;
function cellRow(I, K, { y = 0, w = 8, n = w, H = ROWH, load, clr, oe, bits = range(w), dBus = true, down, up }) {
  const { W, by, J } = K, D = K.bus(w), yL = y + 5, yC = y + 10, yO = y + 15, yD = y + 20, y0 = y + 25;
  let xl = Infinity, xr = 0;
  for (const i of bits) {
    const f = by('c' + i), x = colX(i, n), xf = x + CX, bx = x + BL, q = f.pins.find((p) => p.dir === 'out'), pin = (k) => y0 + f.pins[k].y; f.x = xf; f.y = y0; QX = CX + f.w + 7;
    if (dBus) J(D[i], [[bx, yD], [xf - 5, yD], [xf - 5, pin(0)], [xf, pin(0)]]);
    J(load, [[xf - 10, yL], [xf - 10, pin(1)], [xf, pin(1)]]);
    if (clr) J(clr, [[xf - 15, yC], [xf - 15, pin(2)], [xf, pin(2)]]); else W.supply(f.pins[2].net, xf, pin(2));
    xl = Math.max(xl === Infinity ? 0 : xl, xf - 10); xr = Math.max(xr, xf - 15);
    const a = K.by && I.items.has('a' + i) && oe ? by('a' + i) : null;
    if (a) {
      const d = by('d' + i), xa = x + QX + 9; a.x = xa; a.y = y0; d.x = xa + a.w; d.y = y0 + a.pins[2].y - 6;
      W.run(q.net, [[xf + f.w, pin(0)], [xa, y0 + a.pins[0].y]]); J(oe, [[xa - 5, yO], [xa - 5, y0 + a.pins[1].y], [xa, y0 + a.pins[1].y]]);
      W.run(D[i], [[d.x + 28, d.y + 6], [bx, d.y + 6]], false); W.dot(D[i], bx, d.y + 6);
    } else if (down || up) W.run(q.net, [[xf + f.w, pin(0)], [x + QX, pin(0)]], false);
    if (down) { J(q.net, [[x + QX, pin(0)], [x + QX, down]]); }
    if (up) { J(q.net, [[x + QX, pin(0)], [x + QX, 0]]); }
  }
  const first = Math.min(...bits), last = Math.max(...bits), xs = colX(first, n) + CX;
  return { yL, yC, yO, yD, y0, xLoad: xs - 10, xClr: xs - 15, xOe: oe ? colX(Math.min(...bits.filter((i) => I.items.has('a' + i))), n) + QX + 4 : 0 };
}
/* the bus lines straight through a block, top to bottom */
function throughBus(K, w, H, n = w, bits = range(w)) { const D = K.bus(w); for (const i of bits) { const x = busX(i, n); K.port(D[i], x, 0, 'in', ''); K.port(D[i], x, H, 'out', ''); K.W.run(D[i], [[x, 0], [x, H]], false); } }
/* the four-bit blocks are wide enough to stand in the way of bus line 4, which goes straight through them */
function passBus4(I, K, H) { const n = R(I.parent.n('W4')), x = busX(4, 4); K.port(n, x, 0, 'in', ''); K.port(n, x, H, 'out', ''); K.W.run(n, [[x, 0], [x, H]], false); }
const lane = (K, net, y, x1, x2) => K.W.run(net, [[x1, y], [x2, y]], false);
const titleAt = (x, y, size = 26) => ({ titleAt: [x, y, size] });

/* ---------------------------------------------------------------- plain registers */
function layReg(out, opt = {}) {
  return (I, items, ports, tier, pad, fz) => {
    const K = block(I, items, ports), H = ROWH, { by, net, port, W, J } = K, ck = by('ck');
    const oe = out ? net('oe') : null, dn = opt.down ? H : 0, r = cellRow(I, K, { H, load: net('load'), clr: net('rst_n'), oe, down: dn, up: opt.up });
    ck.x = 26; ck.y = r.y0 + 8; const yk = ck.y;
    W.run(net('ld'), [[0, yk + ck.pins[0].y], [26, yk + ck.pins[0].y]]); port(net('ld'), 0, yk + ck.pins[0].y); W.run(net('clk'), [[0, yk + ck.pins[1].y], [26, yk + ck.pins[1].y]]); port(net('clk'), 0, yk + ck.pins[1].y);
    W.run(net('load'), [[26 + ck.w, yk + ck.pins[2].y], [26 + ck.w + 6, yk + ck.pins[2].y], [26 + ck.w + 6, r.yL], [r.xLoad, r.yL]], false);
    port(net('rst_n'), 0, r.yC); lane(K, net('rst_n'), r.yC, 0, r.xClr); if (oe) { port(oe, 0, r.yO); lane(K, oe, r.yO, 0, r.xOe); }
    throughBus(K, 8, H);
    for (const i of range(8)) { const q = net('Q' + i), x = colX(i) + QX; if (opt.down) port(q, x, H, 'out'); if (opt.up) port(q, x, 0, 'out'); }
    if (opt.left) opt.left(K, H);
    finish(I, W, DW, opt.H || H, items, K.out, tier, pad, 20, titleAt(0, 0, 0));
  };
}
/* outputs that leave at the left edge: each comes down from its cell to a lane under the row */
const leftLanes = (bits, y0) => (K) => bits.forEach((i, k) => { const q = K.net('Q' + i), x = colX(i) + QX, y = y0 + k * 5; const f = K.by('c' + i), py = f.y + f.pins[3].y; if (!K.W.segs.some((s) => s[5] === nidx(q) && s[0] === x)) K.W.run(q, [[f.x + f.w, py], [x, py]], false); K.J(q, [[x, py], [x, y], [0, y]]); K.port(q, 0, y, 'out'); });
/* rows with lanes underneath are taller, so the bus lines and the block are stretched to match */
function tall(base, H) { return (I, items, ports, tier, pad, fz, lh) => { base(I, items, ports, tier, pad, fz, lh); const L = I.L, h = L.h; for (const q of L.ports) if (q.y === h) q.y = H; for (const s of L.segs) if (s[4] === 1 && s[3] === h) s[3] = H; L.h = H; }; }
HINTS.REGOUT = { custom: tall(layReg(false, { left: leftLanes([7, 6, 5, 4, 3, 2, 1, 0], ROWH + 2) }), ROWH + 44) };
HINTS.REGA8 = { custom: layReg(true, { down: true }) };
HINTS.REGB8 = { custom: layReg(false, { up: true }) };
HINTS.REGIR = { custom: tall(layReg(true, { left: leftLanes([7, 6, 5, 4], ROWH + 2) }), ROWH + 24) };

/* ---------------------------------------------------------------- the adder: a column is an XOR, a full adder and the way to the bus */
HINTS.FA = { bandStart: ['ha2'] };
HINTS.ALU8 = { custom(I, items, ports, tier, pad) {
  const K = block(I, items, ports), { W, by, net, port, J } = K, Y = range(8).map((i) => R(I.bind.Y[i])), fa0 = by('fa0');
  const ySu = 34, yEo = 39, yNz = 44, yc = 54, yS = yc + 80, yA = yc + 86, yX = yc + 92, yf = yc + 102, foot = yf + fa0.h, rowC = (i) => foot + 10 + (i % 2) * 6, rSu = foot + 24, yB = foot + 31, H = foot + 40;
  const su = net('su'), eo = net('eo'), any = net('any');
  for (let i = 0; i < 8; i++) {
    const x = colX(i), X = by('x' + i), f = by('fa' + i), a = by('a' + i), d = by('d' + i), z = by('z' + i), s = net('s' + i), A = net('A' + i), B = net('B' + i), b = net('b' + i), co = net('c' + (i + 1)), ci = i ? net('c' + i) : su;
    X.x = x + 26; X.y = yc; f.x = x + 26; f.y = yf; a.x = x + QX + 16; a.y = yc; d.x = a.x + a.w; d.y = yc + a.pins[2].y - 6; z.x = x + 196; z.y = yc + 30;
    port(A, x + QX, 0); port(B, x + QX, H); const py = (p) => f.y + p.y, pa = pinOf(f, A, 'in'), pb = pinOf(f, b, 'in'), pc = i ? pinOf(f, ci, 'in') : f.pins.filter((p) => p.dir === 'in').find((p) => p.net === su), ps = pinOf(f, s, 'out'), po = pinOf(f, co, 'out'), fr = f.x + f.w;
    W.run(A, [[x + QX, 0], [x + QX, yA], [x + 18, yA], [x + 18, py(pa)], [f.x, py(pa)]]);
    W.run(B, [[x + QX, H], [x + QX, yB], [x + 6, yB], [x + 6, yc + X.pins[0].y], [X.x, yc + X.pins[0].y]]);
    J(su, [[x + 14, ySu], [x + 14, yc + X.pins[1].y], [X.x, yc + X.pins[1].y]]);
    W.run(b, [[X.x + X.w, yc + X.pins[2].y], [X.x + X.w + 6, yc + X.pins[2].y], [X.x + X.w + 6, yX], [x + 12, yX], [x + 12, py(pb)], [f.x, py(pb)]]);
    W.run(s, [[fr, py(ps)], [fr + 6, py(ps)], [fr + 6, yS], [a.x - 8, yS], [a.x - 8, yc + a.pins[0].y], [a.x, yc + a.pins[0].y]]);
    J(s, [[a.x - 8, yS], [z.x - 6, yS], [z.x - 6, z.y + 6], [z.x, z.y + 6]]); W.run(any, [[z.x + 28, z.y + 6], [z.x + 33, z.y + 6], [z.x + 33, yNz]], false); W.dot(any, z.x + 33, yNz);
    J(eo, [[a.x - 4, yEo], [a.x - 4, yc + a.pins[1].y], [a.x, yc + a.pins[1].y]]);
    W.run(Y[i], [[d.x + 28, d.y + 6], [x + BL, d.y + 6]], false); W.dot(Y[i], x + BL, d.y + 6);
    if (i < 7) W.run(co, [[fr, py(po)], [fr + 13, py(po)], [fr + 13, rowC(i)], [colX(i + 1) + 18, rowC(i)], [colX(i + 1) + 18, yf + pinOf(by('fa' + (i + 1)), co, 'in').y], [f.x - PITCH, yf + pinOf(by('fa' + (i + 1)), co, 'in').y]]);
    if (!i) J(su, [[LM - 12, ySu], [LM - 12, rSu], [x + 18, rSu], [x + 18, py(pc)], [f.x, py(pc)]]);
  }
  // the flags, in the margin: the last carry comes in from the 128s column, "any bit is 1" along the diodes' line
  const F = by('flags'), c8 = net('c8'), f7 = by('fa7'), po = pinOf(f7, c8, 'out'), pd = by('pdz'), fr = f7.x + f7.w; F.x = 16; F.y = yf + 120;
  const fp = (n, dir) => F.y + pinOf(F, n, dir).y, xl = 8;
  W.run(c8, [[fr, yf + po.y], [fr + 13, yf + po.y], [fr + 13, rowC(7)], [xl + 4, rowC(7)], [xl + 4, fp(c8)], [F.x, fp(c8)]]);
  pd.x = 330; pd.y = yNz + 20; lane(K, any, yNz, 324, colX(0) + 196 + 33); J(any, [[324, yNz], [324, pd.y + 5], [pd.x, pd.y + 5]]); const yt = yf + 20; J(any, [[324, pd.y + 5], [324, yt], [xl, yt], [xl, fp(any)], [F.x, fp(any)]]);
  const inL = [[net('fi'), 0], [net('clk'), 1], [net('rst_n'), 2]]; for (const [n] of inL) { port(n, 0, fp(n)); W.run(n, [[0, fp(n)], [F.x, fp(n)]]); }
  [['C', 0], ['Z', 1]].forEach(([l, k]) => { const n = net(l), y = fp(n, 'out'), y2 = F.y + F.h + 10 + k * 6, xr = F.x + F.w + 5 + (1 - k) * 5; W.run(n, [[F.x + F.w, y], [xr, y], [xr, y2], [0, y2]], false); port(n, 0, y2, 'out'); });
  port(su, 0, ySu); lane(K, su, ySu, 0, colX(0) + 14); port(eo, 0, yEo); lane(K, eo, yEo, 0, by('a0').x - 4);
  throughBus(K, 8, H); finish(I, W, DW, H, items, K.out, tier, pad, 22, titleAt(0, 0, 0));
} };

/* ---------------------------------------------------------------- program counter and address register: four bits, on the right half of the bus */
HINTS.PC4 = { custom(I, items, ports, tier, pad) {
  const K = block(I, items, ports), { W, by, net, port, J } = K, n = 4, D = K.bus(4), r = cellRow(I, K, { w: 4, load: net('load'), clr: net('rst_n'), oe: net('oe'), dBus: false }), jn = net('jp_n'), jp = net('jp');
  // under the cells the half adders, "plus one"; under those the selectors, "that, or the bus?"
  const yQ = ROWH + 4, yXl = ROWH + 10, y2 = ROWH + 18, h0 = by('ha0'), rowK = (i) => y2 + h0.h + 7 + (i % 2) * 6, yN = y2 + h0.h + 21, yJn = yN + 6, yJ = yN + 11, y3 = yN + 19, yBus = y3 + by('s0').h + 7, H = yBus + 12;
  for (let i = 0; i < 4; i++) {
    const x = colX(i, n), c = by('c' + i), ha = by('ha' + i), M = by('s' + i), q = net('Q' + i), k = i ? net('k' + i) : R('VDD'), nn = net('n' + i), xi = net('x' + i), hx = x + 60, hr = hx + ha.w, Mx = x + 122, hp = (nt, d) => y2 + pinOf(ha, nt, d).y, mp = (nt, d = 'in') => y3 + pinOf(M, nt, d).y;
    ha.x = hx; ha.y = y2; M.x = Mx; M.y = y3;
    J(q, [[x + QX, r.y0 + c.pins[0].y], [x + QX, yQ], [x + 48, yQ], [x + 48, hp(q, 'in')], [hx, hp(q, 'in')]]);
    if (!i) W.supply(k, hx, hp(k, 'in'));
    if (i < 3) { const co = net('k' + (i + 1)), nx = by('ha' + (i + 1)), yb = y2 + pinOf(nx, co, 'in').y, yo = hp(co, 'out'); W.run(co, [[hr, yo], [hr + 12, yo], [hr + 12, rowK(i)], [x - PITCH + 42, rowK(i)], [x - PITCH + 42, yb], [x - PITCH + 60, yb]]); }
    W.run(nn, [[hr, hp(nn, 'out')], [hr + 6, hp(nn, 'out')], [hr + 6, yN], [Mx - 18, yN], [Mx - 18, mp(nn)], [Mx, mp(nn)]]);
    J(jn, [[Mx - 13, yJn], [Mx - 13, mp(jn)], [Mx, mp(jn)]]); J(jp, [[Mx - 8, yJ], [Mx - 8, mp(jp)], [Mx, mp(jp)]]);
    J(D[i], [[x + BL, yBus], [Mx - 23, yBus], [Mx - 23, mp(D[i])], [Mx, mp(D[i])]]);
    const mr = Mx + M.w; W.run(xi, [[mr, mp(xi, 'out')], [mr + 6, mp(xi, 'out')], [mr + 6, yXl], [x + CX - 5, yXl], [x + CX - 5, r.y0 + c.pins[0].y], [x + CX, r.y0 + c.pins[0].y]]);
  }
  // the margin: OR and AND make the load clock, NOT turns "jump" over for the selectors
  const or = by('or'), ck = by('ck'), nj = by('nj'), yo = y2 + 22, ci = net('ci'), clk = net('clk'), pinY = (g, k) => g.y + g.pins[k].y; or.x = 40; or.y = yo; ck.x = 176; ck.y = yo + or.pins[2].y - ck.pins[0].y; nj.x = 40; nj.y = yo + 104;
  port(ci, 0, pinY(or, 0)); W.run(ci, [[0, pinY(or, 0)], [40, pinY(or, 0)]]); port(jp, 0, yJ); lane(K, jp, yJ, 0, by('s0').x - 8);
  J(jp, [[22, yJ], [22, pinY(or, 1)], [40, pinY(or, 1)]]); J(jp, [[22, pinY(nj, 0)], [40, pinY(nj, 0)]]);
  W.run(jn, [[40 + nj.w, pinY(nj, 1)], [40 + nj.w + 6, pinY(nj, 1)], [40 + nj.w + 6, yJn], [by('s0').x - 13, yJn]], false);
  W.run(net('ld'), [[40 + or.w, pinY(or, 2)], [176, pinY(ck, 0)]]); port(clk, 0, yo + 88); W.run(clk, [[0, yo + 88], [166, yo + 88], [166, pinY(ck, 1)], [176, pinY(ck, 1)]]);
  W.run(net('load'), [[176 + ck.w, pinY(ck, 2)], [176 + ck.w + 6, pinY(ck, 2)], [176 + ck.w + 6, r.yL], [r.xLoad, r.yL]], false);
  port(net('rst_n'), 0, r.yC); lane(K, net('rst_n'), r.yC, 0, r.xClr); port(net('oe'), 0, r.yO); lane(K, net('oe'), r.yO, 0, r.xOe);
  throughBus(K, 4, H, 4); passBus4(I, K, H); finish(I, W, LM + 4 * PITCH + 26, H, items, K.out, tier, pad, 20, titleAt(0, 0, 0));
} };
HINTS.MAR4 = { custom(I, items, ports, tier, pad) {
  const K = block(I, items, ports), { W, by, net, port, J } = K, D = K.bus(4), r = cellRow(I, K, { w: 4, load: net('load'), clr: net('rst_n') });
  const run = net('run'), prog = net('prog'), yQ = ROWH + 4, yR = ROWH + 10, yP = ROWH + 15, y2 = ROWH + 24, M0 = by('s0'), foot = y2 + Math.max(M0.h, by('sw0').h + 20), H = foot + 10;
  for (let i = 0; i < 4; i++) {
    const x = colX(i, 4), c = by('c' + i), M = by('s' + i), S = by('sw' + i), q = net('q' + i), w = net('w' + i), A = net('A' + i); S.x = x + 4; S.y = y2 + 20; M.x = x + 173; M.y = y2; const mp = (n, d = 'in') => y2 + pinOf(M, n, d).y, sr = S.x + S.w, sy = S.y + S.pins[0].y;
    W.run(q, [[c.x + c.w, r.y0 + c.pins[0].y], [x + QX, r.y0 + c.pins[0].y], [x + QX, yQ], [M.x - 17, yQ], [M.x - 17, mp(q)], [M.x, mp(q)]]);
    W.run(w, [[sr, sy], [sr + 3, sy], [sr + 3, mp(w)], [M.x, mp(w)]]);
    J(run, [[M.x - 12, yR], [M.x - 12, mp(run)], [M.x, mp(run)]]); J(prog, [[M.x - 7, yP], [M.x - 7, mp(prog)], [M.x, mp(prog)]]);
    W.run(A, [[M.x + M.w, mp(A, 'out')], [M.x + M.w + 6, mp(A, 'out')], [M.x + M.w + 6, H]], false); port(A, M.x + M.w + 6, H, 'out');
  }
  const ck = by('ck'); ck.x = 26; ck.y = r.y0 + 8; for (const [l, k] of [['ld', 0], ['clk', 1]]) { port(net(l), 0, ck.y + ck.pins[k].y); W.run(net(l), [[0, ck.y + ck.pins[k].y], [26, ck.y + ck.pins[k].y]]); }
  W.run(net('load'), [[26 + ck.w, ck.y + ck.pins[2].y], [26 + ck.w + 6, ck.y + ck.pins[2].y], [26 + ck.w + 6, r.yL], [r.xLoad, r.yL]], false); port(net('rst_n'), 0, r.yC); lane(K, net('rst_n'), r.yC, 0, r.xClr);
  port(run, 0, yR); lane(K, run, yR, 0, by('s0').x - 12); port(prog, 0, yP); lane(K, prog, yP, 0, by('s0').x - 7);
  throughBus(K, 4, H, 4); passBus4(I, K, H); finish(I, W, LM + 4 * PITCH + 26, H, items, K.out, tier, pad, 20, Object.assign(titleAt(0, 0, 0), { notes: [['ADDRESS SWITCHES', 26, y2 + 96, 44]] }));
} };

/* ---------------------------------------------------------------- memory */
const AL = (k) => 12 + k * 5, XRO = 197, XWP = 306;                    // in the margin: the address lines (3, not 3, 2, not 2, …), then "memory out" and the write pulse
const lineOf = (i, inv) => AL((3 - i) * 2 + (inv ? 1 : 0));
HINTS.WORD8 = { custom(I, items, ports, tier, pad) {
  const K = block(I, items, ports), { W, by, net, port, J } = K, H = ROWH, k = +I.name.slice(1), row = net('row'), ro = net('ro'), wp = net('wp'), sel = by('sel'), rd = by('rd'), wr = by('wr');
  const r = cellRow(I, K, { load: net('write'), oe: net('read') }), y0 = r.y0;
  const pass = (n, x, end, to = 15) => { if (k > to) return; port(n, x, 0, 'in', ''); if (k < to) port(n, x, H, 'out', ''); W.run(n, [[x, 0], [x, k < to ? H : end]], false); };   // down to the last row that needs the line
  for (let i = 0; i < 4; i++) for (const inv of [0, 1]) { const n = R(I.bind[inv ? 'An' : 'A'][i]), x = lineOf(i, inv); pass(n, x, y0 + sel.pins[i].y, 15 - (inv ? 1 << i : 0)); }
  for (const [n, x] of [[ro, XRO], [wp, XWP]]) pass(n, x, y0 + 9.5);
  sel.x = 62; sel.y = y0; rd.x = 206; rd.y = y0; wr.x = 318; wr.y = y0;
  for (let i = 0; i < 4; i++) { const p = sel.pins[i], x = lineOf(i, !((k >> i) & 1)); J(p.net, [[x, y0 + p.y], [62, y0 + p.y]]); }
  const so = sel.pins[4], xs = 62 + sel.w + 3; W.run(row, [[62 + sel.w, y0 + so.y], [xs, y0 + so.y], [xs, y0 + rd.pins[0].y], [206, y0 + rd.pins[0].y]]); J(row, [[xs, y0 + rd.pins[0].y], [xs, r.yD], [312, r.yD], [312, y0 + wr.pins[0].y], [318, y0 + wr.pins[0].y]]);
  J(ro, [[XRO, y0 + rd.pins[1].y], [206, y0 + rd.pins[1].y]]); J(wp, [[XWP, y0 + wr.pins[1].y], [318, y0 + wr.pins[1].y]]);
  W.run(net('read'), [[206 + rd.w, y0 + rd.pins[2].y], [302, y0 + rd.pins[2].y], [302, r.yO], [r.xOe, r.yO]], false); W.run(net('write'), [[318 + wr.w, y0 + wr.pins[2].y], [318 + wr.w + 5, y0 + wr.pins[2].y], [318 + wr.w + 5, r.yL], [r.xLoad, r.yL]], false);
  throughBus(K, 8, H); finish(I, W, DW, H, items, K.out, tier, pad, 17, { titleAt: [0, 0, 0], notes: [['ADDRESS ' + k, 206, H - 12, 19], [k.toString(2).padStart(4, '0'), 316, H - 12, 19, 'left', 600]] });
} };
HINTS.RAM16 = { custom(I, items, ports, tier, pad) {
  const K = block(I, items, ports), { W, by, net, port, J } = K, D = K.bus(8), G = 5, notes = [];
  const yA = (i) => 8 + (3 - i) * 5, yn = 62, yOut = 34, top = 150;
  // the address comes down from the address register on the right, runs to the margin, and each bit is also turned over
  for (let i = 0; i < 4; i++) {
    const A = net('A' + i), An = net('An' + i), g = by('n' + i), px = DW - (LM + 4 * PITCH + 26) + colX(i, 4) + 173 + 261 + 6, xt = lineOf(i, 0), xn = lineOf(i, 1); g.x = 72 + (3 - i) * 92; g.y = yn; port(A, px, 0);
    W.run(A, [[px, 0], [px, yA(i)], [xt, yA(i)], [xt, top]], false); J(A, [[g.x - 6, yA(i)], [g.x - 6, yn + g.pins[0].y], [g.x, yn + g.pins[0].y]]);
    W.run(An, [[g.x + g.w, yn + g.pins[1].y], [g.x + g.w + 3, yn + g.pins[1].y], [g.x + g.w + 3, yOut + i * 5], [xn, yOut + i * 5], [xn, top]], false);
  }
  // the write pulse: "memory in" while the clock is high, or the WRITE button
  const w1 = by('w1'), w2 = by('w2'), ri = net('ri'), clk = net('clk'), pw = net('pw'), cw = net('cw'), wp = net('wp'), ro = net('ro'), x1 = LM + 60, x2 = x1 + 120; w1.x = x1; w1.y = yn; w2.x = x2; w2.y = yn;
  const low = [[ro, 126], [ri, 131], [clk, 136], [pw, 141]]; for (const [n, y] of low) port(n, 0, y);
  W.run(ro, [[0, 126], [XRO, 126], [XRO, top]], false); lane(K, wp, 146, XWP, x2 + w2.w + 6);
  W.run(ri, [[0, 131], [x1 - 6, 131], [x1 - 6, yn + w1.pins[0].y], [x1, yn + w1.pins[0].y]]); W.run(clk, [[0, 136], [x1 - 11, 136], [x1 - 11, yn + w1.pins[1].y], [x1, yn + w1.pins[1].y]]);
  W.run(cw, [[x1 + w1.w, yn + w1.pins[2].y], [x2 - 13, yn + w1.pins[2].y], [x2 - 13, w2.y + w2.pins[0].y], [x2, w2.y + w2.pins[0].y]]); W.run(pw, [[0, 141], [x2 - 8, 141], [x2 - 8, w2.y + w2.pins[1].y], [x2, w2.y + w2.pins[1].y]]);
  W.run(wp, [[x2 + w2.w, w2.y + w2.pins[2].y], [x2 + w2.w + 6, w2.y + w2.pins[2].y], [x2 + w2.w + 6, 146]], false); W.dot(wp, x2 + w2.w + 6, 146); J(wp, [[XWP, 146], [XWP, top]]);
  for (let k = 0; k < 16; k++) { const m = by('m' + k); m.x = 0; m.y = top + k * (ROWH + G); m.inset = 1; if (k) for (const q of m.pins) if (q.y === 0) W.run(q.net, [[q.x, m.y - G], [q.x, m.y]], false); }
  const H = top + 16 * (ROWH + G) - G + 10;
  D.forEach((n, i) => { const x = busX(i); port(n, x, 0, 'in', ''); port(n, x, H, 'out', ''); W.run(n, [[x, 0], [x, top]], false); W.run(n, [[x, H - 10], [x, H]], false); });
  finish(I, W, DW, H, items, K.out, tier, pad, 22, titleAt(0, 0, 0));
} };
HINTS.DATASW = { custom(I, items, ports, tier, pad) {
  const K = block(I, items, ports), { W, by, net, port, J } = K, D = range(8).map((i) => R(I.bind.Y[i])), pr = net('prog'), yP = 12, H = 186;
  for (let i = 0; i < 8; i++) {
    const x = colX(i), s = by('sw' + i), a = by('a' + i), d = by('d' + i), w = net('w' + i), bx = x + BL; s.x = x + 34; s.y = 20; a.x = x + QX + 9; a.y = 64; d.x = a.x + a.w; d.y = a.y + a.pins[2].y - 6; const sy = s.y + s.pins[0].y;
    W.run(w, [[s.x + s.w, sy], [a.x - 12, sy], [a.x - 12, a.y + a.pins[0].y], [a.x, a.y + a.pins[0].y]]); J(pr, [[a.x - 6, yP], [a.x - 6, a.y + a.pins[1].y], [a.x, a.y + a.pins[1].y]]);
    W.run(D[i], [[d.x + 28, d.y + 6], [bx, d.y + 6], [bx, 0]], false); port(D[i], bx, 0, 'out', '');
  }
  port(pr, 0, yP); lane(K, pr, yP, 0, by('a0').x - 6); finish(I, W, DW, H, items, K.out, tier, pad, 20, titleAt(0, 0, 0));
} };
HINTS.BUSEND = { custom(I, items, ports, tier, pad) {
  const K = block(I, items, ports), { W, by, port, J } = K, D = K.bus(8), H = 150, yl = H - 14;
  for (let i = 0; i < 8; i++) { const x = colX(i), l = by('l' + i), p = by('pd' + i); l.x = x + 170; l.y = 8; p.x = x + 350; p.y = 60; port(D[i], x + BL, H, 'in', ''); W.run(D[i], [[x + BL, H], [x + BL, yl], [l.x - 8, yl], [l.x - 8, l.y + l.pins[0].y], [l.x, l.y + l.pins[0].y]]); J(D[i], [[p.x - 6, yl], [p.x - 6, p.y + 5], [p.x, p.y + 5]]); }
  finish(I, W, DW, H, items, K.out, tier, pad, 20, titleAt(0, 0, 0));
} };

/* ---------------------------------------------------------------- the left side */
HINTS.DIGITS3 = { custom(I, items, ports, tier, pad) {
  const K = block(I, items, ports), { W, by, port } = K, l0 = by('led2'), top = 54, foot = top + l0.h + 10, X0 = 60; let k = 0;
  [2, 1, 0].forEach((i, c) => { const l = by('led' + i); l.x = X0 + c * (l.w + 62); l.y = top; });
  const Wd = by('led0').x + l0.w + 34;
  for (const i of [0, 1, 2]) { const l = by('led' + i); for (let j = 6; j >= 0; j--) { const p = l.pins[j], y = foot + k * 5, x = l.x - 8 - (6 - j) * 5; k++; W.run(p.net, [[Wd, y], [x, y], [x, l.y + p.y], [l.x, l.y + p.y]]); port(p.net, Wd, y); } }
  finish(I, W, Wd, foot + 21 * 5 + 8, items, K.out, tier, pad, 22);
} };
/* two rows of parts with a channel between them: every line has its own lane across the channel, and goes up or down
   from there to its pins.  A port sits on the edge at its line's lane. */
function twoRows(I, items, ports, tier, pad, top, bottom, edge, more) {
  const K = block(I, items, ports), { W, by } = K, x0 = 40, y0 = 34, h1 = Math.max(...top.map((n) => by(n).h)), order = [], at = new Map(), ends = []; let right = 0;
  const put = (names, y, align) => { let x = x0; for (const n of names) { const it = by(n), L = it.pins.filter((p) => p.x === 0 && !isSup(p.net)), Rr = it.pins.filter((p) => p.x > 0 && !isSup(p.net)); x += L.length * 5 + 9; it.x = x; it.y = y + (align ? h1 - it.h : 0);
    L.forEach((p, k) => ends.push([p, it, it.x - 6 - k * 5])); Rr.forEach((p, k) => ends.push([p, it, it.x + it.w + 6 + k * 5])); for (const p of it.pins) if (isSup(p.net)) W.supply(p.net, it.x + p.x, it.y + p.y); x += it.w + Rr.length * 5 + 9; right = Math.max(right, x); } };
  const nets = [...new Set([...top, ...bottom].flatMap((n) => by(n).pins.map((p) => p.net)).filter((n) => !isSup(n)))]; nets.forEach((n, k) => at.set(n, y0 + h1 + 12 + k * 5));
  put(top, y0, true); put(bottom, y0 + h1 + 12 + nets.length * 5 + 12, false); const w = right + 20;
  for (const n of nets) { const e = ends.filter(([p]) => p.net === n), xs = e.map((q) => q[2]), y = at.get(n), side = edge[I.t.ports ? (ports.find((p) => p.net === n) || {}).label : '']; let a = Math.min(...xs), b = Math.max(...xs); if (ports.some((p) => p.net === n)) { K.port(n, w, y, ports.find((p) => p.net === n).dir); b = w; }
    if (b > a) W.run(n, [[a, y], [b, y]], false); for (const [p, it, x] of e) { const py = it.y + p.y; W.segs.push([x, y, x, py, 1, nidx(n), 1], [x, py, it.x + p.x, py, 0, nidx(n), 2]); W.vias.push([x, y, nidx(n)], [x, py, nidx(n)]); } }
  const H = y0 + h1 + 12 + nets.length * 5 + 12 + Math.max(...bottom.map((n) => by(n).h)) + 14; finish(I, W, w, H, items, K.out, tier, pad, 22, Object.assign({ titleAt: [0, 0, 0] }, more));
}
HINTS.CLOCK8 = { custom(I, items, ports, tier, pad) { twoRows(I, items, ports, tier, pad, ['runsw', 'step', 'rk', 'ps', 'wk'], ['osc', 'ng', 'sel', 'nh', 'ck', 'por', 'rs', 'np', 'deb', 'wa'], {}); } };
HINTS.FIX3 = { col: { n0: 1, n1: 1, n2: 1, n3: 1, o1: 2, o2: 2, a5: 2, a3: 2, a2: 2, a1: 3, a4: 3, a6: 3, a7: 3, y3: 4, y2: 4, y1: 4, y0: 4 }, bands: 1 };
HINTS.TODEC = { bands: 1, col: { c1: 1, c2: 1, c3: 1, c4: 1, c6: 2, c5: 2, c7: 2 } };
HINTS.SHOW8 = { bands: 1, col: { bcd: 1, zeros: 2, d2: 2, d1: 2, d0: 2 } };
HINTS.STEPPER = { col: { t0: 1, c1: 2, c2: 2, c3: 2, c4: 2, r0: 3, r1: 3, r2: 3, r3: 3, r4: 3 } };
HINTS.CTLROM = { matrix: true };

/* ---------------------------------------------------------------- the whole board */
const TABLE = [['LDA n', 'A = the byte at address n'], ['ADD n', 'A = A + the byte at n'], ['SUB n', 'A = A − the byte at n'], ['STA n', 'the byte at n = A'], ['LDI n', 'A = n'], ['JMP n', 'go on from address n'], ['JC n', 'jump if the last sum carried'], ['JZ n', 'jump if the last answer was 0'], ['OUT', 'show A on the display'], ['HLT', 'stop']];
HINTS.TINY8 = { custom(I, items, ports, tier, pad) {
  const K = block(I, items, ports), { W, by, J } = K, TS = 68, G = 26 + TS, rows = ['bus', 'out', 'rega', 'alu', 'regb', 'ir', 'pc', 'mar', 'ram', 'data'].map(by), side = ['digits', 'clock', 'show', 'ctl'].map(by), name = (b) => NAMES8[b.name].toUpperCase();
  // the left side: every block against the channel, with room above it for the lines that go round to its left edge
  const sideW = Math.max(...side.map((b) => b.w)), xC = pad + 60 + sideW; let y = 60; const lanes = new Map();
  const leftIn = (b) => b.pins.filter((p) => p.x === 0 && p.dir === 'in');
  for (const b of side) { const L = leftIn(b), k = L.length; b.x = xC - b.w; y += k * 5 + 12 + TS; b.y = y; L.sort((p, q) => p.y - q.y).forEach((p, j) => lanes.set(p, { y: b.y - 8 - j * 5, x: b.x - 10 - j * 5 })); y += b.h + 26; }
  const sideH = y;
  // what comes out at the right of the side blocks, and at which height; the rows are nudged until none meets a line there
  const nets = new Map(), use = (n, e) => { if (!nets.has(n)) nets.set(n, []); nets.get(n).push(e); }, taken = [];
  for (const b of side) { for (const p of b.pins) if (p.x === b.w) { use(p.net, { y: b.y + p.y, side: 'L', x: b.x + b.w }); taken.push([b.y + p.y, p.net]); } for (const p of leftIn(b)) { const l = lanes.get(p); use(p.net, { y: l.y, side: 'L', lane: l, to: [b.x, b.y + p.y] }); taken.push([l.y, p.net]); } }
  y = 60 + TS; const hit = (b, y0) => b.pins.some((p) => p.x === 0 && taken.some(([t, n]) => n !== p.net && Math.abs(t - y0 - p.y) < 4.4));
  for (const b of rows) { let t = 0; while (hit(b, y) && t++ < 500) y += 0.5; b.y = y; y += b.h + G; }
  // one track each, sharing where they do not overlap
  const tr = []; for (const b of rows) for (const p of b.pins) if (p.x === 0) use(p.net, { y: b.y + p.y, side: 'R', b });
  const list = [...nets].map(([n, es]) => ({ n, es, y0: Math.min(...es.map((e) => e.y)), y1: Math.max(...es.map((e) => e.y)) })).sort((a, b) => a.y0 - b.y0 || b.y1 - a.y1);
  for (const q of list) { let t = tr.findIndex((e) => e + 7 < q.y0); if (t < 0) t = tr.push(0) - 1; tr[t] = q.y1; q.t = t; }
  const X0 = xC + 14, xD = X0 + tr.length * 5 + 14;
  for (const b of rows) b.x = b.w < DW ? xD + DW - b.w : xD;
  for (const q of list) {
    const x = X0 + q.t * 5; if (q.y1 > q.y0) W.segs.push([x, q.y0, x, q.y1, 1, nidx(q.n), 1]);
    for (const e of q.es) {
      if (e.side === 'R') W.segs.push([x, e.y, e.b.x, e.y, 0, nidx(q.n), 2]);
      else if (e.lane) W.run(q.n, [[x, e.y], [e.lane.x, e.y], [e.lane.x, e.to[1]], [e.to[0], e.to[1]]]);
      else W.segs.push([e.x, e.y, x, e.y, 0, nidx(q.n), 0]);
      W.dot(q.n, x, e.y);
    }
  }
  // from row to row: the bus, and A, B and the address
  for (let k = 0; k < rows.length; k++) for (const p of rows[k].pins) if (p.y === rows[k].h) {
    const x = rows[k].x + p.x, y0 = rows[k].y + p.y, nxt = rows.slice(k + 1).find((b) => b.pins.some((q) => q.y === 0 && q.net === p.net && Math.abs(b.x + q.x - x) < 0.6));
    if (nxt) W.run(p.net, [[x, y0], [x, nxt.y]], false); else log1('no row below for ' + p.net);
  }
  const H = Math.max(y - G + 40, sideH + 20), notes = [], tx = pad + 60;
  for (const b of rows) notes.push([name(b), b.x + 8, b.y - 14, TS]); for (const b of side) notes.push([name(b), b.x + 8, b.y - 14 - leftIn(b).length * 5, TS]);
  notes.push(['WHAT THE INSTRUCTIONS DO', tx, 250, 60]); TABLE.forEach(([a, b], k) => { notes.push([a, tx, 340 + k * 76, 58], [b, tx + 220, 340 + k * 76, 52, 'left', 600]); });
  finish(I, W, xD + DW + pad, H, items, K.out, tier, pad, 80, { notes, titles: TS });
} };
const NAMES8 = { bus: 'Bus, in binary', out: 'Display register', rega: 'Register A', alu: 'Adder', regb: 'Register B', ir: 'Instruction register', pc: 'Program counter', mar: 'Address register', ram: 'Memory, in binary', data: 'Data switches, in binary', digits: 'Display, in decimal', clock: 'Clock and buttons', show: 'Display driver: binary to decimal', ctl: 'Control unit' };
const log1 = (t) => console.warn(t);
