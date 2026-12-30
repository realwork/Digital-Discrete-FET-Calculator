/* The 4-bit calculator, rebuilt from textbook logic gates.
   Same machine as the FET board (same registers, ALU, 24-row diode microcode), but:
     - every part is a plain gate (NOT AND OR NAND NOR XOR), a diode, a key, an LED or one driver transistor
     - no microcontroller: a diode key encoder, latches and an entry register take the keypad,
       and a binary-to-decimal converter + diode segment decoders drive six 7-segment digits
   Everything is built as nested modules (gate -> building block -> unit -> section -> processor -> calculator),
   so the same structure drives the simulation and the drawings.
   FET (microcode, columns, entry rows) is pasted in from design/netlist.json by logic/build.py. */
'use strict';

/* ================================================================ gate-level simulator
   The engine from the FET board's simulator: unit delay, every pending gate is evaluated with the old
   values, then all outputs change together, until nothing changes.  X = not known yet (power-up). */
const X = 2;
class Sim {
  constructor(nl) {
    this.index = new Map(); this.names = [];
    const id = (n) => { let i = this.index.get(n); if (i === undefined) { i = this.names.length; this.index.set(n, i); this.names.push(n); } return i; };
    id('VDD'); id('GND');
    const ev = [];
    for (const g of nl.gates) ev.push({ tab: Uint8Array.from(nl.cells[g.cell].table), ins: g.ins.map(id), out: id(g.out), or: false });
    const wor = new Map();
    for (const d of nl.diodes) { if (!wor.has(d.col)) wor.set(d.col, []); wor.get(d.col).push(d.row); }
    for (const [col, rows] of wor) ev.push({ tab: null, ins: rows.map(id), out: id(col), or: true });
    // register cells (FF / FFN): edge-triggered, simulated as one block: ins = [d, clk, clear (active low, optional)]
    for (const f of nl.ffs || []) ev.push({ tab: null, ins: [f.d, f.clk].concat(f.clr ? [f.clr] : []).map(id), out: id(f.out), ff: f.neg ? -1 : 1, lc: X });
    for (const n of nl.extra || []) id(n);
    this.ev = ev;
    const n = this.names.length;
    this.fan = Array.from({ length: n }, () => []);
    ev.forEach((e, k) => e.ins.forEach((i) => this.fan[i].push(k)));
    const driven = new Set(ev.map((e) => e.out));
    this.inputs = this.names.filter((nm, i) => !driven.has(i) && nm !== 'VDD' && nm !== 'GND');
    this.val = new Uint8Array(n).fill(X);
    this.val[0] = 1; this.val[1] = 0;
    this.mark = new Uint8Array(ev.length);
    this.evals = 0;
  }
  idx(n) { return this.index.get(n); }
  get(n) { const i = this.index.get(n); return i === undefined ? X : this.val[i]; }
  evalOne(e) {
    const v = this.val, ins = e.ins;
    if (e.ff) {
      const c = v[ins[1]], last = e.lc; e.lc = c;
      if (ins.length > 2 && v[ins[2]] === 0) return 0;
      if (e.ff > 0 ? (c === 1 && last === 0) : (c === 0 && last === 1)) return v[ins[0]];
      return v[e.out];
    }
    if (e.or) {
      let unk = false;
      for (const i of ins) { if (v[i] === 1) return 1; if (v[i] === X) unk = true; }
      return unk ? X : 0;
    }
    let k = 0, xs = null;
    for (let b = 0; b < ins.length; b++) { const s = v[ins[b]]; if (s === X) (xs || (xs = [])).push(b); else k |= s << b; }
    if (!xs) return e.tab[k];
    let out = -1;
    for (let m = 0; m < (1 << xs.length); m++) {
      let kk = k;
      for (let j = 0; j < xs.length; j++) if ((m >> j) & 1) kk |= 1 << xs[j];
      const o = e.tab[kk];
      if (out === -1) out = o; else if (out !== o) return X;
    }
    return out;
  }
  settle(changed) {
    const { fan, mark, ev, val } = this;
    let pend = [];
    for (const i of changed) for (const e of fan[i]) if (!mark[e]) { mark[e] = 1; pend.push(e); }
    let steps = 0;
    while (pend.length) {
      if (++steps > 10000) throw new Error('logic does not settle (oscillation?)');
      const upd = [];
      for (const e of pend) {
        mark[e] = 0; this.evals++;
        const o = ev[e].out, nv = this.evalOne(ev[e]);
        if (val[o] !== nv) upd.push(o, nv);
      }
      pend = [];
      for (let k = 0; k < upd.length; k += 2) {
        const o = upd[k]; val[o] = upd[k + 1];
        for (const e of fan[o]) if (!mark[e]) { mark[e] = 1; pend.push(e); }
      }
    }
    return steps;
  }
  set(obj) {
    const ch = [];
    for (const k in obj) {
      const i = this.index.get(k);
      if (i === undefined) throw new Error('unknown net ' + k);
      if (this.val[i] !== obj[k]) { this.val[i] = obj[k]; ch.push(i); }
    }
    if (ch.length) this.settle(ch);
  }
  settleAll() { this.settle(this.names.map((_, i) => i)); }
}

/* ================================================================ parts */
const GATE = {};
function defGate(kind, n, f) {
  const ins = 'abcdef'.slice(0, n).split(''), table = [];
  for (let v = 0; v < (1 << n); v++) table.push(f(ins.map((_, i) => (v >> i) & 1)) ? 1 : 0);
  GATE[kind] = { ins, table, n };
}
defGate('NOT', 1, (b) => !b[0]);
defGate('BUF', 1, (b) => b[0]);
defGate('DRIVER', 1, (b) => b[0]);      // one transistor switching an LED segment
for (let n = 2; n <= 6; n++) {
  defGate('AND' + n, n, (b) => b.every(Boolean));
  defGate('OR' + n, n, (b) => b.some(Boolean));
  defGate('NAND' + n, n, (b) => !b.every(Boolean));
  defGate('NOR' + n, n, (b) => !b.some(Boolean));
}
defGate('XOR2', 2, (b) => b[0] !== b[1]);
// parts that are not gates
const SOURCES = new Set(['KEY', 'OSC', 'RUNSW', 'STEPBTN', 'POR']);
const PARTS = new Set(['DIODE', 'PULLDOWN', 'DELAY', 'LED7', 'FF', 'FFN', 'LED', 'INDUCTOR', ...SOURCES]);

/* ================================================================ modules */
const T = {};
function def(name, spec) {
  spec.name = name;
  spec.ports = spec.ports.map(([n, dir, w = 1, names]) => ({ name: n, dir, w, names: names || null }));
  T[name] = spec;
}
const range = (n) => Array.from({ length: n }, (_, i) => i);
const portLocal = (p, i) => (p.w === 1 ? p.name : p.names ? p.names[i] : p.name + i);

class Inst {
  constructor(tname, name, parent, bind) {
    const t = T[tname]; if (!t) throw new Error('no module type ' + tname);
    Object.assign(this, { t, type: tname, name, parent, kids: [], prims: [], aliases: [], items: new Map(), local: new Map() });
    this.path = parent ? (parent.path ? parent.path + '.' + name : name) : '';
    for (const p of t.ports) {
      const b = bind[p.name];
      if (!b) throw new Error(`${this.path || tname}: port ${p.name} is not connected`);
      if (b.length !== p.w) throw new Error(`${this.path || tname}: port ${p.name} is ${p.w} bits, got ${b.length}`);
      b.forEach((g, i) => this.local.set(portLocal(p, i), g));
    }
    this.bind = bind;
    t.build(this);
  }
  n(l) {
    if (l === '0') return 'GND'; if (l === '1') return 'VDD';
    if (this.local.has(l)) return this.local.get(l);
    const g = this.path ? this.path + '.' + l : l;
    this.local.set(l, g); return g;
  }
  sub(name, tname, map) {
    const t = T[tname], bind = {};
    if (!t) throw new Error('no module type ' + tname);
    for (const p of t.ports) {
      let v = map[p.name];
      if (v === undefined) {
        if (p.dir !== 'out') throw new Error(`${this.path}.${name}: input ${p.name} is not connected`);
        v = `${name}_${p.name}`;
      }
      const locals = p.w === 1 ? [v] : Array.isArray(v) ? v : range(p.w).map((i) => v + i);
      if (locals.length !== p.w) throw new Error(`${this.path}.${name}.${p.name}: ${locals.length} wires for ${p.w} bits`);
      bind[p.name] = locals.map((l) => this.n(l));
    }
    const k = new Inst(tname, name, this, bind);
    k.map = map;
    this.kids.push(k); this.items.set(name, k);
    return k;
  }
  g(name, kind, ins, out, extra) {
    if (!GATE[kind] && !PARTS.has(kind)) throw new Error('unknown part ' + kind);
    const p = Object.assign({ kind, name, insL: ins, outL: out, ins: ins.map((l) => this.n(l)), out: out == null ? null : this.n(out), owner: this }, extra || {});
    this.prims.push(p); this.items.set(name, p);
    return p;
  }
  alias(a, b) { this.aliases.push([this.n(a), this.n(b)]); }
  item(path) { let x = this; for (const s of path.split('.')) x = x.items.get(s); return x; }
}

