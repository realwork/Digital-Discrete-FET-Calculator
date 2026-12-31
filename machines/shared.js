/* ================================================================ shared.js: what the smaller machines have in common */
/* ---------------------------------------------------------------- the parts, as they would be soldered */
const PARTK = { SWITCH: 3, LAMP: 3, LED7: 3, KEY: 3, STEPBTN: 3, RUNSW: 3 };   // drawn this many times bigger than the transistors, as they are in life
const LAMPS = { red: ['#ff3b2f', '#ffb3a8', '#3a1210', '255,59,47'], amber: ['#ffab1f', '#ffe9b8', '#38260a', '255,171,31'], green: ['#3dff7c', '#d2ffe0', '#0d3319', '61,255,124'] };
KIND_TEXT.SWITCH = ['Slide switch', 'Slid to 1 it joins its line to 5 V; slid to 0 it joins it to 0 V. Tap it to flip it.'];
KIND_TEXT.PIXEL = ['Light of the screen', 'One LED with its resistor. It shows what the memory cell above it holds.'];
KIND_TEXT.TIMER = ['Slow oscillator', 'The same circuit as the clock with bigger capacitors: it ticks a few times a second.'];
KIND_TEXT.LAMP = ['Light', 'An LED with a 1 kΩ resistor. It shines while its line is a 1.'];
/* slide switch: the middle leg is the line, which leaves at either side (or, with `one`, at the right only); the outer
   legs go to 0 V and 5 V */
