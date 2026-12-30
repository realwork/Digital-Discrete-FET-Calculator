/* views.js: draws any module of the logic calculator, live, and lets you walk up and down the levels.
   Most views are laid out automatically (columns by signal flow, wires routed in the channels between
   columns, anything that can't be wired cleanly gets a name tag); the diode matrices, flip-flop, latch,
   decoder, keypad and display have hand-drawn views. */
const SVGNS = 'http://www.w3.org/2000/svg';
function E(tag, attrs, parent, text) {
  const e = document.createElementNS(SVGNS, tag);
  if (attrs) for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}
function H(tag, attrs, parent, text) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) { if (k === 'cls') e.className = attrs[k]; else if (k === 'html') e.innerHTML = attrs[k]; else e.setAttribute(k, attrs[k]); }
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}
const PIN = 14;
const r1 = (v) => Math.round(v * 10) / 10;
const ptsOf = (a) => a.map(([x, y]) => r1(x) + ',' + r1(y)).join(' ');
const fmtN = (n) => n.toLocaleString('en-US');

const TIERS = [
  { n: 0, name: 'Transistor', what: 'one switch' },
  { n: 1, name: 'Gates and parts', what: 'NOT AND OR NAND NOR XOR, diodes, keys' },
  { n: 2, name: 'Building blocks', what: 'adders, selectors, flip-flops, latches' },
  { n: 3, name: 'Units', what: 'registers, ALU, ROM, decoders, converters' },
  { n: 4, name: 'Sections', what: 'control, datapath, keypad, entry, display' },
  { n: 5, name: 'Processor', what: 'control + datapath' },
  { n: 6, name: 'Calculator', what: 'the whole machine' },
];
const KIND_TEXT = {
  NOT: ['NOT gate', 'The output is the opposite of the input.'],
  BUF: ['Buffer', 'Copies its input, with fresh drive strength (two NOT gates in a row).'],
  AND: ['AND gate', 'The output is 1 only when every input is 1.'],
  OR: ['OR gate', 'The output is 1 when any input is 1.'],
  NAND: ['NAND gate', 'NOT-AND: the output is 0 only when every input is 1.'],
  NOR: ['NOR gate', 'NOT-OR: the output is 1 only when every input is 0.'],
  XOR: ['XOR gate', 'Exclusive OR: the output is 1 when the two inputs differ.'],
  DRIVER: ['Segment transistor', 'One N-channel MOSFET between 5 V and its LED segment: a 1 on its gate turns it on and current flows into the segment.'],
  DIODE: ['Diode', 'Lets current flow one way only. A 1 on its left side pushes its right side to 1; a 0 does nothing. Many diodes into one line make an OR with no gate at all.'],
  PULLDOWN: ['Pull-down resistor', 'Holds a line at 0 when nothing drives it to 1 (10 kΩ to 0 V).'],
  KEY: ['Key', 'A push button: pressed, it connects its line to 5 V (a 1); let go, a 10 kΩ pull-down holds the line at 0 V.'],
  DELAY: ['Debounce delay', 'A resistor and a capacitor slow the edge down, and two inverters square it up again. Real keys bounce; this waits for the key to settle and makes one clean edge, after the key’s code has arrived.'],
  OSC: ['Oscillator', 'A crystal oscillator that ticks on its own (RUN mode): an inverter with a crystal and 1 MΩ across it and a small capacitor from each side to 0 V, then a second inverter to square the wave up.'],
  RUNSW: ['RUN/STEP switch', 'A slide switch. RUN joins its line to 5 V and lets the oscillator clock the processor; STEP joins it to 0 V, and each press of the STEP button is one clock.'],
  STEPBTN: ['STEP button', 'Each press is one clock edge (in STEP mode). Wired like a key: 5 V when pressed, a pull-down to 0 V otherwise.'],
  POR: ['Power-on reset', 'Holds reset on for a moment when power arrives, so every flip-flop starts at 0: 100 kΩ charges a capacitor, and until it is charged an inverter keeps reset at 1.'],
  LED: ['7-segment digit', 'Seven LEDs (a to g) arranged to draw a digit, plus the point. Their cathodes share one pin, down a via to 0 V.'],
  FF: ['Register cell', 'One bit of memory: at each clock edge it takes the bit on its input and holds it until the next. On this board it is the six-NAND D flip-flop inside a 74HC74, 32 transistors in one row, with the clock and power-on clear along the top and an LED that shows the bit. In the HP-35 the same job was done by dynamic MOS shift-register stages of about six transistors each, kept alive by going round and round.'],
  FFN: ['Register cell (falling edge)', 'Like a register cell, but it takes its input when the clock falls instead of when it rises: one more inverter turns the clock over first (used to sample the keyboard safely half-way through a bit time).'],
};
const kindBase = (k) => k.replace(/\d+$/, '');
const FETS = (k) => { const b = kindBase(k), n = +(k.match(/\d+$/) || [1])[0]; return { NOT: 2, BUF: 4, DRIVER: 1, AND: 2 * n + 2, OR: 2 * n + 2, NAND: 2 * n, NOR: 2 * n, XOR: 12 }[b] || 0; };
const isGate = (p) => !!GATE[p.kind];

/* ================================================================ the machine and live colouring */
const MC = new Calculator();
const R = MC.rep;
const live = { map: new Map(), bus: [], text: [], fn: [] };
function liveReset() { live.map = new Map(); live.bus = []; live.text = []; live.fn = []; }
function L(net, el) { if (net == null) return el; let a = live.map.get(net); if (!a) live.map.set(net, (a = [])); a.push(el); el.setAttribute('data-net', net); return el; }
function LB(nets, el) { live.bus.push([nets, el]); el.setAttribute('data-bus', nets.join(' ')); return el; }
const code = (v) => (v === 1 ? '1' : v === 0 ? '0' : 'x');
const word = (nets) => { let v = 0; for (let i = 0; i < nets.length; i++) { const b = MC.sim.get(nets[i]); if (b !== 0 && b !== 1) return null; v |= b << i; } return v; };
const bits = (nets) => nets.map((n) => { const b = MC.sim.get(n); return b === 1 ? '1' : b === 0 ? '0' : '?'; }).reverse().join('');
function liveUpdate() {
  for (const [net, els] of live.map) { const s = code(MC.sim.get(net)); for (const e of els) if (e.getAttribute('data-v') !== s) e.setAttribute('data-v', s); }
  for (const [nets, el] of live.bus) {
    let s = '0'; for (const n of nets) { const v = MC.sim.get(n); if (v === 1) { s = '1'; break; } if (v !== 0) s = 'x'; }
    if (el.getAttribute('data-v') !== s) el.setAttribute('data-v', s);
  }
  for (const [el, f] of live.text) { const t = f(); if (el.textContent !== t) el.textContent = t; }
  for (const f of live.fn) f();
}

/* ================================================================ drawing pieces */
function gateGeom(kind, n) {
  const base = kindBase(kind), h = Math.max(n, 2) * PIN, inv = ['NAND', 'NOR', 'NOT'].includes(base);
  const bodyEnd = base === 'NOT' || base === 'BUF' ? 31 : base === 'AND' || base === 'NAND' ? 10 + h / 2 + 8 : base === 'XOR' ? 44 : 40;
  const w = bodyEnd + (inv ? 6 : 0) + 10;
  return { base, h, w, inv, bodyEnd, ins: Array.from({ length: n }, (_, i) => [0, (h - (n - 1) * PIN) / 2 + i * PIN]), out: [w, h / 2] };
}
function gateBody(G, g) {
  const { base, h, bodyEnd } = g;
  if (base === 'AND' || base === 'NAND') { const r = h / 2 - 2; E('path', { d: `M10 2H${bodyEnd - r}A${r} ${r} 0 0 1 ${bodyEnd - r} ${h - 2}H10Z`, class: 'body' }, G); }
  else if (base === 'OR' || base === 'NOR' || base === 'XOR') {
    const x0 = base === 'XOR' ? 15 : 10, w = bodyEnd - x0;
    E('path', { d: `M${x0} 2Q${x0 + w * 0.6} 2 ${bodyEnd} ${h / 2}Q${x0 + w * 0.6} ${h - 2} ${x0} ${h - 2}Q${x0 + 8} ${h / 2} ${x0} 2Z`, class: 'body' }, G);
    if (base === 'XOR') E('path', { d: `M9 2Q17 ${h / 2} 9 ${h - 2}`, class: 'body', fill: 'none' }, G);
  } else E('path', { d: `M10 ${h / 2 - 9}V${h / 2 + 9}L${bodyEnd} ${h / 2}Z`, class: 'body' }, G);
  if (g.inv) E('circle', { cx: bodyEnd + 3, cy: h / 2, r: 3, class: 'bub' }, G);
}
function niceName(k) {
  const n = k.name, t = k.t.title;
  const custom = { keypad: 'Keypad', clock: 'Clock and reset', entry: 'Number entry', proc: 'Processor', driver: 'Display driver', display: 'Display',
    ctl: 'Control unit', dp: 'Datapath', ir: 'Instruction register', upc: 'µPC (row counter)', dec: 'Row decoder', rom: 'Microcode ROM', wctl: 'Write control',
    rega: 'Register A', regq: 'Register Q', regb: 'Register B', flags: 'Flags C, E', alu: 'ALU', lat: 'Key latches', ent: 'Entry register', fmt: 'Display control',
    mag: 'Size of A − B', pick: 'Number selector', bcd8: 'Binary → decimal', bcd4: 'Remainder → decimal', d_h: 'Hundreds digit', d_t: 'Tens digit', d_u: 'Units digit',
    d_r: '“r” digit', d_rt: 'Remainder tens', d_ru: 'Remainder units', p10: 'Adder (+10)', fr: 'New-number flag', inc: '+1 counter', neg: 'Negate', add: '4-bit adder',
    sel: t, ff: 'D flip-flop', l_eq: '= latch', l_add: '+ latch', l_sub: '− latch', l_mul: '× latch', l_div: '÷ latch', b_add: '+ bit', b_sub: '− bit', b_mul: '× bit', b_div: '÷ bit',
    fc: 'C flag', fe: 'E flag', rom: 'Microcode ROM' };
  if (k.parent && k.parent.type === 'DIGIT' && n === 'dec') return '1-of-10 decoder';
  if (k.parent && k.parent.type === 'DIGIT' && n === 'rom') return 'Segment diodes';
  if (custom[n]) return custom[n];
  let m;
  if ((m = /^b(\d)$/.exec(n))) return 'bit ' + m[1];
  if ((m = /^fa(\d)$/.exec(n))) return 'full adder ' + m[1];
  if ((m = /^ha(\d)$/.exec(n))) return 'half adder ' + m[1];
  if ((m = /^ha([12])$/.exec(n))) return 'half adder ' + m[1];
  if ((m = /^c(\d)$/.exec(n))) return 'add-3 cell ' + m[1];
  if ((m = /^s(\d)$/.exec(n))) return 'selector ' + m[1];
  return t;
}

/* a view: one module instance drawn with its children */
class View {
  constructor(inst) {
    this.m = inst; this.items = []; this.wires = []; this.labels = [];
    this.nameOf = new Map();
    for (const [l, g] of inst.local) { const k = R(g); const cur = this.nameOf.get(k); if (cur == null || l.length < cur.length || (inst.t.ports.some((p) => p.name === l))) this.nameOf.set(k, l); }
  }
  label(net) { return this.nameOf.get(net) || net.split('.').pop(); }
}

