/* Parts of this file are adapted from Rob Weinstein's HP-35 reconstruction "Patently Obvious"
   (gitlab.com/robweinstein/patently-obvious), released under the OpenBSD license:

   Copyright (c) 2022 Robert J. Weinstein

   Permission to use, copy, modify, and distribute this software for any purpose with or without fee is hereby
   granted, provided that the above copyright notice and this permission notice appear in all copies.

   THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING
   ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL,
   DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS,
   WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE
   OR PERFORMANCE OF THIS SOFTWARE. */
/* The real HP-35 (1972) at gate level, rebuilt from US patent 4,001,569 by way of Rob Weinstein's
   reconstruction of its chips (gitlab.com/robweinstein/patently-obvious, OpenBSD licence, (c) 2022 Robert J.
   Weinstein): the Control & Timing chip, three ROM chips, the Arithmetic & Register chip, the cathode and anode
   display drivers, and the keyboard matrix.  Everything is bit-serial: one bit per clock, 56 clocks per word,
   one instruction per word.  Storage bits are register cells ('FF': an edge-triggered cell, like the chips'
   dynamic MOS shift-register stages); the logic is gates and diodes.  hp35/model.py is the instruction-level
   reference; hp35/test_src.html checks this machine against it.
   The program in the ROMs is HP's own (ROM listing from the HP-35 community; see hp35/README in the build). */
const RN = (n, p) => range(n).map((i) => p + i);
if (!T.INC6) defInc(6);
if (!T.DEC4) def('DEC4', { title: '−1 counter', tier: 3, ports: [['U', 'in', 4], ['D', 'out', 4]],
  text: 'Subtracts 1: NOT, add 1, NOT again.',
  build(m) { for (let b = 0; b < 4; b++) m.g('i' + b, 'NOT', ['U' + b], 'un' + b); m.sub('inc', 'INC4', { U: 'un', I: 'p' }); for (let b = 0; b < 4; b++) m.g('o' + b, 'NOT', ['p' + b], 'D' + b); } });
// ---- small helpers used inside module builders (every module with cells has ports clk and clr_n)
function cell(m, name, d, q, neg) { m.g(name, neg ? 'FFN' : 'FF', [d, 'clk', 'clr_n'], q); }
function gor(m, name, ins, out) { orTree(m, ins, out, name); }
function gand(m, name, ins, out) {
  if (ins.length === 1) { m.g(name, 'BUF', ins, out); return; }
  if (ins.length <= 6) { m.g(name, 'AND' + ins.length, ins, out); return; }
  const mids = []; for (let i = 0; i < ins.length; i += 6) { const g = ins.slice(i, i + 6), o = `${name}_${i / 6}`; if (g.length === 1) mids.push(g[0]); else { m.g(`${name}${i / 6}`, 'AND' + g.length, g, o); mids.push(o); } }
  gand(m, name + 'x', mids, out);
}
function orTree(m, ins, out, name) {
  if (!ins.length) { m.alias(out, '0'); return; }
  if (ins.length === 1) { m.g(name, 'BUF', ins, out); return; }
  if (ins.length <= 6) { m.g(name, 'OR' + ins.length, ins, out); return; }
  const mids = [];
  for (let i = 0; i < ins.length; i += 6) { const g = ins.slice(i, i + 6); if (g.length === 1) { mids.push(g[0]); continue; } const o = `${name}_${i / 6}`; m.g(`${name}${i / 6}`, 'OR' + g.length, g, o); mids.push(o); }
  orTree(m, mids, out, name + 'x');
}
// sum of products: terms = [[a, b, ...], ...] -> out
function sop(m, name, terms, out) {
  const t = terms.map((ins, k) => { if (ins.length === 1) return ins[0]; const o = `${name}_t${k}`; gand(m, `${name}a${k}`, ins, o); return o; });
  gor(m, name + 'o', t, out);
}
// set/reset cell: q <- set ? 1 : (reset ? 0 : q)
function srcell(m, name, set, reset, q) {
  m.g(name + 'nr', 'NOT', [reset], name + '_nr'); m.g(name + 'h', 'AND2', [q, name + '_nr'], name + '_h');
  m.g(name + 'o', 'OR2', [set, name + '_h'], name + '_d'); cell(m, name, name + '_d', q);
}
// q <- en ? d : q
function encell(m, name, en, d, q) { m.sub(name, 'HOLDMUX', { a: d, b: q, s: en, y: name + '_d' }); cell(m, name + 'c', name + '_d', q); }
// literal of a bit pattern: v bit i -> 'x'+i or 'xn'+i
const lits = (p, n, v, pn = p + 'n') => range(n).map((i) => ((v >> i) & 1 ? p + i : pn + i));

for (let k = 6; k <= 10; k++) if (!T['MUX' + k]) def('MUX' + k, { title: `${k}-way selector`, tier: 2, ports: [['D', 'in', k], ['S', 'in', k], ['y', 'out']],
  text: `Picks one of ${k} inputs: an AND gate per input passes it while its select line is 1, and OR gates collect them.`,
  build(m) { for (let j = 0; j < k; j++) m.g('and' + j, 'AND2', ['D' + j, 'S' + j], 't' + j); orTree(m, range(k).map((j) => 't' + j), 'y', 'or'); } });
def('HOLDMUX', { title: 'Load or hold', tier: 2, ports: [['a', 'in'], ['b', 'in'], ['s', 'in'], ['y', 'out']],
  text: 'Gives the new value a while s is 1, otherwise the cell’s own value b, so the cell holds.',
  build(m) { m.g('n', 'NOT', ['s'], 'sn'); m.g('a1', 'AND2', ['a', 's'], 't1'); m.g('a2', 'AND2', ['b', 'sn'], 't2'); m.g('o', 'OR2', ['t1', 't2'], 'y'); } });
def('FADD', { title: 'Full adder', tier: 2, ports: [['x', 'in'], ['y', 'in'], ['ci', 'in'], ['s', 'out'], ['co', 'out']],
  text: 'Adds three bits: the sum is x XOR y XOR ci, the carry is 1 when at least two of them are 1.',
  build(m) { m.g('x1', 'XOR2', ['x', 'y'], 'p'); m.g('x2', 'XOR2', ['p', 'ci'], 's'); m.g('a1', 'AND2', ['x', 'y'], 'g1'); m.g('a2', 'AND2', ['p', 'ci'], 'g2'); m.g('o', 'OR2', ['g1', 'g2'], 'co'); } });

/* ================================================================ Control & Timing chip (16) */
def('SYSCOUNT', { title: 'System counter 42 and timing', tier: 3,
  ports: [['clk', 'in'], ['clr_n', 'in'], ['q', 'out', 6], ['qn', 'out', 6], ['T', 'out', 4, ['T1', 'T2', 'T3', 'T4']],
    ['bt', 'out', 11, ['b5', 'b14', 'b18', 'b26', 'b35', 'b45', 'b54', 'b55', 'b19_b26', 'stepaddr', 'SYNC']]],
  text: 'Counts the 56 bit times of a word: three bits count 0-1-3-6-5-2-4 (seven states, a shift register with XNOR feedback) and three count 0..7 in binary. Decoders pick out the bit times the chips act on, make SYNC (bits 45-54, while the instruction travels), and T1..T4 mark the four bits of each digit.',
  build(m) {
    m.g('fbx', 'XOR2', ['q2', 'q1'], 'fbx'); m.g('fb', 'NOT', ['fbx'], 'fb');
    cell(m, 'c0', 'fb', 'q0'); cell(m, 'c1', 'q0', 'q1'); cell(m, 'c2', 'q1', 'q2');
    m.g('e4', 'AND3', ['q2', 'qn1', 'qn0'], 'up');
    m.g('x3', 'XOR2', ['q3', 'up'], 'd3'); m.g('a4', 'AND2', ['up', 'q3'], 'u4'); m.g('x4', 'XOR2', ['q4', 'u4'], 'd4'); m.g('a5', 'AND2', ['u4', 'q4'], 'u5'); m.g('x5', 'XOR2', ['q5', 'u5'], 'd5');
    cell(m, 'c3', 'd3', 'q3'); cell(m, 'c4', 'd4', 'q4'); cell(m, 'c5', 'd5', 'q5');
    for (let i = 0; i < 6; i++) m.g('n' + i, 'NOT', ['q' + i], 'qn' + i);
    const eq = (v, out) => m.g('eq' + out, 'AND6', lits('q', 6, v), out);
    eq(0o74, 'at74'); m.g('t1o', 'OR2', ['T4', 'at74'], 'dT1'); cell(m, 'cT1', 'dT1', 'T1'); cell(m, 'cT2', 'T1', 'T2'); cell(m, 'cT3', 'T2', 'T3'); cell(m, 'cT4', 'T3', 'T4');
    for (const [v, b] of [[0o05, 'b5'], [0o14, 'b14'], [0o26, 'b18'], [0o35, 'b26'], [0o44, 'b35'], [0o63, 'b45'], [0o75, 'b54']]) { eq(v, 'is_' + b); cell(m, 'c_' + b, 'is_' + b, b); }
    cell(m, 'c_b55', 'b54', 'b55');
    eq(0o25, 'w19'); eq(0o32, 'w27'); srcell(m, 'win', 'w19', 'w27', 'b19_b26');
    eq(0o65, 's47'); eq(0o72, 's55'); srcell(m, 'stp', 's47', 's55', 'stepaddr');
    eq(0o63, 'y45'); srcell(m, 'syn', 'y45', 's55', 'SYNC');
  } });
def('KEYSCAN', { title: 'Keyboard scanner and key buffer 56', tier: 3,
  ports: [['q', 'in', 6], ['qn', 'in', 6], ['COL', 'in', 5, ['COL0', 'COL2', 'COL3', 'COL4', 'COL6']], ['TKR', 'in'], ['b35', 'in'], ['clk', 'in'], ['clr_n', 'in'],
    ['ROW', 'out', 8], ['kb0', 'out'], ['keyset', 'out']],
  text: 'The top three bits of the system counter drive one keyboard row at a time; the bottom three pick one column to look at. When a key is down, “key down” goes high at the moment its row and column are both selected, and the counter’s value at that moment is saved as the key code. Status bit 0 is set while a key is down.',
  build(m) {
    for (let r = 0; r < 8; r++) m.g('row' + r, 'AND3', lits('q', 6, r << 3).slice(3), 'ROW' + r);
    const col = { COL0: 0, COL2: 2, COL3: 3, COL4: 4, COL6: 6 };
    const terms = Object.entries(col).map(([c, v]) => [c].concat(lits('q', 3, v)));
    sop(m, 'kd', terms, 'keydown');
    cell(m, 'kdn', 'keydown', 'kdn', true);
    srcell(m, 'nk', 'kdn', 'b35', 'newkey');
    m.g('ks', 'AND2', ['newkey', 'b35'], 'keyset');
    m.g('ntk', 'NOT', ['TKR'], 'ntkr'); m.g('ld', 'AND2', ['ntkr', 'kdn'], 'load'); m.g('nl', 'NOR2', ['TKR', 'load'], 'hold');
    for (let i = 0; i < 6; i++) { m.sub('m' + i, 'MUX3', { D: [i < 5 ? 'kb' + (i + 1) : '0', 'q' + i, 'kb' + i], S: ['TKR', 'load', 'hold'], y: 'dk' + i }); cell(m, 'k' + i, 'dk' + i, 'kb' + i); }
  } });
