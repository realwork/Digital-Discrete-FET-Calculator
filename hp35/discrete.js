/* discrete.js: the HP-35 board, second version ("Discrete HP35").  hp35/build2.py pastes this after logic/board.js in a copy
   of hp35/board.html, just before the page's own code, so the first version is never edited.

   What is different:
   - the LED digits sit in one row directly above the keyboard, at twice the size, so both fit on the screen together;
   - a transistor that is on shines strong blue, and zoomed out every gate and register cell is one lamp, never smaller
     than a pixel or two: blue while its output is 1, dark while it is 0;
   - copper and gate outlines stay plain unless their button (Traces, Gates) is pressed. */

/* what the buttons switch: lamps, copper colored by its 1s, gate symbols filled while their output is 1, block names */
const LOOK = { lights: true, leds: true, traces: false, gates: false, labels: true };
const BLUE = { on: '#2e8bff', hot: '#a8d4ff', off: '#0a1a30', rgb: '30,120,255' };

/* No loose ends.  A line stays on top of the board where nothing is in its way, there is a hole wherever it changes sides, a
   supply line ends at its last part, and every end at 5 V or 0 V shows its hole down to that layer from as far away as the
   line itself can be seen.  `key` tells the lines apart. */
const HOLER = 0.9, holeR = (s) => Math.min(3, Math.max(1.2, 2.2 / s));   // a hole that joins the two sides: 0.65 mm across, as any board house makes them; one that ends in the 5 V or 0 V plane is drawn larger from afar
function tidy(segs, vias, key, power, signal, w, legs) {
  const E = 0.05, on = (q, x, y) => x > Math.min(q[0], q[2]) - E && x < Math.max(q[0], q[2]) + E && y > Math.min(q[1], q[3]) - E && y < Math.max(q[1], q[3]) + E;
  const meets = (a, b) => Math.min(Math.max(a[0], a[2]), Math.max(b[0], b[2])) - Math.max(Math.min(a[0], a[2]), Math.min(b[0], b[2])) > -0.8 && Math.min(Math.max(a[1], a[3]), Math.max(b[1], b[3])) - Math.max(Math.min(a[1], a[3]), Math.min(b[1], b[3])) > -0.8;
  for (const a of segs) if (a[4] === 1 && !segs.some((b) => b[4] === 0 && key(b) !== key(a) && meets(a, b))) a[4] = 0;
  for (const a of segs) if (power(a) && a[1] === a[3]) for (const e of [0, 2]) {   // a supply line that runs on past its last part
    const x = a[e], y = a[1]; if (x === 0 || x === w || legs.some(([p, q]) => Math.abs(p - x) < 1.2 && Math.abs(q - y) < 1.3)) continue;   // it goes on outside the part, or stands under a leg
    if (vias.some((v) => Math.abs(v[0] - x) < E && Math.abs(v[1] - y) < E) || segs.some((q) => q !== a && key(q) === key(a) && on(q, x, y))) continue;
    const xs = [...vias.map((v) => [v[0], v[1]]), ...segs.filter((q) => q !== a && key(q) === key(a)).flatMap((q) => [[q[0], q[1]], [q[2], q[3]]])].filter(([px, py]) => Math.abs(py - y) < E && on(a, px, py)).map(([px]) => px); if (xs.length) a[e] = xs.reduce((m, v) => (Math.abs(v - x) < Math.abs(m - x) ? v : m));
  }
  const holes = []; for (const a of segs) if (a[4] === 1) for (const b of segs) if (b[4] === 0 && key(a) === key(b)) for (const [x, y] of [[a[0], a[1]], [a[2], a[3]], [b[0], b[1]], [b[2], b[3]], ...(a[0] === a[2] && b[1] === b[3] ? [[a[0], b[1]]] : a[1] === a[3] && b[0] === b[2] ? [[b[0], a[1]]] : [])]) if (on(a, x, y) && on(b, x, y) && !holes.some((h) => Math.abs(h[0] - x) < 0.5 && Math.abs(h[1] - y) < 0.5)) holes.push([x, y, a]);
  for (let i = holes.length - 1; i > 0; i--) { const [x, y, a] = holes[i], o = holes.slice(0, i).find((h) => key(h[2]) === key(a) && Math.hypot(h[0] - x, h[1] - y) < 1.7); if (!o) continue;   // a drill needs room: two lines side by side share one hole
    const s = a.slice(); [s[0], s[1], s[2], s[3]] = [x, y, o[0], o[1]]; s[4] = 1; segs.push(s); holes.splice(i, 1); }
  return holes.map(([x, y, a]) => signal(x, y, a));
}
/* the legs stand on the top: a line that comes to one on the bottom surfaces just before it */
function surface(segs, vias, legs, key) {
  const holes = [], on = (q, [x, y]) => Math.min(Math.max(q[0], q[2]), x + 1.1) >= Math.max(Math.min(q[0], q[2]), x - 1.1) - 0.01 && Math.min(Math.max(q[1], q[3]), y + 1.2) >= Math.max(Math.min(q[1], q[3]), y - 1.2) - 0.01;
  for (const p of legs) {
    const at = segs.filter((q) => on(q, p)); if (!at.length || at.some((q) => !q[4])) continue; const a = at[0], e = Math.abs(a[1] - p[1]) < Math.abs(a[3] - p[1]) ? 0 : 2, x = a[e], y = a[e + 1], d = Math.sign(a[3 - e] - y), far = Math.abs(a[3 - e] - y), s = a.slice();
    if (far < 2.2) { holes.push([x, y, a]); continue; } a[e + 1] = y + 1.1 * d; s[0] = s[2] = x; s[1] = y; s[3] = y + 1.1 * d; s[4] = 0; segs.push(s); holes.push([x, y + 1.1 * d, a]);
  }
  return holes;
}
/* where the legs of the transistors [x, y, flipped] stand: a corner there stays square */
const fetPads = (list) => list.flatMap(([x, y, up]) => { const d = up ? -1 : 1; return [[x - 2.6, y - d * 3.5], [x + 2.6, y - d * 3.5], [x, y + d * 3.5]]; });
{ const done = finishLay; finishLay = (T) => {
  done(T); const pw = T.vias.filter((v) => v[3] === 1);
  for (const [x, y, k] of pw) for (const q of T.segs) if (q[5] === k) for (const e of [0, 2]) if (q[0] === q[2] ? q[0] === x && Math.abs(q[e + 1] - y) < 1.6 : q[1] === y && Math.abs(q[e] - x) < 1.6) { q[e] = x; q[e + 1] = y; }   // a supply line runs right into its hole
  T.vias = [...pw, ...tidy(T.segs, pw, (q) => q[5], (q) => q[5] === T.k.VDD || q[5] === T.k.GND, (x, y, a) => [x, y, a[5], 0], T.w, [...fetPads(T.fets), ...(T.spots || [])]).filter((h) => !pw.some((v) => Math.hypot(v[0] - h[0], v[1] - h[1]) < 1))];
  T.vias.push(...surface(T.segs, T.vias, fetPads(T.fets), (q) => q[5]).map(([x, y, a]) => [x, y, a[5], 0]));
  bevel(T.segs, [...T.vias, ...fetPads(T.fets), ...(T.spots || []), ...T.chips.flatMap(([, x, y, up]) => (up ? [[x, y - 3], [x, y + 3]] : [[x - 3, y], [x + 3, y]]))], (q) => q[5], 1.6);
  const edge = (q) => q[0] === 0 || q[2] === 0 || q[0] === T.w || q[2] === T.w; T.byLayer = [T.segs.filter((q) => q[4] === 1), T.segs.filter((q) => q[4] === 0)]; T.edgeByLayer = T.byLayer.map((l) => l.filter(edge)); return T; }; }