/* item geometry: every item has w, h and pins {x, y, side, dir, nets, bus, label, port} relative to its corner */
function primItem(p) {
  const ins = p.ins.map(R), out = p.out == null ? null : R(p.out);
  const it = { kind: 'prim', p, name: p.name, pins: [] };
  if (isGate(p) && p.kind !== 'DRIVER') {
    const g = gateGeom(p.kind, p.ins.length);
    Object.assign(it, { w: g.w, h: g.h, g });
    g.ins.forEach(([x, y], i) => it.pins.push({ x, y, side: 'l', dir: 'in', nets: [ins[i]] }));
    it.pins.push({ x: g.out[0], y: g.out[1], side: 'r', dir: 'out', nets: [out] });
  } else if (p.kind === 'DRIVER') {
    Object.assign(it, { w: 50, h: 44 });
    it.pins.push({ x: 0, y: 26, side: 'l', dir: 'in', nets: [ins[0]] }, { x: 50, y: 8, side: 'r', dir: 'out', nets: [out] });
  } else if (p.kind === 'DIODE') {
    Object.assign(it, { w: 40, h: 16 });
    it.pins.push({ x: 0, y: 8, side: 'l', dir: 'in', nets: [ins[0]] }, { x: 40, y: 8, side: 'r', dir: 'out', nets: [out] });
  } else if (p.kind === 'PULLDOWN') {
    Object.assign(it, { w: 26, h: 46 });
    it.pins.push({ x: 0, y: 6, side: 'l', dir: 'in', nets: [ins[0]] });
  } else if (p.kind === 'KEY') {
    Object.assign(it, { w: 50, h: 36 });
    it.pins.push({ x: 50, y: 18, side: 'r', dir: 'out', nets: [out] });
  } else if (p.kind === 'LED7') {
    Object.assign(it, { w: 64, h: 7 * PIN + 8 });
    ins.forEach((n, j) => it.pins.push({ x: 0, y: 4 + PIN / 2 + j * PIN, side: 'l', dir: 'in', nets: [n], tag: SEGN[j] }));
  } else {
    const t = { DELAY: 'debounce', OSC: 'oscillator', RUNSW: 'RUN / STEP', STEPBTN: 'STEP button', POR: 'power-on reset' }[p.kind] || p.kind;
    Object.assign(it, { w: 96, h: 34, text: t });
    if (ins.length) it.pins.push({ x: 0, y: 17, side: 'l', dir: 'in', nets: [ins[0]] });
    if (out) it.pins.push({ x: 96, y: 17, side: 'r', dir: 'out', nets: [out] });
  }
  return it;
}
function boxItem(k, single) {
  const it = { kind: 'box', k, name: k.name, pins: [], title: niceName(k) };
  const left = [], right = [];
  for (const p of k.t.ports) {
    const nets = k.bind[p.name].map(R), side = p.dir === 'in' ? left : right;
    if (p.w > 1 && !nets.some((n) => single.has(n))) side.push({ dir: p.dir, nets, bus: true, label: p.name, port: p.name });
    else nets.forEach((n, i) => side.push({ dir: p.dir, nets: [n], label: portLocal(p, i), port: p.name }));
  }
  const longest = Math.max(4, ...left.map((p) => p.label.length), 0) + Math.max(4, ...right.map((p) => p.label.length), 0);
  it.w = Math.max(126, longest * 6.4 + 40, it.title.length * 7.4 + 24);
  const n = Math.max(left.length, right.length, 1);
  it.h = 34 + n * PIN + 4;
  left.forEach((p, i) => Object.assign(p, { x: 0, y: 34 + i * PIN + PIN / 2, side: 'l' }));
  right.forEach((p, i) => Object.assign(p, { x: it.w, y: 34 + i * PIN + PIN / 2, side: 'r' }));
  it.pins = left.concat(right);
  return it;
}
function portItem(m, p, i, bus) {
  const nets = bus ? m.bind[p.name].map(R) : [R(m.bind[p.name][i])];
  const name = bus ? `${p.name}` : portLocal(p, i);
  const w = Math.max(40, name.length * 6.6 + 26);
  const it = { kind: 'port', name: 'port:' + name, port: p, w, h: 18, text: name, dirIn: p.dir === 'in', pins: [] };
  it.pins.push(p.dir === 'in' ? { x: w, y: 9, side: 'r', dir: 'out', nets, bus } : { x: 0, y: 9, side: 'l', dir: 'in', nets, bus });
  return it;
}

/* ---------------------------------------------------------------- drawing items */
function drawItem(svg, V, it, layer) {
  const G = E('g', { class: 'it it-' + it.kind, transform: `translate(${r1(it.x)} ${r1(it.y)})` }, layer);
  it.G = G;
  if (it.kind === 'prim') drawPrim(G, it);
  else if (it.kind === 'box') drawBox(G, it, V);
  else drawPort(G, it);
  // pin leads
  for (const p of it.pins) {
    const len = 8, dx = p.side === 'l' ? len : p.side === 'r' ? -len : 0;
    if (it.kind === 'box' || it.kind === 'port') {
      const ln = E('line', { x1: p.x, y1: p.y, x2: p.x + dx, y2: p.y, class: p.bus ? 'w bus' : 'w' }, G);
      if (p.bus) LB(p.nets, ln); else L(p.nets[0], ln);
    }
    p.ax = it.x + p.x; p.ay = it.y + p.y; p.item = it;
  }
  return G;
}
function drawPrim(G, it) {
  const p = it.p;
  G.setAttribute('class', 'it it-prim prim-' + kindBase(p.kind));
  G.dataset.prim = p.name;
  G.setAttribute('tabindex', '0'); G.setAttribute('role', 'button');
  E('title', null, G, (KIND_TEXT[kindBase(p.kind)] || [p.kind])[0] + (isGate(p) ? ` · ${FETS(p.kind)} transistors` : '') + ' · tap to look inside');
  if (it.g) {
    const g = it.g, ins = p.ins.map(R), out = R(p.out);
    g.ins.forEach(([x, y], i) => L(ins[i], E('line', { x1: x, y1: y, x2: g.base === 'XOR' ? 13 : 14, y2: y, class: 'w' }, G)));
    L(out, E('line', { x1: g.bodyEnd + (g.inv ? 6 : 0), y1: g.h / 2, x2: g.w, y2: g.h / 2, class: 'w' }, G));
    gateBody(G, g);
    E('text', { x: 10, y: g.h + 8, class: 'gname' }, G, kindBase(p.kind));
    return;
  }
  const ins = p.ins.map(R), out = p.out == null ? null : R(p.out);
  if (p.kind === 'DIODE') {
    L(ins[0], E('line', { x1: 0, y1: 8, x2: 14, y2: 8, class: 'w' }, G));
    L(out, E('line', { x1: 26, y1: 8, x2: 40, y2: 8, class: 'w' }, G));
    L(ins[0], E('path', { d: 'M14 2L26 8L14 14Z', class: 'dtri' }, G));
    E('line', { x1: 26, y1: 2, x2: 26, y2: 14, class: 'dbar' }, G);
  } else if (p.kind === 'PULLDOWN') {
    L(ins[0], E('polyline', { points: '0,6 13,6 13,12', class: 'w' }, G));
    E('rect', { x: 9.5, y: 12, width: 7, height: 18, class: 'body' }, G);
    E('path', { d: 'M13 30V36M6 36H20M8.5 39.5H17.5M11 43H15', class: 'gnd', fill: 'none' }, G);
  } else if (p.kind === 'KEY') {
    L(out, E('line', { x1: 34, y1: 18, x2: 50, y2: 18, class: 'w' }, G));
    E('rect', { x: 2, y: 3, width: 32, height: 30, rx: 5, class: 'keycap' }, G);
    L(out, E('text', { x: 18, y: 23, class: 'keytxt', 'text-anchor': 'middle' }, G, { '/': '÷', x: '×', '-': '−' }[p.key] || p.key));
    G.classList.add('presskey'); G.dataset.key = p.key;
  } else if (p.kind === 'DRIVER') {
    L(ins[0], E('line', { x1: 0, y1: 26, x2: 18, y2: 26, class: 'w' }, G));
    E('line', { x1: 18, y1: 16, x2: 18, y2: 36, class: 'gp' }, G);
    const ch = L(ins[0], E('line', { x1: 24, y1: 13, x2: 24, y2: 39, class: 'ch' }, G));
    E('polyline', { points: '24,16 34,16 34,8', class: 'w int' }, G);
    E('polyline', { points: '24,36 34,36 34,42', class: 'w int' }, G);
    E('path', { d: 'M28 42H40M30.5 45H37.5', class: 'gnd', fill: 'none' }, G);
    L(out, E('line', { x1: 34, y1: 8, x2: 50, y2: 8, class: 'w' }, G));
    ch.classList.add('chan');
  } else if (p.kind === 'LED7') {
    ins.forEach((n, j) => L(n, E('line', { x1: 0, y1: 4 + PIN / 2 + j * PIN, x2: 10, y2: 4 + PIN / 2 + j * PIN, class: 'w' }, G)));
    E('rect', { x: 10, y: 0, width: 54, height: it.h, rx: 4, class: 'ledcase' }, G);
    segGlyph(G, 22, 14, 30, 72, ins);
  } else {
    E('rect', { x: 0, y: 0, width: it.w, height: it.h, rx: 4, class: 'partbox' }, G);
    E('text', { x: it.w / 2, y: 21, class: 'tin', 'text-anchor': 'middle' }, G, it.text);
    for (const q of it.pins) L(q.nets[0], E('line', { x1: q.x, y1: q.y, x2: q.x + (q.side === 'l' ? 6 : -6), y2: q.y, class: 'w' }, G));
    if (p.kind === 'RUNSW' || p.kind === 'STEPBTN') { G.classList.add('presskey'); G.dataset.ctl = p.kind; }
  }
}
function segGlyph(G, x, y, w, h, nets) {
  const t = 5, hh = h / 2, s = (d, n) => L(n, E('path', { d, class: 'seg' }, G));
  const H_ = (yy) => `M${x + t} ${yy}h${w - 2 * t}l-${t / 2} ${t / 2}h-${w - 3 * t}z M${x + t} ${yy}l${t / 2} -${t / 2}h${w - 3 * t}l${t / 2} ${t / 2}`;
  const hseg = (yy) => `M${x + t} ${yy}L${x + t * 1.6} ${yy - t / 2}H${x + w - t * 1.6}L${x + w - t} ${yy}L${x + w - t * 1.6} ${yy + t / 2}H${x + t * 1.6}Z`;
  const vseg = (xx, y0, y1) => `M${xx} ${y0 + t * 0.6}L${xx + t / 2} ${y0 + t * 1.2}V${y1 - t * 1.2}L${xx} ${y1 - t * 0.6}L${xx - t / 2} ${y1 - t * 1.2}V${y0 + t * 1.2}Z`;
  s(hseg(y), nets[0]); s(vseg(x + w, y, y + hh), nets[1]); s(vseg(x + w, y + hh, y + h), nets[2]);
  s(hseg(y + h), nets[3]); s(vseg(x, y + hh, y + h), nets[4]); s(vseg(x, y, y + hh), nets[5]); s(hseg(y + hh), nets[6]);
}
function drawBox(G, it, V) {
  const k = it.k;
  G.dataset.kid = k.name; G.setAttribute('tabindex', '0'); G.setAttribute('role', 'button');
  G.classList.add('tier' + k.t.tier);
  E('title', null, G, `${it.title} (${k.t.title}) · tap to open`);
  E('rect', { x: 8, y: 0, width: it.w - 16, height: it.h, rx: 5, class: 'boxbody' }, G);
  E('rect', { x: 8, y: 0, width: it.w - 16, height: 24, rx: 5, class: 'boxhead' }, G);
  E('rect', { x: 8, y: 16, width: it.w - 16, height: 8, class: 'boxhead' }, G);
  E('text', { x: 16, y: 16, class: 'boxtitle' }, G, it.title);
  for (const p of it.pins) {
    const tx = p.side === 'l' ? 14 : it.w - 14, anchor = p.side === 'l' ? 'start' : 'end';
    const t = E('text', { x: tx, y: p.y + 3.5, class: 'pinlbl', 'text-anchor': anchor }, G, p.label);
    if (p.bus) { live.text.push([t, () => { const v = word(p.nets); return `${p.label} ${v == null ? '?' : v}`; }]); LB(p.nets, t); }
    else L(p.nets[0], t);
  }
}
function drawPort(G, it) {
  const w = it.w, inn = it.dirIn;
  G.dataset.port = it.text; G.setAttribute('tabindex', '0'); G.setAttribute('role', 'button');
  E('title', null, G, `${inn ? 'input' : 'output'} ${it.text} · tap to follow it outside this box`);
  const d = inn ? `M0 0H${w - 12}L${w - 4} 9L${w - 12} 18H0Z` : `M4 9L12 0H${w}V18H12Z`;
  const pin = it.pins[0];
  const sh = E('path', { d, class: 'porttag' }, G);
  if (pin.bus) LB(pin.nets, sh); else L(pin.nets[0], sh);
  const t = E('text', { x: inn ? 6 : 16, y: 12.5, class: 'porttxt' }, G, it.text);
  if (pin.bus) live.text.push([t, () => { const v = word(pin.nets); return `${it.text} ${v == null ? '?' : v}`; }]);
}

