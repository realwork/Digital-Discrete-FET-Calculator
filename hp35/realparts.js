/* realparts.js: the parts as they are sold.  hp35/build2.py and machines/build.py paste it after logic/board.js.

   Every part on the boards is one that can be bought, and stands on the pads its maker asks for.  One unit is 2.9 mm / 8, so
   the numbers here are the real sizes: SOT-23 transistors (2N7002 for N, BSS84 for P), 0805 LEDs, 0603 and 0805 resistors and
   capacitors, SMA diodes, a 3.2 x 1.5 mm watch crystal, 12 mm push buttons.
   The legs of a SOT-23, seen from above with the single leg up: 1, the gate, at the lower left, 2, the source, at the lower
   right, 3, the drain, on top.  Turned round, for the P transistors, the gate is at the upper RIGHT.  So the gate line of a pair
   passes between them, the P transistor on its left and the N transistor on its right. */
const PDX = 13;                      // the P transistor of a pair stands this far left of its N transistor
const mm = (v) => (v * 8) / 2.9;     // millimeters to board units
Object.assign(CHIP, { XTAL: [mm(3.2), mm(1.5), 1.6], r: [4.4, 2.4, 0.8], c: [4.4, 2.4, 0.8] });   // r, c: the 0603 size

/* the register cell: as before, with room between its LED and the resistor, and its own 100 nF capacitor from 5 V to 0 V */
ffLay = (neg) => {
  const key = neg ? 'FFN' : 'FF'; if (LAYS[key]) return LAYS[key];
  const T = newLay(), ck = neg ? 'ck' : 'clk';
  const stages = (neg ? [{ expr: 'clk', out: 'ck' }] : []).concat([
    { expr: Sx('n4', 'n2'), out: 'n1' }, { expr: Sx('n1', 'clr', ck), out: 'n2' }, { expr: Sx('n2', ck, 'n4'), out: 'n3' },
    { expr: Sx('n3', 'clr', 'd'), out: 'n4' }, { expr: Sx('n2', 'qn'), out: 'q' }, { expr: Sx('q', 'n3', 'clr'), out: 'qn' }]);
  const G = rowGeo(T, { ins: ['d', 'clk', 'clr'], nodes: ['qn', 'q', 'n4', 'n3', 'n2', 'n1'].concat(neg ? ['ck'] : []), stages, out: 'q', right: 12, outTo: 6 });
  const yq = G.nodeY.q, xl = G.xEnd + 6, yo = G.yIn(0);
  via(T, xl, yq, 'q'); trace(T, 'q', [xl, yq], [xl, yo], [G.w, yo]); via(T, xl, yo, 'q');
  traceTop(T, 'q', [xl, yq], [xl, yq + 2.9]); T.chips.push(['LED', xl, yq + 5.5, true, 'q']);   // Q -> LED -> 1 kΩ -> 0 V
  traceTop(T, 'INT', [xl, yq + 8.1], [xl, yq + 12.3]); T.chips.push(['r', xl, yq + 14.6, true, null, '102']);
  traceTop(T, 'GND', [xl, yq + 16.9], [xl, yq + 19.3]); pvia(T, xl, yq + 19.3, 'GND');
  steady(T, 6, G.ny + 1, G.yG, 33.6);
  T.silk.push(['D', 1.4, G.yIn(0) - 1, 2.4, 'left', 2.2], ['CLK', 1.4, G.yIn(1) - 1, 2.4, 'left', 2.2], ['CLR', 1.4, G.yIn(2) - 1, 2.4, 'left', 2.2], ['Q', G.w - 1.4, yo - 1, 2.4, 'right', 2.2]);
  Object.assign(T, { w: G.w, h: G.yG + 11, box: true, label: neg ? 'D FLIP-FLOP, FALLING EDGE' : 'D FLIP-FLOP', pinY: { d: G.yIn(0), clk: G.yIn(1), clr: G.yIn(2), q: yo } });
  return (LAYS[key] = finishLay(T));
};
/* 100 nF beside the first N transistor, from a hole to the 5 V layer down to the 0 V line, which it lengthens to the left */
function steady(T, x, y, yG, xr) { traceTop(T, 'VDD', [x, y - 6.6], [x, y - 2.2]); pvia(T, x, y - 6.6, 'VDD'); T.chips.push(['c', x, y, true, null]); traceTop(T, 'GND', [x, y + 2.2], [x, yG], [xr, yG]); T.silk.push(['C', x - 3.4, y + 0.9, 2.4, 'right', 2.6]); }