drawVias = (T, s) => {
  for (const pw of [0, 1]) {
    if (!pw && s <= 0.9) continue; ctx.beginPath(); let any = false; const r = pw ? holeR(s) : HOLER;
    for (const v of T.vias) { if (v[3] !== pw) continue; ctx.moveTo(v[0] + r, v[1]); ctx.arc(v[0], v[1], r, 0, 6.29); any = true; } if (!any) continue;
    ctx.fillStyle = pw ? '#1d2a22' : COL.board; ctx.fill(); ctx.strokeStyle = COL.via; ctx.lineWidth = Math.max(pw ? 0.7 : 0.4, (pw ? 0.9 : 0.6) / s); ctx.stroke();
  }
};

/* The LEDs: one small SMD LED with its resistor on the output of every gate and every register cell, lit while that output
   is a 1.  Its color says what kind of gate it is; blue is kept for the transistors.  [name, lit, middle, off, rgb] */
const LEDS = { and: ['AND', '#25e85c', '#dcffe6', '#0f3a1c', '37,232,92'], or: ['OR', '#ffd21a', '#fff6cf', '#3d3208', '255,210,26'], xor: ['XOR', '#ff57d0', '#ffe3f7', '#3f1433', '255,87,208'],
  not: ['NOT', '#f4f4ee', '#ffffff', '#3a3c3a', '240,240,230'], mem: ['memory', '#ff3b2f', '#ffe8de', '#4a1611', '255,59,47'], line: ['line', '#ff9420', '#ffe9c9', '#40240a', '255,148,32'] };
const LEDOF = { AND: 'and', NAND: 'and', OR: 'or', NOR: 'or', XOR: 'xor', NOT: 'not', BUF: 'not' };
const LEDON = {}, LEDOFF = []; for (const k in LEDS) LEDON[k] = [];
{ const bare = gateGeo;      // output -> LED -> 1 kΩ -> 0 V, in the free corner of the gate below its output line; 100 nF from 5 V to 0 V in the corner left of its first N transistor
  gateGeo = (p) => {
    const g = bare(p), y = g.out[1], x = g.cols[g.cols.length - 1].x + 8.5, xc = g.b === 'XOR' ? 18.4 : /OR/.test(g.b) ? 13.4 : 9, o = [g.outIdx, 0], V = [0, 0], G = [1, 0], seg = (x1, y1, x2, y2, n) => g.segs.push([x1, y1, x2, y2, 0, n[0], n[1]]);
    seg(x, y, x, y + 2.3, o); seg(x, y + 7.5, x, y + 11.6, [-2, 0]); seg(x, y + 16.2, x, g.yG, G); seg(xc, g.yG, x, g.yG, G);
    seg(xc, g.ny - 5.6, xc, g.ny - 1.2, V); g.vias.push([xc, g.ny - 5.6, 0, 0, 1]); seg(xc, g.ny + 3.2, xc, g.yG, G);
    const pw = g.vias.filter((v) => v[4] === 1), legs = fetPads(g.cols.flatMap((c) => [[c.px, g.py, false], [c.x, g.ny, true]])); g.vias = [...pw, ...tidy(g.segs, pw, (q) => q[5] * 2 + q[6], (q) => !q[6] && (q[5] === 0 || q[5] === 1), (sx, sy, a) => [sx, sy, a[5], a[6]], g.w, legs)];
    g.vias.push(...surface(g.segs, g.vias, legs, (q) => q[5] * 2 + q[6]).map(([sx, sy, a]) => [sx, sy, a[5], a[6]]));
    bevel(g.segs, [...g.vias, ...legs, [x, y + 2.3], [x, y + 7.5], [x, y + 11.6], [x, y + 16.2], [xc, g.ny - 1.2], [xc, g.ny + 3.2]], (q) => q[5] * 2 + q[6], 1.6);
    return Object.assign(g, { led: [x, y + 4.9], res: [x, y + 13.9], cap: [xc, g.ny + 1], up5: pw.find((v) => v[2] === 0 && v[1] === g.yV) });
  }; }
/* a part made of gates that has one output (oscillator, power-on reset, debounce) gets its LED behind that output */
function ledTail(T, kind = 'not') {
  if (T.tail) return T; const o = T.k.o, y = T.pinY.o, x = T.w + 1, w = T.w + 9, end = (q) => (q[0] === T.w ? 0 : q[2] === T.w ? 2 : -1);
  for (const q of T.segs) if (q[5] === o && end(q) >= 0) q[end(q)] = w;
  T.segs.push([x, y, x, y + 2.4, 0, o], [x, y + 7.6, x, y + 11.7, 0, T.k.INT], [x, y + 16.3, x, y + 18.8, 0, T.k.GND]); T.vias.push([x, y + 18.8, T.k.GND, 1]);
  T.chips.push(['LED', x, y + 5, true, o, kind], ['r', x, y + 14, true, -1, '102']);
  const h = Math.max(T.h, y + 21), edge = (q) => q[0] === 0 || q[2] === 0 || q[0] === w || q[2] === w;
  T.byLayer = [T.segs.filter((q) => q[4] === 1), T.segs.filter((q) => q[4] === 0)]; T.edgeByLayer = T.byLayer.map((l) => l.filter(edge));
  return Object.assign(T, { w, h, tail: true });
}
for (const [f, set] of [[oscLay, (g) => (oscLay = g)], [porLay, (g) => (porLay = g)], [debLay, (g) => (debLay = g)]]) set(() => ledTail(f()));

/* ---------------------------------------------------------------- layout: the display above the keyboard */
const DIGITK = 3, KEYK = 3;   // how much bigger the LED digits and the keys are drawn (and laid out) than on the first board
{ const base = partGeo, K = { LED7: DIGITK, KEY: KEYK, RUNSW: 2, STEPBTN: 1 }; partGeo = (p) => (BIG.has(p.kind) ? bigPart(p, K[p.kind]) : base(p)); }

/* The LED row.  Each digit has its eight segment gates stacked straight above it.  The eight segment lines run across,
   one above each row of gates; a digit's select line comes in along the top and runs down the left of its gates; the
   gates' outputs run down their right side and into the digit below. */
