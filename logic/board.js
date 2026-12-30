/* board.js: the whole logic-gate calculator as one giant board.
   Every gate is its CMOS transistor pairs (P over N) with the gate's symbol silkscreened around them;
   every building block, unit and section gets a silkscreen outline around its parts, nested up to the
   whole calculator.  Traces: horizontal runs on the top copper, vertical runs on the bottom copper, vias
   where they meet.  It is laid out from the same module tree the simulator runs. */
const TPITCH = 12;
const TIERFONT = { 2: 7, 3: 11, 4: 22, 5: 36, 6: 56 };
const PADT = { 2: 7, 3: 12, 4: 20, 5: 34, 6: 48 };
const VALS = MC.sim.val;
const nidx = (n) => { if (n == null) return -1; const i = MC.sim.idx(R(n)); return i === undefined ? -1 : i; };
const vOf = (i) => (i < 0 ? 2 : VALS[i]);
const leavesOf = (e) => (typeof e === 'string' ? [e] : e[1].flatMap(leavesOf));

/* ---------------------------------------------------------------- one gate: SOT-23 transistors, wired, inside its symbol
   Bands from the top: inputs (top copper) · 5 V rail · P row · stage nodes · N row · 0 V rail.
   Each column is a P/N pair sharing one gate line (bottom copper, via from its input or node).
   Pads: P has gate + source on top, drain below; N has drain on top, gate + source below.
   Series transistors chain drain to source; parallel ones share both nodes. */
const GP = 12;
function gateGeo(p) {
  const n = p.ins.length, b = kindBase(p.kind), stages = gateStages(p.kind, n);
  const ins = p.ins.map(nidx), out = nidx(p.out);
  const yIn = (k) => 5 + k * 4.5, yV = yIn(n - 1) + 6.5, py = yV + 7.5, yOut = py + 12, yM1 = yOut - 4, yM2 = yOut + 4, ny = yOut + 12, yG = ny + 7.5, h = Math.max(yG + 7, 2 * yOut);   // outline centred on the output node, so the tip meets the output trace
  const nodeY = { y: yOut, m: yM1, an: yM1, bn: yM2 };
  const nodeSrc = (nm) => (nm === 'y' ? [out, 0] : nm === 'm' ? (b === 'BUF' ? [ins[0], 1] : [out, 1]) : nm === 'an' ? [ins[0], 1] : nm === 'bn' ? [ins[1], 1] : [-2, 0]);
  const leafSrc = (l) => { const k = 'abcdef'.indexOf(l); return l.length === 1 && k >= 0 ? [ins[k], 0] : nodeSrc(l); };
  const x0 = 6, inset = b === 'XOR' ? 15 : b === 'OR' || b === 'NOR' ? 11 : 4;
  const cols = []; let j = 0;
  const st = stages.map((sg) => { const ls = leavesOf(sg.expr), cs = ls.map((l) => ({ leaf: l, x: x0 + inset + 9 + (j++) * GP, s: leafSrc(l) })); cols.push(...cs); return { ...sg, cs }; });
  const segs = [], vias = [], seg = (x1, y1, x2, y2, src) => segs.push([x1, y1, x2, y2, x1 === x2 ? 1 : 0, src[0], src[1]]);
  const VDD = [0, 0], GND = [1, 0], INT = [-2, 0];
  const pad = (c, row, top) => (row === 'P' ? (top ? { x: c.x + 2.6, y: py - 4.6 } : { x: c.x, y: py + 4.6 }) : (top ? { x: c.x, y: ny - 4.6 } : { x: c.x + 2.6, y: ny + 4.6 }));
  const lineX = new Map();   // line y -> [xs] for extents
  const touch = (y, x, src) => { if (!lineX.has(y)) lineX.set(y, { xs: [], src }); lineX.get(y).xs.push(x); };
  const conn = (pd, T, top) => {
    if (T.line != null) { seg(pd.x, pd.y, pd.x, T.line, T.src); touch(T.line, pd.x, T.src); return; }
    const ly = top ? T.yt : T.yb;
    seg(pd.x, pd.y, pd.x, ly, INT); seg(pd.x, ly, T.gx, ly, INT);
  };
  const wire = (e, cs, T, B, row) => {
    if (typeof e === 'string') { conn(pad(cs[0], row, true), T, true); conn(pad(cs[0], row, false), B, false); return; }
    let k = 0;
    const parts = e[1].map((kd) => { const m = leavesOf(kd).length, sl = cs.slice(k, k + m); k += m; return [kd, sl]; });
    if (e[0] === 'P') { for (const [kd, sl] of parts) wire(kd, sl, T, B, row); return; }
    let top = T;
    parts.forEach(([kd, sl], i) => {
      let bot = B;
      if (i < parts.length - 1) { const rc = row === 'P' ? py : ny, gx = sl[sl.length - 1].x + 7.2; bot = { gx, yt: rc - 6.2, yb: rc + 6.2 }; seg(gx, rc - 6.2, gx, rc + 6.2, INT); }
      wire(kd, sl, top, bot, row); top = bot;
    });
  };
  for (const sg of st) {
    const ny_ = nodeY[sg.out], src = nodeSrc(sg.out);
    wire(sg.expr, sg.cs, { line: ny_, src }, { line: yG, src: GND }, 'N');
    wire(dualOf(sg.expr), sg.cs, { line: yV, src: VDD }, { line: ny_, src }, 'P');
  }
  const cx1 = cols[cols.length - 1].x + 8;
  let bodyEnd;
  if (b === 'NOT' || b === 'BUF') bodyEnd = cx1 + 10 + h * 0.5;
  else if (b === 'AND' || b === 'NAND') bodyEnd = cx1 + h / 2;
  else bodyEnd = cx1 + h * 0.48;
  const inv = b === 'NAND' || b === 'NOR' || b === 'NOT';
  const w = Math.round(bodyEnd + (inv ? 6 : 0) + 6);
  // gate lines: from the input band (or a stage node) down past both transistors, with stubs to the gate pads
  const inReach = new Map();
  for (const c of cols) {
    const gxl = c.x - 6.5, k = 'abcdef'.indexOf(c.leaf), fromY = c.leaf.length === 1 && k >= 0 ? yIn(k) : nodeY[c.leaf];
    seg(gxl, Math.min(fromY, py - 3.6), gxl, ny + 3.6, c.s); vias.push([gxl, fromY, c.s[0], c.s[1]]);
    seg(gxl, py - 3.6, c.x - 2.6, py - 3.6, c.s); seg(gxl, ny + 3.6, c.x - 2.6, ny + 3.6, c.s);
    if (c.leaf.length === 1 && k >= 0) inReach.set(k, Math.max(inReach.get(k) || 0, gxl)); else touch(fromY, gxl, c.s);
  }
  for (const [k, xr] of inReach) seg(0, yIn(k), xr, yIn(k), [ins[k], 0]);
  // rails and stage nodes as horizontal lines over what they connect
  touch(yOut, w, [out, 0]);
  for (const [y, L] of lineX) {
    const xs = L.xs, rail = y === yV || y === yG, xm = Math.max(...xs);
    // the rail's via down to the 5 V or 0 V plane sits past its right end, or right above the last pin if a gate line is there
    const xb = xm + (!rail ? 0 : cols.some((c) => Math.abs(c.x - 6.5 - xm - 4) < 2.4) ? 0.4 : 4);
    seg(Math.min(...xs) - (rail ? 4 : 0), y, xb, y, L.src);
    if (rail) vias.push([xb, y, L.src[0], L.src[1], 1]);
  }
  return { b, n, h, w, x0, bodyEnd, inv, insIdx: ins, outIdx: out, py, ny, yV, yG, segs, vias, cols,
    ins: p.ins.map((_, k) => [0, yIn(k)]), out: [w, yOut] };
}
/* ---------------------------------------------------------------- parts that are not gates
   Everything is wired the way a real board would be: every pad of every transistor on copper, power through vias to
   the 5 V and 0 V planes (the inner layers), nothing left floating. A register cell, the oscillator, the power-on
   reset and the key debounce run in the simulator as single blocks; on the board they are the transistors and
   passives they would be built from, inside a silkscreen outline with their name.
   A layout: segs [x1, y1, x2, y2, layer, node], vias [x, y, node, to a plane], fets [x, y, flip, gate node, on at],
   chips [kind, x, y, vertical, node that lights it, marking], silk [text, x, y, size, align]. Node names become small
   numbers when the layout is finished; each part fills a state array for them every frame. */
function newLay() { return { segs: [], vias: [], fets: [], chips: [], silk: [], keys: ['VDD', 'GND', 'INT'] }; }
// top copper whatever the direction: the short runs between a part's own pads
function traceTop(T, n, ...pts) { for (let i = 1; i < pts.length; i++) { const [x1, y1] = pts[i - 1], [x2, y2] = pts[i]; T.segs.push([x1, y1, x2, y2, 0, n]); } }
function trace(T, n, ...pts) { for (let i = 1; i < pts.length; i++) { const [x1, y1] = pts[i - 1], [x2, y2] = pts[i]; T.segs.push([x1, y1, x2, y2, x1 === x2 ? 1 : 0, n]); } }
const via = (T, x, y, n) => T.vias.push([x, y, n, 0]);
const pvia = (T, x, y, n) => T.vias.push([x, y, n, 1]);   // through to a plane
function finishLay(T) {
  const k = new Map(T.keys.map((n, i) => [n, i]));
  const id = (n) => { if (!k.has(n)) { k.set(n, T.keys.length); T.keys.push(n); } return k.get(n); };
  for (const q of T.segs) q[5] = id(q[5]);
  const seen = new Set();
  T.vias = T.vias.filter((v) => { const key = v[0].toFixed(2) + ',' + v[1].toFixed(2); if (seen.has(key)) return false; seen.add(key); return true; });
  for (const v of T.vias) v[2] = id(v[2]);
  for (const f of T.fets) f[3] = id(f[3]);
  for (const c of T.chips) c[4] = c[4] == null ? -1 : id(c[4]);
  T.k = Object.fromEntries(k); T.n = T.keys.length; T.st = new Int8Array(T.n);
  // copper by layer (bottom first), and the part of it that reaches the edges, for drawing from far away
  const edge = (q) => q[0] === 0 || q[2] === 0 || q[0] === T.w || q[2] === T.w;
  T.byLayer = [T.segs.filter((q) => q[4] === 1), T.segs.filter((q) => q[4] === 0)];
  T.edgeByLayer = T.byLayer.map((l) => l.filter(edge));
  return T;
}
/* A row of transistor pairs, built the way one gate is (inputs on top, 5 V rail, P row, the block's own nodes, N row,
   0 V rail) with several stages side by side sharing the rails. cfg: ins (lines in the top band), inX (where an input
   line starts, if not at the left edge), nodes (lines between the rows), stages [{expr, out}], out (the node that
   leaves at the right edge), extend {node: [x]} (reach further left), left/top (room for passives), right. */
function rowGeo(T, cfg) {
  const top = cfg.top || 0, left = cfg.left || 0, ins = cfg.ins;
  const yIn = (k) => top + 5 + k * 4.5;
  const yV = (ins.length ? yIn(ins.length - 1) : top) + 6.5, py = yV + 7.5;
  const nodeY = {}; cfg.nodes.forEach((nm, k) => (nodeY[nm] = py + 8 + k * 3.6));
  const ny = py + 8 + (cfg.nodes.length - 1) * 3.6 + 8.6, yG = ny + 7.5;
  const seg = (x1, y1, x2, y2, n) => T.segs.push([x1, y1, x2, y2, x1 === x2 ? 1 : 0, n]);
  const cols = []; let j = 0;
  const st = cfg.stages.map((sg) => { const cs = leavesOf(sg.expr).map((l) => ({ leaf: l, x: left + 19 + (j++) * GP })); cols.push(...cs); return { ...sg, cs }; });
  const lineX = new Map();
  const touch = (y, x, n) => { if (!lineX.has(y)) lineX.set(y, { xs: [], n }); lineX.get(y).xs.push(x); };
  const pad = (c, row, up) => (row === 'P' ? (up ? { x: c.x + 2.6, y: py - 4.6 } : { x: c.x, y: py + 4.6 }) : (up ? { x: c.x, y: ny - 4.6 } : { x: c.x + 2.6, y: ny + 4.6 }));
  const conn = (pd, E, up) => {
    if (E.line != null) { seg(pd.x, pd.y, pd.x, E.line, E.n); touch(E.line, pd.x, E.n); if (E.dot) via(T, pd.x, E.line, E.n); return; }
    const ly = up ? E.yt : E.yb;
    seg(pd.x, pd.y, pd.x, ly, 'INT'); seg(pd.x, ly, E.gx, ly, 'INT');
  };
  const wire = (e, cs, A, B, row) => {
    if (typeof e === 'string') { conn(pad(cs[0], row, true), A, true); conn(pad(cs[0], row, false), B, false); return; }
    let k = 0;
    const parts = e[1].map((kd) => { const m = leavesOf(kd).length, sl = cs.slice(k, k + m); k += m; return [kd, sl]; });
    if (e[0] === 'P') { for (const [kd, sl] of parts) wire(kd, sl, A, B, row); return; }
    let a = A;
    parts.forEach(([kd, sl], i) => {
      let b = B;
      if (i < parts.length - 1) { const rc = row === 'P' ? py : ny, gx = sl[sl.length - 1].x + 7.2; b = { gx, yt: rc - 6.2, yb: rc + 6.2 }; seg(gx, rc - 6.2, gx, rc + 6.2, 'INT'); }
      wire(kd, sl, a, b, row); a = b;
    });
  };
  for (const sg of st) {
    wire(sg.expr, sg.cs, { line: nodeY[sg.out], n: sg.out, dot: true }, { line: yG, n: 'GND' }, 'N');
    wire(dualOf(sg.expr), sg.cs, { line: yV, n: 'VDD' }, { line: nodeY[sg.out], n: sg.out, dot: true }, 'P');
  }
  // gate lines: from the input band (or a node) down past both transistors, with stubs to the gate pads
  const reach = new Map();
  cols.forEach((c, k) => {
    const gx = c.x - 6.5, i = ins.indexOf(c.leaf), fromY = i >= 0 ? yIn(i) : nodeY[c.leaf];
    seg(gx, Math.min(fromY, py - 3.6), gx, ny + 3.6, c.leaf); via(T, gx, fromY, c.leaf);
    seg(gx, py - 3.6, c.x - 2.6, py - 3.6, c.leaf); seg(gx, ny + 3.6, c.x - 2.6, ny + 3.6, c.leaf);
    if (i >= 0) reach.set(i, Math.max(reach.get(i) || 0, gx)); else touch(fromY, gx, c.leaf);
    T.fets.push([c.x, py, false, c.leaf, 0], [c.x, ny, true, c.leaf, 1]);   // P conducts on a 0, N on a 1
    T.silk.push(['Q' + (2 * k + 1), c.x - 2.6, py - 6.2, 2.6, 'left', 2.6], ['Q' + (2 * k + 2), c.x - 2.6, ny + 8.6, 2.6, 'left', 2.6]);
  });
  for (const [i, xr] of reach) seg((cfg.inX || {})[ins[i]] ?? 0, yIn(i), xr, yIn(i), ins[i]);
  const xEnd = cols[cols.length - 1].x + 8, w = xEnd + (cfg.right || 0) + 4;
  touch(nodeY[cfg.out], cfg.outTo != null ? xEnd + cfg.outTo : w, cfg.out);
  for (const [nm, xs] of Object.entries(cfg.extend || {})) for (const x of xs) touch(nodeY[nm], x, nm);
  for (const [y, L] of lineX) {
    const rail = y === yV || y === yG, x1 = Math.max(...L.xs) + (rail ? 4 : 0);
    seg(Math.min(...L.xs) - (rail ? 4 : 0), y, x1, y, L.n);
    if (rail) { pvia(T, x1, y, L.n); T.silk.push(y === yV ? ['5V', x1, y - 2.3, 2.6, 'center', 2.6] : ['0V', x1, y + 4.5, 2.6, 'center', 2.6]); }
  }
  // which gate each group of transistors is, under the 0 V rail
  for (const sg of st) {
    const n = leavesOf(sg.expr).length, nm = typeof sg.expr === 'string' ? 'NOT' : (sg.expr[0] === 'S' ? 'NAND' : 'NOR') + n;
    T.silk.push([nm, (sg.cs[0].x + sg.cs[sg.cs.length - 1].x) / 2, yG + 4.8, 2.4, 'center', 2]);
  }
  return { yIn, yV, py, nodeY, ny, yG, w, xEnd };
}
const LAYS = {};
/* the register cell: the six-NAND edge-triggered D flip-flop (the circuit inside a 74HC74), its clear on every latch,
   and an LED on Q; the falling-edge cell turns its clock over with one more inverter first */