/* the clock: a 32.768 kHz watch crystal in a Pierce oscillator (10 MΩ across the inverter, 330 kΩ so that the crystal is not
   driven too hard, a small capacitor from each side of it to 0 V), and a second inverter that squares the wave up */
const oscReal = () => {
  if (LAYS.OSC) return LAYS.OSC; const T = newLay(), G = rowGeo(T, { ins: ['x1'], inX: { x1: 6.5 }, nodes: ['o', 'x2'], stages: [{ expr: 'x1', out: 'x2' }, { expr: 'x2', out: 'o' }], out: 'o', left: 30, extend: { x2: [22.3] } });
  const y1 = G.yIn(0), y2 = G.nodeY.x2;
  T.chips.push(['XTAL', 14.5, 16, true]); traceTop(T, 'x1', [14.5, y1], [14.5, 12.5]); traceTop(T, 'x3', [14.5, 19.5], [14.5, y2]);
  T.chips.push(['R', 25.5, 16, true, null, '106']); traceTop(T, 'x1', [25.5, y1], [25.5, 13.5]); traceTop(T, 'x2', [25.5, 18.5], [25.5, y2]);
  T.chips.push(['r', 20, y2, false, null, '334']); traceTop(T, 'x3', [17.7, y2], [6.5, y2]);
  T.chips.push(['C', 6.5, 12, true]); traceTop(T, 'x1', [6.5, y1], [6.5, 9.4]); traceTop(T, 'GND', [6.5, 14.6], [6.5, 19]); pvia(T, 6.5, 19, 'GND');
  T.chips.push(['C', 6.5, 34, true]); traceTop(T, 'x3', [6.5, y2], [6.5, 31.4]); traceTop(T, 'GND', [6.5, 36.6], [6.5, 41]); pvia(T, 6.5, 41, 'GND');
  T.silk.push(['Y1', 17.6, 14, 2.6, 'left', 2.2], ['R1', 22.9, 11.4, 2.4, 'right', 2.2], ['R2', 20, y2 + 4.8, 2.4, 'center', 2.2], ['C1', 9, 13, 2.4, 'left', 2.2], ['C2', 9, 35, 2.4, 'left', 2.2]);
  Object.assign(T, { w: G.w, h: G.yG + 11, box: true, label: 'OSCILLATOR', pinY: { o: G.nodeY.o } }); return (LAYS.OSC = finishLay(T)); };
/* the slow one: no crystal ticks a few times a second, so here a resistor fills and empties a capacitor.  Two inverters in a row;
   1 MΩ from between them and 100 nF from behind them meet, and 10 MΩ leads from there back to the front: about 4 ticks a second */
let timerLay = () => {
  if (LAYS.TIMER) return LAYS.TIMER; const T = newLay(), G = rowGeo(T, { ins: ['a'], inX: { a: 25.4 }, nodes: ['o', 'b'], stages: [{ expr: 'a', out: 'b' }, { expr: 'b', out: 'o' }], out: 'o', left: 30, extend: { b: [6.5], o: [16] } });
  const y1 = G.yIn(0), yb = G.nodeY.b, yo = G.nodeY.o;
  T.chips.push(['R', 22.8, y1, false, null, '106']); traceTop(T, 'c', [6.5, y1], [20.2, y1]);
  T.chips.push(['R', 6.5, 16, true, null, '105']); traceTop(T, 'c', [6.5, y1], [6.5, 13.5]); traceTop(T, 'b', [6.5, 18.5], [6.5, yb]);
  T.chips.push(['C', 16, 16, true]); traceTop(T, 'c', [16, y1], [16, 13.4]); traceTop(T, 'o', [16, 18.6], [16, yo]);
  T.silk.push(['R2', 22.8, 10.6, 2.4, 'center', 2.2], ['R1', 9, 17, 2.4, 'left', 2.2], ['C1', 18.6, 17, 2.4, 'left', 2.2]);
  Object.assign(T, { w: G.w, h: G.yG + 11, box: true, label: 'SLOW OSCILLATOR', pinY: { o: G.nodeY.o } }); return (LAYS.TIMER = finishLay(T)); };