function layDigits(I, items, ports, tier, pad, fz, lh) {
  const segs = [], vias = [], by = new Map(items.map((it) => [it.name, it]));
  const H1 = (x1, x2, y, net, role) => segs.push([x1, y, x2, y, 0, nidx(net), role]), V1 = (x, y1, y2, net) => segs.push([x, y1, x, y2, 1, nidx(net), 1]), via1 = (x, y, net) => vias.push([x, y, nidx(net)]);
  const g0 = by.get('l14_0'), led0 = by.get('led14'), GW = g0.w, GH = g0.h, LW = led0.w, TR = 3.6;
  const pitch = Math.ceil(Math.max(8 * TR + 14 + LW, GW + 6 + 8 * TR + 4 + 14)), X0 = pad + 26, port = new Map(ports.map((q) => [q.net, q]));
  let y = lh + pad + 4;
  const yS = range(15).map((n) => y + n * 7); y += 15 * 7 + 6;
  const rowH = GH + 20, yRow = range(8).map((j) => y + 8 + j * rowH), yBus = yRow.map((v) => v - 6), yLed = y + 8 * rowH + 6;
  const segNet = range(8).map((j) => by.get('l14_' + j).pins[1].net);
  range(15).forEach((n) => {
    const i = 14 - n, gx = X0 + n * pitch, xS = gx - 14, xD = gx - 7, led = by.get('led' + i), sel = by.get(`l${i}_0`).pins[0].net;
    led.x = gx + GW + 6 + 8 * TR + 3; led.y = yLed;
    let last = 0;
    range(8).forEach((j) => {
      const g = by.get(`l${i}_${j}`), [a, b, o] = g.pins, xt = gx + GW + 6 + j * TR; g.x = gx; g.y = yRow[j];
      H1(xS, gx, g.y + a.y, sel, 2); via1(xS, g.y + a.y, sel); last = g.y + a.y;
      V1(xD, yBus[j], g.y + b.y, b.net); via1(xD, yBus[j], b.net); via1(xD, g.y + b.y, b.net); H1(xD, gx, g.y + b.y, b.net, 2);
      const yo = g.y + o.y, yp = led.y + led.pins[j].y;
      H1(gx + GW, xt, yo, o.net, 0); via1(xt, yo, o.net); V1(xt, yo, yp, o.net); via1(xt, yp, o.net); H1(xt, led.x, yp, o.net, 2);
    });
    const q = port.get(sel); q.x = 0; q.y = yS[n]; H1(0, xS, yS[n], sel, 0); via1(xS, yS[n], sel); V1(xS, yS[n], last, sel);
  });
  segNet.forEach((net, j) => { const q = port.get(net); q.x = 0; q.y = yBus[j]; H1(0, X0 + 14 * pitch - 7, yBus[j], net, 0); });
  for (const q of ports) q.idx = nidx(q.net);
  I.L = { w: X0 + 14 * pitch + GW + 9 + 8 * TR + LW + 12 + pad, h: yLed + led0.h + 8 + pad, items, ports, segs, vias, tier, pad, fz, name: niceName(I).toUpperCase(), gates: 0, bands: 1, left: 0, tries: 1 };
}

/* the floorplan: the display with the keyboard right under it (and the clock, with its RUN and STEP, under that), then the
   arithmetic chip, then the timing chip; ROMs 0 and 1; then ROM 2.
   In the arithmetic chip the control (timing, instruction, decoder) is on top; below it, at the edge that faces the
   keyboard and level with the digits and keys, the adder between registers B and A; then the stack as it reads, T Z Y X
   from the top; then the display decoder and the memory.
   In registers A, B and C every gate stands just before the cell it feeds, so the bits run along one chain, folded. */
const chain = (bands, at) => ({ bands, col: Object.fromEntries(range(60).map((k) => ['r' + (k + 1), 62 - k]).concat(Object.entries(at).flatMap(([c, names]) => names.split(' ').map((n) => [n, +c])))) });
const FLOOR = {
  AREG: chain(9, { 0.1: 'nu rs nsr', 0.2: 'nf h60a0 h60a1', 0.3: 'h60o', 5.1: 'i56a0 i56a1 i56a2 i56a3', 5.2: 'i56a4 i56a5 i56a6', 5.3: 'i56o0', 5.4: 'i56ox', 6.3: 'i55a0 i55a1', 6.6: 'i55o', 7.3: 'i54a0 i54a1', 7.6: 'i54o', 8.3: 'i53a0 i53a1', 8.6: 'i53o', 9.3: 'i52a0 i52a1', 9.6: 'i52o' }),
  CREG: chain(7, { 0.1: 'nu rs', 0.2: 'nf lc nsr', 5.1: 'i56a0 i56a1 i56a2 i56a3', 5.2: 'i56a4 i56a5 i56a6 i56a7', 5.3: 'i56o0 i56o1', 5.4: 'i56ox', 6.3: 'i55a0 i55a1 i55a2', 6.6: 'i55o', 7.3: 'i54a0 i54a1 i54a2', 7.6: 'i54o', 8.3: 'i53a0 i53a1 i53a2', 8.6: 'i53o', 9.3: 'i52a0 i52a1', 9.6: 'i52o' }),
  BREG: chain(9, { 5.1: 'i56a0 i56a1 i56a2', 5.4: 'i56o nsr', 9.3: 'i52a0 i52a1', 9.6: 'i52o' }),
  HP35: { first: ['display', 'keyboard', 'clock'], col: { display: 1, keyboard: 1, clock: 1, ar: 2, ct: 3, rom0: 4, rom1: 5, rom2: 6, isbus: 7, wsbus: 7 }, bandStart: ['rom0', 'rom2'], room: { left: 40, right: 40, top: 136 }, mid: { keyboard: 'display.leds' } },
  DISPUNIT: { col: { anode: 1, cathode: 2, leds: 3 }, bandStart: ['cathode', 'leds'] },
  ANODE14: { bands: 1 }, CATHODE14: { bands: 5 },
  AR20: { col: { tim: 1, isr: 1, dec: 2, xina0: 4, xina1: 4, yina0: 4, yina1: 4, xino: 5, yino: 5, regb: 6, add: 6, rega: 6, regf: 7, rege: 7, regd: 7, regc: 7, disp: 8, regm: 8 }, bandStart: ['xina0'],
    same: [['tim', 'isr'], ['xina0', 'xina1', 'yina0', 'yina1'], ['xino', 'yino'], ['regb', 'add', 'rega'], ['regf', 'rege', 'regd', 'regc'], ['disp', 'regm']] },
  LEDS15: { digits: true },
};
/* lay the board out with that floorplan, then slide a block sideways where asked (its own wires stretch with it) */
function layLights() {
  Object.assign(HINTS, FLOOR);
  const T = MC.top.items, first = FLOOR.HP35.first, rest = [...T].filter(([n]) => !first.includes(n)), top = first.map((n) => [n, T.get(n)]);   // a Map: the first column is stacked in its order
  T.clear(); for (const [n, x] of top.concat(rest)) T.set(n, x);
  lay(MC.top);
  const L = MC.top.L, mid = HINTS[MC.top.type].mid || {};
  for (const nm in mid) {
    const it = L.items.find((x) => x.name === nm), [a, b] = mid[nm].split('.'), over = L.items.find((x) => x.name === a), leds = over.obj.L.items.find((x) => x.name === b).obj.L.items.filter((x) => x.obj.kind === 'LED7');
    const ox = over.x + over.obj.L.items.find((x) => x.name === b).x, x0 = ox + Math.min(...leds.map((q) => q.x)), x1 = ox + Math.max(...leds.map((q) => q.x + q.w)), dx = Math.max(0, Math.round((x0 + x1) / 2 - it.w / 2 - it.x));
    for (const p of it.pins) for (const s of L.segs) for (const e of [0, 2]) if (Math.abs(s[e] - it.x - p.x) < 0.01 && Math.abs(s[e + 1] - it.y - p.y) < 0.01) s[e] += dx;
    it.x += dx;
  }
}
/* the display and the keyboard are one thing to whoever uses the calculator, so they share an outline, USER INTERFACE.
   It is silkscreen only: the machine inside is not changed.  The outline stands in the room the floorplan keeps free
   around the two blocks (room), and behaves like any other block: it can be pointed at, tapped and gone up to. */