/* ---------------------------------------------------------------- names shared by several modules */
const OPS = ['add', 'sub', 'mul', 'div'];
const OPKEY = { add: '+', sub: '-', mul: 'x', div: '/' };
const KEYNAMES = OPS.map((o) => 'key_' + o);        // raw key lines
const KNAMES = OPS.map((o) => 'k_' + o);            // latched operation keys
const IRNAMES = OPS.map((o) => 'IR_' + o);
const ROW4 = ['row0', 'row1', 'row2', 'row3'];
const COLS = FET.columns.map(([label, net]) => net);   // the 16 microcode control lines
const COLLABEL = Object.fromEntries(FET.columns.map(([label, net]) => [net, label.replace('<-', '←')]));
const MICRO = FET.microcode.map((r) => r.cols.map((c) => FET.columns.find(([l]) => l === c)[1]));
const ENTRY_ROW = Object.fromEntries(OPS.map((o) => [o, FET.entry[OPKEY[o]]]));
const UN = range(5).map((i) => 'u' + i), UNN = range(5).map((i) => 'u' + i + '_n'), ROWS = range(24).map((r) => 'row' + r);
const SEGS = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const SEGN = 'abcdefg';

/* ---------------------------------------------------------------- tier 2: building blocks */
def('HA', { title: 'Half adder', tier: 2, ports: [['a', 'in'], ['b', 'in'], ['s', 'out'], ['c', 'out']],
  text: 'Adds two bits. The sum is a XOR b (1 when exactly one of them is 1). The carry is a AND b (1 only for 1 + 1 = binary 10).',
  build(m) { m.g('xor', 'XOR2', ['a', 'b'], 's'); m.g('and', 'AND2', ['a', 'b'], 'c'); } });

def('FA', { title: 'Full adder', tier: 2, ports: [['a', 'in'], ['b', 'in'], ['cin', 'in'], ['s', 'out'], ['cout', 'out']],
  text: 'Adds three bits: a, b and the carry from the bit below. The first half adder adds a + b, the second adds the carry in; if either of them carries, the OR gate carries out.',
  build(m) {
    m.sub('ha1', 'HA', { a: 'a', b: 'b', s: 'p', c: 'g1' });
    m.sub('ha2', 'HA', { a: 'p', b: 'cin', s: 's', c: 'g2' });
    m.g('or', 'OR2', ['g1', 'g2'], 'cout');
  } });

for (let k = 2; k <= 5; k++) def('MUX' + k, { title: `${k}-way selector`, tier: 2, ports: [['D', 'in', k], ['S', 'in', k], ['y', 'out']],
  text: `Picks one of ${k} inputs. Each AND gate passes its data input only while its select line is 1, and the OR gate collects them. Exactly one select line is on at a time; if none is on, the output is 0.`,
  build(m) {
    for (let j = 0; j < k; j++) m.g('and' + j, 'AND2', ['D' + j, 'S' + j], 't' + j);
    m.g('or', 'OR' + k, range(k).map((j) => 't' + j), 'y');
  } });

def('DFF', { title: 'D flip-flop', tier: 2, ports: [['d', 'in'], ['clk', 'in'], ['clr_n', 'in'], ['q', 'out'], ['qn', 'out']],
  text: 'One bit of memory. Q copies D only at the instant the clock rises from 0 to 1; the rest of the time it holds. Six NAND gates: two latches, one catching the data and one holding the output. A 0 on CLR forces Q to 0.',
  build(m) {
    m.g('g1', 'NAND2', ['n4', 'n2'], 'n1'); m.g('g2', 'NAND3', ['n1', 'clr_n', 'clk'], 'n2');
    m.g('g3', 'NAND3', ['n2', 'clk', 'n4'], 'n3'); m.g('g4', 'NAND3', ['n3', 'clr_n', 'd'], 'n4');
    m.g('g5', 'NAND2', ['n2', 'qn'], 'q'); m.g('g6', 'NAND3', ['q', 'n3', 'clr_n'], 'qn');
  } });

def('SRL', { title: 'Set-reset latch', tier: 2, ports: [['s', 'in'], ['r', 'in'], ['q', 'out'], ['qn', 'out']],
  text: 'The simplest memory: two NOR gates feeding each other. A 1 on S sets Q to 1, a 1 on R resets it to 0, and with both at 0 it remembers. It needs no clock, so it catches a key press the moment it happens.',
  build(m) { m.g('g1', 'NOR2', ['r', 'qn'], 'q'); m.g('g2', 'NOR2', ['s', 'q'], 'qn'); } });

for (let k = 2; k <= 5; k++) def('RBIT' + k, { title: `Register bit (${k} choices)`, tier: 2,
  ports: [['D', 'in', k], ['S', 'in', k], ['clk', 'in'], ['clr_n', 'in'], ['q', 'out'], ['qn', 'out']],
  text: `A ${k}-way selector in front of a D flip-flop. At every clock edge the flip-flop takes whatever the selector picks; picking its own output means “keep”.`,
  build(m) {
    m.sub('sel', 'MUX' + k, { D: 'D', S: 'S', y: 'd' });
    m.sub('ff', 'DFF', { d: 'd', clk: 'clk', clr_n: 'clr_n', q: 'q', qn: 'qn' });
  } });

def('DEC10', { title: '1-of-10 decoder', tier: 2, ports: [['B', 'in', 4], ['en', 'in'], ['N', 'out', 10]],
  text: 'Turns a 4-bit number 0 to 9 into one line out of ten. Each AND gate watches for one pattern of the bits (using the NOT gates for the 0s) and only while “en” is on.',
  build(m) {
    for (let i = 0; i < 4; i++) m.g('not' + i, 'NOT', ['B' + i], 'B' + i + '_n');
    for (let v = 0; v < 10; v++) m.g('and' + v, 'AND5', [3, 2, 1, 0].map((i) => ((v >> i) & 1 ? 'B' + i : 'B' + i + '_n')).concat('en'), 'N' + v);
  } });

def('SEGROM', { title: 'Segment diode matrix', tier: 2, ports: [['N', 'in', 10], ['SG', 'out', 7, SEGN.split('')]],
  text: 'A tiny read-only memory made of diodes, like the microcode ROM. The lit digit line pushes current through its diodes into the segment lines that draw that digit; the other segment lines stay at 0 through their pull-down resistors.',
  build(m) {
    for (let v = 0; v < 10; v++) for (const s of SEGS[v]) m.g(`d${v}${s}`, 'DIODE', ['N' + v], s);
    for (const s of SEGN) m.g('pd_' + s, 'PULLDOWN', [s], null);
  } });

/* ---------------------------------------------------------------- tier 3: units */
def('ADD4', { title: '4-bit adder', tier: 3, ports: [['A', 'in', 4], ['B', 'in', 4], ['cin', 'in'], ['S', 'out', 4], ['cout', 'out']],
  text: 'Four full adders in a row. The carry ripples from bit 0 up to bit 3, just like carrying in long addition.',
  build(m) { for (let i = 0; i < 4; i++) m.sub('fa' + i, 'FA', { a: 'A' + i, b: 'B' + i, cin: i ? 'c' + i : 'cin', s: 'S' + i, cout: i < 3 ? 'c' + (i + 1) : 'cout' }); } });

