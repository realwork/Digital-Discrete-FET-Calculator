/* ================================================================ shared.js: what the smaller machines have in common */
/* ---------------------------------------------------------------- the parts, as they would be soldered */
const PARTK = { SWITCH: 3, LAMP: 3, LED7: 3, KEY: 3, STEPBTN: 3, RUNSW: 3 };   // drawn this many times bigger than the transistors, as they are in life
KIND_TEXT.SWITCH = ['Slide switch', 'Slid to 1 it joins its line to 5 V; slid to 0 it joins it to 0 V. Tap it to flip it.'];
KIND_TEXT.TIMER = ['Slow oscillator', 'Two inverters, a capacitor and a resistor. The resistor slowly fills and empties the capacitor, and each time it is half full the inverters turn over: about four ticks a second.'];
KIND_TEXT.LAMP = ['Light', 'A row of LEDs, each with its own 1 kΩ resistor. They shine while their line is a 1.'];
KIND_TEXT.LED7 = ['Digit', 'Seven rows of single LEDs, each LED with its own 1 kΩ resistor. A row shines while its line is a 1.'];
KIND_TEXT.KEY = ['Push button', 'A 12 mm button under a big clear cap. Pressed, it joins its line to 5 V; let go, a 10 kΩ resistor holds the line at 0 V.'];
const HPH = mm(5.08);   // from one pin of a connector to the next, as plugs with screws for the wires have it
{ const bare = timerLay; timerLay = () => ledTail(bare()); }
/* flash memory: the transistor stands between its bit line above it (or below, `up` says which) and the source line at the
   other side.  Where two bit lines run side by side, the one further off is reached under the nearer one (`far`). */
const flashUp = (p) => !(((15 - p.bit) >> 1) & 1), flashFar = (p) => p.bit & 1;
KIND_TEXT.FLASH = ['Memory transistor', 'One bit of the program. Between its gate and its channel lies a second gate that nothing touches. If there are electrons on it the transistor never switches on, and the bit is a 0; without them it switches on when its word line does and pulls the bit line down, and the bit is a 1 (red). The electrons stay for years without power, until the memory is erased. Transistors like this are not sold one by one: to build this board you would solder in a plain one for each 1, leave out the 0s, and have a program that never changes.'];
KIND_TEXT.WRITER = ['Writing transistor', 'Joins the bit line to 5 V while a 0 is written, so that current flows through the chosen memory transistor and electrons jump onto its second gate.'];
KIND_TEXT.PULLUP = ['Pull-up resistor', 'Holds the bit line at 1 when no memory transistor pulls it down (10 kΩ to 5 V).'];
KIND_TEXT.PIN = ['Pin for a plug', 'Something outside can put a 1 on it. With nothing plugged in, the resistor (10 kΩ) holds it at 0 V.'];
KIND_TEXT.HP = ['Pin of a connector', 'The cable is plugged onto it.'];
Object.assign(LAYFETS, { FLASH: () => 1, WRITER: () => 1 });
{ const base = partGeo;
  partGeo = (p) => {
    if (p.kind === 'TIMER') { const T = timerLay(); return { w: T.w, h: T.h, T, keys: ['o'], pins: [{ x: T.w, y: T.pinY.o, net: R(p.out), dir: 'out' }], ni: [nidx(R(p.out))] }; }
    if (BIG.has(p.kind)) return bigPart(p, p.k || PARTK[p.kind]);
    const in0 = R(p.ins[0]), pin = (x, y, net, dir) => ({ x, y, net, dir });
    // seen from above a SOT-23 with its pair of legs below has its gate left and its source right; turned round, its gate is right and its source left
    if (p.kind === 'FLASH') { const up = flashUp(p), h = flashFar(p) ? 18 : 20, y = up ? h - 10 : 10, d = up ? 1 : -1, e = up ? h : 0; return { w: 14, h, y, pins: [pin(up ? 0 : 14, y + d * 3.5, in0, 'in'), pin(7 + d * 2.6, e, R(p.ins[1]), 'in'), pin(7, h - e, R(p.out), 'out')], parts: [['SOT-23', 7, y, up ? 90 : 270, 'N']], segs: [[up ? 0 : 14, y + d * 3.5, 7 - d * 2.6, y + d * 3.5, 0], [7 + d * 2.6, y + d * 3.5, 7 + d * 2.6, e, 0], [7, y - d * 3.5, 7, h - e, 0]] }; }
    if (p.kind === 'WRITER') return { w: 22, h: 26, pins: [pin(0, 16.5, in0, 'in'), pin(22, 9.5, R(p.ins[1]), 'out')], parts: [['SOT-23', 11, 13, 90, 'P']], segs: [[0, 16.5, 8.4, 16.5, 0], [13.6, 16.5, 13.6, 22.4, 0], [11, 9.5, 22, 9.5, 0]], vias: [[13.6, 22.4, 0]] };
    if (p.kind === 'PULLUP') return { w: 14, h: 30, pins: [pin(0, 5, in0, 'in')], ...pullGeo(0) };
    if (p.kind === 'PIN') return { w: 26, h: 70, pins: [pin(26, 26, R(p.out), 'out')], parts: [[FP.pin, 9, 26, 0, 'H'], [FP.pull, 9, 48, 90, 'R']], segs: [[9, 26, 26, 26, 0], [9, 26, 9, 41.6, 0], [9, 54.4, 9, 60.5, 0]], vias: [[9, 60.5, 1]] };
    if (p.kind === 'HP') { const c = HPH / 2, a = p.right ? 70 : 14; return { w: 84, h: HPH, pins: [pin(0, c, in0, 'in'), pin(84, c, in0, 'in')], parts: [[FP.plug, a, c, 90, 'H']], segs: [[p.right ? 0 : 84, c, a, c, 0]] }; }
    return base(p);
  }; }