function ffLay(neg) {
  const key = neg ? 'FFN' : 'FF';
  if (LAYS[key]) return LAYS[key];
  const T = newLay(), ck = neg ? 'ck' : 'clk';
  const stages = (neg ? [{ expr: 'clk', out: 'ck' }] : []).concat([
    { expr: Sx('n4', 'n2'), out: 'n1' }, { expr: Sx('n1', 'clr', ck), out: 'n2' }, { expr: Sx('n2', ck, 'n4'), out: 'n3' },
    { expr: Sx('n3', 'clr', 'd'), out: 'n4' }, { expr: Sx('n2', 'qn'), out: 'q' }, { expr: Sx('q', 'n3', 'clr'), out: 'qn' }]);
  const G = rowGeo(T, { ins: ['d', 'clk', 'clr'], nodes: (neg ? ['ck'] : []).concat(['n1', 'n2', 'n3', 'n4', 'q', 'qn']), stages, out: 'q', right: 12, outTo: 6 });
  const yq = G.nodeY.q, xl = G.xEnd + 6, yo = G.yIn(0);
  // Q rises to the height of D before it leaves, so a chain of cells (a shift register) lines up in a straight row
  via(T, xl, yq, 'q'); trace(T, 'q', [xl, yq], [xl, yo], [G.w, yo]); via(T, xl, yo, 'q');
  trace(T, 'q', [xl, yq], [xl, yq + 2.5]);
  T.chips.push(['LED', xl, yq + 5.5, true, 'q']);                     // Q -> LED -> 1 kΩ -> 0 V
  trace(T, 'INT', [xl, yq + 8.5], [xl, yq + 10.5]);
  T.chips.push(['R', xl, yq + 13.5, true, null, '102']);
  trace(T, 'GND', [xl, yq + 16.5], [xl, yq + 18]); pvia(T, xl, yq + 19.3, 'GND');
  T.silk.push(['D', 1.4, G.yIn(0) - 1, 2.4, 'left', 2.2], ['CLK', 1.4, G.yIn(1) - 1, 2.4, 'left', 2.2], ['CLR', 1.4, G.yIn(2) - 1, 2.4, 'left', 2.2], ['Q', G.w - 1.4, yo - 1, 2.4, 'right', 2.2]);
  Object.assign(T, { w: G.w, h: G.yG + 11, box: true, label: neg ? 'D FLIP-FLOP, FALLING EDGE' : 'D FLIP-FLOP', pinY: { d: G.yIn(0), clk: G.yIn(1), clr: G.yIn(2), q: yo } });
  return (LAYS[key] = finishLay(T));
}
/* a 6 mm tactile switch: four gull-wing legs on four solder pads. The two left legs are joined inside the switch and go
   to 5 V; the two right legs are the line, with a 10 kΩ pull-down to 0 V. Pressing joins left to right. The cap is
   plain; the key's name is printed in the silkscreen above it, as it would be on a real board. */
const KY = 21;   // the silkscreen strip above the switch that holds the key's name
function keyLay() {
  if (LAYS.KEY) return LAYS.KEY;
  const T = newLay(), y = (v) => v + KY;
  traceTop(T, 'VDD', [6.5, y(7)], [6.5, y(33)]); traceTop(T, 'VDD', [6.5, y(20)], [2.2, y(20)]); pvia(T, 2.2, y(20), 'VDD');
  traceTop(T, 'o', [43.5, y(7)], [43.5, y(33)]); traceTop(T, 'o', [43.5, y(20)], [50, y(20)]); traceTop(T, 'o', [47.8, y(20)], [47.8, y(41)]);
  T.chips.push(['R', 47.8, y(44), true, null, '103']);
  traceTop(T, 'GND', [47.8, y(47)], [47.8, y(49)]); pvia(T, 47.8, y(50.4), 'GND');
  T.silk.push(['5V', 0.6, y(16.4), 2.6, 'left', 2.6], ['0V', 45.4, y(51.4), 2.6, 'right', 2.6], ['R', 45.2, y(44.9), 2.4, 'right', 2.6]);
  Object.assign(T, { w: 50, h: 54 + KY, pinY: { o: y(20) } });
  return (LAYS.KEY = finishLay(T));
}
/* a slide switch: the middle pin is the line; RUN joins it to 5 V, STEP to 0 V */
function slideLay() {
  if (LAYS.RUNSW) return LAYS.RUNSW;
  const T = newLay();
  traceTop(T, 'GND', [18, 26], [18, 29]); pvia(T, 18, 30.3, 'GND');
  traceTop(T, 'VDD', [42, 26], [42, 29]); pvia(T, 42, 30.3, 'VDD');
  traceTop(T, 'o', [30, 26], [30, 35], [57, 35], [57, 13], [60, 13]);
  T.silk.push(['0V', 15.6, 31.3, 2.6, 'right', 2.6], ['5V', 44.4, 31.3, 2.6, 'left', 2.6]);
  Object.assign(T, { w: 60, h: 40, pinY: { o: 13 } });
  return (LAYS.RUNSW = finishLay(T));
}
/* the segment driver: one N-channel MOSFET from 5 V into the segment (a source follower) */
function drvLay() {
  if (LAYS.DRIVER) return LAYS.DRIVER;
  const T = newLay();
  trace(T, 'i', [0, 11.5], [9.6, 11.5]); trace(T, 'o', [16.4, 11.5], [26, 11.5]);
  traceTop(T, 'VDD', [13, 19], [13, 23.6]); pvia(T, 13, 24.9, 'VDD');
  T.fets.push([13, 15, false, 'i', 1]);
  T.silk.push(['Q', 4.2, 8.2, 3, 'left', 2], ['5V', 15.6, 25.9, 2.6, 'left', 2.6]);
  Object.assign(T, { w: 26, h: 30, pinY: { i: 11.5, o: 11.5 } });
  return (LAYS.DRIVER = finishLay(T));
}
/* the clock: a Pierce crystal oscillator (an inverter with the crystal and 1 MΩ across it, a load capacitor from
   each side to 0 V) and a second inverter that squares it up */
function oscLay() {
  if (LAYS.OSC) return LAYS.OSC;
  const T = newLay();
  const G = rowGeo(T, { ins: ['x1'], inX: { x1: 9 }, nodes: ['x2', 'o'], stages: [{ expr: 'x1', out: 'x2' }, { expr: 'x2', out: 'o' }], out: 'o', left: 30, extend: { x2: [9] } });
  const y1 = G.yIn(0), y2 = G.nodeY.x2;
  T.chips.push(['XTAL', 20, 16, true]); trace(T, 'x1', [20, y1], [20, 10.5]); trace(T, 'x2', [20, 21.5], [20, y2]);
  T.chips.push(['R', 31, 16, true, null, '105']); trace(T, 'x1', [31, y1], [31, 13]); trace(T, 'x2', [31, 19], [31, y2]);
  T.chips.push(['C', 9, 12, true]); trace(T, 'x1', [9, y1], [9, 9]); trace(T, 'GND', [9, 15], [9, 17.9]); pvia(T, 9, 19.2, 'GND');
  T.chips.push(['C', 9, 33, true]); trace(T, 'x2', [9, y2], [9, 30]); trace(T, 'GND', [9, 36], [9, 38.9]); pvia(T, 9, 40.2, 'GND');
  for (const [vx, vy, n] of [[20, y1, 'x1'], [31, y1, 'x1'], [9, y1, 'x1'], [20, y2, 'x2'], [31, y2, 'x2'], [9, y2, 'x2']]) via(T, vx, vy, n);
  T.silk.push(['Y1', 13.6, 17.2, 2.6, 'left', 2.2], ['R1', 33.4, 17, 2.6, 'left', 2.2], ['C1', 11.4, 13, 2.6, 'left', 2.2], ['C2', 11.4, 34, 2.6, 'left', 2.2]);
  Object.assign(T, { w: G.w, h: G.yG + 11, box: true, label: 'OSCILLATOR', pinY: { o: G.nodeY.o } });
  return (LAYS.OSC = finishLay(T));
}
/* power-on reset: 100 kΩ from 5 V charges a capacitor; while it is still low the inverter holds reset at 1 */
function porLay() {
  if (LAYS.POR) return LAYS.POR;
  const T = newLay();
  const G = rowGeo(T, { ins: ['a'], inX: { a: 10 }, nodes: ['o'], stages: [{ expr: 'a', out: 'o' }], out: 'o', left: 20, top: 12 });
  const ya = G.yIn(0);
  pvia(T, 10, 2.6, 'VDD'); trace(T, 'VDD', [10, 2.6], [10, 6.5]); T.chips.push(['R', 10, 9.5, true, null, '104']); trace(T, 'a', [10, 12.5], [10, ya]);
  trace(T, 'a', [22, ya], [22, 21]); T.chips.push(['C', 22, 24, true]); trace(T, 'GND', [22, 27], [22, 30.4]); pvia(T, 22, 31.7, 'GND');
  via(T, 10, ya, 'a'); via(T, 22, ya, 'a');
  T.silk.push(['5V', 12.6, 3.6, 2.6, 'left', 2.6], ['R1', 12.4, 10.4, 2.6, 'left', 2.2], ['C1', 24.4, 24.9, 2.6, 'left', 2.2]);
  Object.assign(T, { w: G.w, h: G.yG + 11, box: true, label: 'POWER-ON RESET', pinY: { o: G.nodeY.o } });
  return (LAYS.POR = finishLay(T));
}
/* key debounce: 100 kΩ and a capacitor slow the edge down, two inverters square it up again */
function debLay() {
  if (LAYS.DELAY) return LAYS.DELAY;
  const T = newLay();
  const G = rowGeo(T, { ins: ['a'], inX: { a: 10 }, nodes: ['m', 'o'], stages: [{ expr: 'a', out: 'm' }, { expr: 'm', out: 'o' }], out: 'o', left: 26 });
  const ya = G.yIn(0);
  trace(T, 'i', [0, ya], [4, ya]); T.chips.push(['R', 7, ya, false, null, '104']);
  trace(T, 'a', [18, ya], [18, 9]); T.chips.push(['C', 18, 12, true]); trace(T, 'GND', [18, 15], [18, 17.9]); pvia(T, 18, 19.2, 'GND');
  via(T, 18, ya, 'a');
  T.silk.push(['R1', 4.6, 9.8, 2.6, 'left', 2.2], ['C1', 20.4, 12.8, 2.6, 'left', 2.2]);
  Object.assign(T, { w: G.w, h: G.yG + 11, box: true, label: 'DEBOUNCE', pinY: { i: ya, o: G.nodeY.o } });
  return (LAYS.DELAY = finishLay(T));
}
function partGeo(p) {
  const ins = p.ins.map((n) => R(n)), out = p.out == null ? null : R(p.out);
  const pin = (x, y, net, dir) => ({ x, y, net, dir });
  const lay = (T, pins, keys) => ({ w: T.w, h: T.h, T, pins, keys, ni: pins.map((q) => nidx(q.net)) });
  switch (p.kind) {
    case 'DIODE': return { w: 28, h: 12, pins: [pin(0, 6, ins[0], 'in'), pin(28, 6, out, 'out')] };
    case 'PULLDOWN': return { w: 14, h: 30, pins: [pin(0, 5, ins[0], 'in')] };
    case 'LED7': return { w: 46, h: 74, pins: ins.map((n, j) => pin(0, 9 + j * 8, n, 'in')) };
    case 'FF': case 'FFN': {
      const T = ffLay(p.kind === 'FFN'), Y = T.pinY, clr = ins[2] != null;
      const pins = [pin(0, Y.d, ins[0], 'in'), pin(0, Y.clk, ins[1], 'in')].concat(clr ? [pin(0, Y.clr, ins[2], 'in')] : [], [pin(T.w, Y.q, out, 'out')]);
      return lay(T, pins, clr ? ['d', 'clk', 'clr', 'q'] : ['d', 'clk', 'q']);
    }
    case 'KEY': case 'STEPBTN': { const T = keyLay(); return lay(T, [pin(T.w, T.pinY.o, out, 'out')], ['o']); }
    case 'RUNSW': { const T = slideLay(); return lay(T, [pin(T.w, T.pinY.o, out, 'out')], ['o']); }
    case 'DRIVER': { const T = drvLay(); return lay(T, [pin(0, T.pinY.i, ins[0], 'in'), pin(T.w, T.pinY.o, out, 'out')], ['i', 'o']); }
    case 'OSC': { const T = oscLay(); return lay(T, [pin(T.w, T.pinY.o, out, 'out')], ['o']); }
    case 'POR': { const T = porLay(); return lay(T, [pin(T.w, T.pinY.o, out, 'out')], ['o']); }
    case 'DELAY': { const T = debLay(); return lay(T, [pin(0, T.pinY.i, ins[0], 'in'), pin(T.w, T.pinY.o, out, 'out')], ['i', 'o']); }
    default: return { w: 60, h: 26, pins: (ins.length ? [pin(0, 13, ins[0], 'in')] : []).concat(out ? [pin(60, 13, out, 'out')] : []) };
  }
}

/* ---------------------------------------------------------------- which wires leave a module
   Prims are numbered in tree order, so each module's prims are one range [lo, hi). A port whose net nothing outside
   reads (an output) or nothing inside uses (an input) is left out of the drawing. */
let NETUSE = null, NETDRV = null;
function numberPrims(top) {
  let k = 0; const use = new Map(), drv = new Map();
  const note = (net, i) => { let u = use.get(net); if (!u) use.set(net, (u = [])); u.push(i); };
  (function walk(I) {
    I.lo = k;
    for (const [, x] of I.items) { if (x instanceof Inst) walk(x); else { const i = k++; for (const n of x.ins) note(R(n), i); if (x.out != null) drv.set(R(x.out), i); } }
    I.hi = k;
  })(top);
  NETUSE = use; NETDRV = drv;
}
function portUsed(I, net, dir) {
  if (!I.parent) return true;
  const u = NETUSE.get(net); if (!u) return false;
  if (dir === 'in') {   // the block's own output fed back to it, with no reader outside: that loop stays inside
    const d = NETDRV.get(net); if (d >= I.lo && d < I.hi && !u.some((i) => i < I.lo || i >= I.hi)) return false;
  }
  return dir === 'out' ? u.some((i) => i < I.lo || i >= I.hi) : u.some((i) => i >= I.lo && i < I.hi);
}

/* ---------------------------------------------------------------- lay out one module (its children first)
   Columns follow the signal: a part sits one column right of whatever drives it. A column much taller than the
   module should be is wrapped into several side by side (top to bottom, then the next); a row of columns much wider
   than the module should be is folded into bands, read like text: left to right, then the next band below.
   Wiring: a net's main track runs down the channel just right of its driver's column and feeds the next column
   straight across. Every other sink is reached along a bus row in the horizontal channel above its band (or between
   two bands) and a drop down the channel just left of the sink's column; between bands that are not neighbours the
   net climbs the spine at the right edge. Input ports come in on the spine at the left edge. No wire crosses a part.
   A net with drivers in several columns (diodes sharing a line, or a port that is also an output) gets a track beside
   each of those columns, joined along a bus row. Two rules keep different nets apart on the same copper: in a channel,
   a wire coming in from the left at some height sits on a track to the left of any wire leaving to the right at that
   height; and where a track from the band above and one from the band below would meet, the upper one has the upper bus
   row. Where two wires each need to be left of the other, the part on the right moves down a little. A pin tied to
   5 V or 0 V gets a short trace and its own via down to that plane. */