/* ================================================================ automatic layout */
function autoLayout(V, hints = {}) {
  const m = V.m;
  const single = new Set();
  for (const p of m.prims) { p.ins.forEach((n) => single.add(R(n))); if (p.out) single.add(R(p.out)); }
  const items = [];
  for (const [, x] of m.items) items.push(x instanceof Inst ? boxItem(x, single) : primItem(x));
  // which own ports stay buses: a bus port is drawn as one wire unless a single-bit pin inside uses its bits
  const singleIn = new Set(single);
  for (const it of items) if (it.kind === 'box') for (const p of it.pins) if (!p.bus) singleIn.add(p.nets[0]);
  const ports = [];
  for (const p of m.t.ports) {
    const nets = m.bind[p.name].map(R);
    if (p.w > 1 && !nets.some((n) => singleIn.has(n))) ports.push(portItem(m, p, 0, true));
    else for (let i = 0; i < p.w; i++) ports.push(portItem(m, p, i, false));
  }
  const all = ports.concat(items);
  all.forEach((it, i) => (it.id = i));
  // connections: a driver pin and a sink pin that share a net
  const drivers = [], sinks = [];
  for (const it of all) for (const p of it.pins) (p.dir === 'out' ? drivers : sinks).push(p);
  const byNet = new Map();
  for (const d of drivers) for (const n of d.nets) { if (!byNet.has(n)) byNet.set(n, []); byNet.get(n).push(d); }
  const groups = new Map();   // driver pin -> sinks
  for (const s of sinks) {
    const ds = new Set(); s.nets.forEach((n) => (byNet.get(n) || []).forEach((d) => ds.add(d)));
    s.drivers = [...ds];
    for (const d of ds) { if (!groups.has(d)) groups.set(d, []); groups.get(d).push(s); }
  }
  // levels: longest path, back edges ignored
  const pinItem = new Map(); for (const it of all) for (const p of it.pins) pinItem.set(p, it);
  const adj = new Map(all.map((it) => [it, new Set()]));
  for (const [d, ss] of groups) for (const s of ss) { const a = pinItem.get(d), b = pinItem.get(s); if (a !== b) adj.get(a).add(b); }
  const state = new Map(), back = new Set(), order = [];
  const visit = (u) => { state.set(u, 1); for (const v of adj.get(u)) { if (state.get(v) === 1) back.add(u.id + '>' + v.id); else if (!state.get(v)) visit(v); } state.set(u, 2); order.push(u); };
  ports.filter((p) => p.dirIn).forEach((p) => { if (!state.get(p)) visit(p); });
  all.forEach((u) => { if (!state.get(u)) visit(u); });
  const lvl = new Map(all.map((u) => [u, u.kind === 'port' && u.dirIn ? 0 : 1]));
  for (const u of order.reverse()) for (const v of adj.get(u)) if (!back.has(u.id + '>' + v.id)) lvl.set(v, Math.max(lvl.get(v), lvl.get(u) + 1));
  for (const grp of hints.same || []) {
    const its = items.filter((it) => grp.includes(it.name)); if (!its.length) continue;
    const c = Math.max(...its.map((it) => lvl.get(it))); its.forEach((it) => lvl.set(it, c));
  }
  if (hints.same) for (let pass = 0; pass < 3; pass++) for (const it of items) for (const v of adj.get(it)) if (v.kind !== 'port' && !back.has(it.id + '>' + v.id) && lvl.get(v) <= lvl.get(it) && !(hints.same || []).some((g) => g.includes(it.name) && g.includes(v.name))) lvl.set(v, lvl.get(it) + 1);
  for (const it of items) if (hints.col && hints.col[it.name] != null) lvl.set(it, hints.col[it.name]);
  const maxL = Math.max(1, ...items.map((it) => lvl.get(it)));
  for (const p of ports) if (!p.dirIn) lvl.set(p, maxL + 1);
  const ncol = maxL + 2, cols = Array.from({ length: ncol }, () => []);
  for (const it of all) cols[lvl.get(it)].push(it);
  if (hints.order) for (const c of cols) c.sort((a, b) => (hints.order.indexOf(a.name) + 1 || 999) - (hints.order.indexOf(b.name) + 1 || 999));
  // vertical placement: stack, then pull each item towards the pins that feed it
  const gap = hints.gap || 18, top = 26;
  const place = (c, desire) => {
    let y = top;
    const gpos = (it) => { for (const g of hints.same || []) { const k = g.indexOf(it.name); if (k >= 0) return [g, k]; } return null; };
    const key = (it) => { const gp = gpos(it); if (!gp || !desire) return desire ? desire(it) : 0; const mates = c.filter((x) => gp[0].includes(x.name)); return Math.min(...mates.map(desire)) + gp[1] * 0.001; };
    const list = desire ? c.slice().sort((a, b) => key(a) - key(b)) : c;
    if (hints.order && desire) list.sort((a, b) => (hints.order.indexOf(a.name) + 1 || 999) - (hints.order.indexOf(b.name) + 1 || 999) || desire(a) - desire(b));
    for (const it of list) { const want = desire ? desire(it) : y; it.y = Math.max(y, want); y = it.y + it.h + gap + (it.kind === 'box' ? 6 : 0); }
    cols[cols.indexOf(c)] = list;
  };
  cols.forEach((c) => place(c));
  const desire = (it) => {
    const ys = [];
    for (const s of it.pins) if (s.dir === 'in') for (const d of s.drivers || []) { const di = pinItem.get(d); if (lvl.get(di) < lvl.get(it) && di.y != null) ys.push(di.y + d.y - s.y); }
    return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : top;
  };
  for (let pass = 0; pass < 2; pass++) for (let c = 1; c < ncol; c++) place(cols[c], desire);
  // output ports line up with their drivers
  // columns x: widths + channel widths from track counts
  const colW = cols.map((c) => Math.max(30, ...c.map((it) => it.w)));
  let x = 16;
  const colX = [];
  const route = [];          // planned wires
  const chanTracks = cols.map(() => []);
  // decide routing per driver group (needs y only)
  for (const [d, ss] of groups) {
    const di = pinItem.get(d), c = lvl.get(di);
    const nexts = ss.filter((s) => lvl.get(pinItem.get(s)) === c + 1);
    const far = ss.filter((s) => lvl.get(pinItem.get(s)) > c + 1);
    if (!nexts.length && !far.length) continue;
    const ys = [d.y + di.y, ...nexts.map((s) => s.y + pinItem.get(s).y)];
    route.push({ d, nexts, far, c, y0: Math.min(...ys), y1: Math.max(...ys) });
  }
  // tracks per channel (left-edge packing)
  for (let c = 0; c < ncol; c++) {
    const rs = route.filter((r) => r.c === c).sort((a, b) => a.y0 - b.y0);
    const ends = [];
    for (const r of rs) { let t = ends.findIndex((e) => e < r.y0 - 5); if (t < 0) { t = ends.length; ends.push(0); } ends[t] = r.y1; r.track = t; }
    chanTracks[c] = ends.length;
  }
  for (let c = 0; c < ncol; c++) { colX.push(x); x += colW[c] + 28 + chanTracks[c] * 9 + (c === 0 ? 30 : 0); }
  for (let c = 0; c < ncol; c++) for (const it of cols[c]) it.x = colX[c] + (lvl.get(it) === ncol - 1 ? 0 : (it.kind === 'port' ? colW[c] - it.w : 0));
  V.w = x + 10; V.h = Math.max(...all.map((it) => it.y + it.h)) + 30;
  V.items = all; V.route = route; V.colX = colX; V.colW = colW; V.lvl = lvl; V.pinItem = pinItem; V.groups = groups;
  return V;
}
function drawAuto(V, svg) {
  const gw = E('g', { class: 'wires' }, svg), gi = E('g', { class: 'items' }, svg), gl = E('g', { class: 'labels' }, svg);
  for (const it of V.items) drawItem(svg, V, it, gi);
  const used = new Set();
  const wire = (nets, bus, pts) => { const e = E('polyline', { points: ptsOf(pts), class: bus ? 'w bus' : 'w' }, gw); if (bus) LB(nets, e); else L(nets[0], e); return e; };
  const dot = (nets, bus, x, y) => { const e = E('circle', { cx: x, cy: y, r: bus ? 3.4 : 2.6, class: 'dot' }, gw); if (bus) LB(nets, e); else L(nets[0], e); };
  const boxes = V.items.map((it) => [it.x - 2, it.y - 2, it.x + it.w + 2, it.y + it.h + 2]);
  const free = (y, xa, xb) => !boxes.some(([x0, y0, x1, y1]) => y > y0 - 4 && y < y1 + 4 && x1 > Math.min(xa, xb) + 2 && x0 < Math.max(xa, xb) - 2);
  for (const r of V.route) {
    const d = r.d, di = d.item, bus = d.bus || [...r.nexts, ...r.far].some((s) => s.bus);
    const tx = V.colX[r.c] + V.colW[r.c] + 16 + r.track * 9;
    const sinks = r.nexts.slice();
    for (const s of r.far) if (free(s.ay, tx, s.ax)) sinks.push(s);
    if (!sinks.length) continue;
    used.add(d);
    const ys = [d.ay, ...sinks.map((s) => s.ay)], y0 = Math.min(...ys), y1 = Math.max(...ys);
    wire(d.nets, bus, [[d.ax, d.ay], [tx, d.ay]]);
    { const nm = bus ? V.label(d.nets[0]).replace(/\d+$/, '') : V.label(d.nets[0]); const t = E('text', { x: d.ax + 3, y: d.ay - 3.5, class: 'wname' }, gl, nm); if (bus) LB(d.nets, t); else L(d.nets[0], t); }
    if (y1 > y0) wire(d.nets, bus, [[tx, y0], [tx, y1]]);
    for (const s of sinks) {
      used.add(s);
      const nets = s.nets.length < d.nets.length ? s.nets : d.nets;
      wire(nets, s.bus && d.bus, [[tx, s.ay], [s.ax, s.ay]]);
      if (s.nets.length < d.nets.length && !s.bus) E('text', { x: s.ax - 4, y: s.ay - 3, class: 'tap', 'text-anchor': 'end' }, gl, V.label(s.nets[0]));
    }
    const att = new Map(); ys.forEach((y) => att.set(y, (att.get(y) || 0) + 1));
    for (const [y, c] of att) if (y1 > y0 && ((y > y0 && y < y1) || c >= 2)) dot(d.nets, bus, tx, y);
  }
  // name tags on every pin that is not wired
  for (const it of V.items) for (const p of it.pins) {
    if (used.has(p) || it.kind === 'port') continue;
    if (it.kind === 'prim' && it.p.kind === 'PULLDOWN') { tagPin(gl, V, p); continue; }
    tagPin(gl, V, p);
  }
}
function tagPin(gl, V, p) {
  const left = p.side === 'l', name = p.bus ? `${V.label(p.nets[0]).replace(/\d+$/, '')}…` : V.label(p.nets[0]);
  const x = p.ax + (left ? -3 : 3), y = p.ay + 3.5;
  const t = E('text', { x, y, class: 'lbl' + (READS(p) ? '' : ' nc'), 'text-anchor': left ? 'end' : 'start' }, gl, name);
  if (p.bus) LB(p.nets, t); else L(p.nets[0], t);
}
const READ_NETS = new Set();
for (const p of MC.prims) p.ins.forEach((n) => READ_NETS.add(R(n)));
const READS = (p) => p.dir === 'in' || p.nets.some((n) => READ_NETS.has(n));