let UI = null;
function groupUI() {
  const T = MC.top, D = T.item('display'), K = T.item('keyboard'), x = D.ax - 70, y = D.ay - 122;
  UI = { name: 'ui', type: 'UI', parent: T, prims: [], kids: [D, K], items: new Map(), ax: x, ay: y, t: { tier: 5, level: 'Display and keyboard', title: 'Display and keyboard', ports: [],
    text: 'The part you use: fifteen LED digits with their drivers, and the 35 keys right under them.' } };
  UI.L = { w: D.ax + D.L.w + 20 - x, h: K.ay + K.L.h + 16 - y, items: [], ports: [], segs: [], vias: [], tier: 5, pad: 76, fz: TIERFONT[5], name: niceName(UI).toUpperCase() };
  D.parent = K.parent = UI; T.kids = [UI, ...T.kids.filter((k) => k !== D && k !== K)];
  const inner = hitAt;
  hitAt = (wx, wy) => { const r = inner(wx, wy); if (r.I === T && !r.prim && wx >= UI.ax && wx <= UI.ax + UI.L.w && wy >= UI.ay && wy <= UI.ay + UI.L.h) r.I = UI; return r; };
}

/* ---------------------------------------------------------------- the lights
   Everything small enough to be a dot is collected while the board is drawn and painted at the end in a few strokes, on
   top of the copper and silkscreen: dark lamps, a soft blue halo, then the lit ones. */
const DOTS = 0.22;      // from this zoom on each transistor is its own dot; below it a gate or register cell is one lamp
const PLAIN = { top: '#3f8f63', bot: '#2f7560', far: '#24603f' };   // copper under green solder mask
const PADS = [], LIT = [], HOT = [], DARK = [], NAMES = [];
const SEEN = new Uint8Array(VALS.length), NETT = new Float64Array(VALS.length).fill(-1e9);
let NOW = 0, calm = true;
/* note when each net last changed; on slow or single steps a lamp that just came on is whiter for a moment */
function watchNets() {
  NOW = performance.now(); calm = !MC.run() || spd === 0;
  for (let i = 0; i < VALS.length; i++) if (VALS[i] !== SEEN[i]) { SEEN[i] = VALS[i]; NETT[i] = NOW; }
}
/* an LED: from afar a bright square with a glow, about three pixels across however small the board is; closer up the part itself */
function led(x, y, i, kind, vert = true, L = 6.8, W = 4.2) {
  if (!LOOK.leds) return; const s = S.s, on = stateOf(i) === 1;
  if (L * s < 5.5) {
    if (!on) { if (s > 0.35) LEDOFF.push(x - W / 2, y - L / 2, W, L); return; }
    const z = Math.min(5.5, Math.max(2.4, 24 * s)) / s, w = Math.max(vert ? W : L, z), h = Math.max(vert ? L : W, z); LEDON[kind].push(x - w / 2, y - h / 2, w, h); return;
  }
  ctx.save(); ctx.translate(x, y); if (!vert) ctx.rotate(Math.PI / 2);
  const [, c, mid, off, rgb] = LEDS[kind], e = L * 0.17, q = L * s > 9;
  if (on) { ctx.globalCompositeOperation = 'lighter'; glowDot(0, 0, L * 2.1, rgb, 0.8); ctx.globalCompositeOperation = 'source-over'; }
  ctx.fillStyle = q ? lgrad('ledend' + W, -W / 2, 0, W / 2, 0, TIN) : '#c4c4c4'; ctx.fillRect(-W / 2, -L / 2, W, L);
  ctx.fillStyle = '#ece6d6'; ctx.fillRect(-W / 2, -L / 2 + e, W, L - 2 * e);
  ctx.fillStyle = on ? c : off; rr(-W * 0.36, -L / 2 + e * 1.35, W * 0.72, L - 2.7 * e, W * 0.16);
  if (on) { ctx.fillStyle = mid; rr(-W * 0.2, -W * 0.24, W * 0.4, W * 0.48, W * 0.1); }
  if (q) { ctx.fillStyle = '#2f7a45'; ctx.fillRect(-W / 2, L / 2 - e - L * 0.07, W, L * 0.07); }   // cathode mark
  ctx.restore();
}
{ const chip = drawChip, big = { r: 'R', c: 'C' }; drawChip = (c, st, s, fine) => { const k = big[c[0]]; if (!k) { if (c[0] !== 'LED') chip(c, st, s, fine); return; } ctx.save(); ctx.translate(c[1], c[2]); ctx.scale(0.735, 0.735); chip([k, 0, 0, ...c.slice(3)], st, s * 0.735, fine); ctx.restore(); }; }   // the LEDs of parts are drawn by led() too
const fresh = (i) => calm && i >= 0 && NOW - NETT[i] < 170;
/* a lamp for a part (w, h: its size on the board) centered at (cx, cy) */
function lamp(cx, cy, w, h, i, dark = true) {
  const s = S.s, on = stateOf(i) === 1; if (!on && !dark) return;
  const lw = Math.min(9, Math.max(2, w * s * 0.7)) / s, lh = Math.min(7, Math.max(2, h * s * 0.7)) / s;
  (on ? (fresh(i) ? HOT : LIT) : DARK).push(cx - lw / 2, cy - lh / 2, lw, lh);
}
/* one transistor too small for its own drawing: a dot at least a pixel and a half across, and its three pads.  Lit for a
   1, nothing for a 0: blue are the switched-on transistors of a gate that puts out a 1.  (In CMOS half the transistors
   are switched on whatever happens; those of a gate that puts out a 0 are left dark, so only the 1s are seen.) */