def('SR28', { title: 'Address, return and status register (58, 60, 62)', tier: 3,
  ports: [['IS', 'in'], ['sum', 'in'], ['JSB', 'in'], ['sum2sr', 'in'], ['kb0', 'in'], ['abuf5', 'in'], ['TKR', 'in'], ['BRH', 'in'], ['RET', 'in'], ['b19_b26', 'in'], ['clk', 'in'], ['clr_n', 'in'],
    ['sr1', 'out'], ['IA', 'out']],
  text: 'One 28-bit shift register that goes round twice each word: the 8-bit ROM address, the 8-bit return address and the 12 status bits. The address flows through the adder each word and comes out one higher; a jump puts the address from the instruction in instead, keeping the old one (plus 1) as the return address. During bits 19-26 the address goes out to the ROMs on line Ia.',
  build(m) {
    sop(m, 'ia', [['kb0', 'TKR'], ['abuf5', 'BRH'], ['s9', 'RET'], ['s1', 'nTKR', 'nBRH', 'nRET']], 'iamux');
    for (const s of ['TKR', 'BRH', 'RET', 'JSB', 'sum2sr']) m.g('n' + s, 'NOT', [s], 'n' + s);
    sop(m, 'din', [['IS', 'JSB'], ['sum', 'sum2sr'], ['iamux', 'nJSB', 'nsum2sr']], 'd28');
    m.g('ia', 'AND2', ['iamux', 'b19_b26'], 'IA');
    m.sub('j8', 'HOLDMUX', { a: 'sum', b: 's9', s: 'JSB', y: 'd8' });
    for (let k = 1; k <= 28; k++) cell(m, 'r' + k, k === 28 ? 'd28' : k === 8 ? 'd8' : 's' + (k + 1), 's' + k);
    m.alias('sr1', 's1');
  } });
def('ABUF', { title: 'Address buffer 68', tier: 3, ports: [['IS', 'in'], ['SYNC', 'in'], ['clk', 'in'], ['clr_n', 'in'], ['abuf5', 'out']],
  text: 'Catches the last 8 bits of every instruction as it goes by and keeps them going round: if the instruction was a branch, this is where it goes to.',
  build(m) { m.sub('m', 'HOLDMUX', { a: 'IS', b: 'a1', s: 'SYNC', y: 'd8' }); for (let k = 1; k <= 8; k++) cell(m, 'r' + k, k === 8 ? 'd8' : 'a' + (k + 1), 'a' + k); m.alias('abuf5', 'a5'); } });
def('PTR44', { title: 'Pointer 44 and pointer word select', tier: 3,
  ports: [['sum', 'in'], ['IS', 'in'], ['PTI', 'in'], ['PTD', 'in'], ['SPT', 'in'], ['PTONLY', 'in'], ['UP2PT', 'in'], ['b54', 'in'], ['T3', 'in'], ['T4', 'in'], ['clk', 'in'], ['clr_n', 'in'],
    ['ptr1', 'out'], ['WSCT', 'out']],
  text: 'The 4-bit pointer picks one digit. Set, plus 1 and minus 1 go through the same serial adder as the address. For instructions working on “the pointer digit” or “digits up to the pointer”, a down-counter loaded from the pointer makes the word-select signal at the right digits.',
  build(m) {
    m.g('ns', 'NOT', ['sum'], 'nsum'); m.g('nh', 'NOR3', ['PTI', 'PTD', 'SPT'], 'keep');
    sop(m, 'dp', [['sum', 'PTI'], ['nsum', 'PTD'], ['IS', 'SPT'], ['p1', 'keep']], 'dp4');
    for (let k = 1; k <= 4; k++) cell(m, 'p' + k, k === 4 ? 'dp4' : 'p' + (k + 1), 'p' + k);
    m.alias('ptr1', 'p1');
    m.g('pw', 'OR2', ['PTONLY', 'UP2PT'], 'ptws'); m.g('ld', 'AND2', ['b54', 'ptws'], 'load');
    for (let i = 0; i < 4; i++) m.g('wn' + i, 'NOT', ['w' + i], 'wn' + i);
    m.g('z', 'AND4', ['wn0', 'wn1', 'wn2', 'wn3'], 'wzero'); m.g('f', 'AND4', ['w0', 'w1', 'w2', 'w3'], 'w15'); m.g('nf', 'NOT', ['w15'], 'nw15');
    m.g('dc', 'AND2', ['T3', 'nw15'], 'dec'); m.g('nl', 'NOT', ['load'], 'nload'); m.g('dd', 'AND2', ['dec', 'nload'], 'decn'); m.g('hh', 'NOR2', ['load', 'decn'], 'hold');
    m.sub('dm', 'DEC4', { U: ['w0', 'w1', 'w2', 'w3'], D: ['wd0', 'wd1', 'wd2', 'wd3'] });
    const src = ['p2', 'p3', 'p4', 'p1'];
    for (let i = 0; i < 4; i++) { m.sub('mw' + i, 'MUX3', { D: [src[i], 'wd' + i, 'w' + i], S: ['load', 'decn', 'hold'], y: 'dw' + i }); cell(m, 'cw' + i, 'dw' + i, 'w' + i); }
    m.g('l0', 'AND2', ['b54', 'UP2PT'], 'dl0'); cell(m, 'cl0', 'dl0', 'ld_dig0');
    m.sub('rq', 'HOLDMUX', { a: 'ptws', b: 'ws_req', s: 'b54', y: 'drq' }); cell(m, 'crq', 'drq', 'ws_req');
    m.g('cz', 'AND2', ['T3', 'wzero'], 'dclr'); cell(m, 'ccz', 'dclr', 'clr_ws');
    m.g('sz', 'AND2', ['T4', 'wzero'], 'set0'); m.g('so', 'OR2', ['set0', 'ld_dig0'], 'setw');
    srcell(m, 'wo', 'setw', 'clr_ws', 'ws_out');
    cell(m, 'coe', 'ws_req', 'ws_oe'); m.g('o', 'AND2', ['ws_oe', 'ws_out'], 'WSCT');
  } });
def('ADDSUB64', { title: 'Adder/subtractor 64', tier: 3,
  ports: [['sr1', 'in'], ['ptr1', 'in'], ['keyset', 'in'], ['SST', 'in'], ['RST', 'in'], ['IST', 'in'], ['JSB', 'in'], ['stepaddr', 'in'], ['PTI', 'in'], ['PTD', 'in'], ['clk', 'in'], ['clr_n', 'in'],
    ['sum', 'out'], ['co', 'out'], ['sum2sr', 'out']],
  text: 'One full adder, used bit by bit: it adds 1 to the ROM address every word, adds or subtracts 1 for the pointer, and sets, clears or reads a status bit as it goes past (adding the bit to its own complement always gives 1, to itself always 0).',
  build(m) {
    m.g('ms', 'OR3', ['stepaddr', 'PTI', 'PTD'], 'makesum'); cell(m, 'mr', 'makesum', 'makesum_r');
    m.g('cs', 'OR4', ['keyset', 'SST', 'RST', 'IST'], 'chgstat');
    m.g('nj', 'NOT', ['JSB'], 'njsb'); m.g('sa', 'AND2', ['njsb', 'stepaddr'], 'step2'); m.g('s2', 'OR2', ['chgstat', 'step2'], 'sum2sr');
    m.g('sx', 'OR2', ['chgstat', 'stepaddr'], 'sr2x'); m.g('nmr', 'NOT', ['makesum_r'], 'nmsr'); m.g('o2y', 'AND2', ['makesum', 'nmsr'], 'one2y');
    m.g('sny', 'OR2', ['keyset', 'SST'], 'srn2y'); m.g('sy', 'OR2', ['RST', 'IST'], 'sr2y'); m.g('cc', 'AND2', ['makesum', 'makesum_r'], 'co2ci');
    m.g('np', 'NOT', ['ptr1'], 'nptr1'); m.g('nsr', 'NOT', ['sr1'], 'nsr1');
    sop(m, 'x', [['sr1', 'sr2x'], ['ptr1', 'PTI'], ['nptr1', 'PTD']], 'x_in');
    sop(m, 'y', [['one2y'], ['nsr1', 'srn2y'], ['sr1', 'sr2y']], 'y_in');
    sop(m, 'c', [['sr1', 'IST'], ['cor', 'co2ci']], 'c_in');
    m.sub('fa', 'FADD', { x: 'x_in', y: 'y_in', ci: 'c_in', s: 'sum', co: 'co' });
    cell(m, 'cr', 'co', 'cor');
  } });
def('CARRY66', { title: 'Carry flip-flop 66', tier: 3,
  ports: [['CARRY', 'in'], ['WS', 'in'], ['T4', 'in'], ['IST', 'in'], ['co', 'in'], ['IPTS', 'in'], ['IPTR', 'in'], ['ARITHW', 'in'], ['ISTW', 'in'], ['b18', 'in'], ['b55', 'in'], ['clk', 'in'], ['clr_n', 'in'], ['CARRY_FF', 'out']],
  text: 'The one flag “branch if no carry” looks at. An arithmetic instruction leaves the carry (or borrow) out of the last digit of its field here; testing a status bit or the pointer puts the answer here; every other instruction clears it.',
  build(m) {
    for (const [d, q] of [['ARITHW', 'arith_cyc'], ['IPT', 'ipt_cyc'], ['ISTW', 'ist_cyc']]) { if (d === 'IPT') m.g('ip', 'OR2', ['IPTS', 'IPTR'], 'IPT'); m.sub('h' + q, 'HOLDMUX', { a: d, b: q, s: 'b55', y: 'd' + q }); cell(m, 'c' + q, 'd' + q, q); }
    m.g('nc', 'NOT', ['CARRY'], 'ncarry'); m.g('nco', 'NOT', ['co'], 'nco');
    sop(m, 'set', [['CARRY', 'WS', 'T4', 'arith_cyc'], ['IST', 'co'], ['IPTS', 'b18']], 'cset');
    m.g('any', 'OR3', ['arith_cyc', 'ipt_cyc', 'ist_cyc'], 'held'); m.g('nh', 'NOT', ['held'], 'nheld');
    sop(m, 'rst', [['ncarry', 'WS', 'T4', 'arith_cyc'], ['IST', 'nco'], ['IPTR', 'b18'], ['b55', 'nheld']], 'crst');
    srcell(m, 'cf', 'cset', 'crst', 'CARRY_FF');
  } });
def('STQ', { title: 'Status bit counter', tier: 3, ports: [['IS', 'in'], ['SYNC', 'in'], ['STDECN', 'in'], ['clk', 'in'], ['clr_n', 'in'], ['stqzero', 'out']],
  text: 'Catches the status bit number from the instruction and counts it down to 0, so the controller knows when that status bit is passing through the adder.',
  build(m) {
    m.sub('dec', 'DEC4', { U: ['s0', 's1', 's2', 's3'], D: ['sd0', 'sd1', 'sd2', 'sd3'] });
    m.g('ns', 'NOT', ['SYNC'], 'nsync'); m.g('dn', 'AND2', ['nsync', 'STDECN'], 'down'); m.g('h', 'NOR2', ['SYNC', 'down'], 'hold');
    for (let i = 0; i < 4; i++) { m.sub('m' + i, 'MUX3', { D: [i === 3 ? 'IS' : 's' + (i + 1), 'sd' + i, 's' + i], S: ['SYNC', 'down', 'hold'], y: 'd' + i }); cell(m, 'c' + i, 'd' + i, 's' + i); }
    m.g('z', 'NOR4', ['s0', 's1', 's2', 's3'], 'stqzero');
  } });