/* ================================================================ hand-drawn views */
const HAND = {};
function handSetup(V) {
  const svg = V.svg, gw = E('g', { class: 'wires' }, svg), gi = E('g', { class: 'items' }, svg), gl = E('g', { class: 'labels' }, svg);
  const m = V.m, n = (l) => R(m.n(l));
  const api = {
    n,
    w(l, pts, bus) { const e = E('polyline', { points: ptsOf(pts), class: bus ? 'w bus' : 'w' }, gw); if (bus) LB(l.map(n), e); else L(n(l), e); return e; },
    dot(l, x, y) { L(n(l), E('circle', { cx: x, cy: y, r: 2.6, class: 'dot' }, gw)); },
    t(x, y, s, cls = 'note', anchor = 'start') { return E('text', { x, y, class: cls, 'text-anchor': anchor }, gl, s); },
    tag(l, x, y, side = 'l') { const t = E('text', { x: x + (side === 'l' ? -3 : 3), y: y + 3.5, class: 'lbl', 'text-anchor': side === 'l' ? 'end' : 'start' }, gl, V.label(n(l))); L(n(l), t); return t; },
    prim(name, x, y) { const it = primItem(m.items.get(name)); it.x = x; it.y = y; drawItem(svg, V, it, gi); return it; },
    box(name, x, y) { const it = boxItem(m.items.get(name), new Set()); it.x = x; it.y = y; drawItem(svg, V, it, gi); return it; },
    port(l, x, y, dirIn) {
      const p = m.t.ports.find((q) => portLocal(q, 0) === l || (q.w > 1 && Array.from({ length: q.w }, (_, i) => portLocal(q, i)).includes(l)));
      const i = p.w > 1 ? Array.from({ length: p.w }, (_, j) => portLocal(p, j)).indexOf(l) : 0;
      const it = portItem(m, p, i, false); it.x = dirIn ? x - it.w : x; it.y = y - 9; drawItem(svg, V, it, gi); return it;
    },
    pin(it, k) { const p = it.pins[k]; return [p.ax, p.ay]; },
  };
  return api;
}
// diode matrix used by the ROM, segment ROM and the keypad encoder
function matrix(A, rows, cols, isOn, o) {
  // rows: [{l, label}] drawn horizontally, cols: [{l, label}] vertical; isOn(r, c)
  const { x0, y0, dx, dy } = o;
  const xr = x0 + cols.length * dx + 10;
  rows.forEach((r, i) => {
    const y = y0 + i * dy;
    A.w(r.l, [[x0 - 30, y], [xr, y]]);
    if (r.label) A.t(x0 - 34 - (o.rowTag ? 44 : 0), y + 3.5, r.label, 'note', 'end');
    if (o.rowTag !== false) A.tag(r.l, x0 - 30, y, 'l');
  });
  cols.forEach((c, j) => {
    const x = x0 + j * dx;
    const yb = y0 + (rows.length - 1) * dy + (o.below || 30);
    A.w(c.l, [[x, y0 - 14], [x, yb]]);
    const t = A.t(x + 3, y0 - 20, c.label, 'colhead'); t.setAttribute('transform', `rotate(-60 ${x + 3} ${y0 - 20})`);
    c.bottom = [x, yb];
  });
  rows.forEach((r, i) => cols.forEach((c, j) => {
    if (!isOn(i, j)) return;
    const x = x0 + j * dx, y = y0 + i * dy, ax = x - 11, ky = y + 11;
    const G = E('g', { class: 'mdiode' }, A.svg);
    L(A.n(r.l), E('line', { x1: ax, y1: y, x2: x, y2: ky, class: 'w' }, G));
    const cx = (ax + x) / 2, cy = (y + ky) / 2, s = 2.6;
    L(A.n(r.l), E('path', { d: `M${cx + s} ${cy + s}L${cx} ${cy - 2 * s}L${cx - 2 * s} ${cy}Z`, class: 'dtri' }, G));
    E('line', { x1: cx + 2 * s, y1: cy, x2: cx, y2: cy + 2 * s, class: 'dbar' }, G);
    A.dot(r.l, ax, y); A.dot(c.l, x, ky);
  }));
}
HAND.ROM = (V) => {
  const A = handSetup(V); A.svg = V.svg;
  const rows = ROWS.map((l, r) => ({ l, label: `${r} ${FET.microcode[r].name}` }));
  const cols = COLS.map((c) => ({ l: 'col_' + c, label: COLLABEL[c] }));
  V.w = 900; V.h = 640;
  matrix(A, rows, cols, (r, c) => MICRO[r].includes(COLS[c]), { x0: 300, y0: 100, dx: 34, dy: 18, below: 26 });
  cols.forEach((c, j) => {
    const [x, y] = c.bottom;
    A.dot(c.l, x, y - 8); A.w(c.l, [[x, y - 8], [x + 9, y - 8]]);
    const pd = A.prim('pd_' + COLS[j], x + 9, y - 14); pd.G.setAttribute('transform', `translate(${x + 9} ${y - 11.6}) scale(0.6)`);
    A.w(c.l, [[x, y], [x, y + 46]]);
    const b = A.prim('buf_' + COLS[j], x - 14, y + 46);
    b.G.setAttribute('transform', `translate(${x + 14} ${y + 46}) rotate(90)`);
    A.t(x + 4, y + 106, COLS[j], 'lbl', 'start').setAttribute('transform', `rotate(90 ${x + 4} ${y + 100})`);
    L(A.n(COLS[j]), E('line', { x1: x, y1: y + 87, x2: x, y2: y + 100, class: 'w' }, V.svg));
  });
  A.t(14, 84, 'row  what the row does', 'note');
};
HAND.SEGROM = (V) => {
  const A = handSetup(V); A.svg = V.svg;
  V.w = 520; V.h = 330;
  const rows = range(10).map((v) => ({ l: 'N' + v, label: `digit ${v}` }));
  const cols = SEGN.split('').map((s) => ({ l: s, label: 'segment ' + s }));
  matrix(A, rows, cols, (r, c) => SEGS[r].includes(SEGN[c]), { x0: 200, y0: 70, dx: 38, dy: 20, below: 26 });
  cols.forEach((c, j) => {
    const [x, y] = c.bottom;
    A.dot(c.l, x, y - 8); A.w(c.l, [[x, y - 8], [x + 9, y - 8]]);
    const pd = A.prim('pd_' + SEGN[j], x + 9, y - 14); pd.G.setAttribute('transform', `translate(${x + 9} ${y - 11.6}) scale(0.6)`);
    A.tag(c.l, x + 4, y + 12, 'r');
  });
};
HAND.KEYPAD = (V) => {
  const A = handSetup(V); A.svg = V.svg;
  V.w = 930; V.h = 560;
  const m = V.m;
  KEYS.forEach((k, i) => {
    const p = m.prims.find((q) => q.kind === 'KEY' && q.key === k);
    const x = 30 + (i % 4) * 64, y = 40 + Math.floor(i / 4) * 54;
    const it = A.prim(p.name, x, y);
  });
  A.t(30, 26, 'press a key: it puts 5 V (a 1) on its line', 'note');
  // digit lines into the encoder matrix
  const digits = range(10);
  const rows = digits.map((d) => ({ l: 'k' + d, label: `key ${d}` }));
  const cols = [{ l: 'D0', label: 'D0 (1)' }, { l: 'D1', label: 'D1 (2)' }, { l: 'D2', label: 'D2 (4)' }, { l: 'D3', label: 'D3 (8)' }, { l: 'dig', label: 'digit key' }];
  matrix(A, rows, cols, (r, c) => (c === 4 ? true : ((r >> c) & 1) === 1), { x0: 470, y0: 60, dx: 46, dy: 22, below: 28, rowTag: true });
  cols.forEach((c, j) => {
    const [x, y] = c.bottom;
    A.dot(c.l, x, y - 10); A.w(c.l, [[x, y - 10], [x + 9, y - 10]]);
    const pd = A.prim(j < 4 ? 'pd' + j : 'pdd', x + 9, y - 16); pd.G.setAttribute('transform', `translate(${x + 9} ${y - 13.6}) scale(0.6)`);
  });
  A.t(470, 22, 'diode encoder: key number → binary', 'note');
  // gates
  const op = A.prim('op', 330, 360), any = A.prim('any', 520, 420), deb = A.prim('deb', 640, 420);
  KEYNAMES.forEach((l, i) => A.tag(l, op.x, op.pins[i].ay, 'l'));
  A.w('kop', [[op.pins[4].ax, op.pins[4].ay], [470, op.pins[4].ay], [470, any.pins[1].ay], [any.x, any.pins[1].ay]]);
  A.tag('dig', any.x, any.pins[0].ay, 'l'); A.tag('key_eq', any.x, any.pins[2].ay, 'l');
  A.w('kany', [[any.pins[3].ax, any.pins[3].ay], [deb.x, deb.pins[0].ay]]);
  const outs = [['D0', 600], ['D1', 618], ['D2', 636], ['D3', 654], ['dig', 672]];
  outs.forEach(([l, y], i) => { const [x, yb] = cols[i].bottom; A.w(l, [[x, yb], [x, yb + 12 + i * 0], [x, y], [820, y]]); A.port(l, 820, y, false); });
  A.w('kclk', [[deb.pins[1].ax, deb.pins[1].ay], [820, deb.pins[1].ay]]); A.port('kclk', 820, deb.pins[1].ay, false);
  A.dot('kop', 470, op.pins[4].ay); A.w('kop', [[470, op.pins[4].ay], [470, 380], [820, 380]]); A.port('kop', 820, 380, false);
  A.t(330, 340, 'any operation key', 'note'); A.t(520, 404, 'any key', 'note'); A.t(640, 404, 'key clock', 'note');
  ['key_add', 'key_sub', 'key_mul', 'key_div', 'key_eq', 'key_c'].forEach((l, i) => { A.port(l, 820, 470 + i * 18, false); A.tag(l, 820, 470 + i * 18, 'l'); });
  V.h = 590;
};
HAND.DFF = (V) => {
  const A = handSetup(V); A.svg = V.svg; V.w = 600; V.h = 250;
  const X = 30, Y = 10;
  const g = (k, x, y) => A.prim('g' + k, X + x, Y + y);
  const g1 = g(1, 100, 30), g2 = g(2, 240, 30), g3 = g(3, 240, 150), g4 = g(4, 100, 150), g5 = g(5, 380, 40), g6 = g(6, 380, 150);
  const P_ = (it, k) => A.pin(it, k);
  const out = (it) => P_(it, it.pins.length - 1);
  // n1 -> g2.a
  A.w('n1', [out(g1), [P_(g2, 0)[0] - 10, out(g1)[1]], [P_(g2, 0)[0] - 10, P_(g2, 0)[1]], P_(g2, 0)]);
  // n2 -> g5.a, g1.b, g3.a
  const n2 = out(g2);
  A.w('n2', [n2, [n2[0] + 14, n2[1]], [n2[0] + 14, P_(g5, 0)[1]], P_(g5, 0)]);
  A.dot('n2', n2[0] + 14, n2[1]);
  A.w('n2', [[n2[0] + 14, n2[1]], [n2[0] + 14, Y + 14], [P_(g1, 1)[0] - 18, Y + 14], [P_(g1, 1)[0] - 18, P_(g1, 1)[1]], P_(g1, 1)]);
  A.w('n2', [[n2[0] + 14, n2[1] + 0], [n2[0] + 14, Y + 118], [P_(g3, 0)[0] - 18, Y + 118], [P_(g3, 0)[0] - 18, P_(g3, 0)[1]], P_(g3, 0)]);
  A.dot('n2', n2[0] + 14, P_(g5, 0)[1] < n2[1] ? n2[1] : n2[1]);
  // n3 -> g4.a, g6.b
  const n3 = out(g3);
  A.w('n3', [n3, [P_(g6, 1)[0], n3[1]]]);
  A.w('n3', [[n3[0] + 12, n3[1]], [n3[0] + 12, Y + 222], [P_(g4, 0)[0] - 24, Y + 222], [P_(g4, 0)[0] - 24, P_(g4, 0)[1]], P_(g4, 0)]);
  A.dot('n3', n3[0] + 12, n3[1]);
  // n4 -> g1.a, g3.c
  const n4 = out(g4);
  A.w('n4', [n4, [n4[0] + 20, n4[1]], [n4[0] + 20, P_(g3, 2)[1]], P_(g3, 2)]);
  A.dot('n4', n4[0] + 20, n4[1]);
  A.w('n4', [[n4[0] + 20, n4[1]], [n4[0] + 20, Y + 100], [P_(g1, 0)[0] - 10, Y + 100], [P_(g1, 0)[0] - 10, P_(g1, 0)[1]], P_(g1, 0)]);
  // q -> g6.a ; qn -> g5.b
  const q = out(g5), qn = out(g6);
  A.w('q', [q, [q[0] + 30, q[1]]]); A.dot('q', q[0] + 14, q[1]);
  A.w('q', [[q[0] + 14, q[1]], [q[0] + 14, Y + 126], [P_(g6, 0)[0] - 12, Y + 126], [P_(g6, 0)[0] - 12, P_(g6, 0)[1]], P_(g6, 0)]);
  A.w('qn', [qn, [qn[0] + 30, qn[1]]]); A.dot('qn', qn[0] + 22, qn[1]);
  A.w('qn', [[qn[0] + 22, qn[1]], [qn[0] + 22, Y + 8], [P_(g5, 1)[0] - 14, Y + 8], [P_(g5, 1)[0] - 14, P_(g5, 1)[1]], P_(g5, 1)]);
  A.port('q', q[0] + 30, q[1], false); A.port('qn', qn[0] + 30, qn[1], false);
  // inputs as tags
  [[g2, 1, 'clr_n'], [g2, 2, 'clk'], [g3, 1, 'clk'], [g4, 1, 'clr_n'], [g4, 2, 'd'], [g6, 2, 'clr_n']].forEach(([it, k, l]) => { const [x, y] = P_(it, k); A.tag(l, x, y, 'l'); });
  [['d', 150], ['clk', 172], ['clr_n', 194]].forEach(([l, y]) => A.port(l, 70, y + 40, true));
  A.t(X + 100, Y + 76, 'input latch', 'note'); A.t(X + 380, Y + 120, 'output latch', 'note');
};
HAND.SRL = (V) => {
  const A = handSetup(V); A.svg = V.svg; V.w = 380; V.h = 170;
  const g1 = A.prim('g1', 150, 30), g2 = A.prim('g2', 150, 100);
  const q = A.pin(g1, 2), qn = A.pin(g2, 2);
  A.w('q', [q, [300, q[1]]]); A.dot('q', q[0] + 14, q[1]);
  A.w('q', [[q[0] + 14, q[1]], [q[0] + 14, 84], [130, 84], [130, A.pin(g2, 1)[1]], A.pin(g2, 1)]);
  A.w('qn', [qn, [300, qn[1]]]); A.dot('qn', qn[0] + 24, qn[1]);
  A.w('qn', [[qn[0] + 24, qn[1]], [qn[0] + 24, 74], [118, 74], [118, A.pin(g1, 1)[1]], A.pin(g1, 1)]);
  A.w('r', [[70, A.pin(g1, 0)[1]], A.pin(g1, 0)]); A.w('s', [[70, A.pin(g2, 0)[1]], A.pin(g2, 0)]);
  A.port('r', 70, A.pin(g1, 0)[1], true); A.port('s', 70, A.pin(g2, 0)[1], true);
  A.port('q', 300, q[1], false); A.port('qn', 300, qn[1], false);
  A.t(150, 160, 'each NOR’s output holds the other one in place', 'note');
};
HAND.RDEC = (V) => {
  const A = handSetup(V); A.svg = V.svg; V.w = 1000; V.h = 560;
  const CX = (h) => 330 + h * 110, RY = (k) => 330 + k * 54;
  for (let h = 5; h >= 0; h--) {
    const it = A.prim('hi' + h, 90, 20 + (5 - h) * 46);
    it.pins.slice(0, 3).forEach((p) => A.tag(V.m.prims.find((q) => q.name === 'hi' + h).insL[it.pins.indexOf(p)], p.ax, p.ay, 'l'));
    const o = A.pin(it, 3);
    A.w('hi' + h, [o, [CX(h), o[1]], [CX(h), RY(3) + 30]]);
    A.t(CX(h) + 4, o[1] - 4, `u4 u3 u2 = ${(h >> 2) & 1}${(h >> 1) & 1}${h & 1}`, 'note');
  }
  for (let k = 0; k < 4; k++) {
    const it = A.prim('lo' + k, 90, RY(k) - 14);
    it.pins.slice(0, 2).forEach((p, i) => A.tag(V.m.prims.find((q) => q.name === 'lo' + k).insL[i], p.ax, p.ay, 'l'));
    const o = A.pin(it, 2);
    A.w('lo' + k, [o, [CX(5) + 8, o[1]]]);
    A.t(150, o[1] - 4, `u1 u0 = ${(k >> 1) & 1}${k & 1}`, 'note');
  }
  for (let h = 0; h < 6; h++) for (let k = 0; k < 4; k++) {
    const r = h * 4 + k, x = CX(h), y = RY(k);
    const it = A.prim('r' + r, x + 18, y + 6);
    A.dot('lo' + k, x + 8, y); A.w('lo' + k, [[x + 8, y], [x + 8, A.pin(it, 1)[1]], A.pin(it, 1)]);
    A.dot('hi' + h, x, A.pin(it, 0)[1]); A.w('hi' + h, [[x, A.pin(it, 0)[1]], A.pin(it, 0)]);
    const [ox, oy] = A.pin(it, 2); A.tag('row' + r, ox, oy, 'r');
  }
  A.t(20, 16, 'high 3 bits', 'note'); A.t(20, 316, 'low 2 bits', 'note');
};
HAND.DISPLAY = (V) => {
  const A = handSetup(V); A.svg = V.svg; V.w = 760; V.h = 200;
  const names = ['hundreds', 'tens', 'units', '“r”', 'rem. tens', 'rem. units'];
  for (let d = 0; d < 6; d++) {
    const it = A.prim('dig' + d, 40 + d * 118, 40);
    A.t(it.x + 40, 30, names[d], 'note', 'middle');
  }
  A.t(40, 180, 'each segment is one LED; the driver’s transistor lights it', 'note');
};