function dot(cx, cy, flip, on, i) {
  const s = S.s, w = Math.max(8, 1.8 / s), h = Math.max(4.6, 1.6 / s);
  (on ? (fresh(i) ? HOT : LIT) : DARK).push(cx - w / 2, cy - h / 2, w, h);
  if (s >= 0.4) { const d = flip ? -1 : 1, yP = cy - d * 2.3 - (flip ? 0 : 2.4), yO = cy + d * 2.3 - (flip ? 2.4 : 0); PADS.push(cx - 3.7, yP, 2.2, 2.4, cx + 1.5, yP, 2.2, 2.4, cx - 1.1, yO, 2.2, 2.4); }
}
function paint(list, fill, grow = 0) {
  if (!list.length) return;
  ctx.fillStyle = fill; ctx.beginPath();
  for (let k = 0; k < list.length; k += 4) ctx.rect(list[k] - grow, list[k + 1] - grow, list[k + 2] + 2 * grow, list[k + 3] + 2 * grow);
  ctx.fill();
}
function paintLights() {
  const s = S.s;
  paint(PADS, '#9fa8a2'); paint(DARK, s >= DOTS ? '#151b24' : BLUE.off);
  if (LIT.length || HOT.length) {
    ctx.globalCompositeOperation = 'lighter';
    const halo = Math.min(6, Math.max(2.4, 4 * s)) / s;
    for (const [g, a] of s < DOTS ? [[halo, 0.22], [halo * 0.5, 0.34]] : [[halo * 0.6, 0.26]]) { paint(LIT, `rgba(${BLUE.rgb},${a})`, g); paint(HOT, `rgba(${BLUE.rgb},${a * 1.6})`, g * 1.5); }
    ctx.globalCompositeOperation = 'source-over';
    paint(LIT, BLUE.on); paint(HOT, BLUE.hot);
  }
  paint(LEDOFF, '#3b403c'); LEDOFF.length = 0;
  for (const k in LEDON) if (LEDON[k].length) {
    const [, c, , , rgb] = LEDS[k]; ctx.globalCompositeOperation = 'lighter'; paint(LEDON[k], `rgba(${rgb},.2)`, 2.6 / s); paint(LEDON[k], `rgba(${rgb},.3)`, 1.2 / s);
    ctx.globalCompositeOperation = 'source-over'; paint(LEDON[k], c); LEDON[k].length = 0;
  }
  PADS.length = LIT.length = HOT.length = DARK.length = 0;
}

/* a transistor close up: strong blue all through, spilling onto the board around it */
{ const plain = sot23;
  sot23 = (cx, cy, flip, on, s) => {
    plain(cx, cy, flip, false, s); if (!on || !LOOK.lights) return;
    ctx.globalCompositeOperation = 'lighter'; glowDot(cx, cy, 11, BLUE.rgb, 0.7); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = BLUE.on; rr(cx - 4, cy - 2.3, 8, 4.6, 0.7);
    ctx.fillStyle = 'rgba(215,236,255,.9)'; rr(cx - 2.4, cy - 1.1, 4.8, 2.2, 1.1);
    ctx.strokeStyle = '#a9d3ff'; ctx.lineWidth = Math.max(0.3, 0.8 / s); ctx.beginPath(); ctx.roundRect(cx - 4, cy - 2.3, 8, 4.6, 0.7); ctx.stroke();
  }; }

/* copper of a block: plain (its paths are kept), or colored by its 1s as on the first board when Traces is on */
{ const colored = drawSegs;
  drawSegs = (I) => {
    if (LOOK.traces) { colored(I); return; }
    const L = I.L, s = S.s;
    if (!L.plain) {
      const P = (L.plain = [new Path2D(), new Path2D(), new Path2D(), new Path2D()]), a = 2.4;
      for (const g of L.segs) {
        const p = P[g[4] ? 1 : 0]; p.moveTo(I.ax + g[0], I.ay + g[1]); p.lineTo(I.ax + g[2], I.ay + g[3]);
        if (g[6] === 2 && g[0] !== g[2]) { const d = Math.sign(g[2] - g[0]), x = I.ax + g[2], y = I.ay + g[3]; P[2].moveTo(x, y); P[2].lineTo(x - d * a * 1.6, y - a * 0.8); P[2].lineTo(x - d * a * 1.6, y + a * 0.8); P[2].closePath(); }
      }
      for (const v of L.vias) if (!v[3]) { P[3].moveTo(I.ax + v[0] + HOLER, I.ay + v[1]); P[3].arc(I.ax + v[0], I.ay + v[1], HOLER, 0, 6.29); }
    }
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.1, 0.75 / s);
    ctx.strokeStyle = s < 0.15 ? PLAIN.far : PLAIN.bot; ctx.stroke(L.plain[1]); ctx.strokeStyle = s < 0.15 ? PLAIN.far : PLAIN.top; ctx.stroke(L.plain[0]);
    if (pinnedNet >= 0) {
      ctx.beginPath(); let any = false;
      for (const g of L.segs) if (g[5] === pinnedNet) { ctx.moveTo(I.ax + g[0], I.ay + g[1]); ctx.lineTo(I.ax + g[2], I.ay + g[3]); any = true; }
      if (any) { ctx.strokeStyle = COL.pin; ctx.lineWidth = Math.max(0.7, 0.75 / s) * 3; ctx.stroke(); }
    }
    if (s > 0.5) { ctx.fillStyle = PLAIN.top; ctx.fill(L.plain[2]); }
    if (s > 0.9) { ctx.fillStyle = COL.board; ctx.fill(L.plain[3]); ctx.strokeStyle = COL.via; ctx.lineWidth = Math.max(0.4, 0.6 / s); ctx.stroke(L.plain[3]); }   // the holes, like those in the gates
    if (s > 0.2) {
      const r = holeR(s);
      for (const v of L.vias) if (v[3]) {
        ctx.beginPath(); ctx.arc(I.ax + v[0], I.ay + v[1], r, 0, 6.29); ctx.fillStyle = '#1d2a22'; ctx.fill(); ctx.strokeStyle = COL.via; ctx.lineWidth = Math.max(0.7, 0.9 / s); ctx.stroke();
        if (v[3] === 1 && 2.6 * s >= 4.5) { ctx.fillStyle = COL.silk; ctx.font = '600 2.6px "IBM Plex Mono", monospace'; ctx.textAlign = 'end'; ctx.fillText(v[2] === 0 ? '5V' : '0V', I.ax + v[0] - 2.4, I.ay + v[1] + 0.9); ctx.textAlign = 'start'; }
      }
    }
  };
  const coloredLead = lead;
  lead = (x1, y1, x2, y2, i) => {
    if (LOOK.traces) { coloredLead(x1, y1, x2, y2, i); return; }
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = i === pinnedNet ? COL.pin : PLAIN.top; ctx.lineWidth = Math.max(1.1, 0.75 / S.s); ctx.stroke();
  }; }