// the microprogrammed controller: [state, [ [condition literals], next state ], ...], output lines
const MPC = [
  ['sIdle', [[['b45', 'IS'], 's1x'], [['b45', '!IS'], 's0x'], [['!b45'], 'sIdle']]],
  ['s0x', [[['IS'], 's01x'], [['!IS'], 's00x']]], ['s00x', [[['IS'], 's001x'], [['!IS'], 's000x']]],
  ['s001x', [[['IS'], 's0011x'], [['!IS'], 's0010x']]], ['s000x', [[['IS'], 's0001x'], [['!IS'], 's0000x']]],
  ['s0000x', [[['IS'], 'sType6'], [['!IS'], 'sNop']]], ['sNop', [[['b18'], 'sAddrOut'], [['!b18'], 'sNop']]],
  ['sAddrOut', [[['b26'], 'sIdle'], [['!b26'], 'sAddrOut']]],
  ['s1x', [[['IS'], 'sBrhWait'], [['!IS'], 'sJsb']]], ['sJsb', [[['b54'], 'sJsbWait'], [['!b54'], 'sJsb']]],
  ['sJsbWait', [[['b18'], 'sAddrOut'], [['!b18'], 'sJsbWait']]],
  ['sBrhWait', [[['b18', 'CARRY_FF'], 'sAddrOut'], [['b18', '!CARRY_FF'], 'sBrhOut'], [['!b18'], 'sBrhWait']]],
  ['sBrhOut', [[['b26'], 'sIdle'], [['!b26'], 'sBrhOut']]],
  ['s01x', [[['IS'], 'sArithWait'], [['!IS'], 's010x']]], ['s010x', [[['IS'], 'sArithWait'], [['!IS'], 's0100x']]],
  ['s0100x', [[['IS'], 'sArithWP'], [['!IS'], 'sArithP']]], ['sArithP', [[['b54'], 'sArithWait'], [['!b54'], 'sArithP']]],
  ['sArithWP', [[['b54'], 'sArithWait'], [['!b54'], 'sArithWP']]], ['sArithWait', [[['b18'], 'sAddrOut'], [['!b18'], 'sArithWait']]],
  ['s0010x', [[['IS'], 's00101x'], [['!IS'], 's00100x']]], ['s00100x', [[['IS'], 'sRst'], [['!IS'], 'sSst']]],
  ['sSst', [[['b5'], 'sSstDecr'], [['!b5'], 'sSst']]], ['sSstDecr', [[['stqzero'], 'sSstThis'], [['!stqzero'], 'sSstDecr']]],
  ['sSstThis', [[['b18'], 'sAddrOut'], [['!b18'], 'sStDone']]],
  ['sRst', [[['b5'], 'sRstDecr'], [['!b5'], 'sRst']]], ['sRstDecr', [[['stqzero'], 'sRstThis'], [['!stqzero'], 'sRstDecr']]],
  ['sRstThis', [[['b18'], 'sAddrOut'], [['!b18'], 'sStDone']]],
  ['s00101x', [[['IS'], 'sCst'], [['!IS'], 'sIst']]], ['sIst', [[['b5'], 'sIstDecr'], [['!b5'], 'sIst']]],
  ['sIstDecr', [[['stqzero'], 'sIstThis'], [['!stqzero'], 'sIstDecr']]], ['sIstThis', [[['b18'], 'sAddrOut'], [['!b18'], 'sStDone']]],
  ['sStDone', [[['b18'], 'sAddrOut'], [['!b18'], 'sStDone']]],
  ['sCst', [[['b5'], 'sCstDecr'], [['!b5'], 'sCst']]], ['sCstDecr', [[['stqzero'], 'sCstThis'], [['!stqzero'], 'sCstDecr']]],
  ['sCstThis', [[['b18'], 'sAddrOut'], [['!b18'], 'sCstThis']]],
  ['s0011x', [[['IS'], 's00111x'], [['!IS'], 's00110x']]], ['s00110x', [[['IS'], 'sIpt'], [['!IS'], 'sSpt']]],
  ['sSpt', [[['b54'], 'sSptDone'], [['!b54'], 'sSpt']]], ['sSptDone', [[['b18'], 'sAddrOut'], [['!b18'], 'sSptDone']]],
  ['sIpt', [[['eqp', 'b54'], 'sIptSetC'], [['eqp', '!b54'], 'sIpt'], [['!eqp'], 'sIptRstC']]],
  ['sIptSetC', [[['b18'], 'sAddrOut'], [['!b18'], 'sIptSetC']]], ['sIptRstC', [[['b18'], 'sAddrOut'], [['!b18'], 'sIptRstC']]],
  ['s00111x', [[['IS'], 'sPti'], [['!IS'], 'sPtd']]], ['sPtd', [[['b14'], 'sPtdNow'], [['!b14'], 'sPtd']]],
  ['sPtdNow', [[['b18'], 'sAddrOut'], [['!b18'], 'sPtdNow']]], ['sPti', [[['b14'], 'sPtiNow'], [['!b14'], 'sPti']]],
  ['sPtiNow', [[['b18'], 'sAddrOut'], [['!b18'], 'sPtiNow']]],
  ['s0001x', [[['IS'], 's00011x'], [['!IS'], 'sType5Wait']]], ['s00011x', [[['IS'], 'sType5Wait'], [['!IS'], 'sLdc']]],
  ['sLdc', [[['b54'], 'sPtd'], [['!b54'], 'sLdc']]], ['sType5Wait', [[['b18'], 'sAddrOut'], [['!b18'], 'sType5Wait']]],
  ['sType6', [[['IS'], 's000011x'], [['!IS'], 's000010x']]], ['s000010x', [[['IS'], 's0000101x'], [['!IS'], 'sRomSel']]],
  ['sRomSel', [[['b18'], 'sAddrOut'], [['!b18'], 'sRomSel']]], ['s0000101x', [[['IS'], 'sKey'], [['!IS'], 'sExtKey']]],
  ['sExtKey', [[['b18'], 'sAddrOut'], [['!b18'], 'sExtKey']]], ['sKey', [[['b18'], 'sKeyOut'], [['!b18'], 'sKey']]],
  ['sKeyOut', [[['b26'], 'sIdle'], [['!b26'], 'sKeyOut']]],
  ['s000011x', [[['IS'], 'sDataStore'], [['!IS'], 'sRet']]], ['sRet', [[['b18'], 'sRetOut'], [['!b18'], 'sRet']]],
  ['sRetOut', [[['b26'], 'sIdle'], [['!b26'], 'sRetOut']]], ['sDataStore', [[['b18'], 'sAddrOut'], [['!b18'], 'sDataStore']]],
];
const MPCOUT = { JSB: ['sJsb'], BRH: ['sBrhOut'], PTONLY: ['sArithP', 'sLdc'], UP2PT: ['sArithWP'], ARITHW: ['sArithWait'], ISTW: ['sIst'],
  STDECN: ['sSstDecr', 'sRstDecr', 'sIstDecr', 'sCstDecr'], SST: ['sSstThis'], RST: ['sRstThis', 'sCstThis'], IST: ['sIstThis'], SPT: ['sSpt'],
  IPTR: ['sIptRstC'], IPTS: ['sIptSetC'], PTD: ['sPtdNow'], PTI: ['sPtiNow'], TKR: ['sKeyOut'], RET: ['sRetOut'] };
const MPCO = Object.keys(MPCOUT);
def('MPC46', { title: 'Microprogrammed controller 46', tier: 3,
  ports: [['qual', 'in', 12, ['IS', 'b5', 'b14', 'b18', 'b26', 'b35', 'b45', 'b54', 'b55', 'CARRY_FF', 'stqzero', 'eqp']], ['clk', 'in'], ['clr_n', 'in'], ['ctl', 'out', MPCO.length, MPCO]],
  text: 'The chip’s own little controller, a state machine with one cell per state (HP used a 58-word control ROM; Rob Weinstein worked out its states from the patent’s timing). It reads each instruction bit by bit as it arrives on Is, decides its type, waits for the right bit times, and lights the control lines: jump, branch, set/clear/test status, set/test/step the pointer, keys, return.',
  build(m) {
    for (const q of ['IS', 'b5', 'b14', 'b18', 'b26', 'b45', 'b54', 'CARRY_FF', 'stqzero', 'eqp']) m.g('n_' + q, 'NOT', [q], 'n' + q);
    const into = {};
    MPC.forEach(([s, tr]) => tr.forEach(([conds, to], k) => {
      const ins = [s === 'sIdle' ? 'sIdle' : s].concat(conds.map((c) => (c[0] === '!' ? 'n' + c.slice(1) : c)));
      const o = `t_${s}_${k}`; gand(m, `a_${s}_${k}`, ins, o); (into[to] || (into[to] = [])).push(o);
    }));
    for (const [s] of MPC) {
      gor(m, 'o_' + s, into[s] || [], 'n_' + s);
      if (s === 'sIdle') { m.g('i_idle', 'NOT', ['n_sIdle'], 'nidle_d'); cell(m, 'c_sIdle', 'nidle_d', 'nIdleQ'); m.g('q_idle', 'NOT', ['nIdleQ'], 'sIdle'); }   // power-on: idle (stored inverted)
      else cell(m, 'c_' + s, 'n_' + s, s);
    }
    for (const [o, ss] of Object.entries(MPCOUT)) gor(m, 'out_' + o, ss, o);
  } });
def('CT16', { title: 'Control & Timing chip', tier: 5,
  ports: [['IS', 'in'], ['CARRY', 'in'], ['WS', 'in'], ['COL', 'in', 5, ['COL0', 'COL2', 'COL3', 'COL4', 'COL6']], ['clk', 'in'], ['clr_n', 'in'],
    ['IA', 'out'], ['WSCT', 'out'], ['SYNC', 'out'], ['ROW', 'out', 8]],
  text: 'One of the HP-35’s five chips: it counts the bit times, scans the keyboard, holds the ROM address (adding 1 each word, or jumping), the return address, the 12 status bits and the pointer, and runs the controller that reads each instruction as it arrives.',
  build(m) {
    m.sub('cnt', 'SYSCOUNT', { clk: 'clk', clr_n: 'clr_n', q: 'q', qn: 'qn', T: ['T1', 'T2', 'T3', 'T4'], bt: ['b5', 'b14', 'b18', 'b26', 'b35', 'b45', 'b54', 'b55', 'b19_b26', 'stepaddr', 'SYNC'] });
    m.sub('keys', 'KEYSCAN', { q: 'q', qn: 'qn', COL: ['COL0', 'COL2', 'COL3', 'COL4', 'COL6'], TKR: 'TKR', b35: 'b35', clk: 'clk', clr_n: 'clr_n', ROW: 'ROW', kb0: 'kb0', keyset: 'keyset' });
    m.sub('sr', 'SR28', { IS: 'IS', sum: 'sum', JSB: 'JSB', sum2sr: 'sum2sr', kb0: 'kb0', abuf5: 'abuf5', TKR: 'TKR', BRH: 'BRH', RET: 'RET', b19_b26: 'b19_b26', clk: 'clk', clr_n: 'clr_n', sr1: 'sr1', IA: 'IA' });
    m.sub('abuf', 'ABUF', { IS: 'IS', SYNC: 'SYNC', clk: 'clk', clr_n: 'clr_n', abuf5: 'abuf5' });
    m.sub('ptr', 'PTR44', { sum: 'sum', IS: 'IS', PTI: 'PTI', PTD: 'PTD', SPT: 'SPT', PTONLY: 'PTONLY', UP2PT: 'UP2PT', b54: 'b54', T3: 'T3', T4: 'T4', clk: 'clk', clr_n: 'clr_n', ptr1: 'ptr1', WSCT: 'WSCT' });
    m.sub('add', 'ADDSUB64', { sr1: 'sr1', ptr1: 'ptr1', keyset: 'keyset', SST: 'SST', RST: 'RST', IST: 'IST', JSB: 'JSB', stepaddr: 'stepaddr', PTI: 'PTI', PTD: 'PTD', clk: 'clk', clr_n: 'clr_n', sum: 'sum', co: 'co', sum2sr: 'sum2sr' });
    m.sub('cf', 'CARRY66', { CARRY: 'CARRY', WS: 'WS', T4: 'T4', IST: 'IST', co: 'co', IPTS: 'IPTS', IPTR: 'IPTR', ARITHW: 'ARITHW', ISTW: 'ISTW', b18: 'b18', b55: 'b55', clk: 'clk', clr_n: 'clr_n', CARRY_FF: 'CARRY_FF' });
    m.sub('stq', 'STQ', { IS: 'IS', SYNC: 'SYNC', STDECN: 'STDECN', clk: 'clk', clr_n: 'clr_n', stqzero: 'stqzero' });
    m.g('eqx', 'XOR2', ['IS', 'ptr1'], 'neqp'); m.g('eqp', 'NOT', ['neqp'], 'eqp');
    m.sub('mpc', 'MPC46', { qual: ['IS', 'b5', 'b14', 'b18', 'b26', 'b35', 'b45', 'b54', 'b55', 'CARRY_FF', 'stqzero', 'eqp'], clk: 'clk', clr_n: 'clr_n', ctl: MPCO });
  } });