const ASPECT = 1.6, CLEAR = 2.2;   // CLEAR: closer than this, two traces (or a via and a trace) would touch
function lay(I) {
  if (!I.parent) numberPrims(I);
  const t = I.t, tier = t.tier, pad = PADT[tier] || 6, fz = TIERFONT[tier] || 6, lh = fz * 2.3;
  const items = [];
  for (const [name, x] of I.items) {
    if (x instanceof Inst) { lay(x); items.push({ name, kind: 'inst', obj: x, w: x.L.w, h: x.L.h, pins: x.L.ports.map((q) => ({ x: q.x, y: q.y, net: q.net, dir: q.dir })) }); }
    else if (GATE[x.kind] && x.kind !== 'DRIVER') {
      const g = gateGeo(x);
      items.push({ name, kind: 'gate', obj: x, g, w: g.w, h: g.h, pins: g.ins.map((q, i) => ({ x: q[0], y: q[1], net: R(x.ins[i]), dir: 'in' })).concat([{ x: g.out[0], y: g.out[1], net: R(x.out), dir: 'out' }]) });
    } else { const g = partGeo(x); items.push({ name, kind: 'part', obj: x, g, w: g.w, h: g.h, pins: g.pins }); }
  }
  const ports = [];
  const outNets = new Set(t.ports.filter((p) => p.dir === 'out').flatMap((p) => range(p.w).map((i) => R(I.bind[p.name][i]))).filter((net) => portUsed(I, net, 'out')));
  for (const p of t.ports) for (let i = 0; i < p.w; i++) {
    const net = R(I.bind[p.name][i]);   // (a signal that only passes through keeps its way in as well as its way out)
    if (portUsed(I, net, p.dir) || (p.dir === 'in' && outNets.has(net))) ports.push({ net, dir: p.dir, label: portLocal(p, i) });
  }
  if ((HINTS[I.type] || {}).selector) return laySelector(I, items, ports, tier, pad, fz, lh);
  if ((HINTS[I.type] || {}).keypad) return layKeypad(I, items, ports, tier, pad, fz, lh, HINTS[I.type].keypad);
  { const dio = items.filter((it) => it.kind === 'part' && it.obj.kind === 'DIODE'); if (dio.length > 40) return layMatrix(I, items, ports, dio, tier, pad, fz, lh); }
  const kgrid = (HINTS[I.type] || {}).keyGrid ? keyGridOf(items, HINTS[I.type].keyGrid) : null;   // keys as a panel-shaped grid
  if (kgrid) { for (const k of kgrid.keys) items.splice(items.indexOf(k), 1); items.push(kgrid.item); }
  const byNet = new Map();
  const add = (net, role, pin, it) => { if (net == null) return; if (!byNet.has(net)) byNet.set(net, { net, drv: [], snk: [] }); byNet.get(net)[role].push({ pin, it }); };
  for (const it of items) for (const pin of it.pins) add(pin.net, pin.dir === 'out' ? 'drv' : 'snk', pin, it);
  for (const q of ports) add(q.net, q.dir === 'in' ? 'drv' : 'snk', q, null);
  // columns by signal flow (longest path, feedback ignored)
  const id = new Map(items.map((it, k) => [it, k])), adj = items.map(() => new Set());
  for (const g of byNet.values()) for (const d of g.drv) if (d.it) for (const s of g.snk) if (s.it && s.it !== d.it) adj[id.get(d.it)].add(id.get(s.it));
  const state = new Array(items.length).fill(0), back = new Set(), order = [];
  const visit = (u) => { state[u] = 1; for (const v of adj[u]) { if (state[v] === 1) back.add(u + '>' + v); else if (!state[v]) visit(v); } state[u] = 2; order.push(u); };
  items.forEach((it, k) => { if (!state[k] && it.pins.some((p) => p.dir === 'in' && (byNet.get(p.net) || { drv: [] }).drv.some((d) => !d.it))) visit(k); });
  items.forEach((it, k) => { if (!state[k]) visit(k); });
  const lv = items.map(() => 1);
  for (const u of order.reverse()) for (const v of adj[u]) if (!back.has(u + '>' + v)) lv[v] = Math.max(lv[v], lv[u] + 1);
  const hint = HINTS[I.type] || {};
  for (const grp of hint.same || []) { const ks = items.map((it, k) => (grp.includes(it.name) ? k : -1)).filter((k) => k >= 0); if (ks.length) { const c = Math.max(...ks.map((k) => lv[k])); ks.forEach((k) => (lv[k] = c)); } }
  if (hint.col) items.forEach((it, k) => { if (hint.col[it.name] != null) lv[k] = hint.col[it.name]; });
  // a floorplan can split one column's parts into groups side by side, in order
  if (hint.split) {
    const all = hint.split.flat(), ks = items.map((it, k) => (all.includes(it.name) ? k : -1)).filter((k) => k >= 0);
    if (ks.length) { const c = Math.max(...ks.map((k) => lv[k])); hint.split.forEach((grp, i) => items.forEach((it, k) => { if (grp.includes(it.name)) lv[k] = c + i * 0.01; })); }
  }
  const gapY = 8 + tier * 4;
  // wrap columns that are far taller than a well-proportioned module would be
  const area = items.reduce((s, it) => s + it.w * it.h, 0), blockArea = items.reduce((s, it) => s + (it.kind === 'inst' ? it.w * it.h : 0), 0);
  const Hd = Math.sqrt((area * (3 - 1.5 * (blockArea / Math.max(1, area)))) / ASPECT);
  if (!hint.col && hint.fold !== false) {
    const byCol = new Map(); items.forEach((it, k) => { if (!byCol.has(lv[k])) byCol.set(lv[k], []); byCol.get(lv[k]).push(k); });
    const cs = [...byCol.keys()].sort((a, b) => a - b), newLv = new Map(); let next = 1;
    for (const c of cs) {
      const ks = byCol.get(c), hsum = ks.reduce((s, k) => s + items[k].h + gapY, 0);
      const m = ks.length >= 2 && hsum > 1.15 * Hd ? Math.min(ks.length, Math.ceil(hsum / Hd)) : 1;
      if (m === 1) { for (const k of ks) newLv.set(k, next); next++; continue; }
      let acc = 0, sub = 0; const per = hsum / m;
      for (const k of ks) { if (acc >= per * (sub + 1) - 1e-6 && sub < m - 1) sub++; newLv.set(k, next + sub); acc += items[k].h + gapY; }
      next += m;
    }
    for (const [k, v] of newLv) lv[k] = v;
  }
  const used = [...new Set(lv)].sort((a, b) => a - b), remap = new Map(used.map((v, i) => [v, i + 1]));
  for (let k = 0; k < lv.length; k++) lv[k] = remap.get(lv[k]);
  const ncol = used.length;
  const cols = Array.from({ length: ncol + 1 }, () => []);
  items.forEach((it, k) => cols[lv[k]].push(it));
  const colOfIt = (it) => lv[id.get(it)];
  // stack each column (y relative to its band's top), each part level with what drives it
  const stack = (list) => { let y = 0; for (const it of list) { it.y = Math.max(y, it.want == null ? y : it.want); y = it.y + it.h + gapY; } };
  for (let c = 1; c <= ncol; c++) stack(cols[c]);
  const gpos = (it) => { for (const g of hint.same || []) { const k = g.indexOf(it.name); if (k >= 0) return [g, k]; } return null; };
  for (let pass = 0; pass < 2; pass++) for (let c = 2; c <= ncol; c++) {
    for (const it of cols[c]) {
      const ys = [];
      for (const p of it.pins) if (p.dir === 'in') for (const d of (byNet.get(p.net) || { drv: [] }).drv) if (d.it && colOfIt(d.it) < c) ys.push(d.it.y + d.pin.y - p.y);
      it.want = ys.length ? ys.reduce((a, b) => a + b) / ys.length : 0;
    }
    const key = (it) => { const gp = gpos(it); if (!gp) return it.want; const mates = cols[c].filter((x) => gp[0].includes(x.name)); return Math.min(...mates.map((x) => x.want)) + gp[1] * 0.001; };
    cols[c].sort((a, b) => key(a) - key(b));
    stack(cols[c]);
    // every column hangs from the top of its band: no staircases drifting down a chain
    const m = Math.min(...cols[c].map((it) => it.y)); if (m > 0) for (const it of cols[c]) it.y -= m;
  }
  const colW = cols.map((list) => Math.max(0, ...list.map((it) => it.w)));
  const colH = cols.map((list) => Math.max(0, ...list.map((it) => it.y + it.h)));
  // fold a long row of columns into bands
  let k;
  const W0 = colW.reduce((s, w) => s + w + 18, 0), Hc = Math.max(1, ...colH);
  // a floorplan can name the parts that start each new band
  const starts = hint.bandStart ? [...new Set(hint.bandStart.map((nm) => { const it = items.find((x) => x.name === nm); return it ? colOfIt(it) : 0; }).filter((c) => c > 1))].sort((a, b) => a - b) : null;
  const split = (kk) => {
    const bo = new Array(ncol + 1).fill(0), a0 = [1], a1 = []; let acc = 0, b = 0;
    for (let c = 1; c <= ncol; c++) {
      const w = colW[c] + 18;
      if (starts ? starts.includes(c) : b < kk - 1 && acc > 0 && acc + w / 2 > (W0 / kk) * (b + 1)) { a1[b] = c - 1; b++; a0[b] = c; }
      bo[c] = b; acc += w;
    }
    a1[b] = ncol;
    return { bandOf: bo, c0: a0, c1: a1, k: b + 1 };
  };
  // without a floorplan, try each number of bands and keep the one with the smallest area that is not too far from a
  // screen's proportions
  let best = split(1);
  if (hint.bands) best = split(Math.min(ncol, hint.bands));
  else if (starts) best = split(0);
  else if (hint.fold !== false && ncol >= 4) {
    const kMax = Math.min(ncol, Math.max(2, Math.round(Math.sqrt(W0 / (ASPECT * (Hc + 40)))) + 1));
    let bestCost = Infinity;
    for (let kk = 1; kk <= kMax; kk++) {
      const sp = split(kk); let wMax = 0, hSum = 0;
      for (let b = 0; b < sp.k; b++) { let w = 0, h = 0; for (let c = sp.c0[b]; c <= sp.c1[b]; c++) { w += colW[c] + 18; h = Math.max(h, colH[c]); } wMax = Math.max(wMax, w); hSum += h + (b ? 60 + gapY : 0); }
      const a = wMax / Math.max(1, hSum), cost = wMax * hSum * (a > 2.5 ? a / 2.5 : a < 0.6 ? 0.6 / a : 1);
      if (cost < bestCost * 0.97) { bestCost = cost; best = sp; }
    }
  }
  const { bandOf, c0, c1 } = best; k = best.k;
  // channels: per band, j = 0 (left of its first column) .. n (right of its last); plus the spines when folded
  const chBase = []; let nch = 0;
  for (let b = 0; b < k; b++) { chBase[b] = nch; nch += c1[b] - c0[b] + 2; }
  const LSP = k > 1 ? nch++ : chBase[0], RSP = k > 1 ? nch++ : chBase[0] + (c1[0] - c0[0] + 1);
  const chRight = (c) => chBase[bandOf[c]] + (c - c0[bandOf[c]] + 1), chLeft = (c) => chBase[bandOf[c]] + (c - c0[bandOf[c]]);
  // each net: a set of vertical runs (tracks) joined by bus rows in the horizontal channels H0..Hk
  const nets = [], tied = [];
  for (const g of byNet.values()) {
    if (!g.drv.length) { if (nidx(g.net) === 0 || nidx(g.net) === 1) tied.push(...g.snk.map((e) => [g.net, e])); continue; }
    if (!g.snk.length) continue;
    const colD = (d) => (d.it ? colOfIt(d.it) : 0), dc = Math.max(...g.drv.map(colD));
    const n = { g, runs: new Map(), bus: new Map(), stubs: [] };
    const run = (key, ch) => { if (!n.runs.has(key)) n.runs.set(key, { n, ch: key === 'R' ? RSP : ch, pts: [], ins: [], outs: [] }); return n.runs.get(key); };
    const busUse = (h, key) => { if (!n.bus.has(h)) n.bus.set(h, new Set()); if (!n.bus.get(h).has(key)) { n.bus.get(h).add(key); run(key).pts.push({ h }); } };
    const bd = dc ? bandOf[dc] : -1, src = run('s', dc ? chRight(dc) : LSP), feeds = [['s', src]];
    // the bus row that ties a track in band b to the source's track (through the right spine if the bands are not neighbours)
    const rowTo = (b) => {
      if (bd < 0 || b === bd || b === bd + 1) { busUse(b, 's'); return b; }
      if (b === bd - 1) { busUse(bd, 's'); return bd; }
      const ha = b > bd ? bd + 1 : bd, h = b > bd ? b : b + 1; busUse(ha, 's'); busUse(ha, 'R'); busUse(h, 'R'); return h;
    };
    for (const d of g.drv) {
      const c = colD(d); let key = 's';
      if (c !== dc) {
        const h = c ? rowTo(bandOf[c]) : rowTo(bd), ch = c ? chRight(c) : LSP; key = c ? 'o' + ch : 'L';
        if (!n.runs.has(key)) feeds.push([key, run(key, ch)]);
        busUse(h, key);
      }
      const r = n.runs.get(key); r.pts.push({ e: d }); r.ins.push(d); n.stubs.push([key, d, 0]);
    }
    for (const e of g.snk) {
      if (!e.it) {   // the module's own output: straight out of the last channel, or up the right spine
        if (src.ch === RSP) { src.pts.push({ e }); src.outs.push(e); n.stubs.push(['s', e, 2]); continue; }
        const r = run('R', RSP), h = bd < 0 ? 0 : bd; busUse(h, 's'); busUse(h, 'R');
        r.pts.push({ e }); r.outs.push(e); n.stubs.push(['R', e, 2]); continue;
      }
      // a sink in the column right beside one of the net's own tracks is fed straight across
      const cs = colOfIt(e.it), bs = bandOf[cs], near = feeds.find(([, r]) => r.ch === chLeft(cs) || (r.ch === LSP && cs === c0[bs]));
      if (near) { near[1].pts.push({ e }); near[1].outs.push(e); n.stubs.push([near[0], e, 2]); continue; }
      const h = rowTo(bs), key = 'd' + chLeft(cs) + ':' + h, dr = run(key, chLeft(cs));
      busUse(h, key); dr.pts.push({ e }); dr.outs.push(e); n.stubs.push([key, e, 2]);
    }
    // which way each connection leaves its track, for keeping nets apart in a channel
    for (const r of n.runs.values()) { r.lft = []; r.rgt = []; }
    for (const [key, e, role] of n.stubs) n.runs.get(key)[role === 0 ? 'lft' : 'rgt'].push({ e });
    for (const [h, keys] of n.bus) for (const key of keys) { const r = n.runs.get(key); if (r.ch === LSP) r.rgt.push({ h }); if (r.ch === RSP) r.lft.push({ h }); }
    nets.push(n);
  }
  // bus rows: first one per net per channel; after the first pass, shared where they do not overlap
  const nH = k + 1;
  let rowOf = new Map(), rowsIn = new Array(nH).fill(0);
  for (const n of nets) for (const h of n.bus.keys()) rowOf.set(n, Object.assign(rowOf.get(n) || {}, { [h]: rowsIn[h]++ }));
  const ins = ports.filter((q) => q.dir === 'in'), outs = ports.filter((q) => q.dir === 'out');
  const mean = (a, d) => (a.length ? a.reduce((x, y) => x + y) / a.length : d);
  let G = null, left = 0, tries = 0;
  const chNudge = new Array(nch).fill(0), LAST = 40;
  // every edge a -> b must hold; items in an order that respects them, best key first (loops are left for a nudge)
  const inOrder = (list, before, key) => {
    list.sort((a, b) => key(a) - key(b)); const mark = new Map(), out = [];
    const go = (r) => { mark.set(r, 1); for (const q of (before.get(r) || []).slice().sort((a, b) => key(a) - key(b))) if (!mark.has(q)) go(q); mark.set(r, 2); out.push(r); };
    for (const r of list) if (!mark.has(r)) go(r);
    return out;
  };
  // move a part a little, up or down, whichever is less; the gaps in its column give way first, then the parts below move
  const shift = (it, dy) => {
    const c = colOfIt(it), list = cols[c].slice().sort((a, b) => a.y - b.y), i = list.indexOf(it), tight = gapY - 7, up = CLEAR + dy + 0.05;
    const above = i ? list[i - 1].y + list[i - 1].h + tight : 0;
    if (dy < 0 && it.y - up >= above) { it.y -= up; return; }
    it.y += CLEAR - dy + 0.05; let yy = -1e9;
    for (const q of list) { if (q.y < yy) q.y = yy; yy = q.y + q.h + tight; }
    colH[c] = Math.max(...list.map((q) => q.y + q.h));
  };
  for (let iter = 0; iter < LAST; iter++) {
    // vertical placement: title, then for each band its bus channel and its parts, then the channel below the last
    const hY = [], bandTop = []; let y = lh + pad;
    for (let b = 0; b <= k; b++) {
      hY[b] = y + 2; y += rowsIn[b] ? rowsIn[b] * 3 + 4 : 0;
      if (b < k) { bandTop[b] = y; y += Math.max(...range(c1[b] - c0[b] + 1).map((i) => colH[c0[b] + i])) + (b < k - 1 ? gapY + 6 : 0); }
    }
    const yEnd = y;
    const absY = (it) => bandTop[bandOf[colOfIt(it)]] + it.y;
    const pinY = (e) => (e.it ? absY(e.it) + e.pin.y : e.pin.y);
    const place1 = (list, desire) => { list.forEach((q) => (q.want = desire(q) + (q.nudge || 0))); list.sort((a, b) => a.want - b.want); let yy = bandTop[0]; for (const q of list) { q.y = Math.max(yy, q.want); yy = q.y + 7; } };
    place1(ins, (q) => mean(byNet.get(q.net).snk.filter((s) => s.it).map(pinY), bandTop[0]));
    place1(outs, (q) => mean(byNet.get(q.net).drv.filter((d) => d.it).map(pinY), bandTop[0]));
    const busYof = (n, h) => hY[h] + rowOf.get(n)[h] * 3;
    // runs: y extent, and the side they are entered from, which orders them across the channel without crossings
    const byCh = new Map();
    for (const n of nets) for (const r of n.runs.values()) {
      const ys = r.pts.map((p) => (p.e ? pinY(p.e) : busYof(n, p.h)));
      r.y0 = Math.min(...ys); r.y1 = Math.max(...ys);
      const yin = r.ins.length ? mean(r.ins.map(pinY)) : mean(r.pts.filter((p) => p.h != null).map((p) => busYof(n, p.h)), r.y0);
      const yout = r.outs.length ? mean(r.outs.map(pinY)) : mean(r.pts.filter((p) => p.h != null).map((p) => busYof(n, p.h)), r.y1);
      if (iter < 14) r.key = yout >= yin ? -yin : yin;   // (the order across a channel is settled by then)
      if (!byCh.has(r.ch)) byCh.set(r.ch, []); byCh.get(r.ch).push(r);
    }
    const tracks = new Array(nch).fill(0), bad = [];
    for (const [ch, list] of byCh) {
      const before = new Map(), edges = [], yOf = (q, r) => (q.e ? pinY(q.e) : busYof(r.n, q.h));
      const R1 = list.flatMap((r) => r.rgt.map((q) => ({ r, q, y: yOf(q, r) }))).sort((a, b) => a.y - b.y);
      for (const a of list) for (const q of a.lft) {
        const y = yOf(q, a); let i = 0, j = R1.length; while (i < j) { const m = (i + j) >> 1; if (R1[m].y <= y - CLEAR) i = m + 1; else j = m; }
        for (; i < R1.length && R1[i].y < y + CLEAR; i++) { const b = R1[i]; if (b.r.n === a.n) continue; edges.push([a, b, y, q]); if (!before.has(b.r)) before.set(b.r, []); before.get(b.r).push(a); }
      }
      const rs = inOrder(list, before, (r) => r.key), placed = [];
      for (const r of rs) { let tk = 0; for (const q of placed) if (q.y0 <= r.y1 + 2 && r.y0 <= q.y1 + 2) tk = Math.max(tk, q.track + 1); r.track = tk; placed.push(r); }
      tracks[ch] = placed.reduce((m, r) => Math.max(m, r.track + 1), 0);
      for (const [a, b, y, q] of edges) if (a.track >= b.r.track) bad.push(b.q.e ? [b.q.e, b.y - y] : [q.e, y - b.y]);
    }
    // horizontal placement
    const chX = new Array(nch).fill(0), colX = [];
    let x0 = pad + 6;
    if (k > 1) { chX[LSP] = x0; x0 += tracks[LSP] * 3 + 10; }
    let wMax = 0;
    for (let b = 0; b < k; b++) {
      let x = x0;
      x += chNudge[chBase[b]]; chX[chBase[b]] = x + 6; x += 10 + tracks[chBase[b]] * 3 + 4;
      for (let c = c0[b]; c <= c1[b]; c++) { colX[c] = x; x += chNudge[chRight(c)]; chX[chRight(c)] = x + colW[c] + 6; x += colW[c] + 10 + tracks[chRight(c)] * 3 + (c < c1[b] || k > 1 ? 4 : 0); }
      wMax = Math.max(wMax, x);
    }
    if (k > 1) { chX[RSP] = wMax + 6; wMax += 10 + tracks[RSP] * 3; }
    const name = I.parent ? niceName(I).toUpperCase() : 'LOGIC-GATE CALCULATOR';
    const W = Math.max(wMax + pad, name.length * fz * 0.62 + 2 * pad + 10);
    const H = Math.max(yEnd + 12, ...ports.map((q) => q.y + 4)) + pad;
    const tx = (r) => chX[r.ch] + r.track * 3;
    G = { hY, bandTop, absY, pinY, busYof, colX, tx, W, H, name };
    // share bus rows where their spans do not overlap; stop once the rows are stable and nothing collides
    const spans = (n, h) => { const xs = [...n.bus.get(h)].map((key) => tx(n.runs.get(key))); return [Math.min(...xs), Math.max(...xs)]; };
    const nextRow = new Map(), nextIn = new Array(nH).fill(0), bump = new Set();
    let clash = 0;
    for (let h = 0; h < nH; h++) {
      const list = nets.filter((n) => n.bus.has(h)); if (!list.length) continue;
      // tracks that come down to this channel from the band above, and up to it from the band below, at the same place
      const upper = [], under = [], before = new Map(), edges = [], sp = new Map(list.map((n) => [n, spans(n, h)]));
      if (h > 0 && h < k) for (const n of list) for (const key of n.bus.get(h)) {
        const r = n.runs.get(key), c = r.ch; if (c === LSP || c === RSP) continue;
        (c >= chBase[h] ? under : upper).push({ n, x: tx(r), ch: c });
      }
      under.sort((a, b) => a.x - b.x);
      for (const a of upper) {
        let i = 0, j = under.length; while (i < j) { const m = (i + j) >> 1; if (under[m].x <= a.x - CLEAR) i = m + 1; else j = m; }
        for (; i < under.length && under[i].x < a.x + CLEAR; i++) { const b = under[i]; if (b.n === a.n) continue; edges.push([a.n, b.n, b.ch]); if (!before.has(b.n)) before.set(b.n, []); before.get(b.n).push(a.n); }
      }
      // the first passes pack the rows afresh; after that a net keeps its row unless it is in someone's way there, so the
      // layout settles instead of trading places for ever
      const rows = [], got = new Map(), keep = iter >= 5, apart = (s, row, m) => !row || row.every((q) => s[0] > q[1] + m || s[1] < q[0] - m);
      const now = new Map(); if (keep) for (const n of list) { const r = rowOf.get(n)[h]; if (!now.has(r)) now.set(r, []); now.get(r).push(sp.get(n)); }
      for (const n of inOrder(list, before, (n) => sp.get(n)[0])) {
        const s = sp.get(n), r0 = rowOf.get(n)[h]; let r = 0; for (const q of before.get(n) || []) if (got.has(q)) r = Math.max(r, got.get(q) + 1);
        if (keep && r0 >= r && apart(s, rows[r0], 3)) r = r0;
        else while (!apart(s, rows[r], 4) || (keep && !apart(s, (now.get(r) || []).filter((q) => q !== s), 4))) r++;
        while (rows.length <= r) rows.push([]);
        rows[r].push(s); got.set(n, r); nextRow.set(n, Object.assign(nextRow.get(n) || {}, { [h]: r }));
      }
      nextIn[h] = rows.length;
      for (const [a, b, ch] of edges) { if (got.get(a) >= got.get(b)) bump.add(ch); if (rowOf.get(a)[h] >= rowOf.get(b)[h]) clash++; }
      // the rows used this pass must not overlap either (the x positions moved since they were packed)
      const cur = new Map(); for (const n of list) { const r = rowOf.get(n)[h], s = sp.get(n); if (!cur.has(r)) cur.set(r, []); for (const q of cur.get(r)) if (!(s[0] > q[1] + 3 || s[1] < q[0] - 3)) clash++; cur.get(r).push(s); }
    }
    const same = nets.every((n) => [...n.bus.keys()].every((h) => rowOf.get(n)[h] === nextRow.get(n)[h]));
    left = clash + bad.length; tries = iter + 1;
    if (!left && (same || iter >= 5)) break;
    if (iter === LAST - 1) break;
    const seen = new Set();
    for (const [e, dy] of bad) {   // one end of each moves just enough to clear (a bus row cannot)
      if (!e || seen.has(e.it || e.pin)) continue; seen.add(e.it || e.pin);
      if (e.it) shift(e.it, dy); else e.pin.nudge = (e.pin.nudge || 0) + CLEAR - dy + 0.05;
    }
    if (iter > 5) for (const ch of bump) chNudge[ch] += 3;
    rowOf = nextRow; rowsIn = nextIn;
  }
  const { absY, pinY, busYof, colX, tx, W, H, name } = G;
  for (let c = 1; c <= ncol; c++) for (const it of cols[c]) { it.x = colX[c]; it.y = absY(it); }
  ins.forEach((q) => (q.x = 0)); outs.forEach((q) => (q.x = W));
  const segs = [], vias = [];
  const Pt = (e) => (e.it ? [e.it.x + e.pin.x, e.it.y + e.pin.y] : [e.pin.x, e.pin.y]);
  for (const n of nets) {
    const ni = nidx(n.g.net);
    for (const r of n.runs.values()) { r.x = tx(r); if (r.y1 > r.y0) segs.push([r.x, r.y0, r.x, r.y1, 1, ni, 1]); }
    for (const [key, e, role] of n.stubs) {
      const r = n.runs.get(key), [px, py] = Pt(e);
      segs.push(role === 0 ? [px, py, r.x, py, 0, ni, 0] : [r.x, py, px, py, 0, ni, 2]);
      if (r.y1 > r.y0) vias.push([r.x, py, ni]);
    }
    for (const [h, keys] of n.bus) {
      const by = busYof(n, h), xs = [...keys].map((key) => n.runs.get(key).x);
      segs.push([Math.min(...xs), by, Math.max(...xs), by, 0, ni, 0]);
      for (const x of xs) vias.push([x, by, ni]);
    }
  }
  for (const [net, e] of tied) {
    const [px, py] = Pt(e), ni = nidx(net), vx = px - (e.it ? 4.5 : 7);
    segs.push([vx, py, px, py, 0, ni, 2]); vias.push([vx, py, ni, e.it ? 1 : 2]);
    if (!e.it) e.pin.label += ni ? ' (0V)' : ' (5V)';   // a port says so in its name; there is no room beside its via
  }
  if (kgrid) { const g = kgrid.item; items.splice(items.indexOf(g), 1, ...kgrid.keys); kgrid.place(g.x, g.y, segs, vias); }
  for (const q of ports) q.idx = nidx(q.net);
  I.L = { w: W, h: H, items, ports, segs, vias, tier, pad, fz, name, gates: 0, bands: k, left, tries };
}
function place(I, ax, ay) {
  I.ax = ax; I.ay = ay;
  for (const it of I.L.items) { it.ax = ax + it.x; it.ay = ay + it.y; if (it.kind === 'inst') place(it.obj, it.ax, it.ay); }
}
const LAYFETS = { OSC: () => oscLay().fets.length, POR: () => porLay().fets.length, DELAY: () => debLay().fets.length };
function counts(I) {
  if (I.cnt) return I.cnt;
  const c = { gates: 0, fets: 0, diodes: 0 };
  c.cells = 0;
  for (const p of I.prims) { if (GATE[p.kind]) { c.gates++; c.fets += FETS(p.kind); } else if (p.kind === 'DIODE') c.diodes++; else if (p.kind === 'FF' || p.kind === 'FFN') { c.cells++; c.fets += ffLay(p.kind === 'FFN').fets.length; } else if (LAYFETS[p.kind]) c.fets += LAYFETS[p.kind](); }
  for (const k of I.kids) { const d = counts(k); c.gates += d.gates; c.fets += d.fets; c.diodes += d.diodes; c.cells += d.cells; }
  return (I.cnt = c);
}