/* the parts of a flash memory, and connectors.  A memory transistor that holds a 1 carries a red mark, the color of
   every cell that remembers; it shines blue while it is read */
const FL1 = [];
{ const base = drawPart, near = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }, copper = (st) => { ctx.lineCap = 'round'; ctx.lineWidth = Math.max(0.9, 0.7 / S.s); ctx.strokeStyle = LOOK.traces && st === 1 ? COL.litTop : LOOK.traces ? COL.cuTop : PLAIN.top; }, st = (n) => stateOf(nidx(n)),
    hole = (x, y, r = holeR(S.s)) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fillStyle = '#1d2a22'; ctx.fill(); ctx.strokeStyle = COL.via; ctx.lineWidth = Math.max(0.6, 0.9 / S.s); ctx.stroke(); }, word = (t, x, y, fz, al = 'start', min = 4.5) => { if (fz * S.s < min) return; ctx.fillStyle = COL.silk; ctx.font = `600 ${fz}px "IBM Plex Mono", monospace`; ctx.textAlign = al; ctx.fillText(t, x, y); ctx.textAlign = 'start'; };
  drawPart = (it) => {
    const p = it.obj, s = S.s, x = it.ax, y = it.ay, g = it.g;
    if (p.kind === 'FLASH') {
      const cx = x + 7, cy = y + g.y, one = p.cell[p.w] === 1, on = one && LOOK.lights && vOf(g.wl === undefined ? (g.wl = nidx(p.ins[0])) : g.wl) === 1;
      if (s < 1.6) {
        const w = Math.max(8, Math.min(20, 2 / s)), h = Math.max(4.6, Math.min(17, 1.8 / s));
        if (on) LIT.push(cx - w / 2, cy - h / 2, w, h); else if (one && LOOK.leds) FL1.push(cx - w / 2, cy - h / 2, w, h); else if (s >= DOTS) DARK.push(cx - 4, cy - 2.3, 8, 4.6);
        if (s >= 0.4) { const d = flashUp(p) ? -1 : 1, yP = cy - d * 2.3 - (d < 0 ? 0 : 2.4), yO = cy + d * 2.3 - (d < 0 ? 2.4 : 0); PADS.push(cx - 3.7, yP, 2.2, 2.4, cx + 1.5, yP, 2.2, 2.4, cx - 1.1, yO, 2.2, 2.4); }
        if (s < 0.9) return;
      }
      const u = flashUp(p), d = u ? 1 : -1; copper(st(p.ins[0])); near(u ? x : x + 14, cy + d * 3.5, cx - d * 2.6, cy + d * 3.5); copper(0); near(cx + d * 2.6, cy + d * 3.5, cx + d * 2.6, u ? y + it.h : y); copper(st(p.out)); near(cx, cy - d * 3.5, cx, u ? y : y + it.h);
      if (s >= 1.6) { sot23(cx, cy, u, on, s); if (one && LOOK.leds) { ctx.fillStyle = '#ff3b2f'; rr(cx - 2.6, cy - 0.7, 5.2, 1.4, 0.5); } }
      return;
    }
    if (p.kind === 'WRITER') {
      if (it.w * s < 5) return; const on = st(p.ins[0]) === 0, cx = x + 11, cy = y + 13; copper(st(p.ins[0])); near(x, y + 16.5, cx - 2.6, y + 16.5); copper(st(p.ins[1])); near(cx, y + 9.5, x + 22, y + 9.5); copper(1); near(cx + 2.6, y + 16.5, cx + 2.6, y + 22.4);
      hole(cx + 2.6, y + 22.4); word('5V', cx + 5.4, y + 23.8, 3.6); if (s < 1.6) dot(cx, cy, true, on && LOOK.lights, -1); else sot23(cx, cy, true, on, s); return;
    }
    const big = (cx, cy) => { ctx.save(); ctx.translate(cx, cy); ctx.scale(2.2, 2.2); drawChip(['R', 0, 0, true, -1, '103'], VALS, s * 2.2, s >= 1); ctx.restore(); };   // the 2010 size
    if (p.kind === 'PULLUP') { if (it.w * s >= 5) { copper(st(p.ins[0])); near(x, y + 5, x + 7, y + 5); near(x + 7, y + 5, x + 7, y + 8); copper(1); near(x + 7, y + 21, x + 7, y + 26); big(x + 7, y + 14.5); hole(x + 7, y + 26); word('5V', x + 9.4, y + 28.4, 3.4); } return; }
    if (p.kind === 'PIN') {
      const px = x + 9, py = y + 26; if (it.w * s < 3) return; copper(st(p.out)); near(px, py, x + 26, py); near(px, py, px, y + 42); copper(0); near(px, y + 54, px, y + 60); big(px, y + 48); hole(px, y + 60.5); word('0V', px + 4, y + 63.5, 6.5, 'start', 4);
      ctx.fillStyle = '#141414'; ctx.fillRect(px - 3.5, py - 3.5, 7, 7); goldPin(px, py, st(p.out), 2.4); word(p.mark, px, y + 18, p.mark.length > 3 ? 7.4 : 8.5, 'center'); return;
    }
    if (p.kind === 'HP') { if (it.h * s < 1.5) return; const c = y + HPH / 2, a = x + (p.right ? 70 : 14); copper(st(p.ins[0])); near(a, c, p.right ? x : x + 84, c); ctx.fillStyle = '#26774a'; ctx.fillRect(a - 11.8, y - 0.4, 23.6, HPH + 0.8); ctx.fillStyle = '#184d30'; ctx.fillRect(a - 7, y + 1.4, 14, HPH - 2.8); goldPin(a, c, 0, 3); word(p.mark, x + (p.right ? 30 : 52), c - 2, 8.5, 'center'); return; }
    base(it);
  };
  const lights = paintLights; paintLights = () => { if (FL1.length) { paint(FL1, S.s < DOTS ? '#c2382c' : '#d63f31'); FL1.length = 0; } lights(); }; }