/* ================================================================ ROM chips (18) */
const ROMDATA = [0, 1, 2].map((n) => ROMWORDS.slice(n * 256, n * 256 + 256));
const BLR = (b, c) => `bl${b}_${c}`;
// The array is four blocks, so the board can draw it as the grid it is: the diode matrix gets its 16 word lines from
// the decoder as inputs (rows across) and hands its bit lines to the column selector (columns down).
def('ROWDEC16', { title: 'Word-line decoder', tier: 3, ports: [['A', 'in', 4], ['WL', 'out', 16]],
  text: 'The top four address bits light one of 16 word lines: an AND gate per line watches for its pattern of bits, with NOT gates supplying the 0s.',
  build(m) { for (let i = 0; i < 4; i++) m.g('n' + i, 'NOT', ['A' + i], 'An' + i); for (let r = 0; r < 16; r++) m.g('w' + r, 'AND4', lits('A', 4, r, 'An'), 'WL' + r); } });
def('COLDEC16', { title: 'Column decoder', tier: 3, ports: [['A', 'in', 4], ['CS', 'out', 16]],
  text: 'The bottom four address bits pick one of 16 columns, the same column in each of the 10 bits.',
  build(m) { for (let i = 0; i < 4; i++) m.g('n' + i, 'NOT', ['A' + i], 'An' + i); for (let c = 0; c < 16; c++) m.g('c' + c, 'AND4', lits('A', 4, c, 'An'), 'CS' + c); } });
for (const n of [0, 1, 2]) {
  const used = new Set(); ROMDATA[n].forEach((w, a) => { for (let b = 0; b < 10; b++) if ((w >> b) & 1) used.add(BLR(b, a & 15)); });
  const bls = []; for (let b = 0; b < 10; b++) for (let c = 0; c < 16; c++) if (used.has(BLR(b, c))) bls.push(BLR(b, c));
  def('DIODEARRAY' + n, { title: `ROM ${n} diode array`, tier: 3, ports: [['WL', 'in', 16], ['BL', 'out', bls.length, bls]],
    text: `The program itself: 256 instructions of 10 bits, written as diodes. Each of the 16 word lines crosses 10 × 16 bit lines; a diode where a 1 is stored passes the lit word line onto its bit line, and the others stay at 0 through their pull-downs.`,
    build(m) {
      ROMDATA[n].forEach((w, a) => { for (let b = 0; b < 10; b++) if ((w >> b) & 1) m.g(`d${a}_${b}`, 'DIODE', ['WL' + (a >> 4)], BLR(b, a & 15), { addr: a, bit: b }); });
      for (const bl of bls) m.g('pd_' + bl, 'PULLDOWN', [bl], null);
    } });
  def('COLMUX' + n, { title: 'Column selector', tier: 3, ports: [['BL', 'in', bls.length, bls], ['CS', 'in', 16], ['I', 'out', 10]],
    text: 'For each of the 10 instruction bits, a 16-way selector picks the bit line of the chosen column: an AND gate per column passes its bit line while that column is selected, and a diode from each AND joins them onto the bit’s output line (a pull-down holds it at 0 otherwise). One row of the board per bit.',
    build(m) {
      for (let b = 0; b < 10; b++) {
        let any = false;
        for (let c = 0; c < 16; c++) if (used.has(BLR(b, c))) { m.g(`s${b}_${c}`, 'AND2', [BLR(b, c), 'CS' + c], `t${b}_${c}`); m.g(`z${b}_${c}`, 'DIODE', [`t${b}_${c}`], 'I' + b); any = true; }
        if (any) m.g('pd' + b, 'PULLDOWN', ['I' + b], null); else m.alias('I' + b, '0');
      }
    } });
  def('ROMARRAY' + n, { title: 'ROM ' + n + ' array', tier: 4, ports: [['A', 'in', 8], ['I', 'out', 10]],
    text: `The program: 256 instructions of 10 bits, as diodes. The top four address bits light one of 16 word lines; each crosses 10 × 16 bit lines and a diode where a 1 is stored lights its bit line; the bottom four address bits pick one of 16 bit lines for each of the 10 bits.`,
    build(m) {
      m.sub('rows', 'ROWDEC16', { A: [4, 5, 6, 7].map((i) => 'A' + i), WL: 'WL' });
      m.sub('cols', 'COLDEC16', { A: RN(4, 'A'), CS: 'CS' });
      m.sub('diodes', 'DIODEARRAY' + n, { WL: 'WL', BL: bls });
      m.sub('colmux', 'COLMUX' + n, { BL: bls, CS: 'CS', I: 'I' });
    } });
  def('ROM' + n, { title: `ROM chip ${n}`, tier: 5,
    ports: [['IA', 'in'], ['SYNC', 'in'], ['ISB', 'in'], ['clk', 'in'], ['clr_n', 'in'], ['ISO', 'out'], ['WSO', 'out']],
    text: `One of three ROM chips (HP part 1818-00xx), 256 words each. Each keeps its own count of the 56 bit times, takes the address serially off line Ia in bits 19-26, reads its word at bit 43 and sends it out bit by bit on Is in bits 45-54 — if it is the active ROM. A “select ROM” instruction hands over to another chip. It also makes the word-select timing for the fields of arithmetic instructions (exponent, mantissa, sign, whole word).${n === 0 ? ' ROM 0 is the active one at power-on.' : ''}`,
    build(m) {
      cell(m, 'sy', 'SYNC', 'syncr'); m.g('ns', 'NOT', ['SYNC'], 'nsync'); m.g('fe', 'AND2', ['nsync', 'syncr'], 'syncfe');
      m.sub('inc', 'INC6', { U: RN(6, 'bn'), I: RN(6, 'bi') });
      for (let i = 0; i < 6; i++) m.g('bnn' + i, 'NOT', ['bn' + i], 'bnn' + i);
      const eqb = (v, out) => m.g('e' + out, 'AND6', lits('bn', 6, v, 'bnn'), out);
      eqb(55, 'at55'); m.g('nf', 'NOT', ['syncfe'], 'nsfe'); m.g('w', 'NOR2', ['syncfe', 'at55'], 'count');
      for (let i = 0; i < 6; i++) { m.g('ca' + i, 'AND2', ['bi' + i, 'count'], 'bc' + i); if (i === 0) m.g('cb0', 'OR2', ['bc0', 'syncfe'], 'bd0'); else m.alias('bd' + i, 'bc' + i); cell(m, 'b' + i, 'bd' + i, 'bn' + i); }
      for (const [v, b] of [[11, 'b11'], [43, 'b43'], [50, 'b50'], [54, 'b54']]) { eqb(v, 'at' + v); cell(m, 'c' + b, 'at' + v, b); }
      cell(m, 'cb44', 'b43', 'b44'); cell(m, 'cb55', 'b54', 'b55');
      eqb(19, 'at19'); eqb(27, 'at27'); srcell(m, 'ao', 'at19', 'at27', 'areg_open');
      for (let k = 0; k < 8; k++) encell(m, 'ar' + k, 'areg_open', k === 7 ? 'IA' : 'ar' + (k + 1), 'ar' + k);
      m.sub('arr', 'ROMARRAY' + n, { A: RN(8, 'ar'), I: RN(10, 'rw') });
      // instruction register 76: load at b43 (active), shift in from the bus during SYNC
      m.g('ld', 'AND2', ['b43', 'active'], 'load'); m.g('nl', 'NOT', ['load'], 'nload'); m.g('sh', 'AND2', ['SYNC', 'nload'], 'shift'); m.g('hd', 'NOR2', ['load', 'shift'], 'hold');
      m.g('na', 'NOT', ['active'], 'inact'); m.g('ii', 'AND2', ['ISB', 'inact'], 'isi');
      for (let k = 0; k < 10; k++) { m.sub('im' + k, 'MUX3', { D: ['rw' + k, k === 9 ? 'isi' : 'ir' + (k + 1), 'ir' + k], S: ['load', 'shift', 'hold'], y: 'id' + k }); cell(m, 'ic' + k, 'id' + k, 'ir' + k); }
      m.g('io', 'AND2', ['SYNC', 'ir0'], 'isd'); m.g('io2', 'OR2', ['isd', 'b11'], 'is_out'); m.g('iso', 'AND2', ['active', 'is_out'], 'ISO');
      for (let k = 0; k < 10; k++) m.g('irn' + k, 'NOT', ['ir' + k], 'irn' + k);
      gand(m, 'rs', lits('ir', 7, 0b0010000, 'irn'), 'romsel');
      m.g('tr', 'AND3', lits('ir', 10, n << 7, 'irn').slice(7), 'this_rom');
      // ROE flip-flop 70 (master / slave).  ROM 0 starts active: its two cells are stored inverted.
      const inv = n === 0;
      m.g('nsl', 'NOT', ['slave'], 'nslave'); m.g('sel', 'AND2', ['romsel', 'this_rom'], 'pick'); m.g('nrs', 'NOT', ['romsel'], 'nromsel');
      m.g('m55a', 'AND3', ['b55', 'nslave', 'pick'], 'mset55'); m.g('m44', 'AND3', ['b44', 'slave', 'romsel'], 'mclr44');
      m.g('m55b', 'AND3', ['b55', 'nslave', 'nromsel'], 'mclr55a'); m.g('nt', 'NOT', ['this_rom'], 'nthis'); m.g('m55c', 'AND3', ['b55', 'nslave', 'nthis'], 'mclr55b');
      m.g('mc', 'OR3', ['mclr44', 'mclr55a', 'mclr55b'], 'mclr'); m.g('m44s', 'AND3', ['b44', 'slave', 'nromsel'], 'mset44'); m.g('mso', 'OR2', ['mset55', 'mset44'], 'mset');
      m.g('sl55', 'AND2', ['b55', 'slave'], 'scopy'); m.g('ss', 'AND2', ['scopy', 'master'], 'sset1'); m.g('ss2', 'OR2', ['sset1', 'mset55'], 'sset');
      m.g('nm', 'NOT', ['master'], 'nmaster'); m.g('sc', 'AND2', ['scopy', 'nmaster'], 'sclr1'); m.g('sc2', 'OR2', ['sclr1', 'mclr55a'], 'sclr2'); m.g('sc3', 'OR2', ['sclr2', 'mclr55b'], 'sclr');
      if (!inv) { srcell(m, 'mst', 'mset', 'mclr', 'master'); srcell(m, 'slv', 'sset', 'sclr', 'slave'); }
      else { srcell(m, 'mst', 'mclr', 'mset', 'nmq'); m.g('mq', 'NOT', ['nmq'], 'master'); srcell(m, 'slv', 'sclr', 'sset', 'nsq'); m.g('sq', 'NOT', ['nsq'], 'slave'); }
      m.alias('active', 'slave');
      // word select register 80 and decoder 82
      cell(m, 'r1', 'ir0', 'isr1'); cell(m, 'r2', 'isr1', 'isr2'); cell(m, 'r3', 'isr2', 'isr3'); cell(m, 'r4', 'isr3', 'isr4'); cell(m, 'r5', 'isr4', 'isr5');
      m.g('n5', 'NOT', ['isr5'], 'nisr5'); m.g('o23', 'OR2', ['isr3', 'isr2'], 'rws'); m.g('wq', 'AND3', ['nisr5', 'isr4', 'rws'], 'wsrq_in');
      encell(m, 'wsrq', 'b50', 'wsrq_in', 'wsrq'); encell(m, 'wc2', 'b50', 'isr1', 'wc2'); encell(m, 'wc1', 'b50', 'isr2', 'wc1'); encell(m, 'wc0', 'b50', 'isr3', 'wc0');
      encell(m, 'wrq', 'b54', 'wsrq', 'ws_req'); for (let i = 0; i < 3; i++) encell(m, 'wcd' + i, 'b54', 'wc' + i, 'wcode' + i);
      for (let i = 0; i < 3; i++) m.g('wcn' + i, 'NOT', ['wcode' + i], 'wcn' + i);
      const FIELDS = [[0b010, 0, 2], [0b110, 2, 2], [0b001, 3, 12], [0b101, 3, 13], [0b011, 0, 13], [0b111, 13, 13]];   // ws_code: [begin digit, end digit]
      const sets = [], clrs = [];
      FIELDS.forEach(([code, b, e], k) => {
        m.g('f' + k, 'AND3', lits('wcode', 3, code, 'wcn'), 'fl' + k);
        gand(m, 'fs' + k, ['fl' + k].concat(lits('bn', 6, b * 4, 'bnn')), 'fsb' + k); sets.push('fsb' + k);
        gand(m, 'fe' + k, ['fl' + k].concat(lits('bn', 6, e * 4 + 3, 'bnn')), 'feb' + k); clrs.push('feb' + k);
      });
      gor(m, 'st', sets, 'set_ws'); gor(m, 'cl', clrs, 'clr_wsd'); cell(m, 'cw', 'clr_wsd', 'clr_ws');
      srcell(m, 'wso', 'set_ws', 'clr_ws', 'ws_out'); cell(m, 'woe', 'ws_req', 'ws_oe');
      m.g('wo', 'AND3', ['active', 'ws_oe', 'ws_out'], 'WSO');
    } });
}