/* power-on reset: 100 kΩ from 5 V charges a capacitor; while it is still low the inverter holds reset at 1 */
const porReal = () => {
  if (LAYS.POR) return LAYS.POR; const T = newLay(), G = rowGeo(T, { ins: ['a'], inX: { a: 6.5 }, nodes: ['o'], stages: [{ expr: 'a', out: 'o' }], out: 'o', left: 20, top: 12 }), ya = G.yIn(0);
  pvia(T, 6.5, 2.6, 'VDD'); traceTop(T, 'VDD', [6.5, 2.6], [6.5, 7]); T.chips.push(['R', 6.5, 9.5, true, null, '104']); traceTop(T, 'a', [6.5, 12], [6.5, ya]);
  traceTop(T, 'a', [14.5, ya], [14.5, 21.4]); T.chips.push(['C', 14.5, 24, true]); traceTop(T, 'GND', [14.5, 26.6], [14.5, 31]); pvia(T, 14.5, 31, 'GND');
  T.silk.push(['5V', 9.1, 3.6, 2.6, 'left', 2.6], ['R1', 9, 10.4, 2.4, 'left', 2.2], ['C1', 12, 24.9, 2.4, 'right', 2.2]);
  Object.assign(T, { w: G.w, h: G.yG + 11, box: true, label: 'POWER-ON RESET', pinY: { o: G.nodeY.o } }); return (LAYS.POR = finishLay(T)); };
/* key debounce: 100 kΩ and a capacitor slow the edge down, two inverters square it up again */
const debReal = () => {
  if (LAYS.DELAY) return LAYS.DELAY; const T = newLay(), G = rowGeo(T, { ins: ['a'], inX: { a: 9.5 }, nodes: ['o', 'm'], stages: [{ expr: 'a', out: 'm' }, { expr: 'm', out: 'o' }], out: 'o', left: 26 }), ya = G.yIn(0);
  traceTop(T, 'i', [0, ya], [4.5, ya]); T.chips.push(['R', 7, ya, false, null, '104']);
  traceTop(T, 'a', [18, ya], [18, 11.4]); T.chips.push(['C', 18, 14, true]); traceTop(T, 'GND', [18, 16.6], [18, 21]); pvia(T, 18, 21, 'GND');
  T.silk.push(['R1', 4.6, 10.6, 2.4, 'left', 2.2], ['C1', 15.6, 15, 2.4, 'right', 2.2]);
  Object.assign(T, { w: G.w, h: G.yG + 11, box: true, label: 'DEBOUNCE', pinY: { i: ya, o: G.nodeY.o } }); return (LAYS.DELAY = finishLay(T)); };
oscLay = oscReal; porLay = porReal; debLay = debReal;

/* ---------------------------------------------------------------- the parts for fingers and eyes, at the size they are sold
   T.more: [footprint, x, y, turned, kind], for the checks; T.spots: where their pads are; T.bulbs: LEDs drawn lit or dark */
const FP = { bulb: 'LED_PLCC-2_3.4x3.0mm_KA', key: 'SW_SPST_Omron_B3F-40xx', slide: 'SW_CK_S102031MS02Q', pull: 'R_2010_5025Metric', dio: 'D_SMA', screw: 'TerminalBlock_Phoenix_MKDS-1,5-2-5.08_1x02_P5.08mm_Horizontal', ecap: 'CP_Elec_10x10', pin: 'PinHeader_1x01_P2.54mm_Vertical', plug: 'Plug_Pin_5.08mm' };
/* a row of n LEDs on one line, each with its own 1 kΩ to 0 V.  The line runs along (x, y) from the first LED to the last, `step`
   apart; the LEDs and their resistors stand beside it, on the side `way` says */