function goldPin(x, y, on, w = 8) { ctx.fillStyle = lgrad('gold', -4, -4, 4, 4, ['#fff0b8', '#e0b64a', '#96701c']); ctx.save(); ctx.translate(x, y); if (on === 1) { ctx.fillStyle = '#fff2c4'; } rr(-w / 2, -w / 2, w, w, w / 8); ctx.restore(); }
/* the green boards.  BOARDS: the blocks that are a board of their own, the main one first; else the whole machine is one */
let BOARDS = null;
function drawGround(T) {
  for (const B of BOARDS || [T]) {
    const x = B.ax, y = B.ay, { w, h } = B.L, bg = ctx.createLinearGradient(x, y, x + w * 0.6, y + h * 1.4); bg.addColorStop(0, '#104529'); bg.addColorStop(0.5, COL.board); bg.addColorStop(1, '#0b3320');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(x - 30, y - 30, w + 60, h + 60, 40); ctx.fill();
    for (const [hx, hy] of [[-12, -12], [w + 12, -12], [-12, h + 12], [w + 12, h + 12]]) { ctx.beginPath(); ctx.arc(x + hx, y + hy, 9, 0, 6.29); ctx.fillStyle = '#071a10'; ctx.fill(); ctx.strokeStyle = COL.via; ctx.lineWidth = 3; ctx.stroke(); }
  }
}