/* ================================================================ Arithmetic & Register chip (20) */
// instruction decoder 92: what each operation does.  For each control line: default, and per operation a value
// '1', '0', 'WS' (during the field), 'nWS' (outside it) or 'dsn1' (in the field but not its first digit)
const ARDEF = { a2a: 1, b2b: 1, c2c: 1, d2d: 1, e2e: 1, f2f: 1, m2m: 1 };
const ARLINES = ['sub', 'cin', 'a2x', 'c2x', 'b2y', 'c2y', 'a2a', 'b2a', 'c2a', 'd2a', 'res2a', 'hld2a', 'sra', 'a2hld', 's22hld', 'b2b', 'a2b', 'c2b', 'srb',
  'c2c', 'con2c', 'a2c', 'b2c', 'd2c', 'm2c', 'res2c', 'src', 'd2d', 'c2d', 'e2d', 'e2e', 'd2e', 'f2e', 'f2f', 'c2f', 'e2f', 'm2m', 'c2m', 'dspt', 'dspn'];
const RESA = { a2a: 'nWS', res2a: 'WS', s22hld: '1' }, RESC = { c2c: 'nWS', res2c: 'WS' };
const AROPS = {   // type 2, by isreg[9:5]
  0b10111: { a2a: 'nWS' }, 0b00001: { b2b: 'nWS' }, 0b00110: { c2c: 'nWS' },
  0b01001: { b2b: 'nWS', a2b: 'WS' }, 0b00100: { c2c: 'nWS', b2c: 'WS' }, 0b01100: { a2a: 'nWS', c2a: 'WS' },
  0b11001: { a2a: 'nWS', b2a: 'WS', b2b: 'nWS', a2b: 'WS' }, 0b10001: { b2b: 'nWS', c2b: 'WS', c2c: 'nWS', b2c: 'WS' }, 0b11101: { a2a: 'nWS', c2a: 'WS', c2c: 'nWS', a2c: 'WS' },
  0b01110: { a2x: 'WS', c2y: 'WS', ...RESC }, 0b01010: { sub: '1', a2x: 'WS', c2y: 'WS', ...RESC }, 0b11100: { a2x: 'WS', b2y: 'WS', ...RESA },
  0b11000: { sub: '1', a2x: 'WS', b2y: 'WS', ...RESA }, 0b11110: { a2x: 'WS', c2y: 'WS', ...RESA }, 0b11010: { sub: '1', a2x: 'WS', c2y: 'WS', ...RESA },
  0b10101: { c2x: 'WS', c2y: 'WS', ...RESC },
  0b00000: { sub: '1', b2y: 'WS' }, 0b01101: { sub: '1', c2y: 'WS' }, 0b00010: { sub: '1', a2x: 'WS', c2y: 'WS' }, 0b10000: { sub: '1', a2x: 'WS', b2y: 'WS' },
  0b10011: { sub: '1', cin: '1', a2x: 'WS' }, 0b00011: { sub: '1', cin: '1', c2x: 'WS' },
  0b00101: { sub: '1', c2y: 'WS', ...RESC }, 0b00111: { sub: '1', cin: '1', c2y: 'WS', ...RESC },
  0b11111: { cin: '1', a2x: 'WS', ...RESA }, 0b01111: { cin: '1', c2x: 'WS', ...RESC }, 0b11011: { sub: '1', cin: '1', a2x: 'WS', ...RESA }, 0b01011: { sub: '1', cin: '1', c2x: 'WS', ...RESC },
  0b10110: { a2a: 'nWS', sra: 'dsn1' }, 0b10100: { b2b: 'nWS', srb: 'dsn1' }, 0b10010: { c2c: 'nWS', src: 'dsn1' }, 0b01000: { a2a: 'nWS', hld2a: 'dsn1', a2hld: 'WS' },
};
const AR5 = {     // type 5, I9..I7 with I6 I5 = 01
  0b000: { dspt: '1' }, 0b100: { dspn: '1' }, 0b001: { m2m: '0', c2m: '1', c2c: '0', m2c: '1' }, 0b101: { c2c: '0', m2c: '1' },
  0b010: { d2d: '0', c2d: '1', e2e: '0', d2e: '1', f2f: '0', e2f: '1' }, 0b011: { e2e: '0', f2e: '1', d2d: '0', e2d: '1', a2a: '0', d2a: '1' },
  0b110: { f2f: '0', c2f: '1', e2e: '0', f2e: '1', d2d: '0', e2d: '1', c2c: '0', d2c: '1' }, 0b111: { a2a: '0', b2b: '0', c2c: '0', d2d: '0', e2e: '0', f2f: '0', m2m: '0' },
};
def('ARTIME', { title: 'Digit timing and word select edges', tier: 3, ports: [['SYNC', 'in'], ['WS', 'in'], ['clk', 'in'], ['clr_n', 'in'],
    ['t', 'out', 4, ['t1', 't2', 't3', 't4']], ['START', 'out'], ['syncfe', 'out'], ['syncr', 'out'], ['ws1', 'out'], ['dsn1', 'out']],
  text: 'Restarts T1..T4 when SYNC ends (the start of a word), and finds the first bit and the first digit of the word-select field: the carry goes in at the first bit, and shifts need to know the first digit.',
  build(m) {
    cell(m, 'sy', 'SYNC', 'syncr'); m.g('ns', 'NOT', ['SYNC'], 'nsync'); m.g('fe', 'AND2', ['nsync', 'syncr'], 'syncfe'); cell(m, 'st', 'syncfe', 'START');
    m.g('t1o', 'OR2', ['syncfe', 't4'], 'd1'); m.g('nfe', 'NOT', ['syncfe'], 'nsfe');
    cell(m, 'c1', 'd1', 't1'); for (const [a, b] of [['t1', 't2'], ['t2', 't3'], ['t3', 't4']]) { m.g('a' + b, 'AND2', [a, 'nsfe'], 'd' + b); cell(m, 'c' + b, 'd' + b, b); }
    cell(m, 'wr', 'WS', 'wsr'); m.g('nw', 'NOT', ['wsr'], 'nwsr'); m.g('o', 'OR2', ['nwsr', 'START'], 'edge'); m.g('w1', 'AND2', ['WS', 'edge'], 'ws1');
    cell(m, 'w2', 'ws1', 'ws2'); cell(m, 'w3', 'ws2', 'ws3'); cell(m, 'w4', 'ws3', 'ws4'); m.g('d', 'OR4', ['ws1', 'ws2', 'ws3', 'ws4'], 'ds1');
    m.g('nd', 'NOT', ['ds1'], 'nds1'); m.g('dn', 'AND2', ['WS', 'nds1'], 'dsn1');
  } });
def('ISREG90', { title: 'Is buffer 91 and register 90', tier: 3, ports: [['IS', 'in'], ['syncfe', 'in'], ['clk', 'in'], ['clr_n', 'in'], ['ir', 'out', 6, RN(6, 'ir').map((x, i) => 'ir' + (i + 4))], ['ty2', 'out'], ['ty5', 'out']],
  text: 'Catches every instruction as it passes on Is. At the end of the word it keeps the top six bits and notes whether it is an arithmetic instruction (ends in 10) or a data/display one (ends in 1000) — the only two kinds this chip obeys.',
  build(m) {
    for (let k = 0; k < 10; k++) cell(m, 'b' + k, k === 9 ? 'IS' : 'ib' + (k + 1), 'ib' + k);
    for (let k = 0; k < 4; k++) m.g('n' + k, 'NOT', ['ib' + k], 'ibn' + k);
    m.g('t2', 'AND2', ['ib1', 'ibn0'], 't2d'); m.g('t5', 'AND4', ['ib3', 'ibn2', 'ibn1', 'ibn0'], 't5d');
    for (let k = 4; k < 10; k++) encell(m, 'r' + k, 'syncfe', 'ib' + k, 'ir' + k);
    encell(m, 'rt2', 'syncfe', 't2d', 'ty2'); encell(m, 'rt5', 'syncfe', 't5d', 'ty5');
  } });