/* ================================================================ drawing */
const COL = { board: '#0d3b25', silk: '#f1efe2', cuTop: '#b48a4c', cuBot: '#3f8a83', litTop: '#ffc53d', litBot: '#ff8c42', unk: '#4f6458', via: '#d2bd84',
  body: '#141414', pad: '#cfcfcf', on: '#36f0d4', vdd: '#d65a3c', gnd: '#5d7fb8', led: '#ff3b2f', ledOff: '#3b1714', hl: '#ffe14d', pin: '#c99cff' };
const S = { s: 0.1, vx: 0, vy: 0, cw: 800, ch: 600, dpr: 1 };
let cv, ctx, hoverI = null, focusI = null, pinnedNet = -1;
const vis = (x, y, w, h) => x + w >= S.vx && y + h >= S.vy && x <= S.vx + S.cw / S.s && y <= S.vy + S.ch / S.s;
const stateOf = (i) => { const v = vOf(i); return v === 1 ? 1 : v === 0 ? 0 : 2; };
/* copper sits faintly under the solder mask; the silkscreen draws the same connections as a diagram:
   white lines, an arrowhead where a signal arrives, a dot where it branches, orange while it carries a 1 */
const SILKW = { 0: 'rgba(241,239,226,.92)', 1: '#ffcf5a', 2: 'rgba(160,175,166,.8)' };
function drawSegs(I) {
  const L = I.L, s = S.s, lw = Math.max(1.5, 0.9 / s);
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.32;
  // the faint copper under the silkscreen lines: too thin to tell apart when zoomed far out
  if (s >= 0.15) for (const layer of [1, 0]) for (const st of [2, 0, 1]) {
    ctx.beginPath(); let any = false;
    for (const g of L.segs) { if (g[4] !== layer || stateOf(g[5]) !== st) continue; ctx.moveTo(I.ax + g[0], I.ay + g[1]); ctx.lineTo(I.ax + g[2], I.ay + g[3]); any = true; }
    if (!any) continue;
    ctx.strokeStyle = st === 1 ? (layer ? COL.litBot : COL.litTop) : st === 0 ? (layer ? COL.cuBot : COL.cuTop) : COL.unk;
    ctx.lineWidth = lw * 1.8; ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const sw = Math.max(0.7, 0.75 / s);
  for (const st of [2, 0, 1]) {
    ctx.beginPath(); let any = false;
    for (const g of L.segs) { if (stateOf(g[5]) !== st) continue; ctx.moveTo(I.ax + g[0], I.ay + g[1]); ctx.lineTo(I.ax + g[2], I.ay + g[3]); any = true; }
    if (!any) continue;
    if (st === 1 && s > 0.8) { ctx.strokeStyle = 'rgba(255,200,90,.13)'; ctx.lineWidth = sw * 7; ctx.stroke(); ctx.strokeStyle = 'rgba(255,200,90,.22)'; ctx.lineWidth = sw * 3.6; ctx.stroke(); }
    ctx.strokeStyle = SILKW[st]; ctx.lineWidth = st === 1 ? sw * 1.6 : sw; ctx.stroke();
  }
  if (pinnedNet >= 0) {
    ctx.beginPath(); let any = false;
    for (const g of L.segs) if (g[5] === pinnedNet) { ctx.moveTo(I.ax + g[0], I.ay + g[1]); ctx.lineTo(I.ax + g[2], I.ay + g[3]); any = true; }
    if (any) { ctx.strokeStyle = COL.pin; ctx.lineWidth = sw * 3; ctx.stroke(); }
  }
  if (s > 0.5) {
    const a = 2.4;
    for (const g of L.segs) {
      if (g[6] !== 2 || g[0] === g[2]) continue;
      const dir = Math.sign(g[2] - g[0]), x = I.ax + g[2], y = I.ay + g[3], st = stateOf(g[5]);
      ctx.fillStyle = st === 1 ? SILKW[1] : SILKW[0];
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - dir * a * 1.6, y - a * 0.8); ctx.lineTo(x - dir * a * 1.6, y + a * 0.8); ctx.closePath(); ctx.fill();
    }
    for (const v of L.vias) {
      ctx.beginPath(); ctx.arc(I.ax + v[0], I.ay + v[1], 1.5, 0, 6.29);
      if (!v[3]) { ctx.fillStyle = stateOf(v[2]) === 1 ? SILKW[1] : SILKW[0]; ctx.fill(); continue; }
      ctx.fillStyle = '#1d2a22'; ctx.fill(); ctx.strokeStyle = COL.via; ctx.lineWidth = Math.max(0.7, 0.9 / s); ctx.stroke();   // down to the 5 V or 0 V plane
      if (v[3] === 1 && 2.6 * s >= 4.5) { ctx.fillStyle = COL.silk; ctx.font = '600 2.6px "IBM Plex Mono", monospace'; ctx.textAlign = 'end'; ctx.fillText(v[2] === 0 ? '5V' : '0V', I.ax + v[0] - 2.4, I.ay + v[1] + 0.9); ctx.textAlign = 'start'; }
    }
  }
}
function lead(x1, y1, x2, y2, i) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  const st = stateOf(i), sw = Math.max(0.7, 0.75 / S.s);
  if (st === 1 && i !== pinnedNet && S.s > 0.8) { ctx.strokeStyle = 'rgba(255,200,90,.2)'; ctx.lineWidth = sw * 4; ctx.stroke(); }
  ctx.strokeStyle = i === pinnedNet ? COL.pin : SILKW[st];
  ctx.lineWidth = st === 1 ? sw * 1.6 : sw; ctx.stroke();
}
function silk(lw) { ctx.strokeStyle = COL.silk; ctx.lineWidth = Math.max(lw, 0.8 / S.s); }
function gateShapePath(x, y, g) {
  const top = y + 2, bot = y + g.h - 2, mid = y + g.h / 2, x0 = x + g.x0, be = x + g.bodyEnd;
  ctx.beginPath();
  if (g.b === 'AND' || g.b === 'NAND') { const r = (bot - top) / 2; ctx.moveTo(x0, top); ctx.lineTo(be - r, top); ctx.arc(be - r, mid, r, -Math.PI / 2, Math.PI / 2); ctx.lineTo(x0, bot); ctx.closePath(); }
  else if (g.b === 'NOT' || g.b === 'BUF') { ctx.moveTo(x0, top); ctx.lineTo(be, mid); ctx.lineTo(x0, bot); ctx.closePath(); }
  else { const xs = g.b === 'XOR' ? x0 + 5 : x0, w = be - xs; ctx.moveTo(xs, top); ctx.quadraticCurveTo(xs + w * 0.6, top, be, mid); ctx.quadraticCurveTo(xs + w * 0.6, bot, xs, bot); ctx.quadraticCurveTo(xs + 9, mid, xs, top); ctx.closePath(); }
}
function gateShape(x, y, g) {
  const top = y + 2, bot = y + g.h - 2, mid = y + g.h / 2, x0 = x + g.x0, be = x + g.bodyEnd;
  ctx.beginPath();
  if (g.b === 'AND' || g.b === 'NAND') { const r = (bot - top) / 2; ctx.moveTo(x0, top); ctx.lineTo(be - r, top); ctx.arc(be - r, mid, r, -Math.PI / 2, Math.PI / 2); ctx.lineTo(x0, bot); ctx.closePath(); }
  else if (g.b === 'NOT' || g.b === 'BUF') { ctx.moveTo(x0, top); ctx.lineTo(be, mid); ctx.lineTo(x0, bot); ctx.closePath(); }
  else {
    const xs = g.b === 'XOR' ? x0 + 5 : x0, w = be - xs;
    ctx.moveTo(xs, top); ctx.quadraticCurveTo(xs + w * 0.6, top, be, mid); ctx.quadraticCurveTo(xs + w * 0.6, bot, xs, bot); ctx.quadraticCurveTo(xs + 9, mid, xs, top); ctx.closePath();
    if (g.b === 'XOR') { ctx.moveTo(x0, top); ctx.quadraticCurveTo(x0 + 9, mid, x0, bot); }
  }
  ctx.stroke();
  if (g.inv) { ctx.beginPath(); ctx.arc(be + 3, mid, 3, 0, 6.29); ctx.stroke(); }
}
/* ---------------------------------------------------------------- component looks
   Parts are drawn as the surface-mount parts they would be: moulded black bodies lit along the top edge, tinned
   leads, lenses that glow. Each is drawn in its own coordinates (translate first), so its gradients are made once and
   reused. Below the size where that detail can be seen, a flat version keeps drawing cheap. */