/* one gate: its silkscreen symbol, its own copper, its transistors */
drawGate = (it) => {
  const g = it.g, x = it.ax, y = it.ay, s = S.s, on = stateOf(g.outIdx) === 1;
  const small = g.w * s < 14, body = () => { gateShapePath(x, y, g); ctx.fillStyle = `rgba(54,240,212,${on ? 0.3 + 0.3 * fade(it.glow) : 0})`; ctx.fill(); };
  if (small && LOOK.gates && on) { ctx.fillStyle = 'rgba(54,240,212,.5)'; ctx.fillRect(x + g.x0, y + 4, g.bodyEnd - g.x0, g.h - 8); }
  led(x + g.led[0], y + g.led[1], g.outIdx, LEDOF[g.b]);
  if (s < DOTS && LOOK.lights && !LOOK.leds) lamp(x + (g.x0 + g.bodyEnd) / 2, y + g.h / 2, g.bodyEnd - g.x0, g.h, g.outIdx);
  if (small) return;
  if (LOOK.gates && on) body();
  const detail = GP * s >= 4, lw = Math.max(0.9, 0.7 / s);
  ctx.lineCap = 'round'; ctx.globalAlpha = LOOK.traces ? 0.55 : 0.8;
  for (const sg of g.segs) {
    if (!detail && !(sg[0] === 0 || sg[2] === g.w)) continue;
    const st = sg[5] === -2 ? 3 : stateOf(sg[5]), v = !LOOK.traces ? 0 : st === 2 || st === 3 ? st : sg[6] ? 1 - st : st;
    ctx.strokeStyle = sg[5] === pinnedNet && !sg[6] ? COL.pin : !LOOK.traces ? (sg[4] ? PLAIN.bot : PLAIN.top) : v === 1 ? (sg[4] ? COL.litBot : COL.litTop) : v === 0 ? (sg[4] ? COL.cuBot : COL.cuTop) : v === 3 ? '#8a7a55' : COL.unk;
    ctx.lineWidth = v === 1 ? lw * 1.35 : lw;
    ctx.beginPath(); ctx.moveTo(x + sg[0], y + sg[1]); ctx.lineTo(x + sg[2], y + sg[3]); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (detail) for (const pw of [0, 1]) { if (!pw && s <= 0.9) continue; const r = pw ? holeR(s) : HOLER; ctx.beginPath(); for (const v of g.vias) if ((v[4] === 1) === !!pw) { ctx.moveTo(x + v[0] + r, y + v[1]); ctx.arc(x + v[0], y + v[1], r, 0, 6.29); } ctx.fillStyle = pw ? '#1d2a22' : COL.board; ctx.fill(); ctx.strokeStyle = COL.via; ctx.lineWidth = Math.max(pw ? 0.7 : 0.4, (pw ? 0.9 : 0.6) / s); ctx.stroke(); }
  g.ins.forEach(([px, py_], k) => lead(x + px, y + py_, x + g.x0 + 5, y + py_, g.insIdx[k]));
  lead(x + g.bodyEnd + (g.inv ? 6 : 0), y + g.h / 2, x + g.w, y + g.h / 2, g.outIdx);
  ctx.globalAlpha = s < 0.5 ? 0.5 : 0.85; silk(0.9); if (detail && /NOT|BUF|XOR/.test(g.b)) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, g.w, g.h); ctx.rect(x + g.res[0] - 2.4, y + g.res[1] - 5, 4.8, 13); ctx.clip('evenodd'); gateShape(x, y, g); ctx.restore(); } else gateShape(x, y, g); ctx.globalAlpha = 1;   // no print where the resistor is soldered

  if (s >= DOTS && (LOOK.lights || detail)) for (const c of g.cols) {
    const v = vOf(c.s[0]), eff = v === 2 ? 2 : c.s[1] ? 1 - v : v, P = LOOK.lights && on && eff === 0, N = LOOK.lights && on && eff === 1;
    if (s < 1.6) { dot(x + c.px, y + g.py, false, P, g.outIdx); dot(x + c.x, y + g.ny, true, N, g.outIdx); }
    else { sot23(x + c.px, y + g.py, false, P, s); sot23(x + c.x, y + g.ny, true, N, s); }
  }
  if (detail) { drawChip(['r', x + g.res[0], y + g.res[1], true, -1, '102'], VALS, s, s >= 1); drawChip(['c', x + g.cap[0], y + g.cap[1], true, -1], VALS, s, s >= 1); led(x + g.led[0], y + g.led[1], g.outIdx, LEDOF[g.b]); }   // over the glow of its transistors
  if (s > 2.6) {
    ctx.fillStyle = COL.silk; ctx.font = '600 2.6px "IBM Plex Mono", monospace';
    g.cols.forEach((c, k) => { ctx.fillText('Q' + (2 * k + 1), x + c.px - 2.6, y + g.yV - 1.2); ctx.fillText('Q' + (2 * k + 2), x + c.x - 2.6, y + g.yG + 3.1); });
    ctx.fillText('5V', x + g.up5[0] + 2.3, y + g.yV + 0.9); ctx.fillText('0V', x + g.cap[0] - 1.6, y + g.yG + 3.2);
  }
  if (s * 5 >= 5) { ctx.fillStyle = COL.silk; ctx.font = '600 5px "IBM Plex Mono", monospace'; ctx.fillText(g.b + (g.n > 1 ? g.n : ''), x + g.x0 + 1, y + g.h + 4); }
};

/* register cells and the other parts built from a layout: a lamp for the stored bit from afar, then each transistor */
let ATX = 0, ATY = 0, ONE = false;   // where the part being drawn is, and whether it puts out a 1
drawFets = (T, st, s) => {
  if (s < 1.6) { for (const f of T.fets) dot(ATX + f[0], ATY + f[1], f[2], LOOK.lights && ONE && st[f[3]] === f[4], -1); return; }
  for (const f of T.fets) sot23(f[0], f[1], f[2], ONE && st[f[3]] === f[4], s);
};
{ const parts = drawLayPart;
  drawLayPart = (it) => {
    const T = it.g.T, q = T.k.q;
    const s = S.s, o = it.g.keys.findIndex((k) => k === 'q' || k === 'o'); ATX = it.ax; ATY = it.ay; ONE = o >= 0 && stateOf(it.g.ni[o]) === 1;
    if (q != null && s < DOTS && LOOK.lights && !LOOK.leds) lamp(it.ax + T.w / 2, it.ay + T.h / 2, T.w * 0.5, T.h, it.g.ni[it.g.keys.indexOf('q')]);
    if (T.w * s >= 5) parts(it);
    if (LOOK.lights && s >= DOTS && GP * s < 4 && T.fets.length) drawFets(T, layState(it), s);
    if (o >= 0) for (const c of T.chips) if (c[0] === 'LED') led(it.ax + c[1], it.ay + c[2], it.g.ni[o], c[5] || 'mem');
  }; }