function defInc(w) {
  def('INC' + w, { title: `+1 counter (${w} bits)`, tier: 3, ports: [['U', 'in', w], ['I', 'out', w]],
    text: `Adds 1. A chain of half adders where the first one adds the constant 1; each carry goes to the next bit. Bit 0 always flips; a higher bit flips only when every bit below it is 1.`,
    build(m) { for (let i = 0; i < w; i++) m.sub('ha' + i, 'HA', { a: 'U' + i, b: i ? 'k' + i : '1', s: 'I' + i, c: 'k' + (i + 1) }); } });
}
defInc(5); defInc(4);

def('NEG4', { title: 'Negate (16 − A)', tier: 3, ports: [['A', 'in', 4], ['N', 'out', 4]],
  text: 'Two’s complement: flip every bit, then add 1. For A = 13 that gives 3, which is 16 − 13.',
  build(m) {
    for (let i = 0; i < 4; i++) m.g('not' + i, 'NOT', ['A' + i], 'A' + i + '_n');
    m.sub('inc', 'INC4', { U: range(4).map((i) => 'A' + i + '_n'), I: 'N' });
  } });

def('ADD3', { title: 'Add-3 cell', tier: 3, ports: [['X', 'in', 4], ['Y', 'out', 4]],
  text: 'The heart of binary-to-decimal conversion: if the 4-bit value is 5 or more, add 3. The gates on the left spot “5 or more” (X3, or X2 with X1 or X0), and a 4-bit adder adds 0011 when they do.',
  build(m) {
    m.g('or1', 'OR2', ['X1', 'X0'], 't1'); m.g('and', 'AND2', ['X2', 't1'], 't2'); m.g('or2', 'OR2', ['X3', 't2'], 'ge5');
    m.sub('add', 'ADD4', { A: 'X', B: ['ge5', 'ge5', '0', '0'], cin: '0', S: 'Y', cout: 'nc' });
  } });

def('BCD8', { title: 'Binary to decimal (8 bits)', tier: 3, ports: [['V', 'in', 8], ['U', 'out', 4], ['T', 'out', 4], ['H', 'out', 2]],
  text: '“Shift and add 3” (double dabble). The bits move through seven add-3 cells; whenever a decimal digit would reach 10 or more on the next shift, its cell adds 3 first so the carry lands in the next decimal digit. Out come hundreds, tens and units.',
  build(m) {
    const c = (name, x3, x2, x1, x0, y) => m.sub(name, 'ADD3', { X: [x0, x1, x2, x3], Y: y });
    c('c1', '0', 'V7', 'V6', 'V5', 'c1y');
    c('c2', 'c1y2', 'c1y1', 'c1y0', 'V4', 'c2y');
    c('c3', 'c2y2', 'c2y1', 'c2y0', 'V3', 'c3y');
    c('c4', 'c3y2', 'c3y1', 'c3y0', 'V2', 'c4y');
    c('c5', 'c4y2', 'c4y1', 'c4y0', 'V1', ['U1', 'U2', 'U3', 'T0']);
    c('c6', '0', 'c1y3', 'c2y3', 'c3y3', ['c6y0', 'c6y1', 'c6y2', 'H1']);
    c('c7', 'c6y2', 'c6y1', 'c6y0', 'c4y3', ['T1', 'T2', 'T3', 'H0']);
    m.alias('U0', 'V0');
  } });

def('BCD4', { title: 'Binary to decimal (4 bits)', tier: 3, ports: [['R', 'in', 4], ['RU', 'out', 4], ['rt', 'out']],
  text: 'The same trick for one 4-bit number (the remainder): one add-3 cell splits 0 to 15 into a tens digit (0 or 1) and a units digit.',
  build(m) { m.sub('c1', 'ADD3', { X: ['R1', 'R2', 'R3', '0'], Y: ['RU1', 'RU2', 'RU3', 'rt'] }); m.alias('RU0', 'R0'); } });

def('DIGIT', { title: 'Digit driver', tier: 3, ports: [['B', 'in', 4], ['blank', 'in'], ['F', 'in', 7, SEGN.split('').map((s) => 'f' + s)], ['SEG', 'out', 7, SEGN.split('').map((s) => 'seg_' + s)]],
  text: 'Drives one 7-segment digit. The decoder picks one of ten lines, the diode matrix turns that line into segments, an OR gate per segment adds any forced segments (minus sign, r, E), and a transistor per segment switches the LED.',
  build(m) {
    m.g('nb', 'NOT', ['blank'], 'en');
    m.sub('dec', 'DEC10', { B: 'B', en: 'en', N: 'n' });
    m.sub('rom', 'SEGROM', { N: 'n', SG: SEGN.split('') });
    for (const s of SEGN) { m.g('or_' + s, 'OR2', [s, 'f' + s], 'x_' + s); m.g('tr_' + s, 'DRIVER', ['x_' + s], 'seg_' + s); }
  } });

def('MAG', { title: 'Size of a difference', tier: 3, ports: [['A', 'in', 4], ['c', 'in'], ['M', 'out', 4]],
  text: 'After A − B the carry C says which way it went: C = 1 means the answer A is positive; C = 0 means it went below zero and A holds 16 + answer, so the size is 16 − A.',
  build(m) {
    m.sub('neg', 'NEG4', { A: 'A', N: 'na' });
    m.g('nc', 'NOT', ['c'], 'borrow');
    for (let i = 0; i < 4; i++) m.sub('s' + i, 'MUX2', { D: ['A' + i, 'na' + i], S: ['c', 'borrow'], y: 'M' + i });
  } });

const SELN = ['show_entry', 'show_add', 'show_sub', 'show_mul', 'show_div'];
def('PICK', { title: 'Number selector', tier: 3, ports: [['ENT', 'in', 4], ['A', 'in', 4], ['Q', 'in', 4], ['M', 'in', 4], ['c', 'in'], ['SEL', 'in', 5, SELN], ['V', 'out', 8]],
  text: 'Chooses the 8-bit number to show: the number being typed, or the answer, which sits in a different place for each operation (C:A for +, the size from A for −, A:Q for ×, Q for ÷).',
  build(m) {
    for (let i = 0; i < 4; i++) m.sub('s' + i, 'MUX5', { D: ['ENT' + i, 'A' + i, 'M' + i, 'Q' + i, 'Q' + i], S: SELN, y: 'V' + i });
    m.sub('s4', 'MUX2', { D: ['c', 'A0'], S: ['show_add', 'show_mul'], y: 'V4' });
    for (let i = 5; i < 8; i++) m.g('a' + i, 'AND2', ['A' + (i - 4), 'show_mul'], 'V' + i);
  } });

def('SHOW', { title: 'What to show', tier: 2, ports: [['row0', 'in'], ['fresh', 'in'], ['anykey', 'in'], ['IR', 'in', 4, IRNAMES], ['SEL', 'out', 5, SELN]],
  text: 'The answer is shown when the processor is back on row 0, an operation is stored, no key is waiting and no new number has been started. Otherwise the number being typed. One select line per choice.',
  build(m) {
    m.g('op', 'OR4', IRNAMES, 'have_op'); m.g('nk', 'NOT', ['anykey'], 'no_key');
    m.g('show', 'AND4', ['row0', 'fresh', 'no_key', 'have_op'], 'answer'); m.g('ns', 'NOT', ['answer'], 'show_entry');
    OPS.forEach((o, i) => m.g('s_' + o, 'AND2', ['answer', IRNAMES[i]], SELN[i + 1]));
  } });
def('DIVTEST', { title: 'Divide check', tier: 2, ports: [['show_div', 'in'], ['B', 'in', 4], ['err', 'out'], ['r_on', 'out']],
  text: 'For a ÷ answer: if B is 0 show Err, otherwise show “r” and the remainder.',
  build(m) { m.g('bz', 'NOR4', ['B0', 'B1', 'B2', 'B3'], 'b_zero'); m.g('er', 'AND2', ['show_div', 'b_zero'], 'err'); m.g('nbz', 'NOT', ['b_zero'], 'b_ok'); m.g('ron', 'AND2', ['show_div', 'b_ok'], 'r_on'); } });