def('IDEC92', { title: 'Instruction decoder 92', tier: 3,
  ports: [['ir', 'in', 6, RN(6, 'ir').map((x, i) => 'ir' + (i + 4))], ['ty2', 'in'], ['ty5', 'in'], ['WS', 'in'], ['dsn1', 'in'], ['ctl', 'out', ARLINES.length, ARLINES]],
  text: 'Turns the instruction into the chip’s control lines: which register feeds the adder’s two inputs, add or subtract, and what each register takes in at its top during the field (its own bits going round, another register, the adder, 0). Outside the field every register just goes round.',
  build(m) {
    for (let k = 4; k < 10; k++) m.g('n' + k, 'NOT', ['ir' + k], 'irn' + k);
    m.g('nws', 'NOT', ['WS'], 'nWS');
    const lines = [];
    for (const [op, spec] of Object.entries(AROPS)) { const ln = 'op' + Number(op).toString(2).padStart(5, '0'); m.g('d' + ln, 'AND6', ['ty2'].concat(range(5).map((i) => ((op >> i) & 1 ? 'ir' : 'irn') + (5 + i))), ln); lines.push([ln, spec]); }
    m.g('ldc', 'AND3', ['ty5', 'irn5', 'ir4'], 'ldc'); lines.push(['ldc', { c2c: 'nWS', con2c: 'WS' }]);
    for (const [k, spec] of Object.entries(AR5)) { const ln = 't5_' + k; m.g('d' + ln, 'AND6', ['ty5', 'irn6', 'ir5'].concat(range(3).map((i) => ((k >> i) & 1 ? 'ir' : 'irn') + (7 + i))), ln); lines.push([ln, spec]); }
    const val = (ln, v) => (v === '1' ? [ln] : v === 'WS' ? [ln, 'WS'] : v === 'nWS' ? [ln, 'nWS'] : v === 'dsn1' ? [ln, 'dsn1'] : null);
    for (const o of ARLINES) {
      const terms = [], overr = [];
      for (const [ln, spec] of lines) if (spec[o] != null) { overr.push(ln); const t = val(ln, spec[o]); if (t) terms.push(t); }
      if (ARDEF[o]) { gor(m, 'ov_' + o, overr, 'ov_' + o); m.g('df_' + o, 'NOT', ['ov_' + o], 'df_' + o); terms.push(['df_' + o]); }
      sop(m, 'l_' + o, terms, o);
    }
  } });
def('SADD84', { title: 'Serial decimal adder 84', tier: 3,
  ports: [['X', 'in'], ['Y', 'in'], ['cin', 'in'], ['first', 'in'], ['sub', 'in'], ['t', 'in', 4, ['t1', 't2', 't3', 't4']], ['clk', 'in'], ['clr_n', 'in'], ['sum1', 'out'], ['sum2', 'out'], ['use2', 'out'], ['carry', 'out']],
  text: 'Adds two decimal numbers one bit at a time. The first full adder makes the plain binary sum; the second adds 6 (0110, one bit per T-time) alongside, in case the digit comes out over 9. At the fourth bit of each digit it decides: if the first adder carried (or the sum is over 9), the corrected sum is used and a carry goes on to the next digit. Subtracting complements X going in and the sum coming out.',
  build(m) {
    m.g('xs', 'XOR2', ['X', 'sub'], 'xx'); m.g('ns', 'NOT', ['sub'], 'nsub'); m.g('nt1', 'NOT', ['t1'], 'nt1');
    m.g('c2a', 'AND3', ['co2r', 't1', 'nsub'], 'c2t'); m.g('c1o', 'OR2', ['co1r', 'c2t'], 'cprev');
    m.sub('cm', 'HOLDMUX', { a: 'cin', b: 'cprev', s: 'first', y: 'ci1' });
    m.sub('fa1', 'FADD', { x: 'xx', y: 'Y', ci: 'ci1', s: 's1', co: 'co1' });
    m.g('y2', 'OR2', ['t2', 't3'], 'y6'); m.g('c2', 'AND2', ['co2r', 'nt1'], 'ci2');
    m.sub('fa2', 'FADD', { x: 's1', y: 'y6', ci: 'ci2', s: 's2', co: 'co2' });
    cell(m, 'r1', 'co1', 'co1r'); cell(m, 'r2', 'co2', 'co2r');
    m.g('o1', 'XOR2', ['s1', 'sub'], 'sum1'); m.g('o2', 'XOR2', ['s2', 'sub'], 'sum2');
    m.g('cc', 'OR2', ['co1', 'co2'], 'c12'); m.sub('cs', 'HOLDMUX', { a: 'co1', b: 'c12', s: 'sub', y: 'cpick' }); m.g('ct', 'AND2', ['t4', 'cpick'], 'carry'); m.alias('use2', 'carry');
  } });
// the seven registers: [name, bit-56 sources [signal, control], extras]
def('AREG', { title: 'Register A (with holding register 86)', tier: 3,
  ports: [['ctl', 'in', 10, ['a2a', 'b2a', 'c2a', 'd2a', 'res2a', 'hld2a', 'sra', 'a2hld', 's22hld', 'use2']], ['b1', 'in'], ['c1', 'in'], ['d1', 'in'], ['sum1', 'in'], ['sum2', 'in'], ['clk', 'in'], ['clr_n', 'in'], ['a', 'out', 56, RN(56, 'a').map((x, i) => 'a' + (i + 1))]],
  text: '56 cells in a ring (14 digits of 4 bits), going round one bit per clock, plus a 4-bit holding register: the adder’s corrected digit waits there until the adder knows whether it is needed, and shift-left uses it to delay the number by one digit.',
  build(m) {
    m.g('nu', 'NOT', ['use2'], 'nuse2'); m.g('rs', 'AND2', ['use2', 'res2a'], 'fix'); m.g('nf', 'NOT', ['fix'], 'nfix');
    sop(m, 'h60', [['a1', 'a2hld'], ['sum2', 's22hld']], 'd60');
    sop(m, 'i56', [['a1', 'a2a'], ['b1', 'b2a'], ['c1', 'c2a'], ['d1', 'd2a'], ['sum1', 'nuse2', 'res2a'], ['sum2', 'use2', 'res2a'], ['a57', 'hld2a']], 'd56');
    for (const [k, h] of [[55, 60], [54, 59], [53, 58]]) sop(m, 'i' + k, [['a' + (k + 1), 'nfix'], ['a' + h, 'fix']], 'd' + k);
    m.g('nsr', 'NOT', ['sra'], 'nsra'); sop(m, 'i52', [['a53', 'nsra'], ['a1', 'sra']], 'd52');
    for (let k = 1; k <= 60; k++) cell(m, 'r' + k, [60, 56, 55, 54, 53, 52].includes(k) ? 'd' + k : 'a' + (k + 1), 'a' + k);
  } });
def('CREG', { title: 'Register C = X (with holding register)', tier: 3,
  ports: [['ctl', 'in', 10, ['c2c', 'con2c', 'a2c', 'b2c', 'd2c', 'm2c', 'res2c', 'src', 'use2', 't4']], ['K', 'in', 4, ['k6', 'k7', 'k8', 'k9']], ['a1', 'in'], ['b1', 'in'], ['d1', 'in'], ['m1', 'in'], ['sum1', 'in'], ['sum2', 'in'], ['clk', 'in'], ['clr_n', 'in'], ['c', 'out', 56, RN(56, 'c').map((x, i) => 'c' + (i + 1))]],
  text: 'The X register, the number you see. Like A it has a 4-bit holding register for the adder’s corrected digit. “Load constant” puts four bits from the instruction into it at the pointer’s digit — that is how π and the other constants get in.',
  build(m) {
    m.g('rs', 'AND2', ['use2', 'res2c'], 'fix'); m.g('nf', 'NOT', ['fix'], 'nfix'); m.g('nu', 'NOT', ['use2'], 'nuse2'); m.g('lc', 'AND2', ['con2c', 't4'], 'ldk');
    sop(m, 'i56', [['c1', 'c2c'], ['k9', 'ldk'], ['a1', 'a2c'], ['b1', 'b2c'], ['d1', 'd2c'], ['m1', 'm2c'], ['sum1', 'nuse2', 'res2c'], ['sum2', 'use2', 'res2c']], 'd56');
    for (const [k, h, kk] of [[55, 60, 'k8'], [54, 59, 'k7'], [53, 58, 'k6']]) sop(m, 'i' + k, [['c' + (k + 1), 'nfix'], ['c' + h, 'fix'], [kk, 'ldk']], 'd' + k);
    m.g('nsr', 'NOT', ['src'], 'nsrc'); sop(m, 'i52', [['c53', 'nsrc'], ['c1', 'src']], 'd52');
    for (let k = 1; k <= 60; k++) cell(m, 'r' + k, k === 60 ? 'sum2' : [56, 55, 54, 53, 52].includes(k) ? 'd' + k : 'c' + (k + 1), 'c' + k);
  } });