const TIN = ['#f2f2f2', '#b9b9b9', '#8f8f8f'], MOULD = ['#454545', '#262626', '#141414'];
const GCACHE = new Map();
function lgrad(key, x0, y0, x1, y1, stops) {
  let g = GCACHE.get(key);
  if (!g) { g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); GCACHE.set(key, g); }
  return g;
}
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
/* light spilling from a lit lens: a radial fade drawn around (cx, cy) */
function glowDot(cx, cy, r, rgb, a) {
  const key = `glow ${r} ${rgb} ${a}`;
  let g = GCACHE.get(key);
  if (!g) { g = ctx.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.45, `rgba(${rgb},${a * 0.35})`); g.addColorStop(1, `rgba(${rgb},0)`); GCACHE.set(key, g); }
  ctx.save(); ctx.translate(cx, cy); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.29); ctx.fill(); ctx.restore();
}
/* the top-edge sheen of a moulded body */
function sheen(x, y, w) { ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(x + 0.6, y + 0.25, w - 1.2, 0.35); }
function sot23(cx, cy, flip, on, s) {
  // SOT-23: gate and source leads on one side, drain on the other; flip puts the pair below
  const d = flip ? -1 : 1, pw = 2.2, ph = 2.4, yPair = -d * 2.3 - (flip ? 0 : ph), yOne = d * 2.3 - (flip ? ph : 0);
  ctx.save(); ctx.translate(cx, cy);
  if (s < 1.6) {
    ctx.fillStyle = COL.pad; ctx.fillRect(-2.6 - pw / 2, yPair, pw, ph); ctx.fillRect(2.6 - pw / 2, yPair, pw, ph); ctx.fillRect(-pw / 2, yOne, pw, ph);
    ctx.fillStyle = on ? '#0f6f62' : '#2a2a2a'; ctx.fillRect(-4, -2.3, 8, 4.6);
    ctx.restore(); return;
  }
  if (on) glowDot(0, 0, 7.5, '54,240,212', 0.42);
  ctx.fillStyle = lgrad('sotlead', 0, -4.7, 0, 4.7, ['#8f8f8f', '#f2f2f2', '#9a9a9a', '#f2f2f2', '#8f8f8f']);
  rr(-2.6 - pw / 2, yPair, pw, ph, 0.35); rr(2.6 - pw / 2, yPair, pw, ph, 0.35); rr(-pw / 2, yOne, pw, ph, 0.35);
  ctx.fillStyle = lgrad('sotbody', 0, -2.3, 0, 2.3, MOULD); rr(-4, -2.3, 8, 4.6, 0.7);
  sheen(-4, -2.3, 8);
  if (on) {
    ctx.fillStyle = 'rgba(54,240,212,.42)'; rr(-4, -2.3, 8, 4.6, 0.7);
    ctx.strokeStyle = 'rgba(160,255,240,.9)'; ctx.lineWidth = Math.max(0.3, 0.8 / s); ctx.beginPath(); ctx.roundRect(-4, -2.3, 8, 4.6, 0.7); ctx.stroke();
  }
  if (s > 2.2) { ctx.fillStyle = on ? 'rgba(0,40,34,.7)' : '#6a6a6a'; ctx.beginPath(); ctx.arc(-2.6, -d * 1.1, 0.45, 0, 6.29); ctx.fill(); }   // pin-1 dimple
  ctx.restore();
}
function drawGate(it) {
  const g = it.g, x = it.ax, y = it.ay, s = S.s;
  const f = fade(it.glow), on = stateOf(g.outIdx) === 1;
  if (g.w * s < 14) { ctx.fillStyle = f > 0 ? `rgba(54,240,212,${0.35 + 0.65 * f})` : on ? 'rgba(54,240,212,.42)' : 'rgba(241,239,226,.16)'; ctx.fillRect(x + g.x0, y + 4, g.bodyEnd - g.x0, g.h - 8); return; }
  const detail = GP * s >= 4;
  if (!detail || f > 0) { ctx.save(); gateShapePath(x, y, g); ctx.fillStyle = f > 0 ? `rgba(54,240,212,${0.18 + 0.5 * f})` : on ? 'rgba(54,240,212,.28)' : 'rgba(0,0,0,0)'; ctx.fill(); ctx.restore(); }
  const lw = Math.max(0.9, 0.7 / s);
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.55;
  for (const sg of g.segs) {
    if (!detail && !(sg[0] === 0 || sg[2] === g.w)) continue;
    const st = sg[5] === -2 ? 3 : stateOf(sg[5]), v = st === 2 || st === 3 ? st : sg[6] ? 1 - st : st;
    ctx.strokeStyle = sg[5] === pinnedNet && !sg[6] ? COL.pin : v === 1 ? (sg[4] ? COL.litBot : COL.litTop) : v === 0 ? (sg[4] ? COL.cuBot : COL.cuTop) : v === 3 ? '#8a7a55' : COL.unk;
    ctx.lineWidth = v === 1 ? lw * 1.35 : lw;
    ctx.beginPath(); ctx.moveTo(x + sg[0], y + sg[1]); ctx.lineTo(x + sg[2], y + sg[3]); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (detail) {
    if (s > 0.9) for (const v of g.vias) { const pw = v[4] === 1; ctx.beginPath(); ctx.arc(x + v[0], y + v[1], pw ? 1.6 : 1.3, 0, 6.29); ctx.fillStyle = pw ? '#1d2a22' : COL.board; ctx.fill(); ctx.strokeStyle = COL.via; ctx.lineWidth = Math.max(pw ? 0.7 : 0.4, (pw ? 0.9 : 0.6) / s); ctx.stroke(); }
    for (const c of g.cols) {
      const v = vOf(c.s[0]), eff = v === 2 ? 2 : c.s[1] ? 1 - v : v;
      sot23(x + c.x, y + g.py, false, eff === 0, s);
      sot23(x + c.x, y + g.ny, true, eff === 1, s);
    }
    if (s > 2.6) {
      ctx.fillStyle = COL.silk; ctx.font = '600 2.6px "IBM Plex Mono", monospace';
      g.cols.forEach((c, k) => { ctx.fillText('Q' + (2 * k + 1), x + c.x - 2.6, y + g.py - 6.2); ctx.fillText('Q' + (2 * k + 2), x + c.x - 2.6, y + g.ny + 8.6); });
      ctx.fillText('5V', x + g.cols[0].x - 9, y + g.yV - 1); ctx.fillText('0V', x + g.cols[0].x - 9, y + g.yG + 3.2);
    }
  }
  g.ins.forEach(([px, py_], k) => lead(x + px, y + py_, x + g.x0 + 5, y + py_, g.insIdx[k]));
  lead(x + g.bodyEnd + (g.inv ? 6 : 0), y + g.h / 2, x + g.w, y + g.h / 2, g.outIdx);
  silk(0.9); gateShape(x, y, g);
  if (s * 5 >= 5) { ctx.fillStyle = COL.silk; ctx.font = '600 5px "IBM Plex Mono", monospace'; ctx.fillText(g.b + (g.n > 1 ? g.n : ''), x + g.x0 + 1, y + g.h + 4); }
}
/* a 7-segment digit drawn the way LED displays are made: six-sided segments with pointed ends and small gaps between
   them, the whole digit leaning forward, a round decimal point; lit segments glow. (X0, Y0) top left, W x H the digit. */
function drawLed7(X0, Y0, W, H, lit, dp, s) {
  const t = W * 0.2, h = t / 2, gp = t * 0.18, k = 0.13, X1 = X0 + W, Y1 = Y0 + H / 2, Y2 = Y0 + H;
  const sk = (px, py) => [px + (Y1 - py) * k, py];                       // lean: the top shifts right
  const hz = (xa, xb, yy) => [[xa + gp, yy], [xa + gp + h, yy - h], [xb - gp - h, yy - h], [xb - gp, yy], [xb - gp - h, yy + h], [xa + gp + h, yy + h]];
  const vt = (xx, ya, yb) => [[xx, ya + gp], [xx + h, ya + gp + h], [xx + h, yb - gp - h], [xx, yb - gp], [xx - h, yb - gp - h], [xx - h, ya + gp + h]];
  const segs = [hz(X0, X1, Y0), vt(X1, Y0, Y1), vt(X1, Y1, Y2), hz(X0, X1, Y2), vt(X0, Y1, Y2), vt(X0, Y0, Y1), hz(X0, X1, Y1)];   // a-g
  const shape = (j) => {
    ctx.beginPath();
    if (j === 7) { const [qx, qy] = sk(X1 + t * 1.6, Y2); ctx.arc(qx, qy, t * 0.55, 0, 6.29); return; }
    segs[j].forEach(([px, py], i) => { const [qx, qy] = sk(px, py); if (i) ctx.lineTo(qx, qy); else ctx.moveTo(qx, qy); });
    ctx.closePath();
  };
  const n = dp ? 8 : 7, on = Array.from({ length: n }, (_, j) => lit(j));
  ctx.fillStyle = '#3a1410';                                              // unlit segments, faint behind the red window
  for (let j = 0; j < n; j++) if (!on[j]) { shape(j); ctx.fill(); }
  if (!on.some(Boolean)) return;
  ctx.save();
  ctx.shadowColor = 'rgba(255, 50, 30, 0.9)'; ctx.shadowBlur = Math.min(60, 4 * s * S.dpr);   // shadowBlur is in screen pixels
  ctx.fillStyle = '#ff3d26';
  for (let j = 0; j < n; j++) if (on[j]) { shape(j); ctx.fill(); }
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 190, 160, 0.45)';                            // a hotter core down the middle of each lit segment
  for (let j = 0; j < 7; j++) if (on[j]) {
    const p = segs[j], horiz = p[0][1] === p[3][1], c = 0.28;
    const [ax, ay] = p[0], [bx, by] = p[3], q = horiz ? [[ax + h, ay - h * c], [bx - h, by - h * c], [bx - h, by + h * c], [ax + h, ay + h * c]] : [[ax - h * c, ay + h], [ax + h * c, ay + h], [bx + h * c, by - h], [bx - h * c, by - h]];
    ctx.beginPath(); q.forEach(([px, py], i) => { const [qx, qy] = sk(px, py); if (i) ctx.lineTo(qx, qy); else ctx.moveTo(qx, qy); }); ctx.closePath(); ctx.fill();
  }
}
function drawPart(it) {
  if (it.g.T) { drawLayPart(it); return; }
  const p = it.obj, g = it.g, x = it.ax, y = it.ay, s = S.s;
  const pi = (k) => nidx(g.pins[k] ? (g.pins[k].net) : null);
  const px = g.w * s;   // how big the part is on screen
  if (px < 5) { ctx.fillStyle = 'rgba(241,239,226,.3)'; ctx.fillRect(x, y, g.w, g.h); return; }
  const fine = px >= 34;   // full detail: gradients, glows, markings
  silk(0.7);
  if (p.kind === 'DIODE') {
    // SOD-123: black body, tinned ends, a light band at the cathode; it glows while its anode drives a 1
    const a = stateOf(pi(0)) === 1;
    lead(x, y + 6, x + 6, y + 6, pi(0)); lead(x + 22, y + 6, x + 28, y + 6, pi(1));
    ctx.save(); ctx.translate(x, y);
    if (!fine) { ctx.fillStyle = a ? '#8a4a16' : COL.body; ctx.fillRect(7.5, 2.4, 13, 7.2); ctx.fillStyle = '#c4c4c4'; ctx.fillRect(16.3, 2.4, 2, 7.2); ctx.restore(); return; }
    if (a) glowDot(14, 6, 12, '255,160,50', 0.4);
    ctx.fillStyle = lgrad('dends', 0, 3.6, 0, 8.4, TIN); rr(5.2, 3.6, 3.4, 4.8, 0.5); rr(19.4, 3.6, 3.4, 4.8, 0.5);
    ctx.fillStyle = lgrad('dbody', 0, 2.2, 0, 9.8, MOULD); rr(7.5, 2.2, 13, 7.6, 1.3); sheen(7.5, 2.2, 13);
    ctx.fillStyle = lgrad('dband', 0, 2.4, 0, 9.6, ['#f0f0f0', '#bdbdbd', '#8d8d8d']); ctx.fillRect(16.3, 2.6, 2, 6.8);
    if (a) { ctx.fillStyle = 'rgba(255,150,40,.28)'; rr(7.5, 2.2, 13, 7.6, 1.3); }
    if (s > 3) {   // the marking: which way current flows
      ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 0.35; ctx.beginPath(); ctx.moveTo(10, 4.4); ctx.lineTo(13.4, 6); ctx.lineTo(10, 7.6); ctx.closePath(); ctx.moveTo(13.6, 4.4); ctx.lineTo(13.6, 7.6); ctx.stroke();
    }
    ctx.restore();
  } else if (p.kind === 'PULLDOWN') {
    // 0603 resistor (10 kΩ, marked 103) standing between the line and ground
    lead(x, y + 5, x + 7, y + 5, pi(0)); lead(x + 7, y + 5, x + 7, y + 8, pi(0));
    ctx.save(); ctx.translate(x, y);
    if (!fine) { ctx.fillStyle = '#c9c9c9'; ctx.fillRect(3.6, 8, 6.8, 13); ctx.fillStyle = '#1a1a1a'; ctx.fillRect(3.6, 10.6, 6.8, 7.8); }
    else {
      ctx.fillStyle = lgrad('rcap', 3.6, 0, 10.4, 0, TIN); rr(3.6, 8, 6.8, 3, 0.5); rr(3.6, 18, 6.8, 3, 0.5);
      ctx.fillStyle = lgrad('rbody', 3.6, 0, 10.4, 0, ['#2c2c2c', '#191919', '#0f0f0f']); ctx.fillRect(3.6, 10.6, 6.8, 7.8);
      if (s > 3) { ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '600 2.3px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText('103', 7, 15.4); ctx.textAlign = 'start'; }
    }
    // its other end goes down a via to the 0 V plane
    ctx.strokeStyle = COL.cuTop; ctx.globalAlpha = 0.55; ctx.lineWidth = Math.max(0.9, 0.7 / s); ctx.beginPath(); ctx.moveTo(7, 21); ctx.lineTo(7, 24.6); ctx.stroke(); ctx.globalAlpha = 1;
    if (s > 0.9) { ctx.beginPath(); ctx.arc(7, 26, 1.6, 0, 6.29); ctx.fillStyle = '#1d2a22'; ctx.fill(); ctx.strokeStyle = COL.via; ctx.lineWidth = Math.max(0.7, 0.9 / s); ctx.stroke(); }
    if (2.6 * s >= 4.5) { ctx.fillStyle = COL.silk; ctx.font = '600 2.6px "IBM Plex Mono", monospace'; ctx.fillText('0V', 9, 29.4); }
    ctx.restore();
  } else if (p.kind === 'LED7') {
    g.pins.forEach((q, j) => lead(x, y + q.y, x + 6, y + q.y, nidx(q.net)));
    // the package: black epoxy body, the digit behind a dark red window
    // the common cathode: one pin at the bottom, down a via to the 0 V plane
    ctx.strokeStyle = COL.cuTop; ctx.globalAlpha = 0.55; ctx.lineWidth = Math.max(0.9, 0.7 / s); ctx.beginPath(); ctx.moveTo(x + 26, y + 66); ctx.lineTo(x + 26, y + 69.6); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#c4c4c4'; ctx.fillRect(x + 25, y + 65, 2, 3);
    if (s > 0.9) { ctx.beginPath(); ctx.arc(x + 26, y + 71, 1.6, 0, 6.29); ctx.fillStyle = '#1d2a22'; ctx.fill(); ctx.strokeStyle = COL.via; ctx.lineWidth = Math.max(0.7, 0.9 / s); ctx.stroke(); }
    if (2.6 * s >= 4.5) { ctx.fillStyle = COL.silk; ctx.font = '600 2.6px "IBM Plex Mono", monospace'; ctx.fillText('0V', x + 28.4, y + 72); }
    silk(0.7);
    ctx.fillStyle = '#111111'; ctx.beginPath(); ctx.roundRect(x + 6, y, 40, 66, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1c0705'; ctx.beginPath(); ctx.roundRect(x + 9, y + 3, 34, 60, 1.5); ctx.fill();
    // A multiplexed display lights each digit for a moment per scan; a page can supply ledHeld(part, segment) to show
    // what the eye sees (lit at any time during the last scan) on top of the instantaneous state.
    const lit = (j) => stateOf(nidx(g.pins[j].net)) === 1 || (typeof ledHeld === 'function' && ledHeld(p, j));
    drawLed7(x + 15, y + 10, 19, 44, lit, g.pins.length > 7, s);
  } else {   // a part with no drawing of its own
    if (g.pins[0] && g.pins[0].dir === 'in') lead(x, y + 13, x + 6, y + 13, pi(0));
    const o = g.pins.find((q) => q.dir === 'out'); if (o) lead(x + 54, y + 13, x + 60, y + 13, nidx(o.net));
    silk(0.7); ctx.strokeRect(x + 6, y + 3, 48, 20);
    ctx.fillStyle = COL.silk; ctx.font = '600 6px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText(p.kind, x + 30, y + 15.2); ctx.textAlign = 'start';
  }
}
/* ---------------------------------------------------------------- drawing a part from its layout */
const notv = (v) => (v === 2 ? 2 : 1 - v);
function layState(it) {
  const p = it.obj, g = it.g, T = g.T, st = T.st, k = T.k;
  st.fill(2); st[0] = 1; st[1] = 0; st[2] = 3;
  const v = {};
  g.keys.forEach((nm, j) => (v[nm] = stateOf(g.ni[j])));
  const set = (nm, x) => { const i = k[nm]; if (i != null) st[i] = x; };
  switch (p.kind) {
    case 'FF': case 'FFN': {
      // the latches' nodes follow from D, the clock, clear and the stored bit (what a 74HC74 would show)
      const d = v.d, r = v.clr == null ? 1 : v.clr, Q = v.q, c = p.kind === 'FFN' ? notv(v.clk) : v.clk;
      let n1 = 2, n2 = 2, n3 = 2, n4 = 2;
      if (r === 0) { n1 = 0; n2 = 1; n3 = notv(c); n4 = 1; }
      else if (r === 1 && c === 0) { n1 = d; n2 = 1; n3 = 1; n4 = notv(d); }
      else if (r === 1 && c === 1 && Q === 1) { n1 = 1; n2 = 0; n3 = 1; n4 = notv(d); }
      else if (r === 1 && c === 1 && Q === 0) { n1 = 0; n2 = 1; n3 = 0; n4 = 1; }
      set('d', d); set('clk', v.clk); set('clr', r); set('ck', c); set('q', Q); set('qn', notv(Q));
      set('n1', n1); set('n2', n2); set('n3', n3); set('n4', n4); break;
    }
    case 'OSC': set('o', v.o); set('x2', notv(v.o)); set('x1', v.o); break;
    case 'POR': set('o', v.o); set('a', notv(v.o)); break;
    case 'DELAY': set('i', v.i); set('a', v.o); set('m', notv(v.o)); set('o', v.o); break;
    default: for (const nm of g.keys) set(nm, v[nm]);
  }
  return st;
}
function drawFets(T, st, s) {
  if (s < 1.6) {   // too small for detail: pads and bodies as plain rectangles, one fill each
    ctx.fillStyle = COL.pad; ctx.beginPath();
    for (const f of T.fets) {
      const fx = f[0], fy = f[1], d = f[2] ? -1 : 1, yP = fy - d * 2.3 - (f[2] ? 0 : 2.4), yO = fy + d * 2.3 - (f[2] ? 2.4 : 0);
      ctx.rect(fx - 3.7, yP, 2.2, 2.4); ctx.rect(fx + 1.5, yP, 2.2, 2.4); ctx.rect(fx - 1.1, yO, 2.2, 2.4);
    }
    ctx.fill();
    for (const lit of [false, true]) {
      ctx.beginPath(); let any = false;
      for (const f of T.fets) { const v = st[f[3]]; if ((v === f[4]) !== lit) continue; ctx.rect(f[0] - 4, f[1] - 2.3, 8, 4.6); any = true; }
      if (any) { ctx.fillStyle = lit ? '#0f6f62' : '#2a2a2a'; ctx.fill(); }
    }
    return;
  }
  for (const f of T.fets) sot23(f[0], f[1], f[2], st[f[3]] === f[4], s);
}
function drawVias(T, s) {
  if (s <= 0.9) return;
  for (const pw of [0, 1]) {
    ctx.beginPath(); let any = false;
    for (const v of T.vias) { if (v[3] !== pw) continue; const r = pw ? 1.6 : 1.3; ctx.moveTo(v[0] + r, v[1]); ctx.arc(v[0], v[1], r, 0, 6.29); any = true; }
    if (!any) continue;
    ctx.fillStyle = pw ? '#1d2a22' : COL.board; ctx.fill();
    ctx.strokeStyle = COL.via; ctx.lineWidth = Math.max(pw ? 0.7 : 0.4, (pw ? 0.9 : 0.6) / s); ctx.stroke();
  }
}
/* two-terminal chips, drawn upright with their ends at (x, y ∓ L/2) and turned for horizontal ones:
   R 0805 resistor (black, marked), C 0805 capacitor (tan), LED 0805 (white body, red die, cathode mark at the bottom),
   XTAL a 3.2 x 2.5 mm crystal (metal lid on a ceramic base) */
const CHIP = { R: [6, 3.2, 1.1], C: [6, 3.2, 1.1], LED: [6, 3.2, 1.1], XTAL: [11, 7, 1.6] };
function drawChip(c, st, s, fine) {
  const [kind, cx, cy, vert, key, mark] = c, [L, W, e] = CHIP[kind], on = key >= 0 && st[key] === 1;
  ctx.save(); ctx.translate(cx, cy); if (!vert) ctx.rotate(Math.PI / 2);
  if (kind === 'LED' && on && L * s > 3) glowDot(0, 0, 10, '255,59,47', 0.6);
  if (!fine) {
    ctx.fillStyle = '#c4c4c4'; ctx.fillRect(-W / 2, -L / 2, W, L);
    ctx.fillStyle = kind === 'R' ? '#1a1a1a' : kind === 'C' ? '#a8865e' : kind === 'XTAL' ? '#d6d6d6' : on ? '#ff3b2f' : '#5a1a14';
    ctx.fillRect(-W / 2, -L / 2 + e, W, L - 2 * e); ctx.restore(); return;
  }
  ctx.fillStyle = lgrad('chipend', -W / 2, 0, W / 2, 0, TIN); rr(-W / 2, -L / 2, W, e + 0.4, 0.4); rr(-W / 2, L / 2 - e - 0.4, W, e + 0.4, 0.4);
  const bx = -W / 2, by = -L / 2 + e, bw = W, bh = L - 2 * e;
  if (kind === 'R') { ctx.fillStyle = lgrad('chipR', bx, 0, -bx, 0, ['#2c2c2c', '#191919', '#0f0f0f']); ctx.fillRect(bx, by, bw, bh); }
  else if (kind === 'C') { ctx.fillStyle = lgrad('chipC', bx, 0, -bx, 0, ['#dcc296', '#b8956a', '#8c6c49']); ctx.fillRect(bx, by, bw, bh); }
  else if (kind === 'LED') {
    ctx.fillStyle = '#ece6d6'; ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = on ? '#ff3b2f' : '#5a1a14'; rr(bx + 0.5, by + 0.4, bw - 1, bh - 0.8, 0.6);
    if (on) { ctx.fillStyle = 'rgba(255,232,222,.9)'; rr(-0.6, -0.6, 1.2, 1.2, 0.3); }
    ctx.fillStyle = '#2f7a45'; ctx.fillRect(bx, by + bh - 0.55, bw, 0.55);   // cathode mark
  } else {
    ctx.fillStyle = '#3d3a33'; rr(bx, by - 0.3, bw, bh + 0.6, 0.9);
    ctx.fillStyle = lgrad('xlid', bx, 0, -bx, 0, ['#f6f6f6', '#cfcfcf', '#a3a3a3']); rr(bx + 0.7, by + 0.4, bw - 1.4, bh - 0.8, 0.8);
  }
  if (mark && s > 3) { ctx.rotate(-Math.PI / 2); ctx.fillStyle = 'rgba(255,255,255,.78)'; ctx.font = '600 1.9px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText(mark, 0, 0.7); ctx.textAlign = 'start'; }
  ctx.restore();
}
function drawLayPart(it) {
  const p = it.obj, g = it.g, T = g.T, s = S.s, st = layState(it);
  if (T.w * s < 5) {   // a speck: show the stored bit (register cells) or just the part
    const q = T.k.q, on = q != null && st[q] === 1;
    ctx.fillStyle = on ? 'rgba(255,70,50,.85)' : 'rgba(241,239,226,.25)'; ctx.fillRect(it.ax, it.ay, T.w, T.h); return;
  }
  if (T.box && T.w * s < (T.k.q != null ? 40 : 12)) {   // a small building block: its outline (and a register cell's LED); one-off blocks keep their parts longer
    ctx.strokeStyle = 'rgba(241,239,226,.55)'; ctx.lineWidth = 0.8 / s; ctx.strokeRect(it.ax + 0.6, it.ay + 0.6, T.w - 1.2, T.h - 1.2);
    const q = T.k.q;
    if (q != null) { const c = T.chips[0], on = st[q] === 1; if (on) { ctx.fillStyle = 'rgba(255,59,47,.35)'; ctx.beginPath(); ctx.arc(it.ax + c[1], it.ay + c[2], 3.5 / s, 0, 6.29); ctx.fill(); } ctx.fillStyle = on ? '#ff5a40' : '#5a1a14'; ctx.fillRect(it.ax + c[1] - 2.2, it.ay + c[2] - 3.4, 4.4, 6.8); }
    return;
  }
  const detail = GP * s >= 4, fine = T.w * s >= 34;
  ctx.save(); ctx.translate(it.ax, it.ay);
  // copper: bottom layer first, a stroke per layer and state
  const lw = Math.max(0.9, 0.7 / s);
  ctx.lineCap = 'round'; ctx.globalAlpha = 0.55;
  const layers = detail ? T.byLayer : T.edgeByLayer;
  for (let li = 0; li < 2; li++) for (const v of [2, 3, 0, 1]) {
    const layer = 1 - li;
    ctx.beginPath(); let any = false;
    for (const q of layers[li]) { if (st[q[5]] !== v) continue; ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]); any = true; }
    if (!any) continue;
    ctx.strokeStyle = v === 1 ? (layer ? COL.litBot : COL.litTop) : v === 0 ? (layer ? COL.cuBot : COL.cuTop) : v === 3 ? '#8a7a55' : COL.unk;
    ctx.lineWidth = v === 1 ? lw * 1.35 : lw; ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (pinnedNet >= 0) {   // a pinned net through this part
    const j = g.ni.indexOf(pinnedNet), key = j >= 0 ? T.k[g.keys[j]] : null;
    if (key != null) { ctx.beginPath(); for (const q of T.segs) if (q[5] === key) { ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]); } ctx.strokeStyle = COL.pin; ctx.lineWidth = lw * 1.6; ctx.stroke(); }
  }
  if (detail) { drawVias(T, s); drawFets(T, st, s); }
  if (detail || T.box) for (const c of T.chips) drawChip(c, st, s, fine && detail);
  partBody(p, T, st, s, fine);
  if (T.box) {
    silk(0.7); ctx.beginPath(); ctx.roundRect(0.6, 0.6, T.w - 1.2, T.h - 1.2, 2.5); ctx.stroke();
    if (4.2 * s >= 4) { ctx.fillStyle = COL.silk; ctx.font = '700 4.2px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif'; ctx.fillText(T.label, 3.2, T.h - 2.6); }
  }
  for (const [t, lx, ly, sz, al, min] of T.silk) {
    if (s < min || sz * s < 4.5) continue;
    ctx.fillStyle = COL.silk; ctx.font = `600 ${sz}px "IBM Plex Mono", monospace`; ctx.textAlign = al; ctx.fillText(t, lx, ly);
  }
  ctx.textAlign = 'start';
  ctx.restore();
}
/* what is printed beside each key (the key's own name when not listed) */
const KEYLABEL = { pow: 'xʸ', log: 'log', ln: 'ln', exp: 'eˣ', clr: 'CLR', sqrt: '√x', arc: 'arc', sin: 'sin', cos: 'cos', tan: 'tan', inv: '1/x', xy: 'x⇄y',
  rdn: 'R↓', sto: 'STO', rcl: 'RCL', enter: 'ENTER↑', chs: 'CHS', eex: 'EEX', clx: 'CLx', '-': '−', '*': '×', x: '×', '/': '÷', '.': '·', pi: 'π' };