function switchLay(one) {
  const key = one ? 'SWITCH1' : 'SWITCH'; if (LAYS[key]) return LAYS[key];
  const T = newLay(), y = (v) => v + 13;
  traceTop(T, 'GND', [18, y(26)], [18, y(29)]); pvia(T, 18, y(30.3), 'GND');
  traceTop(T, 'VDD', [42, y(26)], [42, y(29)]); pvia(T, 42, y(30.3), 'VDD');
  traceTop(T, 'o', [30, y(26)], [30, y(35)]); traceTop(T, 'o', [one ? 30 : 0, y(35)], [60, y(35)]);
  T.silk.push(['0V', 15.6, y(31.3), 2.6, 'right', 1.2], ['5V', 44.4, y(31.3), 2.6, 'left', 1.2]);
  Object.assign(T, { w: 60, h: 51, pinY: { o: y(35) } });
  return (LAYS[key] = finishLay(T));
}
/* a 5 mm LED: the line comes in on its long leg; the short leg goes through 1 kΩ to 0 V */
function lampLay() {
  if (LAYS.LAMP) return LAYS.LAMP;
  const T = newLay(), y = 24;
  traceTop(T, 'i', [0, y], [12, y]); traceTop(T, 'INT', [18, y], [32, y], [32, y + 3]);
  T.chips.push(['R', 32, y + 6, true, null, '102']);
  traceTop(T, 'GND', [32, y + 9], [32, y + 11.5]); pvia(T, 32, y + 12.8, 'GND');
  T.silk.push(['0V', 29.4, y + 13.8, 2.6, 'right', 1.2]);
  Object.assign(T, { w: 38, h: 40, pinY: { i: y } });
  return (LAYS.LAMP = finishLay(T));
}
/* a light of a screen: one big square LED on the output of its own memory cell, its resistor under it */
function pixelLay() {
  if (LAYS.PIXEL) return LAYS.PIXEL;
  const T = newLay(); traceTop(T, 'i', [0, 10], [14, 10]); traceTop(T, 'INT', [18, 130], [18, 138], [34, 138]);
  T.chips.push(['R', 37, 138, false, null, '102']); traceTop(T, 'GND', [40, 138], [48, 138]); pvia(T, 50, 138, 'GND');
  Object.assign(T, { w: 128, h: 146, pinY: { i: 10 } }); return (LAYS.PIXEL = finishLay(T));
}
{ const base = partGeo;
  partGeo = (p) => {
    if (p.kind === 'TIMER') return base({ ...p, kind: 'OSC' });
    const pin = (x, y, net, dir) => ({ x, y, net, dir }), of = (T, pins, keys) => ({ w: T.w, h: T.h, T, pins, keys, ni: pins.map((q) => nidx(q.net)) });
    const g = p.kind === 'RUNSW' ? of(switchLay(1), [pin(60, 48, R(p.out), 'out')], ['o']) : p.kind === 'SWITCH' ? of(switchLay(p.one), p.one ? [pin(60, 48, R(p.out), 'out')] : [pin(60, 48, R(p.out), 'out'), pin(0, 48, R(p.out), 'out')], p.one ? ['o'] : ['o', 'o'])
      : p.kind === 'LAMP' ? of(lampLay(), [pin(0, 24, R(p.ins[0]), 'in')], ['i']) 
      : p.kind === 'PIXEL' ? of(pixelLay(), [pin(0, 10, R(p.ins[0]), 'in')], ['i']) : base(p);
    const k = p.k || PARTK[p.kind]; if (!k) return g;
    return { ...g, k, w: g.w * k, h: g.h * k, pins: g.pins.map((q) => ({ ...q, x: q.x * k, y: q.y * k })) };
  }; }
{ const base = partBody;
  partBody = (p, T, st, s, fine) => {
    if (p.kind === 'TIMER') { base({ ...p, kind: 'OSC' }, T, st, s, fine); return; }
    if (p.kind === 'PIXEL') {
      const on = st[T.k.i] === 1; ctx.fillStyle = on ? '#2bdc62' : '#0c2416'; rr(6, 4, 120, 124, 14); ctx.fillStyle = on ? '#8dffb0' : '#11331f'; rr(18, 16, 96, 100, 26); if (on) { ctx.fillStyle = '#e2ffe9'; rr(38, 36, 56, 60, 22); }
      return;
    }
    if (p.kind !== 'SWITCH' && p.kind !== 'LAMP' && p.kind !== 'RUNSW') { base(p, T, st, s, fine); return; }
    const on = st[p.kind === 'LAMP' ? T.k.i : T.k.o] === 1, print = (t, x, y, fz, min = 5) => { if (fz * s < min) return; ctx.font = `700 ${fz}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`; ctx.textAlign = 'center'; ctx.fillText(t, x, y); ctx.textAlign = 'start'; };
    ctx.fillStyle = COL.silk;
    if (p.kind !== 'LAMP') {
      if (p.kind === 'RUNSW') { print('CLOCK', 30, 9.5, 11); print('STEP', 0.5, 27.5, 7); print('RUN', 59, 27.5, 7); } else { print(p.mark, 30, 9.5, 11); print('0', 5, 27.5, 9); print('1', 55, 27.5, 9); }
      ctx.save(); ctx.translate(0, 12);
      ctx.fillStyle = '#d9c38a'; for (const lx of [18, 30, 42]) rr(lx - 2, 23.2, 4, 4, 0.6);          // solder pads
      ctx.fillStyle = lgrad('swlegs', 0, 21, 0, 26.5, TIN); for (const lx of [18, 30, 42]) rr(lx - 1.1, 21, 2.2, 5.5, 0.3);
      ctx.fillStyle = fine ? lgrad('swbody', 0, 3, 0, 23, MOULD) : '#222'; rr(9, 3, 42, 20, 2); if (fine) sheen(9, 3, 42);
      ctx.fillStyle = '#070707'; rr(12, 8, 36, 10, 1.6);
      if (on) { ctx.fillStyle = 'rgba(46,139,255,.55)'; rr(12.6, 8.6, 18, 8.8, 1.2); }                 // the slot the knob has left shows blue for a 1
      ctx.fillStyle = fine ? lgrad('swknob', 0, 7, 0, 19, TIN) : '#c8c8c8'; rr(on ? 31 : 13, 6.4, 16, 13.2, 1.6);
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.5; ctx.beginPath(); for (let k = 0; k < 4; k++) { const lx = (on ? 34.2 : 16.2) + k * 3.2; ctx.moveTo(lx, 8.6); ctx.lineTo(lx, 17.4); } ctx.stroke();
      ctx.restore(); return;
    }
    const [c, hot, off, rgb] = LAMPS[p.color || 'red'];
    print(String(p.mark), 15, 11, 13);
    ctx.fillStyle = '#d9c38a'; for (const lx of [12, 18]) { ctx.beginPath(); ctx.arc(lx, 24, 1.7, 0, 6.29); ctx.fill(); }
    if (on) { ctx.globalCompositeOperation = 'lighter'; glowDot(15, 24, 26, rgb, 0.75); ctx.globalCompositeOperation = 'source-over'; }
    ctx.fillStyle = on ? c : off; ctx.beginPath(); ctx.arc(15, 24, 10, 0.5, 5.78); ctx.closePath(); ctx.fill();   // the rim, flat at the short leg's side
    ctx.strokeStyle = on ? hot : 'rgba(255,255,255,.22)'; ctx.lineWidth = 0.7; ctx.stroke();
    ctx.fillStyle = on ? hot : 'rgba(255,255,255,.07)'; ctx.beginPath(); ctx.arc(15, 24, on ? 5.4 : 7.2, 0, 6.29); ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${on ? 0.85 : 0.2})`; ctx.beginPath(); ctx.ellipse(12, 20.4, 2.6, 1.5, -0.6, 0, 6.29); ctx.fill();
  }; }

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
  I.L = Object.assign({ w, h, items, ports, segs: W.segs, vias: W.vias, tier, pad, fz, name: I.parent ? niceName(I).toUpperCase() : MACHINE.title.toUpperCase(), gates: 0, bands: 1, left: 0, tries: 1 }, more || {});
}
/* print on the silkscreen of a block: notes [text, x, y, size, align]; ports on its top and bottom edges get their
   names beside them there */
{ const base = drawOutline;
  drawOutline = (I, hl) => {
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
  for (const [k, text, title] of [['lights', 'Lights', 'Transistors shine blue while they are on'], ['traces', 'Traces', 'Copper turns orange while it carries a 1'], ['gates', 'Gates', 'Gate symbols fill in while their output is 1'], ['labels', 'Labels', 'Block names over the board']]) {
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
wholeRect = () => fitFree(-30, -30, MC.top.L.w + 60 + asideW(), MC.top.L.h + 60, 1.01);
/* a block that reaches the right edge of the board is shown together with the readings beside it */
fitRect = (x, y, w, h, margin = 1.12) => { const T = MC.top.L, r = x + w > T.w * 0.9 && w > T.w * 0.3 && ASIDE ? T.w + 30 + asideW() - x : w; return fitFree(x, y, r, h, margin); };

/* ---------------------------------------------------------------- beside the board: what the lights say in everyday numbers.
   The green board is the machine and holds nothing but its parts.  Help for the reader stands to the right of it, level with
   the lights it is about, in plain grey and white.  ASIDE: { w, rows: () => [{ y0, y1, t: [[text, x, y, size, color], ...] }] }
   in board units; y0 to y1 is the height a reading speaks for, and gets a bracket. */
let ASIDE = null;
const ASIDE_GAP = 46, ASIDE_FONT = 'system-ui, "Segoe UI", Roboto, "Noto Sans", sans-serif', asideW = () => ASIDE ? ASIDE_GAP + ASIDE.w : 0;
const INK = { big: '#f3f7f4', small: '#a9bcb1', warm: '#ffc861' };
function drawAside() {
  if (!ASIDE) return; const s = S.s, x0 = MC.top.L.w + 30 + ASIDE_GAP; if ((x0 - S.vx) * s > S.cw) return;
  for (const { y0, y1, t } of ASIDE.rows()) {
    if (y1 > y0) { ctx.strokeStyle = '#5d7066'; ctx.lineWidth = Math.max(1 / s, 3); ctx.beginPath(); ctx.moveTo(x0 - 32, y0); ctx.lineTo(x0 - 20, y0); ctx.lineTo(x0 - 20, y1); ctx.lineTo(x0 - 32, y1); ctx.stroke(); }
    for (const [text, x, y, fz, ink] of t) { if (fz * s < 6) continue; ctx.font = `${ink === 'small' ? 500 : 700} ${fz}px ${ASIDE_FONT}`; ctx.fillStyle = INK[ink]; ctx.fillText(text, x0 + x, y); }
  }
}
/* a reading: the number large, and under it the same in binary */
function reading(y0, y1, big, small, fz, fs, ink = 'big') { const y = (y0 + y1) / 2 + fz * 0.36 - fs * 0.62; return { y0, y1, t: [[big, 0, y, fz, ink], [small, 0, y + fs * 1.35, fs, 'small']] }; }
/* lay the board out, count its parts, and show the whole of it clear of the buttons */
function startBoard(places) {
  lay(MC.top); place(MC.top, 0, 0); indexGates();
  buttons(places); new ResizeObserver(resize).observe($('#stage')); resize(); Object.assign(S, wholeRect());
  $('#fitB').addEventListener('click', () => { if (innerWidth < 900) $('#info').hidden = true; });   // on a small screen the card would cover the panel
  $('#hideF').addEventListener('click', () => showPanel(false)); $('#showF').addEventListener('click', () => showPanel(true));
  focusI = MC.top; if (document.fonts && document.fonts.ready) document.fonts.ready.then(requestDraw);
}
function pressKey() {}