/* ================================================================ gate and transistor views */
const Sx = (...a) => ['S', a], Px = (...a) => ['P', a];
const dualOf = (e) => (typeof e === 'string' ? e : [e[0] === 'S' ? 'P' : 'S', e[1].map(dualOf)]);
function netLayout(e) {
  if (typeof e === 'string') return { leaf: e, w: 58, h: 46, px: 46 };
  const kids = e[1].map(netLayout);
  if (e[0] === 'S') { const px = Math.max(...kids.map((k) => k.px)); return { kind: 'S', kids, px, w: Math.max(...kids.map((k) => px - k.px + k.w)), h: kids.reduce((s, k) => s + k.h, 0) }; }
  const xs = []; let x = 0;
  for (const k of kids) { xs.push(x); x += k.w + 4; }
  const first = xs[0] + kids[0].px, last = xs[xs.length - 1] + kids[kids.length - 1].px;
  return { kind: 'P', kids, xs, first, last, px: Math.round((first + last) / 2), w: x - 4, h: Math.max(...kids.map((k) => k.h)) + 20 };
}
function fetLeaf(G, lv, type, name, cx, y) {
  const g = E('g', { class: `fet ${type}` }, G); lv(name, g);
  E('polyline', { points: `${cx},${y} ${cx},${y + 11} ${cx - 9},${y + 11}`, class: 'w int' }, g);
  E('polyline', { points: `${cx},${y + 46} ${cx},${y + 35} ${cx - 9},${y + 35}`, class: 'w int' }, g);
  E('line', { x1: cx - 9, y1: y + 7, x2: cx - 9, y2: y + 39, class: 'ch' }, g);
  E('line', { x1: cx - 15, y1: y + 11, x2: cx - 15, y2: y + 35, class: 'gp' }, g);
  if (type === 'p') { E('circle', { cx: cx - 18.5, cy: y + 23, r: 3, class: 'bub' }, g); lv(name, E('line', { x1: cx - 21.5, y1: y + 23, x2: cx - 32, y2: y + 23, class: 'w' }, g)); }
  else lv(name, E('line', { x1: cx - 15, y1: y + 23, x2: cx - 32, y2: y + 23, class: 'w' }, g));
  lv(name, E('text', { x: cx - 34, y: y + 26.5, class: 'lbl', 'text-anchor': 'end' }, g, name));
  E('title', null, g, type === 'n' ? 'N-channel MOSFET: closed when its gate is 1' : 'P-channel MOSFET: closed when its gate is 0');
}
function netDraw(Lt, G, lv, x, y, type) {
  if (Lt.leaf) { fetLeaf(G, lv, type, Lt.leaf, x + Lt.px, y); return; }
  if (Lt.kind === 'S') { let yy = y; for (const k of Lt.kids) { netDraw(k, G, lv, x + Lt.px - k.px, yy, type); yy += k.h; } return; }
  E('line', { x1: x + Lt.first, y1: y, x2: x + Lt.last, y2: y, class: 'w int' }, G);
  E('line', { x1: x + Lt.first, y1: y + Lt.h, x2: x + Lt.last, y2: y + Lt.h, class: 'w int' }, G);
  Lt.kids.forEach((k, i) => { const kx = x + Lt.xs[i], port = kx + k.px; E('line', { x1: port, y1: y, x2: port, y2: y + 10, class: 'w int' }, G); netDraw(k, G, lv, kx, y + 10, type); E('line', { x1: port, y1: y + 10 + k.h, x2: port, y2: y + Lt.h, class: 'w int' }, G); });
}
function cmos(G, lv, expr, outName, x, y) {
  const up = netLayout(dualOf(expr)), dn = netLayout(expr);
  const px = Math.max(up.px, dn.px), w = Math.max(px - up.px + up.w, px - dn.px + dn.w), cx = x + px;
  lv('VDD', E('line', { x1: cx - 18, y1: y, x2: cx + 18, y2: y, class: 'w rail' }, G));
  E('text', { x: cx + 22, y: y + 3.5, class: 'note' }, G, '5 V');
  lv('VDD', E('line', { x1: cx, y1: y, x2: cx, y2: y + 8, class: 'w' }, G));
  netDraw(up, G, lv, cx - up.px, y + 8, 'p');
  const ym = y + 8 + up.h, yd = ym + 18, yo = ym + 9, xe = x + w + 30;
  lv(outName, E('line', { x1: cx, y1: ym, x2: cx, y2: yd, class: 'w' }, G));
  lv(outName, E('line', { x1: cx, y1: yo, x2: xe, y2: yo, class: 'w' }, G));
  lv(outName, E('circle', { cx, cy: yo, r: 2.6, class: 'dot' }, G));
  lv(outName, E('text', { x: xe + 4, y: yo + 3.5, class: 'lbl' }, G, outName));
  netDraw(dn, G, lv, cx - dn.px, yd, 'n');
  const yg = yd + dn.h;
  lv('GND', E('line', { x1: cx, y1: yg, x2: cx, y2: yg + 6, class: 'w' }, G));
  E('path', { d: `M${cx - 8} ${yg + 6}H${cx + 8}M${cx - 5} ${yg + 9.5}H${cx + 5}M${cx - 2} ${yg + 13}H${cx + 2}`, class: 'gnd', fill: 'none' }, G);
  return { w: w + 30 + 8 * outName.length + 14, h: yg + 18 - y };
}
// how each gate is built from transistor stages: [{expr, out}] with inputs named a, b, c ... and internal node m
function gateStages(kind, n) {
  const ins = 'abcdef'.slice(0, n).split(''), b = kindBase(kind);
  if (b === 'NOT') return [{ expr: 'a', out: 'y' }];
  if (b === 'BUF') return [{ expr: 'a', out: 'm' }, { expr: 'm', out: 'y' }];
  if (b === 'NAND') return [{ expr: Sx(...ins), out: 'y' }];
  if (b === 'NOR') return [{ expr: Px(...ins), out: 'y' }];
  if (b === 'AND') return [{ expr: Sx(...ins), out: 'm' }, { expr: 'm', out: 'y' }];
  if (b === 'OR') return [{ expr: Px(...ins), out: 'm' }, { expr: 'm', out: 'y' }];
  if (b === 'XOR') return [{ expr: 'a', out: 'an' }, { expr: 'b', out: 'bn' }, { expr: Px(Sx('a', 'b'), Sx('an', 'bn')), out: 'y' }];
  return [];
}
const STAGE_TEXT = { NOT: 'one P switch up, one N switch down', BUF: 'two NOT stages', NAND: 'N switches in series, P switches in parallel', NOR: 'N switches in parallel, P switches in series',
  AND: 'a NAND, then a NOT', OR: 'a NOR, then a NOT', XOR: 'two NOTs make ā and b̄, then NOT(ab + āb̄)' };