/* ---------------------------------------------------------------- hand-made floorplans
   A block with a `custom` layout places its own parts and wires.  These helpers keep to the board's rule: runs across
   on the top copper, runs down on the bottom copper, a via where they meet. */
function wires() {
  const segs = [], vias = [];
  /* a wire through the given corners; `end` marks the last run as arriving at a pin */
  const run = (net, pts, end = true) => { const n = nidx(net); for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, d] = pts[i]; if (a === c && b === d) continue; segs.push([a, b, c, d, a === c ? 1 : 0, n, end && i === pts.length - 1 ? 2 : 0]); if (i > 1) vias.push([a, b, n]); } };
  const dot = (net, x, y) => vias.push([x, y, nidx(net)]);
  const supply = (net, x, y) => { segs.push([x - 4.5, y, x, y, 0, nidx(net), 2]); vias.push([x - 4.5, y, nidx(net), 1]); };   // straight down to the 5 V or 0 V plane
  return { segs, vias, run, dot, supply };
}
function finish(I, W, w, h, items, ports, tier, pad, fz, more) {
  for (const q of ports) q.idx = nidx(q.net);
  const at = (x, y) => x.toFixed(1) + ',' + y.toFixed(1), from = new Set(items.flatMap((it) => (it.pins || []).filter((p) => p.dir === 'out').map((p) => at(it.x + p.x, it.y + p.y)))); for (const g of W.segs) if (g[6] === 2 && from.has(at(g[2], g[3]))) g[6] = 0;   // an arrow stands where a line goes into something, not where it comes out
  I.L = Object.assign({ w, h, items, ports, segs: W.segs, vias: W.vias, tier, pad, fz, name: I.parent ? niceName(I).toUpperCase() : MACHINE.title.toUpperCase(), gates: 0, bands: 1, left: 0, tries: 1 }, more || {});
}
/* print on the silkscreen of a block: notes [text, x, y, size, align]; ports on its top and bottom edges get their
   names beside them there */
{ const base = drawOutline, copper = drawSegs;
  drawSegs = (I) => { if (!I.L.draw) copper(I); };   // a block that is not a circuit board draws itself, over what stands on it
  drawOutline = (I, hl) => {
    if (I.L.draw) { I.L.draw(I, hl); return; }
    const L = I.L, s = S.s, side = L.ports.filter((q) => q.x === 0 || q.x === L.w);
    const all = L.ports, fz = L.fz; L.ports = side; if (L.titleAt) L.fz = 0; base(I, hl); L.ports = all; L.fz = fz;
    if (L.titleAt && L.titleAt[2] * s >= 5.5) { ctx.fillStyle = hl ? COL.hl : COL.silk; ctx.font = `700 ${L.titleAt[2]}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`; ctx.fillText(L.name, I.ax + L.titleAt[0], I.ay + L.titleAt[1]); }
    if (4 * s >= 6) { ctx.font = '500 4px "IBM Plex Mono", monospace'; ctx.fillStyle = 'rgba(241,239,226,.85)'; for (const q of L.ports) if (!side.includes(q)) ctx.fillText(q.label, I.ax + q.x + 1.6, I.ay + q.y + (q.y ? -2.5 : 5.5)); }
    for (const [t, x, y, fz, al, face] of L.notes || []) { if (fz * s < (fz === L.titles ? 7 : 5.5)) continue; ctx.fillStyle = COL.silk; ctx.font = `${face || 700} ${fz}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`; ctx.textAlign = al || 'left'; ctx.fillText(t, I.ax + x, I.ay + y); ctx.textAlign = 'start'; }
  }; }