/* the bodies that sit over the copper: switches */
/* light every part of one kind for a moment (the STEP button on the board when STEP is pressed anywhere) */
function flashKind(kind) {
  const until = performance.now() + 220;
  (function w(I) { for (const it of I.L.items) { if (it.kind === 'inst') w(it.obj); else if (it.obj.kind === kind) it.obj.flash = until; } })(MC.top);
  requestDraw(); setTimeout(requestDraw, 240);
}
function partBody(p, T, st, s, fine) {
  const on = st[T.k.o] === 1 || (p.flash > performance.now());   // flash: just tapped on the board
  if (p.kind === 'KEY' || p.kind === 'STEPBTN') {
    const txt = p.kind === 'STEPBTN' ? 'STEP' : KEYLABEL[p.key] || p.key, fzk = txt.length > 4 ? 10.5 : txt.length > 2 ? 12.5 : 16;
    if (fzk * s >= 3) { ctx.fillStyle = on ? COL.litTop : COL.silk; ctx.font = `700 ${fzk}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`; ctx.textAlign = 'center'; ctx.fillText(txt, 25, KY - 4); ctx.textAlign = 'start'; }
    ctx.save(); ctx.translate(0, KY);
    ctx.fillStyle = '#d9c38a'; for (const [lx, ly] of [[4, 4.8], [4, 30.8], [41, 4.8], [41, 30.8]]) rr(lx, ly, 5, 4.4, 0.6);          // solder pads
    ctx.fillStyle = lgrad('klegs2', 0, 5.6, 0, 8.4, TIN); for (const [lx, ly] of [[5.4, 5.6], [5.4, 31.6], [38.6, 5.6], [38.6, 31.6]]) rr(lx, ly, 6, 2.8, 0.5);   // legs
    ctx.fillStyle = fine ? lgrad('kframe', 0, 3, 0, 37, ['#f4f4f4', '#c6c6c6', '#9a9a9a', '#7c7c7c']) : '#b9b9b9'; rr(10, 3, 30, 34, 3);
    ctx.fillStyle = '#1e1e1e'; rr(13, 6, 24, 28, 2.2);
    if (on) glowDot(25, 20, 16, '255,197,61', 0.55);
    if (fine) {
      const key = on ? 'kon2' : 'koff2';
      const k = GCACHE.get(key) || (() => { const r = ctx.createRadialGradient(22, 16, 1, 25, 20, 10); (on ? ['#fff1b8', '#ffc53d', '#c98a12'] : ['#5a5a5a', '#2b2b2b', '#121212']).forEach((c, i) => r.addColorStop(i / 2, c)); GCACHE.set(key, r); return r; })();
      ctx.fillStyle = k;
    } else ctx.fillStyle = on ? COL.litTop : '#333';
    ctx.beginPath(); ctx.arc(25, 20, 9.5, 0, 6.29); ctx.fill();
    ctx.restore();
  } else if (p.kind === 'RUNSW') {
    const run = MC.run();
    ctx.fillStyle = '#d9c38a'; for (const lx of [18, 30, 42]) rr(lx - 2, 23.2, 4, 4, 0.6);   // solder pads
    ctx.fillStyle = lgrad('swlegs', 0, 21, 0, 26.5, TIN); for (const lx of [18, 30, 42]) rr(lx - 1.1, 21, 2.2, 5.5, 0.3);
    ctx.fillStyle = fine ? lgrad('swbody', 0, 3, 0, 23, MOULD) : '#222'; rr(6, 3, 48, 20, 2); if (fine) sheen(6, 3, 48);
    ctx.fillStyle = '#070707'; rr(11, 9, 38, 8, 1.6);
    ctx.fillStyle = fine ? lgrad('swknob', 0, 7, 0, 19, TIN) : '#bbb'; rr(run ? 31 : 13, 7, 16, 12, 1.6);
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = 0; k < 4; k++) { const lx = (run ? 34 : 16) + k * 3.2; ctx.moveTo(lx, 9); ctx.lineTo(lx, 17); } ctx.stroke();
    if (3.2 * s >= 4) { ctx.fillStyle = 'rgba(241,239,226,.75)'; ctx.font = '600 3.2px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText('STEP', 20, 6.3); ctx.fillText('RUN', 40, 6.3); ctx.textAlign = 'start'; }
  } else if (p.kind === 'DRIVER' && s < 0.33) {   // too small for its transistor: a dot that shows it on
    ctx.fillStyle = on ? '#36f0d4' : '#2a2a2a'; ctx.fillRect(9, 12.7, 8, 4.6);
  }
}

/* where the power comes in: a two-way screw terminal in the top corner, a bulk capacitor across it, and vias down to
   the two inner planes that every 5 V and 0 V via on the board lands on */