function ladder(T, net, x, y, n, step, way, seg) {
  const at = { down: (u, v) => [x + u, y + v], up: (u, v) => [x + u, y - v], right: (u, v) => [x + v, y + u], left: (u, v) => [x - v, y + u] }[way], turn = { down: 90, up: 270, right: 180, left: 0 }[way], tall = way === 'down' || way === 'up';
  if (n > 1) traceTop(T, net, at(0, 0), at((n - 1) * step, 0));
  for (let k = 0; k < n; k++) { const u = k * step; traceTop(T, net, at(u, 0), at(u, 3.4)); traceTop(T, 'INT', at(u, 11.8), at(u, 16.7)); traceTop(T, 'GND', at(u, 21.3), at(u, 24.4)); pvia(T, ...at(u, 24.4), 'GND');
    T.more.push([FP.bulb, ...at(u, 7.6), turn, 'LED']); T.spots.push(at(u, 3.46), at(u, 11.74), at(u, 16.7), at(u, 21.3)); T.chips.push(['r', ...at(u, 19), tall, null, '102']); T.bulbs.push([...at(u, 7.6), tall, seg]); }
}
const bigLay = () => Object.assign(newLay(), { more: [], spots: [], bulbs: [] });
/* a digit: seven rows of LEDs (and one LED for the point), all on the top of the board */
function digitLay(k, point) {
  const key = 'DIGIT' + k + point; if (LAYS[key]) return LAYS[key]; const T = bigLay(), w = 46 * k, h = 74 * k, big = k > 4, xl = big ? 40 : 25, xr = w - xl, ya = big ? 44 : 30, yd = big ? 392 : 190, yg = (ya + yd) / 2, B = 7.6;
  const row = (a, b) => { const n = Math.floor((b - a) / 14) + 1; return [n, (b - a) / (n - 1)]; }, [nv, sv] = row(ya + 12, yg - 12), [nh, sh] = row(xl + 17, xr - 17), mid = ya + 12 + sv * (Math.floor(nv / 2) - 0.5);
  const Y = { a: ya - B, b: ya - 14, c: yd + 14, d: yd + B, e: mid + yg - ya, f: mid, g: yg, p: yd + 20 };
  traceTop(T, 'a', [0, Y.a], [xl + 17, Y.a]); ladder(T, 'a', xl + 17, Y.a, nh, sh, 'down', 0);
  traceTop(T, 'b', [0, Y.b], [xr - B, Y.b], [xr - B, ya + 12]); ladder(T, 'b', xr - B, ya + 12, nv, sv, 'right', 1);
  traceTop(T, 'c', [0, Y.c], [xr - B, Y.c], [xr - B, yd - 12]); ladder(T, 'c', xr - B, yg + 12, nv, sv, 'right', 2);
  traceTop(T, 'd', [0, Y.d], [xl + 17, Y.d]); ladder(T, 'd', xl + 17, Y.d, nh, sh, 'up', 3);
  traceTop(T, 'e', [0, Y.e], [xl + B, Y.e]); ladder(T, 'e', xl + B, yg + 12, nv, sv, 'left', 4);
  traceTop(T, 'f', [0, Y.f], [xl + B, Y.f]); ladder(T, 'f', xl + B, ya + 12, nv, sv, 'left', 5);
  traceTop(T, 'g', [0, Y.g], [xl + 11, Y.g], [xl + 11, yg - B], [xl + 17, yg - B]); ladder(T, 'g', xl + 17, yg - B, nh, sh, 'down', 6);
  if (point) { traceTop(T, 'p', [0, Y.p], [xr - B, Y.p]); ladder(T, 'p', xr - B, Y.p, 1, 0, 'right', 7); }
  Object.assign(T, { w, h, digit: true, pinY: Y, bars: [[xl + 17, xr - 17, ya, 0], [ya + 12, yg - 12, xr, 1], [yg + 12, yd - 12, xr, 1], [xl + 17, xr - 17, yd, 0], [yg + 12, yd - 12, xl, 1], [ya + 12, yg - 12, xl, 1], [xl + 17, xr - 17, yg, 0], [Y.p, Y.p, xr, 1]] });
  return (LAYS[key] = finishLay(T));
}
/* the light of a line (a switch, a bus, an answer): a short row of LEDs */
function barLay(k) {
  const key = 'BAR' + k; if (LAYS[key]) return LAYS[key]; const T = bigLay(), w = 38 * k, h = 40 * k, n = 2 * k - 1, step = 14, x = w / 2 - (n - 1) * step / 2, y = 20 * k;
  traceTop(T, 'i', [0, y], [x, y]); ladder(T, 'i', x, y, n, step, 'down', 0);
  Object.assign(T, { w, h, pinY: { i: y }, bars: [[x, x + (n - 1) * step, y + 7.6, 0]] }); return (LAYS[key] = finishLay(T));
}
/* a push button, 12 mm square.  Its two upper legs are one contact and its two lower legs the other (they are joined inside);
   pressing joins the two contacts.  5 V comes to the upper legs, the line leaves from the lower ones, 10 kΩ holds it at 0 V. */