/* ================================================================ layout hints for the automatic views */
const bitsOf = (pre, n) => Array.from({ length: n }, (_, i) => pre + i);
const HINTS = {
  REGA: { same: [bitsOf('b', 4)] }, REGQ: { same: [bitsOf('b', 4)] }, REGB: { same: [bitsOf('b', 4)] }, FLAGS: { same: [['fc', 'fe']] },
  UPC: { same: [bitsOf('b', 5)], col: { inc: 3, b0: 4, b1: 4, b2: 4, b3: 4, b4: 4 } }, IR: { same: [['b_add', 'b_sub', 'b_mul', 'b_div']] }, KLATCH: { same: [['l_add', 'l_sub', 'l_mul', 'l_div', 'l_eq']] },
  ENTREG: { same: [bitsOf('b', 4).concat('fr')] }, PICK: { same: [bitsOf('s', 5).concat(['a5', 'a6', 'a7'])] }, MAG: { same: [bitsOf('s', 4)] },
  ADD4: { same: [bitsOf('fa', 4)] }, INC5: { same: [bitsOf('ha', 5)] }, INC4: { same: [bitsOf('ha', 4)] },
  DRIVER: { same: [['d_h', 'd_t', 'd_u', 'd_r', 'd_rt', 'd_ru']] }, DEC10: { same: [bitsOf('and', 10)] },
  ALU: { same: [bitsOf('x', 4)] },
};

/* ================================================================ block diagrams (calculator, processor) */
function blockView(V, spec) {
  const svg = V.svg, m = V.m, n = (l) => R(m.n(l));
  const gc = E('g', { class: 'wires' }, svg), gb = E('g', { class: 'items' }, svg), gl = E('g', { class: 'labels' }, svg);
  V.w = spec.w; V.h = spec.h;
  for (const c of spec.cables) {
    const nets = c.nets.map(n);
    const e = E('polyline', { points: ptsOf(c.pts), class: 'w bus cable' }, gc); LB(nets, e);
    const [x2, y2] = c.pts[c.pts.length - 1], [x1, y1] = c.pts[c.pts.length - 2];
    const dx = Math.sign(x2 - x1), dy = Math.sign(y2 - y1);
    const ar = E('path', { d: `M${x2} ${y2}l${-dx * 10 - dy * 6} ${-dy * 10 - dx * 6}l${dy * 12} ${dx * 12}Z`, class: 'arrow' }, gc); LB(nets, ar);
    const t = E('text', { x: c.lx, y: c.ly, class: 'cablelbl', 'text-anchor': c.anchor || 'start' }, gl, c.label); LB(nets, t);
    if (c.sub) E('text', { x: c.lx, y: c.ly + 12, class: 'note', 'text-anchor': c.anchor || 'start' }, gl, c.sub);
  }
  for (const b of spec.blocks) {
    const k = m.items.get(b.name);
    const G = E('g', { class: 'it it-box block tier' + k.t.tier, transform: `translate(${b.x} ${b.y})`, tabindex: '0', role: 'button' }, gb);
    G.dataset.kid = b.name;
    E('title', null, G, `${niceName(k)} · tap to open`);
    E('rect', { x: 0, y: 0, width: b.w, height: b.h, rx: 7, class: 'boxbody' }, G);
    E('rect', { x: 0, y: 0, width: b.w, height: 30, rx: 7, class: 'boxhead' }, G);
    E('rect', { x: 0, y: 22, width: b.w, height: 8, class: 'boxhead' }, G);
    E('text', { x: 12, y: 20, class: 'blocktitle' }, G, niceName(k));
    const c = inside(k);
    E('text', { x: 12, y: 46, class: 'note' }, G, `${fmtN(c.gates)} gates${c.diodes ? ` · ${c.diodes} diodes` : ''}${c.ff ? ` · ${c.ff} flip-flops` : ''}`);
    const lines = b.lines || autoLines(k, Math.max(1, Math.floor((b.h - 54) / 15)));
    lines.forEach((f, i) => { const t = E('text', { x: 12, y: 66 + i * 15, class: 'readout' }, G, ''); live.text.push([t, f]); });
  }
  for (const p of spec.ports || []) {
    const port = m.t.ports.find((q) => q.name === p.port);
    const it = portItem(m, port, 0, port.w > 1);
    it.x = p.dirIn ? p.x - it.w : p.x; it.y = p.y - 9;
    drawItem(svg, V, it, gb);
  }
}
const regw = (inst, pre) => () => { const v = word(bitsOf(pre, 4).map((l) => R(inst.n(l)))); return v == null ? '?' : v; };
HAND.CALC = (V) => {
  const m = V.m, at = (l) => R(m.n(l)), w4 = (pre) => { const v = word(bitsOf(pre, 4).map(at)); return v == null ? '?' : String(v); };
  const rowNow = () => { const r = MC.row(); return r == null ? '?' : r; };
  blockView(V, { w: 1040, h: 500,
    blocks: [
      { name: 'keypad', x: 30, y: 40, w: 180, h: 120, lines: [() => `code D = ${w4('D')}`, () => `key clock ${MC.sim.get(at('kclk'))}`] },
      { name: 'entry', x: 300, y: 40, w: 190, h: 120, lines: [() => `IN = ${w4('IN')}`, () => `keys held: ${['k_add', 'k_sub', 'k_mul', 'k_div', 'k_eq'].filter((l) => MC.sim.get(at(l)) === 1).map((l) => ({ k_add: '+', k_sub: '−', k_mul: '×', k_div: '÷', k_eq: '=' })[l]).join(' ') || 'none'}`] },
      { name: 'proc', x: 600, y: 40, w: 230, h: 200, lines: [() => `µPC row ${rowNow()}`, () => (FET.microcode[MC.row()] || {}).name || '', () => `A ${w4('A')}  Q ${w4('Q')}  B ${w4('B')}  C ${MC.sim.get(at('c'))}`, () => `operation: ${['IR_add', 'IR_sub', 'IR_mul', 'IR_div'].filter((l) => MC.sim.get(at(l)) === 1).map((l) => ({ IR_add: '+', IR_sub: '−', IR_mul: '×', IR_div: '÷' })[l]).join('') || 'none'}`] },
      { name: 'driver', x: 600, y: 320, w: 230, h: 120, lines: [() => `shows ${MC.display().trim() || 'blank'}`] },
      { name: 'display', x: 900, y: 320, w: 120, h: 120, lines: [() => MC.display().replace(/ /g, '·')] },
      { name: 'clock', x: 30, y: 320, w: 180, h: 120, lines: [() => (MC.run() ? 'RUN (oscillator)' : 'STEP (button)'), () => `${MC.clocks} clock edges`] },
    ],
    cables: [
      { nets: ['D0', 'D1', 'D2', 'D3', 'dig', ...KEYNAMES, 'kop', 'key_eq', 'kclk'], pts: [[210, 100], [300, 100]], label: 'keys', sub: 'code + key clock', lx: 216, ly: 90 },
      { nets: ['IN0', 'IN1', 'IN2', 'IN3', ...KNAMES, 'k_eq', 'anykey'], pts: [[490, 80], [600, 80]], label: 'IN bus', sub: '+ held keys', lx: 498, ly: 70 },
      { nets: ROW4, pts: [[600, 135], [490, 135]], label: 'row 0-3', lx: 498, ly: 128 },
      { nets: ['A0', 'A1', 'A2', 'A3', 'Q0', 'Q1', 'Q2', 'Q3', 'B0', 'B1', 'B2', 'B3', 'c', ...IRNAMES, 'row0'], pts: [[715, 240], [715, 320]], label: 'A Q B C + operation', lx: 722, ly: 285 },
      { nets: ['IN0', 'IN1', 'IN2', 'IN3', 'fresh', 'anykey'], pts: [[395, 160], [395, 380], [600, 380]], label: 'number typed', lx: 404, ly: 372 },
      { nets: range(42).map((i) => 'seg' + i), pts: [[830, 380], [900, 380]], label: '42', sub: 'segments', lx: 838, ly: 372 },
      { nets: ['key_c'], pts: [[120, 160], [120, 320]], label: 'C key', sub: '= reset', lx: 128, ly: 240 },
      { nets: ['clk', 'rst', 'rst_n'], pts: [[210, 410], [540, 410], [540, 270], [650, 270], [650, 240]], label: 'clock, reset', lx: 300, ly: 402 },
      { nets: ['rst', 'rst_n'], pts: [[540, 270], [540, 185], [450, 185], [450, 160]], label: '', lx: 0, ly: 0 },
    ] });
  V.svg.appendChild(E('text', { x: 30, y: 485, class: 'note' }, null, 'Thick lines are bundles of wires. Tap a block to open it; point at a bundle to light up every wire in it.'));
};
HAND.PROC = (V) => {
  const m = V.m, at = (l) => R(m.n(l)), w4 = (pre) => { const v = word(bitsOf(pre, 4).map(at)); return v == null ? '?' : String(v); };
  blockView(V, { w: 960, h: 360,
    blocks: [
      { name: 'ctl', x: 150, y: 40, w: 270, h: 230, lines: [() => `µPC row ${MC.row()}`, () => (FET.microcode[MC.row()] || {}).name || '', () => 'lines on:', () => COLS.filter((c) => MC.sim.get(at(c)) === 1).map((c) => COLLABEL[c]).slice(0, 3).join(', '), () => COLS.filter((c) => MC.sim.get(at(c)) === 1).map((c) => COLLABEL[c]).slice(3).join(', ')] },
      { name: 'dp', x: 560, y: 40, w: 250, h: 230, lines: [() => `A = ${w4('A')}`, () => `Q = ${w4('Q')}`, () => `B = ${w4('B')}`, () => `C = ${MC.sim.get(at('c'))}`] },
    ],
    cables: [
      { nets: COLS, pts: [[420, 150], [560, 150]], label: '16 control lines', sub: 'one diode-ROM column each', lx: 428, ly: 140 },
      { nets: ['IN0', 'IN1', 'IN2', 'IN3'], pts: [[80, 300], [520, 300], [520, 90], [560, 90]], label: 'IN bus', lx: 300, ly: 292 },
      { nets: [...KNAMES, 'k_eq', 'anykey'], pts: [[80, 90], [150, 90]], label: 'keys', lx: 86, ly: 82 },
      { nets: ['clk', 'rst_n'], pts: [[80, 330], [690, 330], [690, 270]], label: 'clock, reset', lx: 300, ly: 345 },
      { nets: ['clk', 'rst_n'], pts: [[285, 330], [285, 270]], label: '', lx: 0, ly: 0 },
      { nets: ['A0', 'A1', 'A2', 'A3', 'Q0', 'Q1', 'Q2', 'Q3', 'B0', 'B1', 'B2', 'B3', 'c'], pts: [[810, 120], [880, 120]], label: 'A Q B C', lx: 816, ly: 112 },
      { nets: [...IRNAMES, ...ROW4], pts: [[420, 230], [880, 230]], label: 'operation, row 0-3', lx: 560, ly: 252 },
    ],
    ports: [{ port: 'k', x: 80, y: 90, dirIn: true }, { port: 'IN', x: 80, y: 300, dirIn: true }, { port: 'clk', x: 80, y: 330, dirIn: true },
      { port: 'A', x: 880, y: 100, dirIn: false }, { port: 'Q', x: 880, y: 120, dirIn: false }, { port: 'B', x: 880, y: 140, dirIn: false }, { port: 'c', x: 880, y: 160, dirIn: false },
      { port: 'IR', x: 880, y: 222, dirIn: false }, { port: 'R', x: 880, y: 242, dirIn: false }] });
};