function drawPowerIn(T) {
  const x = T.ax + T.L.w - 150, y = T.ay + 26, s = S.s;
  if (!vis(x, y, 130, 100) || 110 * s < 8) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(1.25, 1.25);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalAlpha = 0.6; ctx.lineWidth = 3.2;
  ctx.strokeStyle = COL.litTop; ctx.beginPath(); ctx.moveTo(10, 30); ctx.lineTo(10, 44); ctx.lineTo(50, 44); ctx.lineTo(50, 28); ctx.stroke();
  ctx.strokeStyle = COL.cuTop; ctx.beginPath(); ctx.moveTo(26, 30); ctx.lineTo(26, 53); ctx.lineTo(93, 53); ctx.lineTo(93, 26); ctx.lineTo(86, 26); ctx.stroke();
  ctx.globalAlpha = 1;
  for (const [vx, vy] of [[36, 44], [70, 53]]) { ctx.beginPath(); ctx.arc(vx, vy, 2.4, 0, 6.29); ctx.fillStyle = '#1d2a22'; ctx.fill(); ctx.strokeStyle = COL.via; ctx.lineWidth = 1.2; ctx.stroke(); }
  for (const px of [10, 26]) { ctx.beginPath(); ctx.arc(px, 30, 3.4, 0, 6.29); ctx.fillStyle = '#d9c38a'; ctx.fill(); ctx.beginPath(); ctx.arc(px, 30, 1.5, 0, 6.29); ctx.fillStyle = '#071a10'; ctx.fill(); }
  // J1: a green 5.08 mm screw terminal block, wire entries at the top
  ctx.fillStyle = lgrad('j1', 0, 0, 0, 26, ['#3fae63', '#2b8a4b', '#1f6a39']); rr(0, 0, 36, 26, 1.5);
  ctx.fillStyle = '#123a20'; ctx.fillRect(4, 0, 12, 4); ctx.fillRect(20, 0, 12, 4);
  for (const cx of [10, 26]) {
    ctx.fillStyle = lgrad('screw', 0, 6, 0, 18, TIN); ctx.beginPath(); ctx.arc(cx, 13, 5.2, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#555'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - 3.4, 13); ctx.lineTo(cx + 3.4, 13); ctx.moveTo(cx, 9.6); ctx.lineTo(cx, 16.4); ctx.stroke();
  }
  // C: an aluminium electrolytic on its square base, the dark band at the minus side
  ctx.fillStyle = '#c4c4c4'; ctx.fillRect(46, 23, 8, 6); ctx.fillRect(80, 23, 8, 6);
  ctx.fillStyle = '#1b1b1b'; ctx.beginPath(); ctx.moveTo(53, 12); ctx.lineTo(81, 12); ctx.lineTo(81, 40); ctx.lineTo(53, 40); ctx.lineTo(53, 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = lgrad('ecap', 54, 0, 80, 0, ['#e9e9e9', '#bdbdbd', '#8e8e8e']); ctx.beginPath(); ctx.arc(67, 26, 12.4, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#1e2a52'; ctx.beginPath(); ctx.arc(67, 26, 12.4, -0.75, 0.75); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(61, 26); ctx.lineTo(73, 26); ctx.moveTo(67, 20); ctx.lineTo(67, 32); ctx.stroke();
  if (s * 1.25 * 4 >= 5) {
    ctx.fillStyle = COL.silk; ctx.font = '700 5px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif';
    ctx.fillText('J1  5 V DC IN', 0, 66); ctx.fillText('C1 470 µF', 52, 66);
    ctx.font = '700 6px "IBM Plex Mono", monospace'; ctx.fillText('+', 2.4, 41); ctx.fillText('−', 16.2, 41); ctx.fillText('+', 45, 20);
    ctx.font = '600 3.4px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText('5V', 36, 40.4); ctx.fillText('0V', 70, 49.4); ctx.textAlign = 'start';
    ctx.fillStyle = 'rgba(241,239,226,.72)'; ctx.fillText('INNER LAYERS: 0 V PLANE, 5 V PLANE', 0, 73);
  }
  ctx.restore();
}
function drawOutline(I, hl) {
  const L = I.L, t = L.tier, x = I.ax, y = I.ay, s = S.s;
  const lw = { 2: 0.9, 3: 1.6, 4: 3, 5: 5, 6: 7 }[t] || 1;
  ctx.strokeStyle = hl ? COL.hl : COL.silk; ctx.lineWidth = Math.max(lw, (hl ? 2 : 0.8) / s);
  ctx.beginPath();
  if (/^MUX/.test(I.type)) { ctx.moveTo(x, y); ctx.lineTo(x + L.w, y + L.h * 0.1); ctx.lineTo(x + L.w, y + L.h * 0.9); ctx.lineTo(x, y + L.h); ctx.closePath(); }
  else ctx.roundRect(x, y, L.w, L.h, 3 + t * 2);
  ctx.stroke();
  if (I.type === 'DFF') { const q = L.ports.find((p) => p.label === 'clk'); if (q) { ctx.beginPath(); ctx.moveTo(x, y + q.y - 4); ctx.lineTo(x + 6, y + q.y); ctx.lineTo(x, y + q.y + 4); ctx.stroke(); } }
  const fz = L.fz;
  if (fz * s >= 6.5) {
    ctx.fillStyle = hl ? COL.hl : COL.silk; ctx.font = `700 ${fz}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`;
    ctx.fillText(L.name, x + L.pad, y + L.pad * 0.55 + fz);
    if (fz * s >= 9 && I.parent) {
      const c = counts(I);
      ctx.font = `500 ${fz * 0.55}px "IBM Plex Mono", monospace`; ctx.fillStyle = 'rgba(241,239,226,.72)';
      ctx.fillText(`${I.t.title.toUpperCase()} · ${c.gates} GATES · ${c.fets} FETS${c.diodes ? ` · ${c.diodes} DIODES` : ''}`, x + L.pad, y + L.pad * 0.55 + fz * 1.75);
    }
  }
  if (4 * s >= 6) {
    ctx.font = '500 4px "IBM Plex Mono", monospace'; ctx.fillStyle = 'rgba(241,239,226,.85)';
    for (const q of L.ports) {
      const st = stateOf(q.idx);
      ctx.fillStyle = st === 1 ? COL.litTop : 'rgba(241,239,226,.85)';
      if (q.dir === 'in') ctx.fillText(q.label, x + 2.5, y + q.y - 1.2); else { ctx.textAlign = 'end'; ctx.fillText(q.label, x + L.w - 2.5, y + q.y - 1.2); ctx.textAlign = 'start'; }
    }
  }
}
function drawInst(I, labelled) {
  const L = I.L;
  if (!vis(I.ax, I.ay, L.w, L.h)) return;
  if (I.parent && L.w * S.s < 12) { const f = fade(I.glow); ctx.fillStyle = f > 0 ? `rgba(54,240,212,${0.3 + 0.7 * f})` : 'rgba(241,239,226,.2)'; ctx.fillRect(I.ax, I.ay, L.w, L.h); return; }
  const sw = L.w * S.s, big = I.parent && !labelled && L.fz * S.s < 6.5 && sw >= 70 && sw <= 1100;
  drawSegs(I);
  for (const it of L.items) {
    if (it.kind === 'inst') drawInst(it.obj, labelled || big);
    else if (it.w * S.s < 0.8 && it.h * S.s < 0.8) continue;   // smaller than a pixel: its wiring shows it
    else if (vis(it.ax - 4, it.ay - 4, it.w + 8, it.h + 12)) (it.kind === 'gate' ? drawGate : drawPart)(it);
  }
  drawOutline(I, I === hoverI);
  if (big) bigLabel(I);
}
/* zoomed out, a block's own label is too small: write its name large across it */
function bigLabel(I) {
  const L = I.L, name = L.name, px = Math.max(11, Math.min(30, (L.w * S.s) / (name.length * 0.62) * 0.85));
  const fz = px / S.s;
  ctx.font = `700 ${fz}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`;
  const tw = ctx.measureText(name).width, cx = I.ax + L.w / 2, cy = I.ay + L.h / 2;
  ctx.fillStyle = 'rgba(7,26,16,.82)'; ctx.fillRect(cx - tw / 2 - fz * 0.3, cy - fz * 0.8, tw + fz * 0.6, fz * 1.15);
  ctx.fillStyle = I === hoverI ? COL.hl : COL.silk; ctx.textAlign = 'center'; ctx.fillText(name, cx, cy + fz * 0.15); ctx.textAlign = 'start';
}
let drawQueued = false;
function requestDraw() { if (!drawQueued) { drawQueued = true; requestAnimationFrame(() => { drawQueued = false; draw(); }); } }
function draw() {
  ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0); ctx.lineJoin = 'round';
  ctx.fillStyle = '#071a10'; ctx.fillRect(0, 0, S.cw, S.ch);
  ctx.setTransform(S.dpr * S.s, 0, 0, S.dpr * S.s, -S.vx * S.s * S.dpr, -S.vy * S.s * S.dpr);
  const T = MC.top;
  const bg = ctx.createLinearGradient(T.ax, T.ay, T.ax + T.L.w * 0.6, T.ay + T.L.h * 1.4);
  bg.addColorStop(0, '#104529'); bg.addColorStop(0.5, COL.board); bg.addColorStop(1, '#0b3320');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(T.ax - 30, T.ay - 30, T.L.w + 60, T.L.h + 60, 40); ctx.fill();
  for (const [hx, hy] of [[-12, -12], [T.L.w + 12, -12], [-12, T.L.h + 12], [T.L.w + 12, T.L.h + 12]]) { ctx.beginPath(); ctx.arc(T.ax + hx, T.ay + hy, 9, 0, 6.29); ctx.fillStyle = '#071a10'; ctx.fill(); ctx.strokeStyle = COL.via; ctx.lineWidth = 3; ctx.stroke(); }
  drawInst(T);
  drawPowerIn(T);
  if (hoverPrim && hoverPrim.kind !== 'inst') { ctx.strokeStyle = COL.hl; ctx.lineWidth = Math.max(1, 1.5 / S.s); ctx.strokeRect(hoverPrim.ax - 2, hoverPrim.ay - 2, hoverPrim.w + 4, hoverPrim.h + 6); }
}
let hoverPrim = null;

/* ================================================================ view: fit, zoom, animate, hit test */
function fitRect(x, y, w, h, margin = 1.12) {
  const s = Math.min(S.cw / (w * margin), S.ch / (h * margin));
  return { s, vx: x + w / 2 - S.cw / s / 2, vy: y + h / 2 - S.ch / s / 2 };
}
let anim = null;
function goTo(t, ms = 450) {
  const from = { s: S.s, vx: S.vx, vy: S.vy }, t0 = performance.now();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  cancelAnimationFrame(anim);
  const step = (now) => {
    const k = reduce ? 1 : Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const ls = Math.log(from.s) + (Math.log(t.s) - Math.log(from.s)) * e; S.s = Math.exp(ls);
    const cx0 = from.vx + S.cw / from.s / 2, cy0 = from.vy + S.ch / from.s / 2, cx1 = t.vx + S.cw / t.s / 2, cy1 = t.vy + S.ch / t.s / 2;
    S.vx = cx0 + (cx1 - cx0) * e - S.cw / S.s / 2; S.vy = cy0 + (cy1 - cy0) * e - S.ch / S.s / 2;
    draw(); if (k < 1) anim = requestAnimationFrame(step); else onViewChanged();
  };
  anim = requestAnimationFrame(step);
}
function zoomTo(I) { focusI = I; goTo(fitRect(I.ax, I.ay, I.L.w, I.L.h)); showInfo(I); }
function hitAt(wx, wy) {
  let I = MC.top, prim = null;
  outer: for (;;) {
    for (const it of I.L.items) {
      if (wx >= it.ax && wx <= it.ax + it.w && wy >= it.ay && wy <= it.ay + it.h) { if (it.kind === 'inst') { I = it.obj; continue outer; } prim = it; break outer; }
    }
    break;
  }
  return { I, prim };
}
function zoomAt(sx, sy, f) {
  const wx = S.vx + sx / S.s, wy = S.vy + sy / S.s;
  S.s = Math.min(40, Math.max(minScale(), S.s * f));
  S.vx = wx - sx / S.s; S.vy = wy - sy / S.s;
  requestDraw(); onViewChanged();
}
const minScale = () => Math.min(S.cw / (MC.top.L.w * 1.4), S.ch / (MC.top.L.h * 1.4));

/* ================================================================ typing
   A machine works through each key in many clocks, so someone typing gets ahead of it. A pressed key waits here, in
   order, until the machine can take it: each page says when that is (ready), how a key goes in (send), and which key
   resets the hardware at once (reset). The opening example steps aside for the first key: if it is still being worked
   out, the machine goes back to how it was just after power-on (home). */
const TYPED = { wait: [], ready: () => true, send: (k) => MC.press(k), clear: null, reset: null, home: null, onHome: null };
const saveMachine = () => ({ v: VALS.slice(), lc: MC.sim.ev.map((e) => e.lc) });
function loadMachine(m) {
  const on = MC.run(); VALS.set(m.v); MC.sim.ev.forEach((e, i) => { e.lc = m.lc[i]; });
  if (MC.run() !== on) MC.setRun(on);
}
function feedKeys() { while (TYPED.wait.length && TYPED.ready()) TYPED.send(TYPED.wait.shift()); }
function typeKey(k) {
  const home = TYPED.home; TYPED.home = null;
  if (home && !TYPED.ready()) { loadMachine(home); if (TYPED.onHome) TYPED.onHome(); }
  if (k === TYPED.reset || k === TYPED.clear) TYPED.wait.length = 0;
  if (k === TYPED.reset) { TYPED.send(k); return; }
  if (TYPED.wait.length < 60) TYPED.wait.push(k);
  feedKeys();
}
const waitingText = () => (TYPED.wait.length ? ` · keys waiting <b>${TYPED.wait.length}</b>` : '');
/* Enter and the space bar belong to a button someone has tabbed to; a mouse click leaves no button holding them. */
const forButton = (e) => (e.key === 'Enter' || e.key === ' ') && !!(e.target.closest && e.target.closest('button'));
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b && e.detail) b.blur(); });
/* a short message: in the calculator's own card, or over the board when that card is closed (or the page has none) */
let noteT = 0;
function note(s) {
  const own = document.getElementById('note'), open = own && own.parentElement.getClientRects().length > 0;
  let el = open ? own : document.getElementById('toast');
  if (!el) {
    el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status');
    Object.assign(el.style, { position: 'absolute', left: '50%', top: '58px', transform: 'translateX(-50%)', zIndex: 6, width: 'max-content', maxWidth: 'min(440px, calc(100% - 32px))', boxSizing: 'border-box',
      padding: '10px 14px', borderRadius: '10px', background: 'rgba(12, 22, 17, .96)', border: '1px solid rgba(255, 180, 140, .5)', color: '#ffb48c', font: '500 13px/1.45 var(--mono)', pointerEvents: 'none' });
    document.getElementById('stage').append(el);
  }
  for (const id of ['note', 'toast']) { const x = document.getElementById(id); if (x) x.hidden = x !== el; }
  el.textContent = s; clearTimeout(noteT); noteT = setTimeout(() => { el.hidden = true; }, 6000);
}
const RUNNOTE = 'The clock is on RUN: slide the RUN/STEP switch to STEP first, then each press of the STEP button is one clock.';
const STEPNOTE = 'The clock is on STEP: press STEP ▸ (or the space bar) to move the program along, or slide the switch to RUN.';

/* ================================================================ activity glow */
const GLOW_MS = 1400;
let GATES_ALL = [];
function indexGates() {
  GATES_ALL = [];
  (function walk(I, anc) { for (const it of I.L.items) { if (it.kind === 'inst') walk(it.obj, anc.concat(it.obj)); else if (it.kind === 'gate') GATES_ALL.push({ it, anc }); } })(MC.top, []);
}
function markActivity(before) {
  const now = performance.now();
  for (const { it, anc } of GATES_ALL) { const o = it.g.outIdx; if (o >= 0 && VALS[o] !== before[o]) { it.glow = now; for (const a of anc) a.glow = now; } }
  glowLoop();
}
let glowing = false;
function glowLoop() { if (glowing) return; glowing = true; const tick = () => { draw(); if (performance.now() - lastAct < GLOW_MS + 100) requestAnimationFrame(tick); else { glowing = false; draw(); } }; requestAnimationFrame(tick); }
let lastAct = 0;
const fade = (t) => (t ? Math.max(0, 1 - (performance.now() - t) / GLOW_MS) : 0);

/* the keys of a block as a grid shaped like the calculator's panel (rows of key names, [name, slots] for a wide key,
   null for an empty place). The grid is one item to the block's layout; each key's line drops beside it into the
   channel under its row (the rightmost key's line on top, so none crosses another) and leaves at the grid's right
   edge, where the block's own wiring picks it up. */
function keyGridOf(items, rows) {
  const keys = items.filter((it) => it.kind === 'part' && it.obj.kind === 'KEY'); if (!keys.length) return null;
  const byKey = new Map(keys.map((k) => [String(k.obj.key), k])), KW = keys[0].w, KH = keys[0].h, po = keys[0].pins[0].y;
  const slots = Math.max(...rows.map((r) => r.reduce((t, k) => t + (Array.isArray(k) ? k[1] : 1), 0))), unit = KW + 6, totalW = slots * (unit + 16), gw = totalW + 8;
  const pos = [], pins = [], used = new Set(); let y = 4;
  const row = (cells) => {
    const nsl = cells.reduce((t, [, w]) => t + w, 0), sw = totalW / nsl, rk = []; let sl = 0;
    for (const [k, w] of cells) { const it = k == null ? null : byKey.get(String(k)); if (it && !used.has(it)) { used.add(it); rk.push({ it, x: sl * sw + (w * sw - unit) / 2, y }); } sl += w; }
    rk.sort((a, b) => b.x - a.x).forEach((p, i) => { p.ly = y + KH + 4 + i * 4; pos.push(p); pins.push({ x: gw, y: p.ly, net: p.it.pins[0].net, dir: 'out' }); });
    y += KH + 4 + rk.length * 4 + 8;
  };
  for (const r of rows) row(r.map((k) => (Array.isArray(k) ? k : [k, 1])));
  const rest = keys.filter((k) => !used.has(k));
  for (let i = 0; i < rest.length; i += slots) row(rest.slice(i, i + slots).map((k) => [k.obj.key, 1]));
  const item = { name: '__keys', kind: 'grid', obj: { kind: 'GRID' }, w: gw, h: y, pins };
  const place = (gx, gy, segs, vias) => {
    for (const p of pos) {
      p.it.x = gx + p.x; p.it.y = gy + p.y;
      const ni = nidx(p.it.pins[0].net), px = gx + p.x + KW, py = gy + p.y + po, dx = px + 5, ly = gy + p.ly;
      segs.push([px, py, dx, py, 0, ni, 0], [dx, py, dx, ly, 1, ni, 1], [dx, ly, gx + gw, ly, 0, ni, 0]);
      vias.push([dx, py, ni], [dx, ly, ni]);
    }
  };
  return { keys, item, place };
}
/* a keypad laid out like the calculator's own keys (rows: key names, or [name, slots] for a wide key). Each key is a
   cell: its switch, the AND gate that lets the scanner see it on its row, and the diode onto its column line. Above
   each row of keys run the row lines it needs, fed down the left edge (the top input on the outermost line, so none
   crosses another); below it run the column lines, which leave down the right edge to the outputs and their
   pull-downs. */