function buttonLay(k) {
  const key = 'BUTTON' + k; if (LAYS[key]) return LAYS[key]; const T = bigLay(), w = 50 * k, h = 75 * k, cx = 25 * k, cy = 41 * k, lx = mm(6.25), ly = mm(2.5), xr = cx + 22.8, yu = cy + 19.6;
  for (const d of [-1, 1]) { traceTop(T, 'VDD', [cx + d * lx, cy - ly], [cx + d * lx, cy - 17.4]); pvia(T, cx + d * lx, cy - 17.4, 'VDD'); traceTop(T, 'o', [cx + d * lx, cy + ly], [cx + d * lx, yu]); }
  traceTop(T, 'o', [cx - lx, yu], [xr, yu], [xr, cy], [w, cy]); traceTop(T, 'o', [xr, yu], [xr, cy + 22.9]); T.chips.push(['r', xr, cy + 25.2, true, null, '103']); traceTop(T, 'GND', [xr, cy + 27.5], [xr, cy + 30.6]); pvia(T, xr, cy + 30.6, 'GND');
  T.more.push([FP.key, cx - lx, cy - ly, 0, 'SW']); T.spots.push(...[-1, 1].flatMap((d) => [-1, 1].map((e) => [cx + d * lx, cy + e * ly])));
  T.silk.push(['5V', cx - lx + 2.4, cy - 17.6, 2.6, 'left', 2.2], ['5V', cx + lx - 2.4, cy - 17.6, 2.6, 'right', 2.2], ['0V', xr - 2.4, cy + 31.6, 2.6, 'right', 2.2], ['10 k', xr - 3.4, cy + 26.2, 2.4, 'right', 2.2]);
  Object.assign(T, { w, h, pinY: { o: cy } }); return (LAYS[key] = finishLay(T));
}
/* a slide switch (C&K S102031MS02Q, 23 x 13.5 mm): its middle leg is the line; the knob joins it to the leg on its own side.
   The legs stand in a row below the middle of the body.  The line leaves at both sides, or with `one` at the right only */