def('SIGN', { title: 'Minus sign', tier: 2, ports: [['show_sub', 'in'], ['c', 'in'], ['T', 'in', 4], ['err', 'in'], ['minus_h', 'out'], ['minus_t', 'out']],
  text: 'A − answer is negative when C = 0 (a borrow). The minus goes in the hundreds place for −10 to −15, or the tens place for −1 to −9. Err also lights segment g on both.',
  build(m) {
    m.g('nc', 'NOT', ['c'], 'borrow'); m.g('neg', 'AND2', ['show_sub', 'borrow'], 'neg');
    m.g('tnz', 'OR4', ['T0', 'T1', 'T2', 'T3'], 'tens'); m.g('ntz', 'NOT', ['tens'], 'no_tens');
    m.g('mh', 'AND2', ['neg', 'tens'], 'mh'); m.g('omh', 'OR2', ['mh', 'err'], 'minus_h');
    m.g('mt', 'AND2', ['neg', 'no_tens'], 'mt'); m.g('omt', 'OR2', ['mt', 'err'], 'minus_t');
  } });
def('BLANK', { title: 'Blanking', tier: 2, ports: [['H', 'in', 2], ['T', 'in', 4], ['err', 'in'], ['r_on', 'in'], ['rt', 'in'], ['blank_h', 'out'], ['blank_t', 'out'], ['blank_rt', 'out'], ['blank_ru', 'out']],
  text: 'Turns off leading zeros (show “7”, not “007”), clears the number digits for Err, and hides the remainder digits unless a ÷ answer is shown.',
  build(m) {
    m.g('hz', 'NOR2', ['H0', 'H1'], 'no_hund'); m.g('bh', 'OR2', ['no_hund', 'err'], 'blank_h');
    m.g('tnz', 'OR4', ['T0', 'T1', 'T2', 'T3'], 'tens'); m.g('ntz', 'NOT', ['tens'], 'no_tens');
    m.g('htz', 'AND2', ['no_hund', 'no_tens'], 'lead0'); m.g('bt', 'OR2', ['lead0', 'err'], 'blank_t');
    m.g('brt', 'NAND2', ['r_on', 'rt'], 'blank_rt'); m.g('bru', 'NOT', ['r_on'], 'blank_ru');
  } });
def('FMT', { title: 'Display control', tier: 3,
  ports: [['row0', 'in'], ['fresh', 'in'], ['anykey', 'in'], ['IR', 'in', 4, IRNAMES], ['c', 'in'], ['B', 'in', 4], ['H', 'in', 2], ['T', 'in', 4], ['rt', 'in'],
    ['SEL', 'out', 5, SELN], ['blank_h', 'out'], ['blank_t', 'out'], ['blank_rt', 'out'], ['blank_ru', 'out'], ['minus_h', 'out'], ['minus_t', 'out'], ['err', 'out'], ['r_on', 'out']],
  text: 'Decides what the digits show: the number typed or the answer, the minus sign, “r” and the remainder for ÷, Err for ÷ 0, and which digits stay dark.',
  build(m) {
    m.sub('show', 'SHOW', { row0: 'row0', fresh: 'fresh', anykey: 'anykey', IR: IRNAMES, SEL: SELN });
    m.sub('divt', 'DIVTEST', { show_div: 'show_div', B: 'B', err: 'err', r_on: 'r_on' });
    m.sub('sign', 'SIGN', { show_sub: 'show_sub', c: 'c', T: 'T', err: 'err', minus_h: 'minus_h', minus_t: 'minus_t' });
    m.sub('blank', 'BLANK', { H: 'H', T: 'T', err: 'err', r_on: 'r_on', rt: 'rt', blank_h: 'blank_h', blank_t: 'blank_t', blank_rt: 'blank_rt', blank_ru: 'blank_ru' });
  } });

/* ---------------------------------------------------------------- processor units */
def('ALU', { title: 'ALU', tier: 3, ports: [['A', 'in', 4], ['B', 'in', 4], ['sub', 'in'], ['e', 'in'], ['S', 'out', 4], ['c4', 'out'], ['fits', 'out']],
  text: 'Adds A + B. For subtract, SUB flips every bit of B (the XOR gates) and puts a 1 on the carry in, because A − B = A + (NOT B) + 1. “fits” tells the divide program that a trial subtraction worked: there was no borrow (c4 = 1), or E = 1, which means A really held 16 more.',
  build(m) {
    for (let i = 0; i < 4; i++) m.g('x' + i, 'XOR2', ['B' + i, 'sub'], 'b' + i);
    m.sub('add', 'ADD4', { A: 'A', B: 'b', cin: 'sub', S: 'S', cout: 'c4' });
    m.g('fit', 'OR2', ['e', 'c4'], 'fits');
  } });

def('WCTL', { title: 'Write control', tier: 3,
  ports: [['Q0', 'in'], ['fits', 'in'], ['if_q0', 'in'], ['if_fits', 'in'], ['a_sum', 'in'], ['c_carry', 'in'], ['a_in', 'in'], ['a_zero', 'in'], ['q_in', 'in'], ['c_clr', 'in'], ['shr', 'in'], ['shl', 'in'],
    ['a_hold', 'out'], ['en_sum', 'out'], ['q_hold', 'out'], ['q0_hold', 'out'], ['c_hold', 'out'], ['en_cy', 'out']],
  text: 'Turns the microcode’s control lines into the select lines of each register. A sum is only written if IF_Q0 and IF_FITS allow it, and a register holds its value whenever nothing else is selected.',
  build(m) {
    m.g('n1', 'NOT', ['if_q0'], 'no_q0_test'); m.g('o1', 'OR2', ['Q0', 'no_q0_test'], 'ok1');
    m.g('n2', 'NOT', ['if_fits'], 'no_fits_test'); m.g('o2', 'OR2', ['fits', 'no_fits_test'], 'ok2');
    m.g('a1', 'AND2', ['ok1', 'ok2'], 'write');
    m.g('a2', 'AND2', ['a_sum', 'write'], 'en_sum'); m.g('a3', 'AND2', ['c_carry', 'write'], 'en_cy');
    m.g('h1', 'NOR5', ['a_in', 'en_sum', 'shr', 'shl', 'a_zero'], 'a_hold');
    m.g('h2', 'NOR3', ['q_in', 'shr', 'shl'], 'q_hold');
    m.g('h3', 'NOR4', ['q_in', 'shr', 'shl', 'if_fits'], 'q0_hold');
    m.g('h4', 'NOR3', ['c_clr', 'shr', 'en_cy'], 'c_hold');
  } });