for (const [R, title, srcs, sr] of [['B', 'Register B (display mask)', [['b2b', 'b1'], ['a2b', 'a1'], ['c2b', 'c1']], 'srb'],
  ['D', 'Register D = Y', [['d2d', 'd1'], ['c2d', 'c1'], ['e2d', 'e1']], null], ['E', 'Register E = Z', [['e2e', 'e1'], ['d2e', 'd1'], ['f2e', 'f1']], null],
  ['F', 'Register F = T', [['f2f', 'f1'], ['c2f', 'c1'], ['e2f', 'e1']], null], ['M', 'Register M (memory)', [['m2m', 'm1'], ['c2m', 'c1']], null]]) {
  const r = R.toLowerCase(), ins = [...new Set(srcs.map(([, s]) => s).filter((s) => s !== r + '1'))];
  def(R + 'REG', { title, tier: 3,
    ports: [['ctl', 'in', srcs.length + (sr ? 1 : 0), srcs.map(([c]) => c).concat(sr ? [sr] : [])], ...ins.map((s) => [s, 'in']), ['clk', 'in'], ['clr_n', 'in'], [r, 'out', 56, RN(56, r).map((x, i) => r + (i + 1))]],
    text: `56 cells in a ring, going round one bit per clock. What enters at the top is picked by the instruction decoder: its own bits going round, or another register’s.${sr ? ' Shift right takes a short cut four cells down.' : ''}`,
    build(m) {
      sop(m, 'i56', srcs.map(([c, s]) => [s, c]), 'nx56');
      if (sr) { m.g('nsr', 'NOT', [sr], 'nsr'); sop(m, 'i52', [[r + '53', 'nsr'], [r + '1', sr]], 'nx52'); }
      for (let k = 1; k <= 56; k++) cell(m, 'r' + k, k === 56 ? 'nx56' : sr && k === 52 ? 'nx52' : r + (k + 1), r + k);
    } });
}
const SEG7 = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', 14: 'g' };
def('DISPDEC94', { title: 'Display buffer 96 and decoder 94', tier: 3,
  ports: [['a1', 'in'], ['a56_54', 'in', 3, ['a54', 'a55', 'a56']], ['b1', 'in'], ['IS', 'in'], ['SYNC', 'in'], ['syncr', 'in'], ['syncfe', 'in'], ['dspt', 'in'], ['dspn', 'in'], ['t', 'in', 4, ['t1', 't2', 't3', 't4']], ['clk', 'in'], ['clr_n', 'in'],
    ['out', 'out', 5, ['A', 'B', 'C', 'D', 'E']]],
  text: 'At the fourth bit of each digit the digit of register A goes into the display buffer — or 1111 (blank) if register B has 8 or 9 there or the display is off, or a minus sign in the two sign positions. The decoder turns it into seven segments, and to save pins and power they go out on five lines, A to E, one quarter of the digit time at a time.',
  build(m) {
    m.g('tg', 'AND2', ['syncfe', 'dspt'], 'tog'); m.g('of', 'AND2', ['syncfe', 'dspn'], 'off'); m.g('nof', 'NOT', ['off'], 'noff');
    m.g('x', 'XOR2', ['dff', 'tog'], 'dtog'); m.g('d', 'AND2', ['dtog', 'noff'], 'dffd'); cell(m, 'df', 'dffd', 'dff');
    m.g('pa', 'AND2', ['b1', 'dff'], 'dpd'); encell(m, 'dp', 't2', 'dpd', 'dp');
    m.g('nd', 'NOT', ['dff'], 'ndff'); m.g('bl', 'OR2', ['b1', 'ndff'], 'blank');
    m.g('ns', 'NOT', ['SYNC'], 'nsync'); m.g('so', 'OR2', ['IS', 'syncr'], 'sgt'); m.g('sg', 'AND2', ['nsync', 'sgt'], 'signpos');
    m.g('n55', 'NOT', ['a55'], 'na55'); m.g('n56', 'NOT', ['a56'], 'na56'); m.g('n9', 'AND4', ['a1', 'na56', 'na55', 'a54'], 'nine');
    m.g('nb', 'NOT', ['blank'], 'nblank'); m.g('nsp', 'NOT', ['signpos'], 'nsignpos'); m.g('dg', 'AND2', ['nblank', 'nsignpos'], 'digit');
    m.g('sm', 'AND3', ['nblank', 'signpos', 'nine'], 'minus');
    // buffer bits: 1111 blank; 1110 minus; else the digit (bit0 = a54 ... bit3 = a1)
    const src = ['a54', 'a55', 'a56', 'a1'];
    m.g('or_b', 'OR2', ['blank', 'signpos'], 'notdig'); m.g('nn9', 'NOT', ['nine'], 'nnine'); m.g('sb', 'AND2', ['signpos', 'nnine'], 'signblank');
    m.g('o1', 'OR2', ['blank', 'signblank'], 'all1');
    for (let i = 0; i < 4; i++) {
      m.g('dv' + i, 'AND2', [src[i], 'digit'], 'dv' + i);
      if (i === 0) m.g('bo' + i, 'OR2', ['dv0', 'all1'], 'bd0'); else m.g('bo' + i, 'OR3', ['dv' + i, 'all1', 'minus'], 'bd' + i);
      encell(m, 'db' + i, 't4', 'bd' + i, 'q' + i);
    }
    for (let i = 0; i < 4; i++) m.g('qn' + i, 'NOT', ['q' + i], 'qn' + i);
    for (const v of Object.keys(SEG7)) m.g('v' + v, 'AND4', lits('q', 4, +v), 'v' + v);
    for (const s of 'abcdefg') { const ds = Object.entries(SEG7).filter(([, g]) => g.includes(s)).map(([v]) => 'v' + v); gor(m, 's_' + s, ds, 'seg_' + s); }
    // time-share: A: a@T1,T2  B: b@T2,T3, dp@T4  C: c always  D: e@T1, d@T2  E: g@T1, f@T2, dp@T4
    m.g('t12', 'OR2', ['t1', 't2'], 't12'); m.g('t23', 'OR2', ['t2', 't3'], 't23');
    m.g('ma', 'AND2', ['seg_a', 't12'], 'mA');
    sop(m, 'mb', [['seg_b', 't23'], ['dp', 't4']], 'mB');
    m.alias('mC', 'seg_c');
    sop(m, 'md', [['seg_e', 't1'], ['seg_d', 't2']], 'mD');
    sop(m, 'me', [['seg_g', 't1'], ['seg_f', 't2'], ['dp', 't4']], 'mE');
    for (const L of 'ABCDE') cell(m, 'o' + L, 'm' + L, L);
  } });
def('AR20', { title: 'Arithmetic & Register chip', tier: 5,
  ports: [['IS', 'in'], ['WS', 'in'], ['SYNC', 'in'], ['clk', 'in'], ['clr_n', 'in'], ['out', 'out', 5, ['A', 'B', 'C', 'D', 'E']], ['START', 'out'], ['CARRY', 'out']],
  text: 'The HP-35’s number chip: seven 14-digit registers (A, B, C = X, D = Y, E = Z, F = T, M = memory) that go round one bit per clock, a serial decimal adder, the instruction decoder for the arithmetic and data instructions, and the display decoder.',
  build(m) {
    m.sub('tim', 'ARTIME', { SYNC: 'SYNC', WS: 'WS', clk: 'clk', clr_n: 'clr_n', t: ['t1', 't2', 't3', 't4'], START: 'START', syncfe: 'syncfe', syncr: 'syncr', ws1: 'ws1', dsn1: 'dsn1' });
    m.sub('isr', 'ISREG90', { IS: 'IS', syncfe: 'syncfe', clk: 'clk', clr_n: 'clr_n', ir: RN(6, 'ir').map((x, i) => 'ir' + (i + 4)), ty2: 'ty2', ty5: 'ty5' });
    m.sub('dec', 'IDEC92', { ir: RN(6, 'ir').map((x, i) => 'ir' + (i + 4)), ty2: 'ty2', ty5: 'ty5', WS: 'WS', dsn1: 'dsn1', ctl: ARLINES });
    m.sub('rega', 'AREG', { ctl: ['a2a', 'b2a', 'c2a', 'd2a', 'res2a', 'hld2a', 'sra', 'a2hld', 's22hld', 'use2'], b1: 'b1', c1: 'c1', d1: 'd1', sum1: 'sum1', sum2: 'sum2', clk: 'clk', clr_n: 'clr_n', a: RN(56, 'a').map((x, i) => 'a' + (i + 1)) });
    m.sub('regb', 'BREG', { ctl: ['b2b', 'a2b', 'c2b', 'srb'], a1: 'a1', c1: 'c1', clk: 'clk', clr_n: 'clr_n', b: RN(56, 'b').map((x, i) => 'b' + (i + 1)) });
    m.sub('regc', 'CREG', { ctl: ['c2c', 'con2c', 'a2c', 'b2c', 'd2c', 'm2c', 'res2c', 'src', 'use2', 't4'], K: ['ir6', 'ir7', 'ir8', 'ir9'], a1: 'a1', b1: 'b1', d1: 'd1', m1: 'm1', sum1: 'sum1', sum2: 'sum2', clk: 'clk', clr_n: 'clr_n', c: RN(56, 'c').map((x, i) => 'c' + (i + 1)) });
    m.sub('regd', 'DREG', { ctl: ['d2d', 'c2d', 'e2d'], c1: 'c1', e1: 'e1', clk: 'clk', clr_n: 'clr_n', d: RN(56, 'd').map((x, i) => 'd' + (i + 1)) });
    m.sub('rege', 'EREG', { ctl: ['e2e', 'd2e', 'f2e'], d1: 'd1', f1: 'f1', clk: 'clk', clr_n: 'clr_n', e: RN(56, 'e').map((x, i) => 'e' + (i + 1)) });
    m.sub('regf', 'FREG', { ctl: ['f2f', 'c2f', 'e2f'], c1: 'c1', e1: 'e1', clk: 'clk', clr_n: 'clr_n', f: RN(56, 'f').map((x, i) => 'f' + (i + 1)) });
    m.sub('regm', 'MREG', { ctl: ['m2m', 'c2m'], c1: 'c1', clk: 'clk', clr_n: 'clr_n', m: RN(56, 'm').map((x, i) => 'm' + (i + 1)) });
    sop(m, 'xin', [['a1', 'a2x'], ['c1', 'c2x']], 'X'); sop(m, 'yin', [['b1', 'b2y'], ['c1', 'c2y']], 'Y');
    m.sub('add', 'SADD84', { X: 'X', Y: 'Y', cin: 'cin', first: 'ws1', sub: 'sub', t: ['t1', 't2', 't3', 't4'], clk: 'clk', clr_n: 'clr_n', sum1: 'sum1', sum2: 'sum2', use2: 'use2', carry: 'CARRY' });
    m.sub('disp', 'DISPDEC94', { a1: 'a1', a56_54: ['a54', 'a55', 'a56'], b1: 'b1', IS: 'IS', SYNC: 'SYNC', syncr: 'syncr', syncfe: 'syncfe', dspt: 'dspt', dspn: 'dspn', t: ['t1', 't2', 't3', 't4'], clk: 'clk', clr_n: 'clr_n', out: ['A', 'B', 'C', 'D', 'E'] });
  } });

/* ================================================================ keyboard, display, clock, the calculator */
const KEYPOS = { pow: [0, 6], log: [0, 4], ln: [0, 3], exp: [0, 2], clr: [0, 0], sqrt: [5, 6], arc: [5, 4], sin: [5, 3], cos: [5, 2], tan: [5, 0],
  inv: [1, 6], xy: [1, 4], rdn: [1, 3], sto: [1, 2], rcl: [1, 0], enter: [7, 6], chs: [7, 3], eex: [7, 2], clx: [7, 0],
  '-': [6, 6], 7: [6, 4], 8: [6, 3], 9: [6, 2], '+': [2, 6], 4: [2, 4], 5: [2, 3], 6: [2, 2], '*': [3, 6], 1: [3, 4], 2: [3, 3], 3: [3, 2], '/': [4, 6], 0: [4, 4], '.': [4, 3], pi: [4, 2] };
const COLN = { 0: 'COL0', 2: 'COL2', 3: 'COL3', 4: 'COL4', 6: 'COL6' };
def('KEYBOARD', { title: 'Keyboard', tier: 4, ports: [['ROW', 'in', 8], ['COL', 'out', 5, ['COL0', 'COL2', 'COL3', 'COL4', 'COL6']]],
  text: '35 keys in a matrix of 8 rows by 5 columns. A pressed key joins its row to its column: when the scanner drives that row, the key’s column goes high.',
  build(m) {
    for (const [k, [r, c]] of Object.entries(KEYPOS)) { const nm = String(k).replace(/\W/g, (ch) => ({ '-': 'minus', '+': 'plus', '*': 'times', '/': 'div', '.': 'dot' }[ch])); m.g('sw_' + nm, 'KEY', [], 'k_' + nm, { key: String(k) }); m.g('a_' + nm, 'AND2', ['ROW' + r, 'k_' + nm], 'x_' + nm); m.g('d_' + nm, 'DIODE', ['x_' + nm], COLN[c]); }
    for (const c of Object.values(COLN)) m.g('pd_' + c, 'PULLDOWN', [c], null);
  } });