function slideReal(k, one) {
  const key = 'SLIDE' + k + (one ? 'R' : ''); if (LAYS[key]) return LAYS[key]; const T = bigLay(), w = 60 * k, h = 51 * k, cx = 30 * k, cy = 25 * k, yl = cy + mm(3.81), P = mm(6.35), yo = 48 * k;
  for (const [d, n, t] of [[-1, 'GND', '0V'], [1, 'VDD', '5V']]) { traceTop(T, n, [cx + d * P, yl], [cx + d * P, cy + 24]); pvia(T, cx + d * P, cy + 24, n); T.silk.push([t, cx + d * (P + 2.6), cy + 25.4, 4, d < 0 ? 'right' : 'left', 1.2]); }
  traceTop(T, 'o', [cx, yl], [cx, yo]); traceTop(T, 'o', [one ? cx : 0, yo], [w, yo]);
  T.more.push([FP.slide, cx, cy, 0, 'SPDT']); T.spots.push([cx - P, yl], [cx, yl], [cx + P, yl]); Object.assign(T, { w, h, pinY: { o: yo } }); return (LAYS[key] = finishLay(T));
}
/* what partGeo gives for these, k times the size of the first board's drawing of them */
function bigPart(p, k) {
  const ins = p.ins.map(R), out = p.out == null ? null : R(p.out), of = (T, pins, keys) => ({ w: T.w, h: T.h, T, pins, keys, ni: pins.map((q) => nidx(q.net)) }), pin = (x, y, net, dir) => ({ x, y, net, dir });
  if (p.kind === 'LED7') { const T = digitLay(k, ins.length > 7), keys = [...'abcdefgp'].slice(0, ins.length); return of(T, keys.map((c, j) => pin(0, T.pinY[c], ins[j], 'in')), keys); }
  if (p.kind === 'LAMP') { const T = barLay(k); return of(T, [pin(0, T.pinY.i, ins[0], 'in')], ['i']); }
  if (p.kind === 'KEY' || p.kind === 'STEPBTN') { const T = buttonLay(k); return of(T, [pin(T.w, T.pinY.o, out, 'out')], ['o']); }
  const T = slideReal(k, p.one || p.kind === 'RUNSW'), r = pin(T.w, T.pinY.o, out, 'out'); return p.one || p.kind === 'RUNSW' ? of(T, [r], ['o']) : of(T, [r, pin(0, T.pinY.o, out, 'out')], ['o', 'o']);
}
const BIG = new Set(['LED7', 'LAMP', 'KEY', 'STEPBTN', 'RUNSW', 'SWITCH']);
/* LEDs of a row: one by one close up, a glowing bar from afar */
function bulbs(T, on, s, rgb, c, mid, off) {
  const near = 9.7 * s >= 4; ctx.save(); ctx.lineCap = 'butt';
  for (const lit of [false, true]) {
    if (!near) { const wide = Math.max(9.7, (lit ? 1.6 : 0.8) / s), bar = (g) => { ctx.beginPath(); T.bars.forEach(([a, b, q, up], j) => { if (on(j) !== lit) return; const x = up ? q : (a + b) / 2, y = up ? (a + b) / 2 : q, L = Math.max(b - a + 8, 2 / s) + g, W = wide + g; ctx.rect(x - (up ? W : L) / 2, y - (up ? L : W) / 2, up ? W : L, up ? L : W); }); };
      if (lit) { ctx.globalCompositeOperation = 'lighter'; for (const [g, a] of [[7 / s, 0.16], [3 / s, 0.3]]) { bar(g); ctx.fillStyle = `rgba(${rgb},${a})`; ctx.fill(); } ctx.globalCompositeOperation = 'source-over'; } bar(0); ctx.fillStyle = lit ? c : off; ctx.fill(); continue; }
    if (lit) { ctx.globalCompositeOperation = 'lighter'; for (const [x, y, , j] of T.bulbs) if (on(j)) glowDot(x, y, 20, rgb, 0.5); ctx.globalCompositeOperation = 'source-over'; }
    for (const [x, y, tall, j] of T.bulbs) { if (on(j) !== lit) continue; const w = tall ? mm(3) : mm(3.4), h = tall ? mm(3.4) : mm(3);
      ctx.fillStyle = '#c4c4c4'; if (tall) ctx.fillRect(x - w * 0.36, y - h / 2 - 0.9, w * 0.72, h + 1.8); else ctx.fillRect(x - w / 2 - 0.9, y - h * 0.36, w + 1.8, h * 0.72);   // its two legs
      ctx.fillStyle = '#ece6d6'; rr(x - w / 2, y - h / 2, w, h, 0.8); ctx.fillStyle = lit ? c : off; ctx.beginPath(); ctx.arc(x, y, 3.3, 0, 6.29); ctx.fill(); if (lit) { ctx.fillStyle = mid; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 6.29); ctx.fill(); } }
  } ctx.restore();
}
const RED = ['255,50,30', '#ff3d26', '#ffd9cc', '#3a1410'];
{ const base = partBody; partBody = (p, T, st, s, fine) => {
  if (!BIG.has(p.kind)) { base(p, T, st, s, fine); return; }
  const print = (t, x, y, fz, min = 5) => { if (fz * s < min) return; ctx.font = `700 ${fz}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`; ctx.textAlign = 'center'; ctx.fillText(t, x, y); ctx.textAlign = 'start'; };
  if (p.kind === 'LED7') { const lit = (j) => j < 8 && (st[T.k['abcdefgp'[j]]] === 1 || (typeof ledHeld === 'function' && ledHeld(p, j))); if (s * T.w > 30) { silk(1); ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.roundRect(2, 2, T.w - 4, T.h - 4, 4); ctx.stroke(); ctx.globalAlpha = 1; } bulbs(T, T.k.p === undefined ? (j) => j < 7 && lit(j) : lit, s, ...RED); return; }
  if (p.kind === 'LAMP') { const k = T.w / 38, [, c, mid, off, rgb] = LEDS.line; ctx.fillStyle = COL.silk; print(String(p.mark ?? ''), T.w / 2, 13 * k, 13 * k); bulbs(T, () => st[T.k.i] === 1, s, rgb, c, mid, off); return; }
  const on = st[T.k.o] === 1 || p.flash > performance.now();
  if (p.kind === 'KEY' || p.kind === 'STEPBTN') {
    const k = T.w / 50, cx = 25 * k, cy = 41 * k, t = p.kind === 'STEPBTN' ? 'STEP' : KEYLABEL[p.key] || p.key, a = mm(6), cap = k > 2 ? Math.min(k, 4.5) : 0; ctx.fillStyle = on ? COL.litTop : COL.silk; print(t, cx, (KY - 4) * k, (t.length > 4 ? 10.5 : t.length > 2 ? 12.5 : 16) * k, 3);
    if (s * a > 2.5 || !cap) {
      ctx.fillStyle = '#d9c38a'; for (const d of [-1, 1]) for (const e of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + d * mm(6.25), cy + e * mm(2.5), mm(1.45), mm(0.85), 0, 0, 6.29); ctx.fill(); }   // solder
      ctx.fillStyle = '#e4e4e0'; for (const d of [-1, 1]) for (const e of [-1, 1]) rr(cx + d * mm(6.15) - 1.5, cy + e * mm(2.5) - 1.3, 3, 2.6, 0.5);   // legs
      ctx.fillStyle = '#232323'; rr(cx - a, cy - a, 2 * a, 2 * a, 1.6); ctx.fillStyle = '#c9ccce'; rr(cx - a + 1.4, cy - a + 1.4, 2 * a - 2.8, 2 * a - 2.8, 1.4); ctx.fillStyle = '#232323'; for (const d of [-1, 1]) for (const e of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + d * (a - 4), cy + e * (a - 4), 1.5, 0, 6.29); ctx.fill(); }
      ctx.fillStyle = on ? COL.litTop : '#2b2b2b'; ctx.beginPath(); ctx.arc(cx, cy, mm(3.5), 0, 6.29); ctx.fill();
    }
    if (cap) { const w = 30 * cap, h = 34 * cap, far = Math.max(0, Math.min(1, (0.55 - s) / 0.35)), x = cx - w / 2, y = cy - h / 2;   // a clear cap to press; from afar the board hardly shows through it
      if (on) { ctx.globalCompositeOperation = 'lighter'; glowDot(cx, cy, w * 0.8, '255,197,61', 0.55); ctx.globalCompositeOperation = 'source-over'; }
      ctx.fillStyle = on ? `rgba(255,205,90,${0.34 + 0.45 * far})` : `rgba(206,219,214,${0.13 + 0.5 * far})`; ctx.beginPath(); ctx.roundRect(x, y, w, h, 4 * cap); ctx.fill(); ctx.strokeStyle = on ? '#ffe2a0' : 'rgba(236,244,240,.8)'; ctx.lineWidth = Math.max(1.3, 0.9 / s); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.roundRect(x + 5, y + 5, w - 10, h - 10, 3 * cap); ctx.stroke(); }
    return;
  }
  const k = T.w / 60, cx = 30 * k, cy = 25 * k, run = p.kind === 'RUNSW', b = [mm(22.99), mm(13.46)], K = [mm(7.11), mm(5.59)], dx = mm(4.57) / 2 * (st[T.k.o] === 1 ? 1 : -1);
  ctx.fillStyle = COL.silk; if (run) { print('CLOCK', cx, 9.5 * k, 11 * k); print('STEP', 9 * k, cy + 2.6 * k, 7 * k); print('RUN', 51.4 * k, cy + 2.6 * k, 7 * k); } else { print(p.mark, cx, 9.5 * k, 11 * k); print('0', cx - b[0] / 2 - 6 * k, cy + 3 * k, 9 * k); print('1', cx + b[0] / 2 + 6 * k, cy + 3 * k, 9 * k); }
  ctx.fillStyle = fine ? lgrad('slbody', 0, cy - b[1] / 2, 0, cy + b[1] / 2, MOLD) : '#222'; rr(cx - b[0] / 2, cy - b[1] / 2, b[0], b[1], 2); ctx.fillStyle = '#070707'; rr(cx - K[0] / 2 - mm(2.29) - 1, cy - K[1] / 2 - 1, K[0] + mm(4.57) + 2, K[1] + 2, 1);
  if (st[T.k.o] === 1) { ctx.fillStyle = 'rgba(46,139,255,.75)'; rr(cx - K[0] / 2 - mm(2.29), cy - K[1] / 2, mm(4.57), K[1], 0.6); }   // the slot the knob has left shows blue for a 1
  ctx.fillStyle = fine ? lgrad('slknob', 0, cy - 7, 0, cy + 7, TIN) : '#d8d8d8'; rr(cx + dx - K[0] / 2, cy - K[1] / 2, K[0], K[1], 1.2); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.6; ctx.beginPath(); for (let q = -2; q < 3; q++) { ctx.moveTo(cx + dx + q * 2.8, cy - 5.4); ctx.lineTo(cx + dx + q * 2.8, cy + 5.4); } ctx.stroke();
  if (s > 0.6) { ctx.strokeStyle = 'rgba(217,195,138,.75)'; ctx.lineWidth = 0.8; for (const q of [-1, 0, 1]) { ctx.beginPath(); ctx.arc(cx + q * mm(6.35), cy + mm(3.81), mm(0.9), 0, 6.29); ctx.stroke(); } }   // where its legs go through the board, under the body
}; }