/* diodes: a lamp while the anode carries a 1, so a ROM's selected row shows as a line of lights */
{ const parts = drawPart;
  drawPart = (it) => {
    const p = it.obj, s = S.s;
    if (p.kind === 'DIODE' && it.w * s < 5) { if (LOOK.lights) lamp(it.ax + 14, it.ay + 6, 14, 8, nidx(it.g.pins[0].net), false); return; }
    parts(it);
  }; }

/* the frame: board, then the lights over it, then the block names (they would be lost under the lights) */
/* block outlines step back when zoomed out, so the lights stand out */
{ const outline = drawOutline;
  drawOutline = (I, hl) => { if (!hl && I.L.tier < 5 && S.s < 0.3) ctx.globalAlpha = I.L.tier < 4 ? 0.4 : 0.7; outline(I, hl); ctx.globalAlpha = 1; }; }
/* a block's name: across its middle while it is small; once there is something to watch inside, along its top edge */
const nameOne = bigLabel, SANS = '"IBM Plex Sans Condensed", "Arial Narrow", sans-serif';
function nameMid(I) {   // in two lines when one would run over the blocks beside it, as on a phone
  const L = I.L, s = S.s, W = L.w * s, at = [...L.name.matchAll(/ (?!&)/g)].map((m) => m.index).sort((a, b) => Math.abs(a - L.name.length / 2) - Math.abs(b - L.name.length / 2))[0];
  ctx.font = `700 ${11 / s}px ${SANS}`; if (at === undefined || L.h * s < 34 || ctx.measureText(L.name).width * s + 7 <= W) { nameOne(I); return; }
  const two = [L.name.slice(0, at), L.name.slice(at + 1)], wide = Math.max(...two.map((t) => ctx.measureText(t).width * s)), px = Math.min(11, Math.max(8, 11 * (W - 6) / wide)), fz = px / s, tw = wide / 11 * px / s, cx = I.ax + L.w / 2, cy = I.ay + L.h / 2;
  ctx.font = `700 ${fz}px ${SANS}`; ctx.fillStyle = 'rgba(7,26,16,.82)'; ctx.fillRect(cx - tw / 2 - fz * 0.3, cy - fz * 1.15, tw + fz * 0.6, fz * 2.3);
  ctx.fillStyle = I === hoverI ? COL.hl : COL.silk; ctx.textAlign = 'center'; two.forEach((t, k) => ctx.fillText(t, cx, cy + fz * (k ? 0.9 : -0.2))); ctx.textAlign = 'start';
}
function nameBlock(I) {
  const L = I.L, s = S.s; if (L.tier !== 3 || L.h * s < 120) { nameMid(I); return; }
  const fz = Math.max(11, Math.min(17, (L.w * s) / (L.name.length * 0.62) * 0.85)) / s, x = I.ax + L.pad, y = I.ay + 4 / s;
  ctx.font = `700 ${fz}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`;
  const tw = ctx.measureText(L.name).width;
  ctx.fillStyle = 'rgba(7,26,16,.9)'; ctx.fillRect(x - fz * 0.35, y - fz * 0.62, tw + fz * 0.7, fz * 1.24);
  ctx.fillStyle = I === hoverI ? COL.hl : COL.silk; ctx.fillText(L.name, x, y + fz * 0.34);
}
bigLabel = (I) => { NAMES.push(I); };
function paintOver() {
  drawOutline(UI, UI === hoverI); paintLights(); drawTable();
  if (LOOK.labels) {
    // from afar the display and the keyboard go by the name they share; closer, the names of what is inside them show
    const far = UI.kids[0].L.w * S.s <= 1100, w = UI.L.w * S.s;
    if (far && w >= 55 && vis(UI.ax, UI.ay, UI.L.w, UI.L.h)) nameBlock(UI);
    for (const I of NAMES) if (!UI.kids.includes(I)) nameBlock(I);
  }
  NAMES.length = 0;
}

/* ---------------------------------------------------------------- the buttons */
/* where the buttons along the top end: they wrap onto more rows on a narrow screen */
const barFoot = () => { const b = document.querySelector('.tools'); return b.offsetTop + b.offsetHeight + 6; };
/* the digits and the keyboard under them, filling the screen; on a screen wider than it is tall, with the adder and
   register A beside them, so the arithmetic is seen while typing */
const MATH = ['ar.add', 'ar.rega'];
function frontRect(math = S.cw > 1.25 * S.ch) {
  const at = (p) => MC.top.item(p), leds = at('display.leds').L.items.filter((x) => x.obj.kind === 'LED7');
  const all = leds.map((q) => [q.ax, q.ay, q.w, q.h]).concat(['keyboard'].concat(math ? MATH : []).map((p) => { const I = at(p); return [I.ax, I.ay, I.L.w, I.L.h - 10]; }));
  const x0 = Math.min(...all.map((q) => q[0])) - 30, x1 = Math.max(...all.map((q) => q[0] + q[2])) + 30, y0 = Math.min(...all.map((q) => q[1])) - 30, y1 = Math.max(...all.map((q) => q[1] + q[3])) + 30;
  const top = barFoot() + 4, s = Math.min(S.cw / (x1 - x0), (S.ch - top - 8) / (y1 - y0));
  return { s, vx: (x0 + x1) / 2 - S.cw / s / 2, vy: y0 - top / s };
}
/* Beside the board, not on it: what the registers and the program memory hold, as numbers.  The green board has nothing but
   parts; these are the same ones and zeros the way a programmer writes them.  Read at the start of a word, when every digit is
   at home.  The status bits go round with the address in one shift register: bit n lies in its cell n + 8 then. */
const TW = 6500, TGAP = 420, tableW = () => (S.cw > S.ch ? TGAP + TW : 0); let win = 0, winRom = -1;   // no room for it on an upright screen
{ const out = (p, c) => MC.rep(MC.top.item(p).items.get(c).out), ST = range(12).map((k) => out('ct.sr', 'r' + (k + 8))), PT = ['p4', 'p1', 'p2', 'p3'].map((c) => out('ct.ptr', c)), CF = MC.rep(MC.top.item('ct.cf').n('CARRY_FF'));
  const plain = snap; snap = () => { plain(); Object.assign(snapshot, { st: ST.map((n) => MC.get(n)), ptr: MC.word(PT), carry: MC.get(CF) }); }; }