def('REGA', { title: 'Register A', tier: 3,
  ports: [['IN', 'in', 4], ['S', 'in', 4], ['c', 'in'], ['Q3', 'in'], ['a_hold', 'in'], ['a_in', 'in'], ['en_sum', 'in'], ['shr', 'in'], ['shl', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['A', 'out', 4]],
  text: 'The accumulator: four register bits with five choices each. Keep, load from IN, take the ALU sum, shift right (C comes in at the top) or shift left (Q3 comes in at the bottom). Nothing selected means A ← 0.',
  build(m) {
    for (let i = 0; i < 4; i++) m.sub('b' + i, 'RBIT5', { D: ['A' + i, 'IN' + i, 'S' + i, i < 3 ? 'A' + (i + 1) : 'c', i > 0 ? 'A' + (i - 1) : 'Q3'],
      S: ['a_hold', 'a_in', 'en_sum', 'shr', 'shl'], clk: 'clk', clr_n: 'rst_n', q: 'A' + i, qn: 'A' + i + '_n' });
  } });

def('REGQ', { title: 'Register Q', tier: 3,
  ports: [['IN', 'in', 4], ['A0', 'in'], ['fits', 'in'], ['q_hold', 'in'], ['q0_hold', 'in'], ['q_in', 'in'], ['shr', 'in'], ['shl', 'in'], ['if_fits', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['Q', 'out', 4]],
  text: 'Holds the first number for × and ÷ and ends up holding the low half of a product or the quotient. It shifts together with A as one 8-bit pair; for ÷, bit 0 takes the “fits” answer.',
  build(m) {
    m.sub('b0', 'RBIT4', { D: ['Q0', 'IN0', 'Q1', 'fits'], S: ['q0_hold', 'q_in', 'shr', 'if_fits'], clk: 'clk', clr_n: 'rst_n', q: 'Q0', qn: 'Q0_n' });
    for (let i = 1; i < 4; i++) m.sub('b' + i, 'RBIT4', { D: ['Q' + i, 'IN' + i, i < 3 ? 'Q' + (i + 1) : 'A0', 'Q' + (i - 1)],
      S: ['q_hold', 'q_in', 'shr', 'shl'], clk: 'clk', clr_n: 'rst_n', q: 'Q' + i, qn: 'Q' + i + '_n' });
  } });

def('REGB', { title: 'Register B', tier: 3, ports: [['IN', 'in', 4], ['b_in', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['B', 'out', 4]],
  text: 'Holds the second number. Each bit can only keep or load from IN.',
  build(m) {
    m.g('nb', 'NOT', ['b_in'], 'keep');
    for (let i = 0; i < 4; i++) m.sub('b' + i, 'RBIT2', { D: ['B' + i, 'IN' + i], S: ['keep', 'b_in'], clk: 'clk', clr_n: 'rst_n', q: 'B' + i, qn: 'B' + i + '_n' });
  } });

def('FLAGS', { title: 'Flags C and E', tier: 3, ports: [['c4', 'in'], ['A3', 'in'], ['c_hold', 'in'], ['en_cy', 'in'], ['shl', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['c', 'out'], ['e', 'out']],
  text: 'C catches the carry out of the adder (it becomes the 5th bit of a sum, or says “no borrow” after a subtract). E catches the bit that falls out of A3 when dividing shifts left.',
  build(m) {
    m.sub('fc', 'RBIT2', { D: ['c', 'c4'], S: ['c_hold', 'en_cy'], clk: 'clk', clr_n: 'rst_n', q: 'c', qn: 'c_n' });
    m.g('ns', 'NOT', ['shl'], 'no_shl');
    m.sub('fe', 'RBIT2', { D: ['e', 'A3'], S: ['no_shl', 'shl'], clk: 'clk', clr_n: 'rst_n', q: 'e', qn: 'e_n' });
  } });

def('IR', { title: 'Instruction register', tier: 3,
  ports: [['K', 'in', 4, KNAMES], ['wait_op', 'in'], ['anykey', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['IR', 'out', 4, IRNAMES], ['EN', 'out', 4]],
  text: 'Remembers which operation was asked for, one flip-flop per operation. It loads only on row 0 when a key is waiting. Its diodes spell the first microcode row of that operation’s program in binary, for the µPC to jump to.',
  build(m) {
    m.g('ld', 'AND2', ['wait_op', 'anykey'], 'load'); m.g('nld', 'NOT', ['load'], 'keep');
    OPS.forEach((o, i) => m.sub('b_' + o, 'RBIT2', { D: [IRNAMES[i], KNAMES[i]], S: ['keep', 'load'], clk: 'clk', clr_n: 'rst_n', q: IRNAMES[i], qn: IRNAMES[i] + '_n' }));
    OPS.forEach((o, i) => { for (let b = 0; b < 4; b++) if ((ENTRY_ROW[o] >> b) & 1) m.g(`d_${o}${b}`, 'DIODE', [IRNAMES[i]], 'line' + b); });
    for (let b = 0; b < 4; b++) { m.g('pd' + b, 'PULLDOWN', ['line' + b], null); m.g('buf' + b, 'BUF', ['line' + b], 'EN' + b); }
  } });

def('UPC', { title: 'Micro-program counter', tier: 3,
  ports: [['wait_op', 'in'], ['wait_eq', 'in'], ['anykey', 'in'], ['k_eq', 'in'], ['end', 'in'], ['dispatch', 'in'], ['EN', 'in', 4], ['clk', 'in'], ['rst_n', 'in'], ['U', 'out', 5, UN], ['UN', 'out', 5, UNN]],
  text: 'Five flip-flops holding the number of the microcode row being run. Each clock it moves to the same row (hold, while waiting for a key), the next row (+1), or the first row of the chosen operation (dispatch). END selects nothing, so the next row is 0.',
  build(m) {
    m.g('n1', 'NOT', ['anykey'], 'no_key'); m.g('a1', 'AND2', ['wait_op', 'no_key'], 'h1');
    m.g('n2', 'NOT', ['k_eq'], 'no_eq'); m.g('a2', 'AND2', ['wait_eq', 'no_eq'], 'h2');
    m.g('o1', 'OR2', ['h1', 'h2'], 'hold');
    m.g('nx', 'NOR3', ['hold', 'end', 'dispatch'], 'count');
    m.sub('inc', 'INC5', { U: UN, I: 'i' });
    for (let b = 0; b < 4; b++) m.sub('b' + b, 'RBIT3', { D: [UN[b], 'i' + b, 'EN' + b], S: ['hold', 'count', 'dispatch'], clk: 'clk', clr_n: 'rst_n', q: UN[b], qn: UNN[b] });
    m.sub('b4', 'RBIT2', { D: ['u4', 'i4'], S: ['hold', 'count'], clk: 'clk', clr_n: 'rst_n', q: 'u4', qn: 'u4_n' });
  } });

def('RDEC', { title: 'Row decoder', tier: 3, ports: [['U', 'in', 5, UN], ['UN', 'in', 5, UNN], ['ROW', 'out', 24, ROWS]],
  text: 'Turns the 5-bit row number into one lit row line out of 24. Four AND gates watch the low two bits, six watch the high three, and the AND at each crossing lights its row only when both match.',
  build(m) {
    const bit = (i, v) => (v ? 'u' + i : 'u' + i + '_n');
    for (let k = 0; k < 4; k++) m.g('lo' + k, 'AND2', [bit(1, (k >> 1) & 1), bit(0, k & 1)], 'lo' + k);
    for (let h = 0; h < 6; h++) m.g('hi' + h, 'AND3', [bit(4, (h >> 2) & 1), bit(3, (h >> 1) & 1), bit(2, h & 1)], 'hi' + h);
    for (let r = 0; r < 24; r++) m.g('r' + r, 'AND2', ['hi' + (r >> 2), 'lo' + (r & 3)], 'row' + r);
  } });

def('ROM', { title: 'Microcode ROM', tier: 3, ports: [['ROW', 'in', 24, ROWS], ['CTL', 'out', 16, COLS]],
  text: 'The program, stored in diodes: 24 rows × 16 control lines. A diode where a row crosses a column means “this row turns on this line”. The lit row pushes current through its diodes; each column has a pull-down and a buffer.',
  build(m) {
    MICRO.forEach((cols, r) => cols.forEach((c) => m.g(`d${r}_${c}`, 'DIODE', ['row' + r], 'col_' + c)));
    for (const c of COLS) { m.g('pd_' + c, 'PULLDOWN', ['col_' + c], null); m.g('buf_' + c, 'BUF', ['col_' + c], c); }
  } });

/* ---------------------------------------------------------------- input side */
const KEYS = ['7', '8', '9', '/', '4', '5', '6', 'x', '1', '2', '3', '-', 'C', '0', '=', '+'];
def('KLATCH', { title: 'Key latches', tier: 3,
  ports: [['K', 'in', 4, KEYNAMES], ['key_eq', 'in'], ['row0', 'in'], ['row1', 'in'], ['row3', 'in'], ['clk', 'in'], ['rst', 'in'], ['k', 'out', 4, KNAMES], ['k_eq', 'out'], ['anykey', 'out']],
  text: 'A key press is short, but the processor only looks at the keys on certain rows. A set-reset latch per key remembers the press: + − × ÷ until the processor has taken it (row 1), = until row 3. Just after a clock edge the row lines flicker while the row number changes, so they may only reset a latch while the clock is low, when they have settled.',
  build(m) {
    m.g('nck', 'NOT', ['clk'], 'clk_low'); m.g('ro', 'OR2', ['row0', 'row3'], 'eq_row');
    m.g('w1', 'AND2', ['row1', 'clk_low'], 'op_done'); m.g('w3', 'AND2', ['eq_row', 'clk_low'], 'eq_done');
    m.g('r1', 'OR2', ['op_done', 'rst'], 'taken');
    OPS.forEach((o, i) => m.sub('l_' + o, 'SRL', { s: KEYNAMES[i], r: 'taken', q: KNAMES[i], qn: KNAMES[i] + '_n' }));
    m.g('r2', 'OR2', ['eq_done', 'rst'], 'eq_taken');
    m.sub('l_eq', 'SRL', { s: 'key_eq', r: 'eq_taken', q: 'k_eq', qn: 'k_eq_n' });
    m.g('any', 'OR4', KNAMES, 'anykey');
  } });

def('READY', { title: 'Ready for a digit?', tier: 2,
  ports: [['row0', 'in'], ['row2', 'in'], ['anykey', 'in'], ['k_eq', 'in'], ['dig', 'in'], ['take', 'out'], ['keep', 'out']],
  text: 'A digit is only taken while the processor waits for a number: on row 0 before an operation key is held, or on row 2 before = is held. Otherwise the register keeps what it has.',
  build(m) {
    m.g('n1', 'NOT', ['anykey'], 'no_op'); m.g('a1', 'AND2', ['row0', 'no_op'], 'w1');
    m.g('n2', 'NOT', ['k_eq'], 'no_eq'); m.g('a2', 'AND2', ['row2', 'no_eq'], 'w2');
    m.g('o1', 'OR2', ['w1', 'w2'], 'ready'); m.g('a3', 'AND2', ['dig', 'ready'], 'take'); m.g('n3', 'NOT', ['take'], 'keep');
  } });
def('APPEND', { title: 'Second digit?', tier: 3,
  ports: [['D', 'in', 4], ['E', 'in', 4], ['fresh', 'in'], ['take', 'in'], ['take_d', 'out'], ['take_p', 'out'], ['P', 'out', 4]],
  text: 'Decides between the digit itself and the digit + 10. If the number so far is 1, this is not the first digit of a new number, and the new digit is 0 to 5, the answer is 10 to 15, which a 4-bit adder makes by adding 1010 (ten).',
  build(m) {
    for (let i = 1; i < 4; i++) m.g('n' + i, 'NOT', ['E' + i], 'E' + i + '_n');
    m.g('one', 'AND4', ['E3_n', 'E2_n', 'E1_n', 'E0'], 'is_one');
    m.g('a4', 'AND2', ['D2', 'D1'], 'd67'); m.g('sm', 'NOR2', ['D3', 'd67'], 'up_to_5');
    m.g('nf', 'NOT', ['fresh'], 'same_number');
    m.g('tn', 'AND3', ['is_one', 'up_to_5', 'same_number'], 'tens'); m.g('n4', 'NOT', ['tens'], 'units');
    m.sub('p10', 'ADD4', { A: 'D', B: ['0', '1', '0', '1'], cin: '0', S: 'P', cout: 'nc' });
    m.g('s1', 'AND2', ['take', 'units'], 'take_d'); m.g('s2', 'AND2', ['take', 'tens'], 'take_p');
  } });
def('FRESH', { title: 'New-number flag', tier: 2,
  ports: [['kop', 'in'], ['key_eq', 'in'], ['keep', 'in'], ['kclk', 'in'], ['rst_n', 'in'], ['fresh', 'out']],
  text: 'A flip-flop that remembers “an operation key or = was pressed last”, so the next digit starts a new number instead of being added on.',
  build(m) {
    m.g('o2', 'OR3', ['fresh', 'kop', 'key_eq'], 'f1'); m.g('a5', 'AND2', ['f1', 'keep'], 'f2');
    m.sub('ff', 'DFF', { d: 'f2', clk: 'kclk', clr_n: 'rst_n', q: 'fresh', qn: 'fresh_n' });
  } });
def('ENTREG', { title: 'Number entry register', tier: 3,
  ports: [['D', 'in', 4], ['dig', 'in'], ['kop', 'in'], ['key_eq', 'in'], ['kclk', 'in'], ['row0', 'in'], ['row2', 'in'], ['anykey', 'in'], ['k_eq', 'in'], ['rst_n', 'in'], ['E', 'out', 4], ['fresh', 'out']],
  text: 'Builds the number you type, 0 to 15. Every key press is a clock for these four register bits: each one keeps its value, takes the new digit, or takes the digit + 10.',
  build(m) {
    m.sub('ready', 'READY', { row0: 'row0', row2: 'row2', anykey: 'anykey', k_eq: 'k_eq', dig: 'dig', take: 'take', keep: 'keep' });
    m.sub('append', 'APPEND', { D: 'D', E: 'E', fresh: 'fresh', take: 'take', take_d: 'take_d', take_p: 'take_p', P: 'P' });
    for (let i = 0; i < 4; i++) m.sub('b' + i, 'RBIT3', { D: ['E' + i, 'D' + i, 'P' + i], S: ['keep', 'take_d', 'take_p'], clk: 'kclk', clr_n: 'rst_n', q: 'E' + i, qn: 'E' + i + '_n' });
    m.sub('fr', 'FRESH', { kop: 'kop', key_eq: 'key_eq', keep: 'keep', kclk: 'kclk', rst_n: 'rst_n', fresh: 'fresh' });
  } });

/* ---------------------------------------------------------------- tier 4: sections */
def('KEYPAD', { title: 'Keypad', tier: 4,
  ports: [['D', 'out', 4], ['dig', 'out'], ['K', 'out', 4, KEYNAMES], ['kop', 'out'], ['key_eq', 'out'], ['key_c', 'out'], ['kclk', 'out']],
  text: '16 push buttons. Diodes turn the digit keys into a 4-bit binary code (D3..D0) plus a “digit” line; OR gates notice any key, and a debounce delay makes a clean key clock that arrives after the code has settled.',
  build(m) {
    for (let d = 0; d < 10; d++) m.g('sw' + d, 'KEY', [], 'k' + d, { key: String(d) });
    OPS.forEach((o, i) => m.g('sw_' + o, 'KEY', [], KEYNAMES[i], { key: OPKEY[o] }));
    m.g('sw_eq', 'KEY', [], 'key_eq', { key: '=' }); m.g('sw_c', 'KEY', [], 'key_c', { key: 'C' });
    for (let d = 0; d < 10; d++) {
      m.g('dd' + d, 'DIODE', ['k' + d], 'dig');
      for (let b = 0; b < 4; b++) if ((d >> b) & 1) m.g(`d${d}_${b}`, 'DIODE', ['k' + d], 'D' + b);
    }
    for (let b = 0; b < 4; b++) m.g('pd' + b, 'PULLDOWN', ['D' + b], null);
    m.g('pdd', 'PULLDOWN', ['dig'], null);
    m.g('op', 'OR4', KEYNAMES, 'kop');
    m.g('any', 'OR3', ['dig', 'kop', 'key_eq'], 'kany');
    m.g('deb', 'DELAY', ['kany'], 'kclk');
  } });

def('ENTRY', { title: 'Number entry', tier: 4,
  ports: [['D', 'in', 4], ['dig', 'in'], ['K', 'in', 4, KEYNAMES], ['kop', 'in'], ['key_eq', 'in'], ['kclk', 'in'], ['R', 'in', 4, ROW4], ['clk', 'in'], ['rst', 'in'], ['rst_n', 'in'],
    ['IN', 'out', 4], ['k', 'out', 4, KNAMES], ['k_eq', 'out'], ['anykey', 'out'], ['fresh', 'out']],
  text: 'Does the job the microcontroller did on the FET board: it builds the number you type and puts it on the IN bus, and it holds each operation key and = until the processor takes them.',
  build(m) {
    m.sub('lat', 'KLATCH', { K: KEYNAMES, key_eq: 'key_eq', row0: 'row0', row1: 'row1', row3: 'row3', clk: 'clk', rst: 'rst', k: KNAMES, k_eq: 'k_eq', anykey: 'anykey' });
    m.sub('ent', 'ENTREG', { D: 'D', dig: 'dig', kop: 'kop', key_eq: 'key_eq', kclk: 'kclk', row0: 'row0', row2: 'row2', anykey: 'anykey', k_eq: 'k_eq', rst_n: 'rst_n', E: 'IN', fresh: 'fresh' });
  } });

def('CLOCK', { title: 'Clock and reset', tier: 4, ports: [['key_c', 'in'], ['clk', 'out'], ['rst', 'out'], ['rst_n', 'out']],
  text: 'The processor’s heartbeat. The RUN/STEP switch drives a 2-way selector: RUN takes the oscillator, STEP takes one press of the STEP button per clock. Power-on and the C key reset every flip-flop and latch.',
  build(m) {
    m.g('osc', 'OSC', [], 'osc'); m.g('run', 'RUNSW', [], 'run'); m.g('step', 'STEPBTN', [], 'step'); m.g('por', 'POR', [], 'por');
    m.g('nr', 'NOT', ['run'], 'run_n');
    m.sub('sel', 'MUX2', { D: ['osc', 'step'], S: ['run', 'run_n'], y: 'clk' });
    m.g('or', 'OR2', ['por', 'key_c'], 'rst'); m.g('nrst', 'NOT', ['rst'], 'rst_n');
  } });

def('DATAPATH', { title: 'Datapath', tier: 4,
  ports: [['IN', 'in', 4], ['CTL', 'in', 16, COLS], ['clk', 'in'], ['rst_n', 'in'], ['A', 'out', 4], ['Q', 'out', 4], ['B', 'out', 4], ['c', 'out']],
  text: 'Where the numbers live and move: registers A, Q, B and the flags, the ALU, and the write control that turns control lines into register choices.',
  build(m) {
    m.sub('wctl', 'WCTL', { Q0: 'Q0', fits: 'fits', if_q0: 'if_q0', if_fits: 'if_fits', a_sum: 'a_sum', c_carry: 'c_carry', a_in: 'a_in', a_zero: 'a_zero', q_in: 'q_in', c_clr: 'c_clr', shr: 'shr', shl: 'shl',
      a_hold: 'a_hold', en_sum: 'en_sum', q_hold: 'q_hold', q0_hold: 'q0_hold', c_hold: 'c_hold', en_cy: 'en_cy' });
    m.sub('rega', 'REGA', { IN: 'IN', S: 'S', c: 'c', Q3: 'Q3', a_hold: 'a_hold', a_in: 'a_in', en_sum: 'en_sum', shr: 'shr', shl: 'shl', clk: 'clk', rst_n: 'rst_n', A: 'A' });
    m.sub('regq', 'REGQ', { IN: 'IN', A0: 'A0', fits: 'fits', q_hold: 'q_hold', q0_hold: 'q0_hold', q_in: 'q_in', shr: 'shr', shl: 'shl', if_fits: 'if_fits', clk: 'clk', rst_n: 'rst_n', Q: 'Q' });
    m.sub('regb', 'REGB', { IN: 'IN', b_in: 'b_in', clk: 'clk', rst_n: 'rst_n', B: 'B' });
    m.sub('flags', 'FLAGS', { c4: 'c4', A3: 'A3', c_hold: 'c_hold', en_cy: 'en_cy', shl: 'shl', clk: 'clk', rst_n: 'rst_n', c: 'c', e: 'e' });
    m.sub('alu', 'ALU', { A: 'A', B: 'B', sub: 'sub', e: 'e', S: 'S', c4: 'c4', fits: 'fits' });
  } });

def('CONTROL', { title: 'Control unit', tier: 4,
  ports: [['k', 'in', 4, KNAMES], ['k_eq', 'in'], ['anykey', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['CTL', 'out', 16, COLS], ['IR', 'out', 4, IRNAMES], ['R', 'out', 4, ROW4]],
  text: 'Runs the program. The µPC holds a row number, the decoder lights that row, the diode ROM turns the row into 16 control lines, and the instruction register says where each operation’s program starts.',
  build(m) {
    m.sub('ir', 'IR', { K: KNAMES, wait_op: 'wait_op', anykey: 'anykey', clk: 'clk', rst_n: 'rst_n', IR: IRNAMES, EN: 'en' });
    m.sub('upc', 'UPC', { wait_op: 'wait_op', wait_eq: 'wait_eq', anykey: 'anykey', k_eq: 'k_eq', end: 'end', dispatch: 'dispatch', EN: 'en', clk: 'clk', rst_n: 'rst_n', U: UN, UN: UNN });
    m.sub('dec', 'RDEC', { U: UN, UN: UNN, ROW: ROWS });
    m.sub('rom', 'ROM', { ROW: ROWS, CTL: COLS });
  } });

def('DRIVER', { title: 'Display driver', tier: 4,
  ports: [['ENT', 'in', 4], ['A', 'in', 4], ['Q', 'in', 4], ['B', 'in', 4], ['c', 'in'], ['IR', 'in', 4, IRNAMES], ['row0', 'in'], ['fresh', 'in'], ['anykey', 'in'], ['SEG', 'out', 42]],
  text: 'Replaces the microcontroller’s display job with gates: pick the number, convert binary to decimal digits, and drive six 7-segment digits through diode decoders and one transistor per segment.',
  build(m) {
    m.sub('fmt', 'FMT', { row0: 'row0', fresh: 'fresh', anykey: 'anykey', IR: IRNAMES, c: 'c', B: 'B', H: 'H', T: 'T', rt: 'rt', SEL: SELN,
      blank_h: 'blank_h', blank_t: 'blank_t', blank_rt: 'blank_rt', blank_ru: 'blank_ru', minus_h: 'minus_h', minus_t: 'minus_t', err: 'err', r_on: 'r_on' });
    m.sub('mag', 'MAG', { A: 'A', c: 'c', M: 'M' });
    m.sub('pick', 'PICK', { ENT: 'ENT', A: 'A', Q: 'Q', M: 'M', c: 'c', SEL: SELN, V: 'V' });
    m.sub('bcd8', 'BCD8', { V: 'V', U: 'U', T: 'T', H: 'H' });
    m.sub('bcd4', 'BCD4', { R: 'A', RU: 'RU', rt: 'rt' });
    const seg = (d) => range(7).map((j) => 'SEG' + (d * 7 + j));
    const F = (on) => SEGN.split('').map((s) => on[s] || '0');
    m.sub('d_h', 'DIGIT', { B: ['H0', 'H1', '0', '0'], blank: 'blank_h', F: F({ a: 'err', d: 'err', e: 'err', f: 'err', g: 'minus_h' }), SEG: seg(0) });
    m.sub('d_t', 'DIGIT', { B: 'T', blank: 'blank_t', F: F({ e: 'err', g: 'minus_t' }), SEG: seg(1) });
    m.sub('d_u', 'DIGIT', { B: 'U', blank: 'err', F: F({ e: 'err', g: 'err' }), SEG: seg(2) });
    m.sub('d_r', 'DIGIT', { B: ['0', '0', '0', '0'], blank: '1', F: F({ e: 'r_on', g: 'r_on' }), SEG: seg(3) });
    m.sub('d_rt', 'DIGIT', { B: ['rt', '0', '0', '0'], blank: 'blank_rt', F: F({}), SEG: seg(4) });
    m.sub('d_ru', 'DIGIT', { B: 'RU', blank: 'blank_ru', F: F({}), SEG: seg(5) });
  } });

def('DISPLAY', { title: '7-segment display', tier: 4, ports: [['SEG', 'in', 42]],
  text: 'Six 7-segment LED digits. Each segment is one LED, lit while its driver transistor is on.',
  build(m) { for (let d = 0; d < 6; d++) m.g('dig' + d, 'LED7', range(7).map((j) => 'SEG' + (d * 7 + j)), null, { digit: d }); } });

def('PROC', { title: 'Processor', tier: 5,
  ports: [['IN', 'in', 4], ['k', 'in', 4, KNAMES], ['k_eq', 'in'], ['anykey', 'in'], ['clk', 'in'], ['rst_n', 'in'],
    ['A', 'out', 4], ['Q', 'out', 4], ['B', 'out', 4], ['c', 'out'], ['IR', 'out', 4, IRNAMES], ['R', 'out', 4, ROW4]],
  text: 'The 4-bit processor: a control unit running a 24-row microcode program, and a datapath that does what each row says. It is the same machine as the FET board, drawn with textbook gates.',
  build(m) {
    m.sub('ctl', 'CONTROL', { k: KNAMES, k_eq: 'k_eq', anykey: 'anykey', clk: 'clk', rst_n: 'rst_n', CTL: COLS, IR: IRNAMES, R: ROW4 });
    m.sub('dp', 'DATAPATH', { IN: 'IN', CTL: COLS, clk: 'clk', rst_n: 'rst_n', A: 'A', Q: 'Q', B: 'B', c: 'c' });
  } });

def('CALC', { title: 'Calculator', tier: 6, ports: [],
  text: 'The whole calculator with no microcontroller: keypad, number entry, the processor, the display driver and the display, all clocked and reset by one clock unit.',
  build(m) {
    m.sub('keypad', 'KEYPAD', { D: 'D', dig: 'dig', K: KEYNAMES, kop: 'kop', key_eq: 'key_eq', key_c: 'key_c', kclk: 'kclk' });
    m.sub('clock', 'CLOCK', { key_c: 'key_c', clk: 'clk', rst: 'rst', rst_n: 'rst_n' });
    m.sub('entry', 'ENTRY', { D: 'D', dig: 'dig', K: KEYNAMES, kop: 'kop', key_eq: 'key_eq', kclk: 'kclk', R: ROW4, clk: 'clk', rst: 'rst', rst_n: 'rst_n', IN: 'IN', k: KNAMES, k_eq: 'k_eq', anykey: 'anykey', fresh: 'fresh' });
    m.sub('proc', 'PROC', { IN: 'IN', k: KNAMES, k_eq: 'k_eq', anykey: 'anykey', clk: 'clk', rst_n: 'rst_n', A: 'A', Q: 'Q', B: 'B', c: 'c', IR: IRNAMES, R: ROW4 });
    m.sub('driver', 'DRIVER', { ENT: 'IN', A: 'A', Q: 'Q', B: 'B', c: 'c', IR: IRNAMES, row0: 'row0', fresh: 'fresh', anykey: 'anykey', SEG: 'seg' });
    m.sub('display', 'DISPLAY', { SEG: 'seg' });
  } });

/* ================================================================ the machine: flatten, simulate, drive */
const SEGCHAR = new Map([['abcdef', '0'], ['bc', '1'], ['abdeg', '2'], ['abcdg', '3'], ['bcfg', '4'], ['acdfg', '5'], ['acdefg', '6'], ['abc', '7'], ['abcdefg', '8'], ['abcdfg', '9'],
  ['g', '-'], ['eg', 'r'], ['adefg', 'E'], ['', ' ']]);
class Machine {
  constructor(topType = 'CALC', bind = {}) {
    this.top = new Inst(topType, 'top', null, bind);
    const prims = [], aliases = [], insts = [];
    const walk = (i) => { insts.push(i); prims.push(...i.prims); aliases.push(...i.aliases); i.kids.forEach(walk); };
    walk(this.top);
    this.insts = insts; this.prims = prims;
    const par = new Map();
    const find = (n) => { while (par.has(n)) n = par.get(n); return n; };
    for (const [a, b] of aliases) { const ra = find(a), rb = find(b); if (ra !== rb) { if (rb === 'VDD' || rb === 'GND') par.set(ra, rb); else par.set(rb, ra); } }
    this.rep = (n) => (n == null ? n : find(n));
    const R = this.rep, gates = [], diodes = [], ffs = [], drivers = new Map();
    this.delays = []; this.sources = {};
    const drive = (net, what) => { const k = R(net); if (drivers.has(k) && !(what === 'diode' && drivers.get(k) === 'diode')) throw new Error(`${k} has two drivers`); drivers.set(k, what); };
    for (const p of prims) {
      if (GATE[p.kind]) { gates.push({ cell: p.kind, ins: p.ins.map(R), out: R(p.out) }); drive(p.out, p.kind); }
      else if (p.kind === 'DIODE') { diodes.push({ row: R(p.ins[0]), col: R(p.out) }); drive(p.out, 'diode'); }
      else if (p.kind === 'FF' || p.kind === 'FFN') { ffs.push({ d: R(p.ins[0]), clk: R(p.ins[1]), clr: p.ins[2] ? R(p.ins[2]) : null, out: R(p.out), neg: p.kind === 'FFN' }); drive(p.out, 'ff'); }
      else if (p.kind === 'DELAY') { this.delays.push({ in: R(p.ins[0]), out: R(p.out) }); drive(p.out, 'delay'); }
      else if (SOURCES.has(p.kind)) { (this.sources[p.kind] || (this.sources[p.kind] = [])).push(p); drive(p.out, p.kind); }
    }
    this.counts = { gates: gates.length, diodes: diodes.length, ffs: ffs.length, drivers: prims.filter((p) => p.kind === 'DRIVER').length };
    const extra = new Set(Object.values(bind).flat().map(R));
    for (const p of prims) { p.ins.forEach((n) => extra.add(R(n))); if (p.out) extra.add(R(p.out)); }
    this.sim = new Sim({ cells: GATE, gates, diodes, ffs, extra: [...extra] });
    const srcNets = new Set(Object.values(this.sources).flat().map((p) => R(p.out)).concat(this.delays.map((d) => d.out)));
    const bound = new Set(Object.values(bind).flat().map(R));
    this.floating = this.sim.inputs.filter((n) => !srcNets.has(n) && !bound.has(n));
    this.sim.settleAll();   // gates fed only by constants get a value once
    this.keyNet = {};
    for (const p of this.sources.KEY || []) this.keyNet[p.key] = R(p.out);
    this.clocks = 0;
  }
  get(n) { return this.sim.get(this.rep(n)); }
  net(inst, local) { return this.rep(inst.n(local)); }
  word(nets) { let v = 0; for (let i = 0; i < nets.length; i++) { const b = this.get(nets[i]); if (b !== 0 && b !== 1) return null; v |= b << i; } return v; }
  set(obj) {
    const o = {}; for (const k in obj) o[this.rep(k)] = obj[k];
    this.sim.set(o); this.resolve();
  }
  resolve() {   // slow parts (the key debounce) change only after all the gates have settled
    for (let guard = 0; guard < 20; guard++) {
      let ch = false;
      for (const d of this.delays) { const v = this.sim.get(d.in); if (this.sim.get(d.out) !== v) { this.sim.set({ [d.out]: v }); ch = true; } }
      if (!ch) return;
    }
  }
  src(kind) { return this.rep(this.sources[kind][0].out); }
  powerOn() {
    const o = {};
    for (const list of Object.values(this.sources)) for (const p of list) o[this.rep(p.out)] = 0;
    for (const d of this.delays) o[d.out] = 0;
    o[this.src('POR')] = 1;
    this.sim.set(o); this.sim.settleAll(); this.resolve();
    this.set({ [this.src('POR')]: 0 });
    this.clocks = 0;
  }
  press(k) { const n = this.keyNet[k]; if (!n) throw new Error('no key ' + k); this.set({ [n]: 1 }); this.set({ [n]: 0 }); }
  run() { return this.get(this.src('RUNSW')) === 1; }
  setRun(on) { this.set({ [this.src('RUNSW')]: on ? 1 : 0 }); }
  clock() {
    const k = this.run() ? this.src('OSC') : this.src('STEPBTN');
    this.set({ [k]: 1 }); this.clocks++; this.set({ [k]: 0 });
  }
}
// handy views of the calculator's state
class Calculator extends Machine {
  constructor() {
    super('CALC');
    const t = this.top, at = (p, l) => this.rep(t.item(p).n(l));
    this.nets = {
      u: UN.map((l) => at('proc.ctl.upc', l)), A: range(4).map((i) => t.n('A' + i)), Q: range(4).map((i) => t.n('Q' + i)), B: range(4).map((i) => t.n('B' + i)),
      IN: range(4).map((i) => t.n('IN' + i)), seg: range(42).map((i) => t.n('seg' + i)),
    };
    this.powerOn();
  }
  row() { return this.word(this.nets.u); }
  display() {
    let s = '';
    for (let d = 0; d < 6; d++) {
      const on = SEGN.split('').filter((c, j) => this.get(this.nets.seg[d * 7 + j]) === 1).join('');
      s += SEGCHAR.has(on) ? SEGCHAR.get(on) : '?';
    }
    return s;
  }
}
// what the display should read for x op y
function expectedDisplay(x, op, y) {
  const num = (n) => (n >= 100 ? String(Math.floor(n / 100)) : ' ') + (n >= 10 ? String(Math.floor(n / 10) % 10) : ' ') + String(n % 10);
  if (op === '/') {
    if (y === 0) return 'Err   ';
    const q = Math.floor(x / y), r = x % y;
    return num(q) + 'r' + (r >= 10 ? '1' : ' ') + String(r % 10);
  }
  const v = op === '+' ? x + y : op === '-' ? x - y : x * y;
  if (v >= 0) return num(v) + '   ';
  const m = -v;
  return (m >= 10 ? '-' + String(Math.floor(m / 10)) : ' -') + String(m % 10) + '   ';
}