/* where the power comes in: a screw terminal and 470 µF, and holes to the two inner planes that every 5 V and 0 V hole lands on.
   The terminal's own legs pass through both planes too, so the current of the machine does not go through these thin lines */
function powerLay() {
  if (LAYS.POWER) return LAYS.POWER; const T = bigLay(), y = 34;
  traceTop(T, 'VDD', [28, y], [28, y + 17], [57, y + 17], [57, y]); traceTop(T, 'GND', [14, y], [14, y + 23], [79, y + 23], [79, y]); for (const x of [38, 44, 50]) pvia(T, x, y + 17, 'VDD'); for (const x of [62, 67, 72]) pvia(T, x, y + 23, 'GND');
  T.more.push([FP.screw, 28, y, 180, 'J'], [FP.ecap, 68, y, 0, 'CP']); T.spots.push([14, y], [28, y], [57, y], [79, y]); Object.assign(T, { w: 100, h: 84 }); return (LAYS.POWER = finishLay(T));
}
let powerAt = (T) => [T.ax + T.L.w - 126, T.ay + 26];
drawPowerIn = (B) => {
  const [x, y] = powerAt(B), s = S.s, T = powerLay(), Y = 34; if (!vis(x, y, T.w, T.h) || T.w * s < 8) return; ctx.save(); ctx.translate(x, y); ctx.lineCap = 'round'; ctx.lineWidth = Math.max(0.75, 0.9 / s);
  ctx.strokeStyle = typeof LOOK === 'object' && LOOK.traces ? COL.cuTop : PLAIN.top; ctx.beginPath(); for (const q of T.segs) { ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]); } ctx.stroke(); drawVias(T, s);
  ctx.fillStyle = lgrad('j1', 0, 0, 0, 30, ['#3fae63', '#2b8a4b', '#1f6a39']); rr(6.9, Y - 12.9, 28.1, 27.6, 1.5); ctx.fillStyle = '#123a20'; for (const c of [14, 28]) ctx.fillRect(c - 4.6, Y - 12.9, 9.2, 4);
  for (const c of [14, 28]) { ctx.fillStyle = lgrad('screw', 0, 6, 0, 18, TIN); ctx.beginPath(); ctx.arc(c, Y, 4.8, 0, 6.29); ctx.fill(); ctx.strokeStyle = '#555'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(c - 3.2, Y); ctx.lineTo(c + 3.2, Y); ctx.stroke(); }
  ctx.fillStyle = '#c4c4c4'; ctx.fillRect(51.5, Y - 1.8, 5, 3.6); ctx.fillRect(79.5, Y - 1.8, 5, 3.6); ctx.fillStyle = '#1b1b1b'; rr(68 - 14.2, Y - 14.2, 28.4, 28.4, 2); ctx.fillStyle = lgrad('ecap', 54, 0, 82, 0, ['#e9e9e9', '#bdbdbd', '#8e8e8e']); ctx.beginPath(); ctx.arc(68, Y, 13.4, 0, 6.29); ctx.fill(); ctx.fillStyle = '#1e2a52'; ctx.beginPath(); ctx.arc(68, Y, 13.4, -0.75, 0.75); ctx.closePath(); ctx.fill();
  ctx.fillStyle = COL.silk; const word = (t, a, b, fz, al = 'start') => { if (fz * s < 4.5) return; ctx.font = `700 ${fz}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`; ctx.textAlign = al; ctx.fillText(t, a, b); ctx.textAlign = 'start'; };
  word('J1  5 V DC IN', 6, 14, 7); word('C1  470 µF', 56, 14, 7); word('−', 14, Y + 22, 7, 'end'); word('+', 24.6, Y + 22, 7, 'end'); word('5V', 44, Y + 14.6, 3.4, 'center'); word('0V', 67, Y + 28, 3.4, 'center'); word('INNER LAYERS: 0 V PLANE, 5 V PLANE', 6, 76, 4.4); ctx.restore();
};

{ const base = layState; layState = (it) => { const st = base(it), T = it.g.T, k = T.k, o = st[k.o]; if (it.obj.kind === 'OSC') st[k.x3] = st[k.x2]; else if (it.obj.kind === 'TIMER') { st[k.a] = st[k.c] = o; st[k.b] = notv(o); } return st; }; }

/* the parts that the board draws without a layout: which real part each is, where it stands, and its copper */
const pullGeo = (net) => ({ parts: [[FP.pull, 7, 14.5, 90, 'R']], segs: [[0, 5, 7, 5, 0], [7, 5, 7, 8, 0], [7, 21, 7, 26, 0]], vias: [[7, 26, net]] });
{ const base = partGeo; partGeo = (p) => { const g = base(p); return p.kind === 'DIODE' ? Object.assign(g, { parts: [[FP.dio, 14, 6, 180, 'D']], segs: [[0, 6, 8.5, 6, 0], [19.5, 6, 28, 6, 0]] }) : p.kind === 'PULLDOWN' ? Object.assign(g, pullGeo(1)) : g; }; }