/* live readouts for a block: its outputs, packed into lines */
function autoLines(k, n) {
  const parts = () => k.t.ports.filter((p) => p.dir === 'out').map((p) => {
    const nets = k.bind[p.name].map(R);
    if (p.w > 1 && !p.names) { const v = word(nets); return `${p.name} = ${v == null ? '?' : v}`; }
    if (p.w > 1) { const on = p.names.filter((nm, i) => MC.sim.get(nets[i]) === 1); return on.length ? on.join(' ') : `${p.name}: none`; }
    return `${p.name} ${code(MC.sim.get(nets[0]))}`;
  });
  const pack = () => { const out = []; let line = ''; for (const t of parts()) { if (line && (line + '  ' + t).length > 30) { out.push(line); line = t; } else line = line ? line + '  ' + t : t; } if (line) out.push(line); return out; };
  return Array.from({ length: n }, (_, i) => () => pack()[i] || '');
}
const B4 = (p) => bitsOf(p, 4);
HAND.DATAPATH = (V) => blockView(V, { w: 980, h: 540,
  blocks: [
    { name: 'wctl', x: 140, y: 40, w: 210, h: 170 },
    { name: 'rega', x: 450, y: 40, w: 190, h: 100 }, { name: 'regq', x: 450, y: 165, w: 190, h: 100 },
    { name: 'regb', x: 450, y: 290, w: 190, h: 90 }, { name: 'flags', x: 450, y: 405, w: 190, h: 85 },
    { name: 'alu', x: 740, y: 190, w: 200, h: 140 },
  ],
  cables: [
    { nets: ['if_q0', 'if_fits', 'a_sum', 'c_carry', 'a_in', 'a_zero', 'q_in', 'c_clr', 'shr', 'shl'], pts: [[70, 90], [140, 90]], label: 'control', lx: 72, ly: 80 },
    { nets: ['a_in', 'q_in', 'shr', 'shl', 'if_fits', 'b_in'], pts: [[100, 90], [100, 250], [405, 250]], label: 'load and shift lines', lx: 110, ly: 242 },
    { nets: ['a_in', 'shr', 'shl'], pts: [[405, 250], [405, 85], [450, 85]], label: '', lx: 0, ly: 0 },
    { nets: ['q_in', 'shr', 'shl', 'if_fits'], pts: [[405, 250], [405, 215], [450, 215]], label: '', lx: 0, ly: 0 },
    { nets: ['b_in'], pts: [[405, 250], [405, 335], [450, 335]], label: '', lx: 0, ly: 0 },
    { nets: ['shl'], pts: [[405, 335], [405, 450], [450, 450]], label: '', lx: 0, ly: 0 },
    { nets: ['a_hold', 'en_sum'], pts: [[350, 65], [450, 65]], label: 'A: keep / sum', lx: 356, ly: 57 },
    { nets: ['q_hold', 'q0_hold'], pts: [[350, 190], [450, 190]], label: 'Q: keep', lx: 356, ly: 182 },
    { nets: ['c_hold', 'en_cy'], pts: [[350, 150], [375, 150], [375, 470], [450, 470]], label: 'C: keep / carry', lx: 300, ly: 490 },
    { nets: B4('IN'), pts: [[70, 520], [425, 520], [425, 115], [450, 115]], label: 'IN bus', lx: 110, ly: 512 },
    { nets: B4('IN'), pts: [[425, 240], [450, 240]], label: '', lx: 0, ly: 0 },
    { nets: B4('IN'), pts: [[425, 360], [450, 360]], label: '', lx: 0, ly: 0 },
    { nets: B4('A'), pts: [[640, 90], [700, 90], [700, 225], [740, 225]], label: 'A', lx: 706, ly: 160 },
    { nets: B4('B'), pts: [[640, 335], [700, 335], [700, 295], [740, 295]], label: 'B', lx: 706, ly: 320 },
    { nets: B4('S'), pts: [[790, 190], [790, 20], [545, 20], [545, 40]], label: 'sum S → A', lx: 600, ly: 14 },
    { nets: ['c4', 'fits'], pts: [[860, 330], [860, 450], [640, 450]], label: 'c4, fits', lx: 700, ly: 442 },
    { nets: ['A0', 'A3', 'Q3', 'c'], pts: [[560, 140], [560, 165]], label: 'shift', lx: 566, ly: 157 },
    { nets: ['e'], pts: [[640, 475], [920, 475], [920, 330]], label: 'E', lx: 926, ly: 400 },
  ],
  ports: [{ port: 'CTL', x: 70, y: 90, dirIn: true }, { port: 'IN', x: 70, y: 520, dirIn: true }] });
HAND.CONTROL = (V) => blockView(V, { w: 990, h: 440,
  blocks: [
    { name: 'ir', x: 110, y: 40, w: 210, h: 130 }, { name: 'upc', x: 390, y: 40, w: 210, h: 150 },
    { name: 'dec', x: 680, y: 40, w: 210, h: 100 }, { name: 'rom', x: 680, y: 190, w: 230, h: 190 },
  ],
  cables: [
    { nets: KNAMES, pts: [[95, 80], [110, 80]], label: '', lx: 0, ly: 0 },
    { nets: ['k_eq', 'anykey'], pts: [[95, 215], [350, 215], [350, 160], [390, 160]], label: '= held, any key', lx: 120, ly: 207 },
    { nets: ['anykey'], pts: [[230, 215], [230, 170]], label: '', lx: 0, ly: 0 },
    { nets: ['en0', 'en1', 'en2', 'en3'], pts: [[320, 100], [390, 100]], label: 'start row', lx: 326, ly: 92 },
    { nets: UN.concat(UNN), pts: [[600, 90], [680, 90]], label: 'row number', lx: 604, ly: 82 },
    { nets: ROWS, pts: [[785, 140], [785, 190]], label: '24 rows', lx: 792, ly: 170 },
    { nets: ['wait_op', 'wait_eq', 'dispatch', 'end'], pts: [[680, 300], [495, 300], [495, 190]], label: 'WAIT, DISPATCH, END', lx: 520, ly: 292 },
    { nets: ['wait_op'], pts: [[495, 300], [270, 300], [270, 170]], label: '', lx: 0, ly: 0 },
    { nets: COLS, pts: [[910, 290], [945, 290]], label: '16 lines', lx: 914, ly: 282 },
    { nets: ['clk', 'rst_n'], pts: [[95, 400], [560, 400], [560, 190]], label: 'clock, reset', lx: 120, ly: 392 },
    { nets: ['clk', 'rst_n'], pts: [[180, 400], [180, 170]], label: '', lx: 0, ly: 0 },
    { nets: IRNAMES, pts: [[320, 140], [360, 140], [360, 25], [945, 25]], label: 'operation', lx: 600, ly: 18 },
  ],
  ports: [{ port: 'k', x: 95, y: 80, dirIn: true }, { port: 'clk', x: 95, y: 400, dirIn: true }, { port: 'CTL', x: 945, y: 290, dirIn: false }, { port: 'IR', x: 945, y: 25, dirIn: false }] });
HAND.ENTRY = (V) => blockView(V, { w: 900, h: 400,
  blocks: [{ name: 'lat', x: 130, y: 40, w: 230, h: 170 }, { name: 'ent', x: 500, y: 40, w: 250, h: 210 }],
  cables: [
    { nets: KEYNAMES.concat('key_eq'), pts: [[110, 90], [130, 90]], label: '', lx: 0, ly: 0 },
    { nets: ['k_eq', 'anykey'], pts: [[360, 130], [500, 130]], label: 'held keys', lx: 368, ly: 122 },
    { nets: ['D0', 'D1', 'D2', 'D3', 'dig', 'kop', 'key_eq', 'kclk'], pts: [[110, 280], [460, 280], [460, 210], [500, 210]], label: 'digit code + key clock', lx: 130, ly: 272 },
    { nets: ['row0', 'row1', 'row3'], pts: [[110, 340], [245, 340], [245, 210]], label: 'rows 0, 1, 3', lx: 130, ly: 332 },
    { nets: ['row0', 'row2'], pts: [[245, 340], [625, 340], [625, 250]], label: 'rows 0, 2', lx: 500, ly: 332 },
    { nets: KNAMES.concat('k_eq', 'anykey'), pts: [[360, 60], [420, 60], [420, 22], [830, 22]], label: 'held keys to the processor', lx: 440, ly: 14 },
    { nets: B4('IN'), pts: [[750, 150], [830, 150]], label: 'IN bus', lx: 760, ly: 142 },
  ],
  ports: [{ port: 'K', x: 110, y: 90, dirIn: true }, { port: 'D', x: 110, y: 280, dirIn: true }, { port: 'R', x: 110, y: 340, dirIn: true }, { port: 'k', x: 830, y: 22, dirIn: false }, { port: 'IN', x: 830, y: 150, dirIn: false }] });
HAND.ENTREG = (V) => blockView(V, { w: 820, h: 520,
  blocks: [
    { name: 'ready', x: 110, y: 40, w: 200, h: 110 }, { name: 'append', x: 110, y: 200, w: 200, h: 140 },
    ...[0, 1, 2, 3].map((i) => ({ name: 'b' + i, x: 440, y: 30 + i * 92, w: 180, h: 78 })), { name: 'fr', x: 440, y: 410, w: 180, h: 78 },
  ],
  cables: [
    { nets: ['row0', 'row2', 'anykey', 'k_eq', 'dig'], pts: [[60, 80], [110, 80]], label: 'rows, keys', lx: 30, ly: 70 },
    { nets: ['take'], pts: [[210, 150], [210, 200]], label: 'take', lx: 216, ly: 180 },
    { nets: B4('D'), pts: [[60, 260], [110, 260]], label: 'D', lx: 70, ly: 252 },
    { nets: ['keep'], pts: [[310, 80], [380, 80]], label: 'keep', lx: 316, ly: 72 },
    { nets: ['keep', 'take_d', 'take_p', ...B4('P'), ...B4('D')], pts: [[310, 270], [380, 270], [380, 60], [440, 60]], label: 'choice: keep / digit / digit+10', lx: 236, ly: 368 },
    ...[1, 2, 3].map((i) => ({ nets: ['keep', 'take_d', 'take_p', 'P' + i, 'D' + i], pts: [[380, 60 + i * 92], [440, 60 + i * 92]], label: '', lx: 0, ly: 0 })),
    { nets: B4('E'), pts: [[620, 70], [680, 70], [680, 340], [760, 340]], label: 'number E', lx: 690, ly: 332 },
    ...[1, 2, 3].map((i) => ({ nets: ['E' + i], pts: [[620, 70 + i * 92], [680, 70 + i * 92]], label: '', lx: 0, ly: 0 })),
    { nets: B4('E'), pts: [[680, 340], [680, 375], [160, 375], [160, 340]], label: 'is it 1?', lx: 170, ly: 392 },
    { nets: ['fresh'], pts: [[620, 450], [700, 450], [700, 505], [260, 505], [260, 340]], label: 'fresh', lx: 270, ly: 498 },
    { nets: ['kop', 'key_eq', 'kclk'], pts: [[60, 450], [440, 450]], label: 'op, =, key clock', lx: 70, ly: 442 },
  ],
  ports: [{ port: 'D', x: 60, y: 260, dirIn: true }, { port: 'E', x: 760, y: 340, dirIn: false }] });