/* ---------------------------------------------------------------- the frame: lights over the board, then the names of blocks too small to carry their own */
function paintOver() {
  paintLights();
  const drawn = []; NAMES.sort((a, b) => b.L.w * b.L.h - a.L.w * a.L.h);   // where names would cover each other, the bigger block keeps its own
  if (LOOK.labels) for (const I of NAMES) {
    const L = I.L, name = L.name.replace(/, IN (BINARY|DECIMAL)$/, ''), s = S.s, fz = Math.max(10, Math.min(16, (L.w * s) / (name.length * 0.62) * 0.85)) / s, x = I.ax + L.pad, y = I.ay + 2 / s;
    ctx.font = `700 ${fz}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`;
    const tw = ctx.measureText(name).width, box = [x - fz * 0.35, y - fz * 0.62, x + tw + fz * 0.35, y + fz * 0.62];
    if (drawn.some((b) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) continue; drawn.push(box); ctx.fillStyle = 'rgba(7,26,16,.9)'; ctx.fillRect(x - fz * 0.35, y - fz * 0.62, tw + fz * 0.7, fz * 1.24);
    ctx.fillStyle = I === hoverI ? COL.hl : COL.silk; ctx.fillText(name, x, y + fz * 0.34);
  }
  NAMES.length = 0; drawAside();
}
bigLabel = (I) => { if (I.parent && I.parent.L.titles * S.s >= 7) return; NAMES.push(I); };   // not needed where the name printed on the board can be read

/* ---------------------------------------------------------------- one gate delay at a time
   The simulator already works in steps: every gate that has something new to look at switches at the same moment, then
   the next ones.  Here the steps can be shown one by one, so a change is seen passing through the gates. */
const SLOW = { pend: [], steps: 0 };
function slowStart(changed) { for (const i of changed) for (const e of MC.sim.fan[i]) if (!MC.sim.mark[e]) { MC.sim.mark[e] = 1; SLOW.pend.push(e); } }
function slowStep() {   // returns false once nothing is waiting any more
  const { ev, val, mark, fan } = MC.sim; if (!SLOW.pend.length) return false;
  const upd = [];
  for (const e of SLOW.pend) { mark[e] = 0; const o = ev[e].out, nv = MC.sim.evalOne(ev[e]); if (val[o] !== nv) upd.push(o, nv); }
  SLOW.pend = []; if (!upd.length) return false;
  for (let k = 0; k < upd.length; k += 2) { val[upd[k]] = upd[k + 1]; for (const e of fan[upd[k]]) if (!mark[e]) { mark[e] = 1; SLOW.pend.push(e); } }
  SLOW.steps++; return true;
}

/* ================================================================ page */
const $ = (q) => document.querySelector(q);
cv = $('#cv'); ctx = cv.getContext('2d');
let spd = 0;
function resize() {
  document.documentElement.style.setProperty('--panelh', ($('#panel').hidden ? 0 : $('#panel').offsetHeight) + 'px');
  const r = $('#stage').getBoundingClientRect(); S.dpr = devicePixelRatio || 1; S.cw = r.width; S.ch = r.height;
  cv.width = Math.round(r.width * S.dpr); cv.height = Math.round(r.height * S.dpr); requestDraw();
}
/* the buttons along the top: places to go, then the layers to show */
function buttons(places) {
  const bar = $('.tools'), add = (id, text, title) => H('button', { type: 'button', id, title }, bar, text);
  for (const [id, text, title, go] of places) add(id, text, title).addEventListener('click', go);
  for (const [k, text, title] of [['leds', 'LEDs', 'The LED on the output of every gate and register cell; its color is the kind of gate'], ['lights', 'Transistors', 'The switched-on transistors of every gate that puts out a 1 shine blue'], ['traces', 'Traces', 'Copper turns orange while it carries a 1'], ['gates', 'Gates', 'Gate symbols fill in while their output is 1'], ['labels', 'Labels', 'Block names over the board']]) {
    const b = add('t_' + k, text, title); b.classList.add('tog'); b.setAttribute('aria-pressed', String(LOOK[k]));
    b.addEventListener('click', () => { LOOK[k] = !LOOK[k]; b.setAttribute('aria-pressed', String(LOOK[k])); legend(); requestDraw(); });
  }
  legend(); $('#home').hidden = !/^http/.test(location.protocol);
}
function showPanel(on) { $('#panel').hidden = !on; $('#mini').hidden = on; resize(); }
/* the part of the screen the buttons and the panel leave free: beside the panel on a wide screen, above it on a phone */
function freeRect() {
  const top = barFoot(), p = $('#panel'), r = { x: 8, y: top, w: S.cw - 16, h: S.ch - top - 8 };
  if (!p.hidden) { if (S.cw >= 900) { r.x = p.offsetLeft + p.offsetWidth + 14; r.w = S.cw - r.x - 8; } else r.h = p.offsetTop - top - 8; }
  return r;
}
function fitFree(x, y, w, h, margin = 1.04) {
  const r = freeRect(), s = Math.min(r.w / (w * margin), r.h / (h * margin));
  return { s, vx: x + w / 2 - (r.x + r.w / 2) / s, vy: y + h / 2 - (r.y + r.h / 2) / s };
}
const besideW = () => (ASIDE && ASIDE.draw && S.cw < S.ch ? 0 : asideW());   // on an upright screen the big tables stay out of the whole view
wholeRect = () => fitFree(-30, -30, MC.top.L.w + 60 + besideW(), MC.top.L.h + 60, 1.01);
/* a block that reaches the right edge of the board is shown together with the readings beside it */
fitRect = (x, y, w, h, margin = 1.12) => { const T = MC.top.L, r = x + w > T.w * 0.9 && w > T.w * 0.3 && ASIDE ? T.w + 30 + besideW() - x : w; return fitFree(x, y, r, h, margin); };

/* ---------------------------------------------------------------- beside the board: what the lights say in everyday numbers.
   The green board is the machine and holds nothing but its parts.  Help for the reader stands to the right of it, level with
   the lights it is about, in plain gray and white.  ASIDE: { w, rows: () => [{ y0, y1, t: [[text, x, y, size, color], ...] }] }
   in board units; y0 to y1 is the height a reading speaks for, and gets a bracket. */
let ASIDE = null; MC.top.t.level = 'the whole machine';
const ASIDE_GAP = 46, ASIDE_FONT = 'system-ui, "Segoe UI", Roboto, "Noto Sans", sans-serif', asideW = () => ASIDE ? ASIDE_GAP + ASIDE.w : 0;
const INK = { big: '#f3f7f4', small: '#a9bcb1', warm: '#ffc861' };
function drawAside() {
  if (!ASIDE) return; const s = S.s, x0 = MC.top.L.w + 30 + ASIDE_GAP; if ((x0 - S.vx) * s > S.cw) return; if (ASIDE.draw) { ASIDE.draw(x0, s); return; }
  for (const { y0, y1, t } of ASIDE.rows()) {
    if (y1 > y0) { ctx.strokeStyle = '#5d7066'; ctx.lineWidth = Math.max(1 / s, 3); ctx.beginPath(); ctx.moveTo(x0 - 32, y0); ctx.lineTo(x0 - 20, y0); ctx.lineTo(x0 - 20, y1); ctx.lineTo(x0 - 32, y1); ctx.stroke(); }
    for (const [text, x, y, fz, ink] of t) { if (fz * s < 6) continue; ctx.font = `${ink === 'small' ? 500 : 700} ${fz}px ${ASIDE_FONT}`; ctx.fillStyle = INK[ink]; ctx.fillText(text, x0 + x, y); }
  }
}
/* a reading: the number large, and under it the same in binary */
function reading(y0, y1, big, small, fz, fs, ink = 'big') { const y = (y0 + y1) / 2 + fz * 0.36 - fs * 0.62; return { y0, y1, t: [[big, 0, y, fz, ink], [small, 0, y + fs * 1.35, fs, 'small']] }; }
/* lay the board out, count its parts, and show the whole of it clear of the buttons */
function startBoard(places) {
  lay(MC.top); neat(MC.top); place(MC.top, 0, 0); indexGates();
  buttons(places); new ResizeObserver(resize).observe($('#stage')); resize(); Object.assign(S, wholeRect());
  $('#fitB').addEventListener('click', () => { if (innerWidth < 900) $('#info').hidden = true; });   // on a small screen the card would cover the panel
  $('#hideF').addEventListener('click', () => showPanel(false)); $('#showF').addEventListener('click', () => showPanel(true));
  focusI = MC.top; if (document.fonts && document.fonts.ready) document.fonts.ready.then(requestDraw);
}
function pressKey() {}