function tableRect() { const h = MC.top.L.h, top = barFoot(), x0 = MC.top.L.w + TGAP - 200, w = TW + 200, s = Math.min(S.cw / w, (S.ch - top - 6) / (h * 1.01)); return { s, vx: x0 + w - S.cw / s, vy: h / 2 - (S.ch + top) / s / 2 }; }
function drawTable() {
  const s = S.s, x0 = MC.top.L.w + TGAP, F = 226, LH = 296; if ((x0 - S.vx) * s > S.cw || (x0 + TW - S.vx) * s < 0) return; if (!snapshot || !snapshot.st) snap();
  const q = snapshot, [rom, addr] = q.pc, C = { t: '#dde8e1', s: '#8fa598', d: '#566b60', w: '#ffc861', h: '#ffffff' }, mono = '"IBM Plex Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace', sans = '"IBM Plex Sans", system-ui, "Segoe UI", Roboto, "Noto Sans", sans-serif';
  ctx.font = `500 ${F}px ${mono}`; const cw = ctx.measureText('0').width, flat = F * s < 4;
  const put = (t, x, y, c = 't') => { ctx.fillStyle = C[c]; if (flat) { ctx.globalAlpha = 0.35; ctx.fillRect(x, y - F * 0.6, t.trimEnd().length * cw, F * 0.5); ctx.globalAlpha = 1; } else ctx.fillText(t, x, y); };
  const head = (t, u, y) => { ctx.fillStyle = '#eef6f1'; ctx.font = `700 280px ${sans}`; ctx.fillText(t, x0, y); const w = ctx.measureText(t).width; if (205 * s >= 5) { ctx.fillStyle = '#9fb5a8'; ctx.font = `500 205px ${sans}`; ctx.fillText(u, x0 + w + 120, y); } ctx.font = `500 ${F}px ${mono}`; };
  let y = 330; head('REGISTERS', 'as decimal digits, four cells for each', y); y += LH; put('sign, ten digits, exponent', x0 + 3 * cw, y, 's');
  for (const [r, t] of [['c', 'X, the display'], ['d', 'Y'], ['e', 'Z'], ['f', 'T'], ['m', 'STO memory'], ['a', 'for the sums'], ['b', 'for the sums']]) { y += LH; const v = q[r]; put(r.toUpperCase(), x0, y, 'w'); put(`${v[0]} ${v.slice(1, 11)} ${v.slice(11)}`, x0 + 3 * cw, y, /[^0]/.test(v) ? 't' : 'd'); put(t, x0 + 21 * cw, y, 's'); }
  y += LH * 1.9; head('STATUS BITS', 'what the program has to remember', y); y += LH; q.st.forEach((v, k) => { const x = x0 + k * 3.4 * cw; put(String(k).padStart(2), x, y, 's'); put(' ' + (v ?? '-'), x, y + LH, v ? 'h' : 'd'); }); y += LH * 2.1; put(`pointer ${q.ptr ?? '-'}`, x0, y); put(`carry ${q.carry ?? '-'}`, x0 + 14 * cw, y);
  // the program: standing still while it runs too fast to read, unless it waits for a key
  const waits = loopWords > 3, live = !MC.run() || spd === 0 || waits; if (rom != null && live) { if (rom !== winRom || addr < win || addr >= win + 42) { winRom = rom; win = Math.max(0, Math.min(214, addr - (waits ? 14 : 8))); } } if (winRom < 0) { winRom = rom || 0; win = 0; }
  y += LH * 1.9; head(`PROGRAM, ROM ${winRom}`, waits ? 'waiting for a key' : live ? 'HP’s own, addresses in octal' : 'running, too fast to follow', y);
  for (let k = 0; k < 42; k++) { const a = win + k, i = winRom * 256 + a, on = live && winRom === rom && a === addr; y += LH; if (on) { ctx.fillStyle = '#1d5fb0'; ctx.fillRect(x0 - cw * 0.4, y - F * 0.88, 40 * cw, F * 1.2); } put(a.toString(8).padStart(3, '0'), x0, y, on ? 'h' : 's'); put(ROMWORDS[i].toString(16).toUpperCase().padStart(3, '0'), x0 + 5 * cw, y, on ? 'h' : 's'); put(ROMTEXT[i], x0 + 10 * cw, y, on ? 'h' : 't'); }
}
/* the whole board, clear of the buttons */
function wholeRect() {
  const h = MC.top.L.h, w = MC.top.L.w + tableW(), top = barFoot(), s = Math.min(S.cw / (w * 1.05), (S.ch - top) / (h * 1.03));
  return { s, vx: w / 2 - S.cw / s / 2, vy: h / 2 - (S.ch + top) / s / 2 };
}
function lightsButtons() {
  const bar = document.querySelector('.tools'), add = (id, text, title) => { const b = H('button', { type: 'button', id, title }, bar, text); return b; };
  add('frontB', 'User interface', 'Zoom to the display and the keys, with the ALU beside them').addEventListener('click', () => { showCalc(false); $('#info').hidden = true; focusI = UI; pinnedNet = -1; goTo(frontRect()); });
  add('regsB', 'Registers', 'Zoom to the registers and the program as numbers, beside the board').addEventListener('click', () => { showCalc(false); $('#info').hidden = true; focusI = MC.top; pinnedNet = -1; goTo(tableRect()); });
  for (const [k, text, title] of [['leds', 'LEDs', 'The LED on the output of every gate and register cell; its color is the kind of gate'], ['lights', 'Transistors', 'The switched-on transistors of every gate that puts out a 1 shine blue'], ['traces', 'Traces', 'Copper turns orange while it carries a 1'], ['gates', 'Gates', 'Gate symbols fill in while their output is 1'], ['labels', 'Labels', 'Block names over the board']]) {
    const b = add('t_' + k, text, title); b.classList.add('tog'); b.setAttribute('aria-pressed', String(LOOK[k]));
    b.addEventListener('click', () => { LOOK[k] = !LOOK[k]; b.setAttribute('aria-pressed', String(LOOK[k])); legend(); requestDraw(); });
  }
  legend(); $('#home').hidden = !/^http/.test(location.protocol); resize(); Object.assign(S, wholeRect());   // the header has its final height now
}
/* the kinds of LED this board has */
let kindsOf = null;
function KINDSHOWN() {
  if (!kindsOf) { const k = new Set(); let dio = false; (function w(I) { for (const p of I.prims) { if (LEDOF[kindBase(p.kind)]) k.add(LEDOF[kindBase(p.kind)]); else if (p.kind === 'FF' || p.kind === 'FFN') k.add('mem'); else if (p.kind === 'LAMP') k.add('line'); else if (p.kind === 'DIODE') dio = true; } I.kids.forEach(w); })(MC.top); kindsOf = Object.keys(LEDS).filter((q) => k.has(q)); kindsOf.dio = dio; }
  return kindsOf;
}
function legend() {
  const el = document.querySelector('.levels'); el.querySelectorAll('.lg').forEach((e) => e.remove());
  const add = (c, t) => { const e = H('span', { cls: 'lg', style: 'color:' + c }, el, t); return e; };
  const kinds = KINDSHOWN(); if (LOOK.lights) add('#5aa7ff', kindsOf.dio ? '■ transistor or diode passing a 1' : '■ transistor passing a 1');
  if (LOOK.traces) { add('var(--lit)', '● orange trace = 1'); }
  if (LOOK.gates) add('#36f0d4', '■ filled gate = 1');
  if (LOOK.leds) for (const k of kinds) add(LEDS[k][1], '● ' + LEDS[k][0]);
}