def('ANODE14', { title: 'Anode driver', tier: 3, ports: [['in', 'in', 5, ['A', 'B', 'C', 'D', 'E']], ['clk', 'in'], ['clr_n', 'in'], ['seg', 'out', 8, ['sa', 'sb', 'sc', 'sd', 'se', 'sf', 'sg', 'sdp']], ['x4', 'out']],
  text: 'Turns the five time-shared lines back into seven segments and a point. It keeps its own count of the four quarter-times of a digit, put right whenever B and D are on together (only possible in the second quarter). In the HP-35 each segment line pulses current through an inductor so no power is wasted in resistors; here each pulse is one gate.',
  build(m) {
    m.g('bd', 'AND2', ['B', 'D'], 'sync'); m.g('ns', 'NOT', ['sync'], 'nsync'); m.g('nn', 'NOR4', ['x1', 'x2', 'x3', 'x4'], 'none');
    m.g('o1', 'OR2', ['x4', 'none'], 'w1'); m.g('a1', 'AND2', ['nsync', 'w1'], 'dx1'); m.g('a2', 'AND2', ['nsync', 'x1'], 'dx2');
    m.g('a3', 'AND2', ['nsync', 'x2'], 'w3'); m.g('o3', 'OR2', ['sync', 'w3'], 'dx3'); m.g('a4', 'AND2', ['nsync', 'x3'], 'dx4');
    for (const k of [1, 2, 3, 4]) cell(m, 'c' + k, 'dx' + k, 'x' + k);
    m.g('x12', 'OR2', ['x1', 'x2'], 'x12'); m.g('x23', 'OR2', ['x2', 'x3'], 'x23');
    m.g('e', 'AND2', ['D', 'x1'], 'se'); m.g('g', 'AND2', ['E', 'x1'], 'sg'); m.g('c', 'AND2', ['C', 'x12'], 'sc'); m.g('a', 'AND2', ['A', 'x12'], 'sa');
    m.g('d', 'AND2', ['D', 'x2'], 'sd'); m.g('f', 'AND2', ['E', 'x2'], 'sf'); m.g('b', 'AND2', ['B', 'x23'], 'sb'); m.g('p', 'AND2', ['E', 'x4'], 'sdp');
  } });
def('CATHODE14', { title: 'Cathode driver', tier: 3, ports: [['START', 'in'], ['x4', 'in'], ['sdp', 'in'], ['clk', 'in'], ['clr_n', 'in'], ['SEL', 'out', 15]],
  text: 'Selects one of the 15 display positions at a time: the sign first at the start of each word, then from the right-hand digit leftwards, one step per digit and one more for the decimal point, which has a position of its own. Only one position is ever lit; they take turns fast enough to look steady.',
  build(m) {
    const prev = (i) => (i === 0 ? 'O14' : i === 14 ? '0' : 'O' + (i - 1)), prev2 = (i) => (i === 0 ? '0' : i === 1 ? 'O14' : i === 14 ? '0' : 'O' + (i - 2));
    m.g('ns', 'NOT', ['START'], 'nstart'); m.g('np', 'NOT', ['sdp'], 'nsdp');
    m.g('a1', 'AND3', ['x4', 'nsdp', 'nstart'], 'adv1'); m.g('a2', 'AND3', ['x4', 'sdp', 'nstart'], 'adv2'); m.g('h', 'NOR3', ['START', 'adv1', 'adv2'], 'hold');
    for (let i = 0; i < 15; i++) {
      m.sub('m' + i, 'MUX4', { D: [i === 14 ? '1' : '0', prev(i), prev2(i), 'O' + i], S: ['START', 'adv1', 'adv2', 'hold'], y: 'dO' + i }); cell(m, 'c' + i, 'dO' + i, 'O' + i);
      sop(m, 's' + i, [['O' + i, 'nsdp']].concat(i === 14 ? [] : [[prev(i), 'sdp']]), 'SEL' + i);
    }
  } });
def('LEDS15', { title: 'LED display', tier: 3, ports: [['SEL', 'in', 15], ['seg', 'in', 8, ['sa', 'sb', 'sc', 'sd', 'se', 'sf', 'sg', 'sdp']]],
  text: 'Fifteen 7-segment LED digits with points, behind tiny magnifying lenses in the real one. A segment lights when its position is selected and its segment line is driven.',
  build(m) {
    for (let i = 14; i >= 0; i--) {
      const segs = ['sa', 'sb', 'sc', 'sd', 'se', 'sf', 'sg', 'sdp'].map((s, j) => { m.g(`l${i}_${j}`, 'AND2', ['SEL' + i, s], `p${i}_${j}`); return `p${i}_${j}`; });
      m.g('led' + i, 'LED7', segs, null, { digit: 14 - i });
    }
  } });
def('DISPUNIT', { title: 'Output display unit 14', tier: 4, ports: [['in', 'in', 5, ['A', 'B', 'C', 'D', 'E']], ['START', 'in'], ['clk', 'in'], ['clr_n', 'in']],
  text: 'The display board: the anode driver (segments), the cathode driver (which position), and fifteen LED digits, multiplexed.',
  build(m) {
    m.sub('anode', 'ANODE14', { in: ['A', 'B', 'C', 'D', 'E'], clk: 'clk', clr_n: 'clr_n', seg: ['sa', 'sb', 'sc', 'sd', 'se', 'sf', 'sg', 'sdp'], x4: 'x4' });
    m.sub('cathode', 'CATHODE14', { START: 'START', x4: 'x4', sdp: 'sdp', clk: 'clk', clr_n: 'clr_n', SEL: 'SEL' });
    m.sub('leds', 'LEDS15', { SEL: 'SEL', seg: ['sa', 'sb', 'sc', 'sd', 'se', 'sf', 'sg', 'sdp'] });
  } });
def('HPCLOCK', { title: 'Clock and power-on', tier: 4, ports: [['clk', 'out'], ['clr_n', 'out']],
  text: 'The clock (in the HP-35 the anode driver divides a crystal-less oscillator down to two clock phases, about 200,000 bits a second). RUN takes the oscillator, STEP one press per clock. Power-on clears every cell, so the program starts at ROM 0, address 0.',
  build(m) {
    m.g('osc', 'OSC', [], 'osc'); m.g('run', 'RUNSW', [], 'run'); m.g('step', 'STEPBTN', [], 'step'); m.g('por', 'POR', [], 'pwo');
    m.g('nr', 'NOT', ['run'], 'run_n'); m.sub('sel', 'MUX2', { D: ['osc', 'step'], S: ['run', 'run_n'], y: 'clk' }); m.g('n', 'NOT', ['pwo'], 'clr_n');
  } });
def('HP35', { title: 'HP-35', tier: 6, ports: [],
  text: 'The 1972 HP-35 as its patent describes it: five chips — Control & Timing, three ROMs and Arithmetic & Register — talking over a few serial lines (Is the instructions, Ia the addresses, WS the field timing, SYNC, CARRY), a scanned 35-key keyboard and a multiplexed 15-digit LED display. The program in the ROMs is HP’s.',
  build(m) {
    m.sub('clock', 'HPCLOCK', { clk: 'clk', clr_n: 'clr_n' });
    m.sub('keyboard', 'KEYBOARD', { ROW: 'ROW', COL: ['COL0', 'COL2', 'COL3', 'COL4', 'COL6'] });
    m.sub('ct', 'CT16', { IS: 'IS', CARRY: 'CARRY', WS: 'WS', COL: ['COL0', 'COL2', 'COL3', 'COL4', 'COL6'], clk: 'clk', clr_n: 'clr_n', IA: 'IA', WSCT: 'ws_ct', SYNC: 'SYNC', ROW: 'ROW' });
    for (const n of [0, 1, 2]) m.sub('rom' + n, 'ROM' + n, { IA: 'IA', SYNC: 'SYNC', ISB: 'IS', clk: 'clk', clr_n: 'clr_n', ISO: 'is' + n, WSO: 'ws' + n });
    m.g('isbus', 'OR3', ['is0', 'is1', 'is2'], 'IS'); m.g('wsbus', 'OR4', ['ws_ct', 'ws0', 'ws1', 'ws2'], 'WS');
    m.sub('ar', 'AR20', { IS: 'IS', WS: 'WS', SYNC: 'SYNC', clk: 'clk', clr_n: 'clr_n', out: ['A', 'B', 'C', 'D', 'E'], START: 'START', CARRY: 'CARRY' });
    m.sub('display', 'DISPUNIT', { in: ['A', 'B', 'C', 'D', 'E'], START: 'START', clk: 'clk', clr_n: 'clr_n' });
  } });

/* ---------------------------------------------------------------- harness */
const HPIDLE = new Set([0o307, 0o310, 0o311, 0o315, 0o316]);
class HP35Machine extends Machine {
  constructor() {
    super('HP35');
    const t = this.top, at = (p, l) => this.rep(t.item(p).n(l));
    this.nets = { start: at('ar', 'START'), dff: at('ar.disp', 'dff'), sel: range(15).map((i) => at('display.cathode', 'SEL' + i)),
      seg: ['sa', 'sb', 'sc', 'sd', 'se', 'sf', 'sg', 'sdp'].map((s) => at('display', s)) };
    for (const R of 'abcdefm') this.nets[R] = range(56).map((i) => at('ar.reg' + R, R + (i + 1)));
    for (const n of [0, 1, 2]) { this.nets['ar' + n] = range(8).map((i) => at('rom' + n, 'ar' + i)); this.nets['act' + n] = at('rom' + n, 'slave'); }
    this.keyHeld = null; this.frame = Array(15).fill(0);
    this.powerOn();
  }
  toWordStart() { let g = 0; do { this.clock(); } while (this.get(this.nets.start) !== 1 && ++g < 200); }
  digits(R) { const n = this.nets[R], out = []; for (let d = 0; d < 14; d++) out.push(this.word(n.slice(d * 4, d * 4 + 4))); return out; }
  regText(R) { return this.digits(R).slice().reverse().map((v) => (v == null ? '?' : v.toString(16))).join(''); }
  pc() { for (const n of [0, 1, 2]) if (this.get(this.nets['act' + n]) === 1) return [n, this.word(this.nets['ar' + n])]; return [null, null]; }
  idle() { const [r, a] = this.pc(); return r === 0 && HPIDLE.has(a) && this.get(this.nets.dff) === 1 && !this.keyHeld; }
  hold(k) { this.keyHeld = k; this.set({ [this.keyNet[k]]: 1 }); }
  release() { if (this.keyHeld != null) this.set({ [this.keyNet[this.keyHeld]]: 0 }); this.keyHeld = null; }
  runWord() { for (let i = 0; i < 56; i++) this.clock(); }
  // a key the way a finger does it: down for a while, up, then wait until the calculator is idle again
  key(k, holdWords = 40, max = 20000) {
    this.toWordStart(); this.hold(k); for (let w = 0; w < holdWords; w++) this.runWord(); this.release();
    let w = 0; do { this.toWordStart(); } while (!this.idle() && ++w < max); return w;
  }
  // what the display shows: watch one word's scan and remember every lit segment (persistence of vision)
  display() {
    const f = Array(15).fill(0), sel = this.nets.sel, seg = this.nets.seg;
    for (let c = 0; c < 56 * 2; c++) { this.clock(); for (let i = 0; i < 15; i++) if (this.get(sel[i]) === 1) { let v = 0; for (let j = 0; j < 8; j++) if (this.get(seg[j]) === 1) v |= 1 << j; f[i] |= v; } }
    const CH = new Map([[0b0111111, '0'], [0b0000110, '1'], [0b1011011, '2'], [0b1001111, '3'], [0b1100110, '4'], [0b1101101, '5'], [0b1111101, '6'], [0b0000111, '7'], [0b1111111, '8'], [0b1101111, '9'], [0b1000000, '-'], [0, ' ']]);
    let s = '';
    for (let i = 14; i >= 0; i--) { const v = f[i]; if (v === 0x80) { s += '.'; continue; } s += CH.has(v & 0x7f) ? CH.get(v & 0x7f) : '?'; if (v & 0x80) s += '.'; }
    return s;
  }
}