HAND.FMT = (V) => blockView(V, { w: 800, h: 440,
  blocks: [{ name: 'show', x: 110, y: 40, w: 210, h: 120 }, { name: 'divt', x: 110, y: 230, w: 210, h: 90 }, { name: 'sign', x: 440, y: 150, w: 210, h: 100 }, { name: 'blank', x: 440, y: 290, w: 210, h: 110 }],
  cables: [
    { nets: ['row0', 'fresh', 'anykey', ...IRNAMES], pts: [[50, 90], [110, 90]], label: 'row 0, keys, op', lx: 20, ly: 80 },
    { nets: ['show_div'], pts: [[215, 160], [215, 230]], label: '÷ answer', lx: 222, ly: 200 },
    { nets: ['show_sub'], pts: [[320, 120], [400, 120], [400, 180], [440, 180]], label: '− answer', lx: 330, ly: 112 },
    { nets: SELN, pts: [[320, 70], [740, 70]], label: 'which number (to the selector)', lx: 450, ly: 62 },
    { nets: ['err'], pts: [[320, 255], [400, 255], [400, 225], [440, 225]], label: 'Err', lx: 360, ly: 248 },
    { nets: ['err', 'r_on'], pts: [[320, 290], [380, 290], [380, 330], [440, 330]], label: 'Err, r', lx: 330, ly: 312 },
    { nets: B4('B'), pts: [[50, 275], [110, 275]], label: 'B', lx: 60, ly: 267 },
    { nets: ['H0', 'H1', ...B4('T'), 'rt', 'c'], pts: [[50, 420], [420, 420], [420, 370], [440, 370]], label: 'digits H T, rt, C', lx: 60, ly: 412 },
    { nets: [...B4('T'), 'c'], pts: [[420, 420], [420, 240], [440, 240]], label: '', lx: 0, ly: 0 },
    { nets: ['minus_h', 'minus_t'], pts: [[650, 200], [740, 200]], label: 'minus', lx: 660, ly: 192 },
    { nets: ['blank_h', 'blank_t', 'blank_rt', 'blank_ru'], pts: [[650, 345], [740, 345]], label: 'blank', lx: 660, ly: 337 },
    { nets: ['err', 'r_on'], pts: [[320, 300], [360, 300], [360, 30], [740, 30]], label: 'Err, r', lx: 600, ly: 24 },
  ] });
HAND.DRIVER = (V) => {
  const dig = ['d_h', 'd_t', 'd_u', 'd_r', 'd_rt', 'd_ru'];
  const segs = (d) => range(7).map((j) => 'SEG' + (d * 7 + j));
  blockView(V, { w: 1100, h: 480,
    blocks: [
      { name: 'fmt', x: 70, y: 30, w: 220, h: 160 }, { name: 'mag', x: 70, y: 250, w: 220, h: 90 },
      { name: 'pick', x: 360, y: 150, w: 200, h: 120 }, { name: 'bcd8', x: 620, y: 140, w: 200, h: 120 }, { name: 'bcd4', x: 620, y: 320, w: 200, h: 90 },
      ...dig.map((n, i) => ({ name: n, x: 880, y: 14 + i * 76, w: 150, h: 64 })),
    ],
    cables: [
      { nets: ['row0', 'fresh', 'anykey', ...IRNAMES, 'c', ...B4('B')], pts: [[20, 110], [70, 110]], label: '', lx: 0, ly: 0 },
      { nets: SELN, pts: [[290, 120], [330, 120], [330, 180], [360, 180]], label: 'which number', lx: 296, ly: 112 },
      { nets: B4('M'), pts: [[290, 295], [330, 295], [330, 240], [360, 240]], label: 'size of A − B', lx: 296, ly: 312 },
      { nets: [...B4('ENT'), ...B4('A'), ...B4('Q'), 'c'], pts: [[20, 215], [340, 215], [340, 210], [360, 210]], label: 'typed number, A, Q, C', lx: 26, ly: 207 },
      { nets: [...B4('A'), 'c'], pts: [[40, 215], [40, 295], [70, 295]], label: '', lx: 0, ly: 0 },
      { nets: bitsOf('V', 8), pts: [[560, 200], [620, 200]], label: '8 bits', lx: 566, ly: 192 },
      { nets: B4('A'), pts: [[40, 295], [40, 440], [600, 440], [600, 365], [620, 365]], label: 'remainder (A)', lx: 300, ly: 432 },
      { nets: ['H0', 'H1', ...B4('T'), ...B4('U')], pts: [[820, 180], [850, 180], [850, 46], [880, 46]], label: 'hundreds tens units', lx: 700, ly: 132 },
      { nets: B4('T'), pts: [[850, 122], [880, 122]], label: '', lx: 0, ly: 0 },
      { nets: B4('U'), pts: [[850, 180], [850, 198], [880, 198]], label: '', lx: 0, ly: 0 },
      { nets: ['rt', ...B4('RU')], pts: [[820, 365], [850, 365], [850, 426], [880, 426]], label: 'rem. tens units', lx: 700, ly: 404 },
      { nets: ['rt'], pts: [[850, 350], [880, 350]], label: '', lx: 0, ly: 0 },
      { nets: ['blank_h', 'blank_t', 'blank_rt', 'blank_ru', 'minus_h', 'minus_t', 'err', 'r_on'], pts: [[180, 30], [180, 8], [866, 8], [866, 274], [880, 274]], label: 'blank, minus, r, Err → every digit', lx: 330, ly: 22 },
      ...dig.map((n, i) => ({ nets: segs(i), pts: [[1030, 46 + i * 76], [1060, 46 + i * 76], [1060, 240], [1085, 240]], label: i === 0 ? '7 segments each' : '', lx: 960, ly: 6 })),
    ],
    ports: [{ port: 'SEG', x: 1085, y: 240, dirIn: false }] });
};

/* ================================================================ what each block computes */
const EQ = {
  HA: ['s = a ⊕ b', 'c = a · b'],
  FA: ['s = a ⊕ b ⊕ cin', 'cout = a·b + cin·(a ⊕ b)'],
  MUX: ['y = D0·S0 + D1·S1 + …   (one select line on at a time)'],
  DFF: ['when clk goes 0 → 1:  q ← d', 'clr_n = 0:  q = 0', 'qn = NOT q'],
  SRL: ['s = 1  →  q = 1', 'r = 1  →  q = 0', 's = r = 0  →  q keeps its value'],
  RBIT: ['when clk goes 0 → 1:  q ← D0·S0 + D1·S1 + …'],
  DEC10: ['N(v) = 1 when B = v and en = 1', 'e.g. N5 = B3̄ · B2 · B1̄ · B0 · en'],
  SEGROM: ['segment = OR of the digit lines that have a diode on it', 'a = N0+N2+N3+N5+N6+N7+N8+N9'],
  ADD4: ['S = A + B + cin   (cout = 16s carry)'],
  INC: ['I = U + 1'],
  NEG4: ['N = (NOT A) + 1 = 16 − A'],
  ADD3: ['ge5 = X3 + X2·(X1 + X0)   (X is 5 or more)', 'Y = X + 3 if ge5, else X'],
  BCD8: ['V = 100·H + 10·T + U'],
  BCD4: ['R = 10·rt + RU'],
  DIGIT: ['segment on = (decoded segment + forced segment)', 'blank = 1 → no digit decoded'],
  MAG: ['M = A when C = 1,  M = 16 − A when C = 0'],
  PICK: ['V = typed number, C:A, size of A−B, A:Q or Q', '(whichever select line is on)'],
  SHOW: ['answer = row0 · fresh · NOT anykey · (any operation stored)', 'show_entry = NOT answer;  show_op = answer · IR_op'],
  DIVTEST: ['err = show_div · (B = 0)', 'r_on = show_div · (B ≠ 0)'],
  SIGN: ['neg = show_sub · NOT C', 'minus_h = neg · tens + err', 'minus_t = neg · NOT tens + err'],
  BLANK: ['blank_h = (H = 0) + err', 'blank_t = (H = 0)·(T = 0) + err', 'blank_rt = NOT(r_on · rt);  blank_ru = NOT r_on'],
  ALU: ['b = B ⊕ sub   (each bit)', 'S = A + b + sub', 'fits = E + c4'],
  WCTL: ['write = (Q0 + NOT if_q0) · (fits + NOT if_fits)', 'en_sum = a_sum · write;  en_cy = c_carry · write', 'a_hold = NOT(a_in + en_sum + shr + shl + a_zero)', 'q_hold = NOT(q_in + shr + shl);  q0_hold = NOT(q_in + shr + shl + if_fits)', 'c_hold = NOT(c_clr + shr + en_cy)'],
  REGA: ['A(i) ← A(i)·a_hold + IN(i)·a_in + S(i)·en_sum + A(i+1)·shr + A(i−1)·shl', 'C shifts into A3, Q3 shifts into A0'],
  REGQ: ['Q(i) ← Q(i)·q_hold + IN(i)·q_in + Q(i+1)·shr + Q(i−1)·shl', 'A0 shifts into Q3; on IF_FITS, Q0 ← fits'],
  REGB: ['B(i) ← B(i)·NOT b_in + IN(i)·b_in'],
  FLAGS: ['C ← C·c_hold + c4·en_cy', 'E ← E·NOT shl + A3·shl'],
  IR: ['load = wait_op · anykey', 'IR_op ← IR_op·NOT load + k_op·load', 'start row = OR of the diodes of the stored operation'],
  UPC: ['hold = wait_op·NOT anykey + wait_eq·NOT k_eq', 'count = NOT(hold + end + dispatch)', 'u ← u·hold + (u+1)·count + start·dispatch'],
  RDEC: ['row(r) = 1 when u = r', 'row(r) = hi(r ÷ 4) · lo(r mod 4)'],
  ROM: ['control line = OR of the row lines that have a diode on its column'],
  KLATCH: ['each op latch: set by its key, reset by row 1', '= latch: set by =, reset by row 0 or row 3', 'anykey = k_add + k_sub + k_mul + k_div'],
  READY: ['take = dig · (row0·NOT anykey + row2·NOT k_eq)', 'keep = NOT take'],
  APPEND: ['tens = (E = 1) · (D ≤ 5) · NOT fresh', 'take_d = take · NOT tens;  take_p = take · tens', 'P = D + 10'],
  FRESH: ['on each key clock:  fresh ← keep · (fresh + op key + =)'],
  ENTREG: ['on each key clock:  E ← E (keep), D (take_d) or D + 10 (take_p)'],
  KEYPAD: ['D = the digit key in binary (diodes)', 'kop = any of + − × ÷', 'kclk = debounced (digit + kop + =)'],
  CLOCK: ['clk = osc·run + step·NOT run', 'rst = power-on + C key;  rst_n = NOT rst'],
  KINDS: { NOT: 'y = NOT a', BUF: 'y = a', AND: 'y = a · b · …', OR: 'y = a + b + …', NAND: 'y = NOT(a · b · …)', NOR: 'y = NOT(a + b + …)', XOR: 'y = a ⊕ b' },
};
const eqFor = (type) => EQ[type] || EQ[type.replace(/\d+$/, '')] || null;

/* ================================================================ "where this sits": the parent drawing with this part outlined */
function contextMap(host, par, name, isPrim, go) {
  host.innerHTML = '';
  if (!par) { host.hidden = true; return; }
  host.hidden = false;
  H('figcaption', null, host, `Where this sits: inside ${par.parent ? niceName(par) : 'the Calculator'} (tap to go there)`);
  const V2 = new View(par), svg = E('svg', { class: 'ctxsvg', role: 'img', 'aria-label': 'the box this part sits in, with this part outlined' });
  V2.svg = svg; host.appendChild(svg);
  if (HAND[par.type]) HAND[par.type](V2); else { autoLayout(V2, HINTS[par.type] || {}); drawAuto(V2, svg); }
  svg.setAttribute('viewBox', `0 0 ${Math.ceil(V2.w)} ${Math.ceil(V2.h)}`);
  const el = svg.querySelector(isPrim ? `[data-prim="${CSS.escape(name)}"]` : `[data-kid="${CSS.escape(name)}"]`);
  if (el) {
    const b = el.getBBox(), t = el.transform.baseVal.consolidate(), mx = t ? t.matrix : { a: 1, d: 1, e: 0, f: 0 };
    const pad = Math.max(8, V2.w / 90);
    E('rect', { x: b.x * mx.a + mx.e - pad, y: b.y * mx.d + mx.f - pad, width: b.width * mx.a + 2 * pad, height: b.height * mx.d + 2 * pad, rx: 6, class: 'here' }, svg);
  }
  host.onclick = go;
}