function layKeypad(I, items, ports, tier, pad, fz, lh, rows) {
  const sinkOf = (net, ok) => items.find((it) => ok(it) && it.pins.some((q) => q.dir === 'in' && q.net === net));
  const cell = new Map();
  for (const it of items) if (it.kind === 'part' && it.obj.kind === 'KEY') {
    const and = sinkOf(it.pins[0].net, (x) => x.kind === 'gate'); if (!and) continue;
    const out = and.pins.find((q) => q.dir === 'out').net, dio = sinkOf(out, (x) => x.kind === 'part' && x.obj.kind === 'DIODE'); if (!dio) continue;
    const kin = and.pins.findIndex((q) => q.net === it.pins[0].net), rin = kin === 0 ? 1 : 0;
    cell.set(String(it.obj.key), { sw: it, and, dio, kin, rin, row: and.pins[rin].net, col: dio.pins[1].net });
  }
  const inP = ports.filter((q) => q.dir === 'in'), outP = ports.filter((q) => q.dir === 'out');
  const rowNets = inP.map((q) => q.net).filter((n) => [...cell.values()].some((c) => c.row === n));
  const colNets = outP.map((q) => q.net).filter((n) => [...cell.values()].some((c) => c.col === n));
  const nR = rowNets.length, nC = colNets.length, c0 = cell.values().next().value, GW = c0.and.w, KH = c0.sw.h;
  const CW = 50 + 8 + GW + 28 + 16;
  const segs = [], vias = [], seg = (x1, y1, x2, y2, net, role) => segs.push([x1, y1, x2, y2, x1 === x2 ? 1 : 0, nidx(net), role]);
  const spL = (i) => pad + 8 + (nR - 1 - i) * 4, X0 = pad + 8 + nR * 4 + 12;
  const slots = Math.max(...rows.map((r) => r.reduce((t, k) => t + (Array.isArray(k) ? k[1] : 1), 0))), totalW = slots * CW;
  const spR = (j) => X0 + totalW + 8 + (nC - 1 - j) * 4, xPull = X0 + totalW + 8 + nC * 4 + 16, W = xPull + 14 + 10 + pad;
  let y = lh + pad;
  const rowSpan = rowNets.map(() => [Infinity, -Infinity]), colSpan = colNets.map(() => [Infinity, -Infinity]);
  rowNets.forEach((n, i) => { const q = inP.find((p) => p.net === n); q.x = 0; q.y = y + 2 + i * 5; seg(0, q.y, spL(i), q.y, n, 0); rowSpan[i][0] = q.y; });
  y += nR * 5 + 8;
  const placed = new Set();
  for (const r of rows) {
    const keys = r.map((k) => (Array.isArray(k) ? k : [k, 1])).filter(([k]) => cell.has(String(k)));
    const used = rowNets.filter((n) => keys.some(([k]) => cell.get(String(k)).row === n));
    const lineY = new Map(used.map((n, i) => [n, y + 2 + i * 4])); y += used.length * 4 + 6;
    const keyY = y, nsl = keys.reduce((t, [, w]) => t + w, 0), slotW = totalW / nsl;
    let sl = 0, bottom = keyY + KH;
    const usedC = colNets.filter((n) => keys.some(([k]) => cell.get(String(k)).col === n));
    const taps = [];
    for (const [k, w] of keys) {
      const c = cell.get(String(k)), x = X0 + sl * slotW + (w * slotW - CW) / 2; sl += w;
      c.sw.x = x; c.sw.y = keyY;
      const ko = c.sw.pins[0].y;   // the switch's line comes out level with the AND gate's key input
      c.and.x = x + 58; c.and.y = keyY + ko - c.and.pins[c.kin].y;
      c.dio.x = c.and.x + GW; c.dio.y = c.and.y + c.and.pins[2].y - 6;
      [c.sw, c.and, c.dio].forEach((it) => placed.add(it));
      bottom = Math.max(bottom, c.and.y + c.and.h);
      seg(x + 50, keyY + ko, c.and.x, keyY + ko, c.sw.pins[0].net, 2);
      const ly = lineY.get(c.row), py = c.and.y + c.and.pins[c.rin].y, ri = rowNets.indexOf(c.row);
      seg(c.and.x - 4, ly, c.and.x - 4, py, c.row, 1); seg(c.and.x - 4, py, c.and.x, py, c.row, 2); vias.push([c.and.x - 4, ly, nidx(c.row)], [c.and.x - 4, py, nidx(c.row)]);
      rowSpan[ri][1] = Math.max(rowSpan[ri][1], ly);
      taps.push([c.dio.x + 28, c.dio.y + 6, c.col]);
    }
    for (const n of used) { const xs = keys.filter(([k]) => cell.get(String(k)).row === n).map(([k]) => cell.get(String(k)).and.x - 4); seg(spL(rowNets.indexOf(n)), lineY.get(n), Math.max(...xs), lineY.get(n), n, 0); vias.push([spL(rowNets.indexOf(n)), lineY.get(n), nidx(n)]); }
    const cY = new Map(usedC.map((n, i) => [n, bottom + 6 + i * 4]));
    for (const [tx, ty, n] of taps) { seg(tx, ty, tx, cY.get(n), n, 1); vias.push([tx, cY.get(n), nidx(n)]); }
    for (const n of usedC) {
      const j = colNets.indexOf(n), xs = taps.filter((t) => t[2] === n).map((t) => t[0]);
      seg(Math.min(...xs), cY.get(n), spR(j), cY.get(n), n, 0); vias.push([spR(j), cY.get(n), nidx(n)]);
      colSpan[j][0] = Math.min(colSpan[j][0], cY.get(n));
    }
    y = bottom + 6 + usedC.length * 4 + 10;
  }
  rowNets.forEach((n, i) => { if (rowSpan[i][1] > rowSpan[i][0]) seg(spL(i), rowSpan[i][0], spL(i), rowSpan[i][1], n, 1); });
  // the column lines leave at the bottom right, each with its pull-down
  y += 4;
  colNets.forEach((n, j) => {
    const q = outP.find((p) => p.net === n), py = y + j * 36;
    q.x = W; q.y = py;
    seg(spR(j), colSpan[j][0], spR(j), py, n, 1); seg(spR(j), py, W, py, n, 2); vias.push([spR(j), py, nidx(n)]);
    const pd = items.find((it) => it.kind === 'part' && it.obj.kind === 'PULLDOWN' && it.pins[0].net === n);
    if (pd) { pd.x = xPull; pd.y = py - 5; placed.add(pd); }
  });
  y += nC * 36;
  for (const it of items) if (!placed.has(it)) { it.x = pad + 8; it.y = y; y += it.h + 10; }
  for (const q of ports) { q.idx = nidx(q.net); if (q.y == null) { q.x = q.dir === 'in' ? 0 : W; q.y = lh + pad; } }
  const name = niceName(I).toUpperCase();
  I.L = { w: Math.max(W, name.length * fz * 0.62 + 2 * pad + 10), h: y + pad, items, ports, segs, vias, tier, pad, fz, name, gates: 0 };
}
/* a diode-ROM column selector as the grid it is: a row per output bit, a column per ROM column. Each row's bit lines
   come in along the channel above it (the highest column on top, so none crosses another) and drop into their AND
   gates; the column-select lines run down between the columns; each AND passes its bit through a diode onto the row's
   output line, which a pull-down holds at 0 and which leaves at the right. */
function laySelector(I, items, ports, tier, pad, fz, lh) {
  const gate = new Map(), dio = new Map(), pull = new Map();
  for (const it of items) {
    let m;
    if ((m = /^s(\d+)_(\d+)$/.exec(it.name))) gate.set(m[1] + ',' + m[2], it);
    else if ((m = /^z(\d+)_(\d+)$/.exec(it.name))) dio.set(m[1] + ',' + m[2], it);
    else if ((m = /^pd(\d+)$/.exec(it.name))) pull.set(+m[1], it);
  }
  const key = (s) => s.split(',').map(Number);
  const bits = [...new Set([...gate.keys()].map((s) => key(s)[0]))].sort((a, b) => a - b);
  const csAll = [...new Set([...gate.keys()].map((s) => key(s)[1]))].sort((a, b) => a - b), nC = csAll.length;
  const g0 = gate.values().next().value, GW = g0.w, GH = g0.h, P = 5, top = lh + pad;
  const X = (c) => pad + 20 + csAll.indexOf(c) * (GW + 28 + 18);
  const segs = [], vias = [], seg = (x1, y1, x2, y2, net, role) => segs.push([x1, y1, x2, y2, x1 === x2 ? 1 : 0, nidx(net), role]);
  const portAt = new Map(ports.map((q) => [q.net, q]));
  const lastX = X(csAll[nC - 1]) + GW + 28, W = lastX + 60 + pad;
  const csY = (c) => top + 4 + (nC - 1 - csAll.indexOf(c)) * P;
  let y = top + 4 + nC * P + 8;
  const csBottom = new Map(); let pdEnd = 0;
  for (const b of bits) {
    const bandY = (c) => y + 2 + (nC - 1 - csAll.indexOf(c)) * P, gy = y + nC * P + 6, Iy = gy + GH + 6;
    let outNet = null;
    for (const c of csAll) {
      const gk = b + ',' + c, g = gate.get(gk); if (!g) continue;
      g.x = X(c); g.y = gy;
      const bl = g.pins[0].net, cs = g.pins[1].net, by = bandY(c), q = portAt.get(bl);
      if (q) { q.x = 0; q.y = by; }
      seg(0, by, X(c) - 5, by, bl, 0); seg(X(c) - 5, by, X(c) - 5, gy + g.pins[0].y, bl, 1); seg(X(c) - 5, gy + g.pins[0].y, X(c), gy + g.pins[0].y, bl, 2);
      vias.push([X(c) - 5, by, nidx(bl)], [X(c) - 5, gy + g.pins[0].y, nidx(bl)]);
      seg(X(c) - 10, gy + g.pins[1].y, X(c), gy + g.pins[1].y, cs, 2); vias.push([X(c) - 10, gy + g.pins[1].y, nidx(cs)]);
      csBottom.set(c, { y: gy + g.pins[1].y, net: cs });
      const d = dio.get(gk);
      if (d) { d.x = X(c) + GW; d.y = gy + g.pins[2].y - 6; outNet = d.pins[1].net; seg(d.x + 28, gy + g.pins[2].y, d.x + 28, Iy, outNet, 1); vias.push([d.x + 28, Iy, nidx(outNet)]); }
    }
    if (outNet) {
      const xs = csAll.filter((c) => dio.get(b + ',' + c)).map((c) => X(c) + GW + 28);
      seg(Math.min(...xs), Iy, W, Iy, outNet, 2);
      const pd = pull.get(b); if (pd) { pd.x = lastX + 24; pd.y = Iy - 5; pdEnd = pd.y + pd.h; }
      const q = portAt.get(outNet); if (q) { q.x = W; q.y = Iy; }
    }
    y = Iy + 12;
  }
  for (const c of csAll) {   // the select line for column c: in at the top, down past every row
    const b = csBottom.get(c); if (!b) continue;
    const q = portAt.get(b.net); if (q) { q.x = 0; q.y = csY(c); }
    seg(0, csY(c), X(c) - 10, csY(c), b.net, 0); seg(X(c) - 10, csY(c), X(c) - 10, b.y, b.net, 1); vias.push([X(c) - 10, csY(c), nidx(b.net)]);
  }
  let oy = y; for (const it of items) if (it.x == null) { it.x = pad + 10; it.y = oy; oy += it.h + 10; }
  for (const q of ports) { q.idx = nidx(q.net); if (q.y == null) { q.x = q.dir === 'in' ? 0 : W; q.y = top; } }
  const name = niceName(I).toUpperCase();
  I.L = { w: Math.max(W, name.length * fz * 0.62 + 2 * pad + 10), h: Math.max(y, oy, pdEnd + 2) + pad, items, ports, segs, vias, tier, pad, fz, name, gates: 0 };
}
/* a diode ROM laid out as the grid it is: row lines across, column lines down, a diode at each crossing that has
   one; the pull-downs and buffers sit under their columns and the outputs leave as a ribbon. A row line runs in the
   gap above its diodes and drops to each one's anode through a via, so no line passes under or over a diode. */
function layMatrix(I, items, ports, dio, tier, pad, fz, lh) {
  const rowsN = [], colsN = [];
  for (const it of dio) { const a = it.pins[0].net, k = it.pins[1].net; if (!rowsN.includes(a)) rowsN.push(a); if (!colsN.includes(k)) colsN.push(k); }
  { const hk = (HINTS[I.type] || {}).colKey; if (hk) colsN.sort((a, b) => hk(a) - hk(b)); }
  const DX = 46, DY = 16, X0 = pad + 60, Y0 = lh + pad + 16;
  const rowY = (r) => Y0 + r * DY, lineY = (r) => rowY(r) - 7.5, colX = (c) => X0 + c * DX + 34;
  const segs = [], vias = [], seg = (x1, y1, x2, y2, net, role) => segs.push([x1, y1, x2, y2, x1 === x2 ? 1 : 0, nidx(net), role]);
  const lastC = new Map(), firstR = new Map();
  for (const it of dio) {
    const r = rowsN.indexOf(it.pins[0].net), c = colsN.indexOf(it.pins[1].net);
    it.x = X0 + c * DX; it.y = rowY(r) - 6;
    lastC.set(r, Math.max(lastC.get(r) || 0, it.x)); firstR.set(c, Math.min(firstR.has(c) ? firstR.get(c) : 1e9, rowY(r)));
    seg(it.x, lineY(r), it.x, rowY(r), it.pins[0].net, 1); vias.push([it.x, lineY(r), nidx(it.pins[0].net)], [it.x, rowY(r), nidx(it.pins[0].net)]);
    seg(it.x + 28, rowY(r), colX(c), rowY(r), it.pins[1].net, 2); vias.push([colX(c), rowY(r), nidx(it.pins[1].net)]);
  }
  const Yb = rowY(rowsN.length - 1) + 22, colIdx = new Map(colsN.map((n, c) => [n, c]));
  const rest = items.filter((it) => !dio.includes(it));
  const outs = [];
  let ex = X0 + colsN.length * DX + 50, ey = Y0;
  const bufs = rest.filter((it) => { const ip = it.pins.find((q) => q.dir === 'in'); return ip && colIdx.has(ip.net) && it.obj.kind !== 'PULLDOWN'; });
  const BH = Math.max(0, ...bufs.map((it) => it.h)), B0 = Yb + 46, below = bufs.length ? B0 + 3 * (BH + 14) : Yb + 114, bufOf = new Map();
  for (const it of rest) {
    const ip = it.pins.find((q) => q.dir === 'in'), c = ip ? colIdx.get(ip.net) : undefined;
    if (c != null && it.obj.kind === 'PULLDOWN') { it.x = colX(c); it.y = Yb; }
    else if (c != null) {
      // the buffers under the grid are twice as wide as a column, so they stand in three rows, three columns to a
      // group; the second and third columns' lines step aside into the free lanes between the groups
      const p = c % 3, x0 = colX(c - p); it.lane = p === 0 ? x0 : x0 + it.w + (p === 1 ? 20 : 12);
      it.x = it.lane; it.y = B0 + p * (BH + 14); it.col = c;
    }
    else { it.x = ex; it.y = ey; ey += it.h + 12; }
    if (it.col != null) bufOf.set(it.col, it);
    for (const q of it.pins) if (q.dir === 'in' && nidx(q.net) >= 0 && nidx(q.net) < 2) { seg(it.x + q.x - 4.5, it.y + q.y, it.x + q.x, it.y + q.y, q.net, 2); vias.push([it.x + q.x - 4.5, it.y + q.y, nidx(q.net), 1]); }
    const op = it.pins.find((q) => q.dir === 'out'); if (op) outs.push([it, op]);
  }
  for (const [c, y0] of firstR) {
    const it = bufOf.get(c), n = colsN[c], x = colX(c);
    if (!it) { seg(x, y0, x, below, n, 1); continue; }
    const py = it.y + it.pins.find((q) => q.dir === 'in').y, jog = Yb + 34 + (c % 3 === 1 ? 0 : 4);
    if (it.lane === x) seg(x, y0, x, py, n, 1);
    else { seg(x, y0, x, jog, n, 1); seg(x, jog, it.lane, jog, n, 0); seg(it.lane, jog, it.lane, py, n, 1); vias.push([x, jog, nidx(n)], [it.lane, jog, nidx(n)]); }
  }
  const W0 = Math.max(X0 + colsN.length * DX + 60, ex + 80, ...bufs.map((it) => it.x + it.w - 10)), ribbon = below + (bufs.length ? 6 : 70);
  const inP = ports.filter((q) => q.dir === 'in'), outP = ports.filter((q) => q.dir === 'out');
  inP.forEach((q, k) => { const r = rowsN.indexOf(q.net); q.y = r >= 0 ? lineY(r) : Y0 + k * 8; q.x = 0; if (r >= 0) seg(0, q.y, lastC.get(r), q.y, q.net, 0); });
  const name = I.parent ? niceName(I).toUpperCase() : 'CALCULATOR';
  const W = Math.max(W0 + 40, name.length * fz * 0.62 + 2 * pad + 10);
  outs.forEach(([it, op], k) => {
    const q = outP.find((pp) => pp.net === op.net); if (!q) return;
    const ox = it.x + op.x, oy = it.y + op.y;
    if (it.col != null) { const ry = ribbon + it.col * 5; q.y = ry; seg(ox, oy, ox + 4, oy, op.net, 0); seg(ox + 4, oy, ox + 4, ry, op.net, 1); seg(ox + 4, ry, W, ry, op.net, 2); vias.push([ox + 4, oy, nidx(op.net)], [ox + 4, ry, nidx(op.net)]); }
    else { q.y = oy; seg(ox, oy, W, oy, op.net, 2); }
    q.x = W;
  });
  outP.forEach((q) => {   // an output that is a column itself (a bit line leaving the array): down its column, out along the ribbon
    if (q.x != null) return;
    const c = colIdx.get(q.net);
    if (c != null) { const ry = ribbon + c * 5; seg(colX(c), below, colX(c), ry, q.net, 1); seg(colX(c), ry, W, ry, q.net, 2); vias.push([colX(c), ry, nidx(q.net)]); q.y = ry; }
    else q.y = ribbon;
    q.x = W;
  });
  for (const q of ports) q.idx = nidx(q.net);
  const H = Math.max(ribbon + colsN.length * 5, ey) + pad + 10;
  I.L = { w: W, h: H, items, ports, segs, vias, tier, pad, fz, name, gates: 0 };
}
