/* ================================================================ the Snake machine
   An 8-bit processor that speaks part of the AVR language, that of the chip in an Arduino, with the same machine code; a
   16 x 16 screen, each light with its own memory cell; four buttons, a timer and a two-digit score.  The circuit is not
   Atmel's: it was made for this board, from the published list of what each instruction does.

   Three buses run through it.  A register puts its byte on bus A, another register or a number out of the instruction on
   bus B, the adder and its neighbours make an answer from the two, and the answer goes over the result bus to where it is
   wanted.  Even "the next instruction" is worked out there: the program counter is just another register.

   Every instruction takes two ticks: fetch (read the program, count on by one) and do. */

/* ---------------------------------------------------------------- a small assembler, for the instructions this machine has */
function assemble(text) {
  const def = { XL: 26, ZL: 30 }, sym = {}, lines = [], out = []; let pc = 0;
  text.split('\n').forEach((src, n) => {
    let t = src.replace(/;.*/, '').trim(), m; if ((m = /^\.def\s+(\w+)\s*=\s*r(\d+)$/.exec(t))) { def[m[1]] = +m[2]; return; }
    if ((m = /^\.equ\s+(\w+)\s*=\s*(\w+)$/.exec(t))) { sym[m[1]] = Number(m[2]); return; }
    if ((m = /^(\w+):\s*(.*)$/.exec(t))) { sym[m[1]] = pc; t = m[2]; }
    if (t) { const [, op, args] = /^(\w+)\s*(.*)$/.exec(t); lines.push({ n, pc: pc++, op: op.toLowerCase(), args: args ? args.split(',').map((a) => a.trim()) : [] }); }
  });
  const bad = (l, w) => { throw new Error(`line ${l.n + 1}: ${w}`); };
  const reg = (l, a) => { const r = a in def ? def[a] : /^r(1[6-9]|2\d|3[01])$/.test(a) ? +a.slice(1) : -1; if (r < 0) bad(l, 'no register ' + a); return r; };
  const val = (l, a) => { const s = a.replace('-', ''), v = s in sym ? sym[s] : Number(s); if (Number.isNaN(v)) bad(l, 'what is ' + a); return a[0] === '-' ? -v : v; };
  const RR = { add: 0x0c00, sub: 0x1800, cp: 0x1400, and: 0x2000, eor: 0x2400, or: 0x2800, mov: 0x2c00 }, RK = { cpi: 0x3000, subi: 0x5000, ori: 0x6000, andi: 0x7000, ldi: 0xe000 }, R1 = { inc: 0x9403, lsr: 0x9406, dec: 0x940a }, BR = { brcs: 0xf000, breq: 0xf001, brcc: 0xf400, brne: 0xf401 };
  for (const l of lines) {
    const { op, args: a } = l, d = () => (reg(l, a[0]) & 31) << 4, k8 = (v) => ((v & 0xf0) << 4) | (v & 15);
    let w; if (op in RR) { const r = reg(l, a[1]); w = RR[op] | d() | (r & 15) | ((r & 16) << 5); } else if (op in RK) w = RK[op] | (d() & 0xf0) | k8(val(l, a[1])); else if (op in R1) w = R1[op] | d();
    else if (op in BR) { const k = val(l, a[0]) - l.pc - 1; if (k < -64 || k > 63) bad(l, 'too far to branch'); w = BR[op] | ((k & 127) << 3); } else if (op === 'rjmp') w = 0xc000 | ((val(l, a[0]) - l.pc - 1) & 0xfff);
    else if (op === 'ijmp') w = 0x9409; else if (op === 'nop') w = 0; else if (op === 'ld' && a[1] === 'X') w = 0x900c | d(); else if (op === 'st' && a[0] === 'X') w = 0x920c | (reg(l, a[1]) & 31) << 4;
    else if (op === 'in') w = 0xb000 | d() | val(l, a[1]); else if (op === 'out') w = 0xb800 | (reg(l, a[1]) & 31) << 4 | val(l, a[0]); else bad(l, 'this machine has no ' + op);
    out.push(w);
  }
  return { words: out, lines, labels: sym, names: Object.fromEntries(Object.entries(def).map(([k, v]) => [v, k])), text: text.split('\n') };
}
let PROGRAM = assemble(GAME_ASM);

/* ---------------------------------------------------------------- registers */
const nn = (p, n) => range(n).map((i) => p + i);
/* one of the sixteen registers: it can speak on bus A and on bus B, and takes its byte from the result bus */
def('RWORD', { title: 'Register', tier: 2, ports: [['D', 'in', 8], ['A', 'out', 8], ['B', 'out', 8], ['sa', 'in', 4], ['san', 'in', 4], ['sb', 'in', 4], ['sbn', 'in', 4], ['ra', 'in'], ['rb', 'in'], ['wc', 'in'], ['pa', 'in', 4], ['pb', 'in', 4]],
  text: 'Eight cells with two ways out. The left half of the wiring knows this register’s number: once for bus A, which is also where answers are stored, and once for bus B.',
  build(m) {
    m.g('na', 'AND4', nn('pa', 4), 'rowa'); m.g('nb', 'AND5', [...nn('pb', 4), 'rb'], 'readb'); m.g('oa', 'AND2', ['rowa', 'ra'], 'reada'); m.g('wr', 'AND2', ['rowa', 'wc'], 'write');
    for (let i = 0; i < 8; i++) { m.g('c' + i, 'FF', ['D' + i, 'write', '1'], 'q' + i); m.g('a' + i, 'AND2', ['q' + i, 'reada'], 'ya' + i); m.g('da' + i, 'DIODE', ['ya' + i], 'A' + i); m.g('b' + i, 'AND2', ['q' + i, 'readb'], 'yb' + i); m.g('db' + i, 'DIODE', ['yb' + i], 'B' + i); }
  } });
def('REGS16', { title: 'Registers', tier: 4, ports: [['D', 'in', 8], ['A', 'out', 8], ['B', 'out', 8], ['sa', 'in', 4], ['sb', 'in', 4], ['ra', 'in'], ['rb', 'in'], ['wr', 'in'], ['clk', 'in']],
  text: 'Sixteen registers, r16 to r31. The game keeps everything it is busy with here: where the head is, which way it goes, where the food lies, the score.',
  build(m) {
    m.g('w', 'AND2', ['wr', 'clk'], 'wc'); for (let i = 0; i < 4; i++) { m.g('na' + i, 'NOT', ['sa' + i], 'san' + i); m.g('nb' + i, 'NOT', ['sb' + i], 'sbn' + i); }
    for (let k = 0; k < 16; k++) m.sub('r' + (k + 16), 'RWORD', { D: 'D', A: 'A', B: 'B', sa: 'sa', san: 'san', sb: 'sb', sbn: 'sbn', ra: 'ra', rb: 'rb', wc: 'wc', pa: range(4).map((i) => ((k >> i) & 1 ? 'sa' : 'san') + i), pb: range(4).map((i) => ((k >> i) & 1 ? 'sb' : 'sbn') + i) });
  } });

/* ---------------------------------------------------------------- arithmetic: per bit an XOR, a full adder and five ways out */
def('FLAGS2', { title: 'Flags', tier: 2, ports: [['c8', 'in'], ['inv', 'in'], ['a0', 'in'], ['sum', 'in'], ['shr', 'in'], ['any', 'in'], ['fz', 'in'], ['fc', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['C', 'out'], ['Z', 'out']],
  text: 'C remembers a carry (or, after a subtraction, a borrow; or the bit a shift pushed out) and Z that the answer was 0. The branches look at them.',
  build(m) {
    m.g('x', 'XOR2', ['c8', 'inv'], 'cy'); m.sub('sel', 'MUX2', { D: ['cy', 'a0'], S: ['sum', 'shr'], y: 'cd' }); m.g('pdz', 'PULLDOWN', ['any'], null); m.g('nz', 'NOT', ['any'], 'zero');
    m.g('kc', 'AND2', ['fc', 'clk'], 'lc'); m.g('kz', 'AND2', ['fz', 'clk'], 'lz'); m.g('c', 'FF', ['cd', 'lc', 'rst_n'], 'C'); m.g('z', 'FF', ['zero', 'lz', 'rst_n'], 'Z');
  } });
const ALUOUT = ['sum', 'xor', 'and', 'or', 'shr'];
def('ALUBIT', { title: 'One bit of the adder', tier: 2, ports: [['a', 'in'], ['b', 'in'], ['up', 'in'], ['ci', 'in'], ['inv', 'in'], ['op', 'in', 5, ALUOUT], ['co', 'out'], ['y', 'out'], ['any', 'out']],
  text: 'A full adder does most of it. Its first half adder also knows a XOR b and a AND b, and one more gate makes a OR b. The five control lines choose which of them goes out, or the neighbour’s bit for a shift.',
  build(m) {
    m.g('x', 'XOR2', ['b', 'inv'], 'b2'); m.sub('h1', 'HA', { a: 'a', b: 'b2', s: 'p', c: 'g' }); m.sub('h2', 'HA', { a: 'p', b: 'ci', s: 's', c: 't' }); m.g('oc', 'OR2', ['g', 't'], 'co'); m.g('oo', 'OR2', ['p', 'g'], 'o');
    [['s', 'sum'], ['p', 'xor'], ['g', 'and'], ['o', 'or'], ['up', 'shr']].forEach(([n, c], k) => { m.g('g' + k, 'AND2', [n, c], 'w' + k); m.g('d' + k, 'DIODE', ['w' + k], 'y'); });
    m.g('dz', 'DIODE', ['y'], 'any');
  } });
def('ALU16', { title: 'Adder and logic', tier: 4, ports: [['A', 'in', 8], ['B', 'in', 8], ['D', 'out', 8], ['op', 'in', 5, ALUOUT], ['inv', 'in'], ['cin', 'in'], ['fz', 'in'], ['fc', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['C', 'out'], ['Z', 'out']],
  text: 'Eight columns, one for each bit. It adds, subtracts, compares, does AND, OR and XOR, shifts to the right, copies (nothing + B), counts, and works out where the program goes next.',
  build(m) {
    for (let i = 0; i < 8; i++) m.sub('b' + i, 'ALUBIT', { a: 'A' + i, b: 'B' + i, up: i < 7 ? 'A' + (i + 1) : '0', ci: i ? 'c' + i : 'cin', inv: 'inv', op: ALUOUT, co: 'c' + (i + 1), y: 'D' + i, any: 'any' });
    m.sub('flags', 'FLAGS2', { c8: 'c8', inv: 'inv', a0: 'A0', sum: 'sum', shr: 'shr', any: 'any', fz: 'fz', fc: 'fc', clk: 'clk', rst_n: 'rst_n', C: 'C', Z: 'Z' });
  } });
def('BUSES', { title: 'Buses', tier: 3, ports: [['A', 'in', 8], ['B', 'in', 8], ['D', 'in', 8]],
  text: 'The ends of the three buses. The lights show what each line carries, and a resistor holds it at 0 while nothing drives it.',
  build(m) { for (const [b, color] of [['A', 'green'], ['B', 'green'], ['D', 'amber']]) for (let i = 0; i < 8; i++) { m.g('l' + b + i, 'LAMP', [b + i], null, { mark: 1 << i, color, bus: b, bit: i }); m.g('p' + b + i, 'PULLDOWN', [b + i], null); } } });

/* ---------------------------------------------------------------- the program and the way through it */
def('PC8', { title: 'Program counter', tier: 3, ports: [['D', 'in', 8], ['A', 'out', 8], ['pa', 'in'], ['wpc', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['P', 'out', 8]],
  text: 'Holds the place in the program. To move on it goes over bus A into the adder, one is added, and the answer comes back. A jump adds more.',
  build(m) { m.g('ck', 'AND2', ['wpc', 'clk'], 'load'); for (let i = 0; i < 8; i++) { m.g('c' + i, 'FF', ['D' + i, 'load', 'rst_n'], 'P' + i); m.g('a' + i, 'AND2', ['P' + i, 'pa'], 'y' + i); m.g('d' + i, 'DIODE', ['y' + i], 'A' + i); } } });
function defRom() {   // made to fit the program
  const W = PROGRAM.words, n = W.length, pages = Math.ceil(n / 16), O = nn('o', 16), LO = nn('lo', 16);
  def('ROMHEAD', { title: 'Which instruction of sixteen?', tier: 3, ports: [['P', 'in', 8], ['H', 'out', 4], ['Hn', 'out', 4], ['lo', 'out', 16]],
    text: 'Turns the right half of the program counter into one line out of sixteen. Each line runs down through all the pages below.',
    build(m) { for (let i = 0; i < 8; i++) m.g('n' + i, 'NOT', ['P' + i], i < 4 ? 'Pn' + i : 'Hn' + (i - 4)); for (let i = 0; i < 4; i++) m.alias('H' + i, 'P' + (i + 4)); for (let k = 0; k < 16; k++) m.g('lo' + k, 'AND4', range(4).map((i) => ((k >> i) & 1 ? 'P' : 'Pn') + i), 'lo' + k); } });
  for (let g = 0; g < pages; g++) { const words = W.slice(g * 16, g * 16 + 16);
    def('ROMPAGE' + g, { title: `Instructions ${g * 16} to ${g * 16 + words.length - 1}`, tier: 3, ports: [['H', 'in', 4], ['Hn', 'in', 4], ['lo', 'in', 16], ['o', 'out', 16]],
      text: 'Sixteen instructions of the game, one to a column, with their words printed above them. A diode is a 1, and the sixteen lines across are the sixteen bits. The gate at the left knows the number of this page; where it meets a line from above, that instruction is read.',
      build(m) { m.g('page', 'AND4', range(4).map((i) => ((g >> i) & 1 ? 'H' : 'Hn') + i), 'h'); words.forEach((v, k) => { m.g('s' + k, 'AND2', ['h', 'lo' + k], 'w' + k); for (let b = 0; b < 16; b++) if ((v >> b) & 1) m.g(`d${k}_${b}`, 'DIODE', ['w' + k], 'o' + b); }); } }); }
  def('ROMFOOT', { title: 'The sixteen bits', tier: 2, ports: [['o', 'in', 16], ['O', 'out', 16]], text: 'A resistor holds each line at 0 while no diode pulls it up, and a buffer makes it strong enough to travel.',
    build(m) { for (let b = 15; b >= 0; b--) { m.g('p' + b, 'PULLDOWN', ['o' + b], null); m.g('b' + b, 'BUF', ['o' + b], 'O' + b); } } });
  def('ROM', { title: 'Program memory', tier: 4, ports: [['P', 'in', 8], ['O', 'out', 16]], text: `The game itself: ${n} instructions, stored as ${W.reduce((s, v) => s + v.toString(2).replace(/0/g, '').length, 0)} diodes. Nothing else tells this machine what to do; with other diodes it would play another game.`,
    build(m) { m.sub('head', 'ROMHEAD', { P: 'P', H: 'H', Hn: 'Hn', lo: 'lo' }); for (let g = 0; g < pages; g++) m.sub('page' + g, 'ROMPAGE' + g, { H: 'H', Hn: 'Hn', lo: 'lo', o: 'o' }); m.sub('foot', 'ROMFOOT', { o: 'o', O: 'O' }); } });
}
/* the instruction register, and what the instruction itself can put on bus B: a number, or how far to jump */
def('IR16', { title: 'Instruction register', tier: 3, ports: [['O', 'in', 16], ['ii', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['I', 'out', 16]],
  text: 'Holds the instruction being carried out, all 16 bits of it.', build(m) { m.g('ck', 'AND2', ['ii', 'clk'], 'load'); for (let i = 0; i < 16; i++) m.g('c' + i, 'FF', ['O' + i, 'load', 'rst_n'], 'I' + i); } });
def('OPERAND', { title: 'Number out of the instruction', tier: 3, ports: [['I', 'in', 16], ['B', 'out', 8], ['kb', 'in'], ['jb', 'in'], ['bb', 'in']],
  text: 'An instruction can carry a number. These gates put it on bus B: a constant (its bits lie in two places), or the distance to jump.',
  build(m) {
    for (let i = 0; i < 8; i++) [['k', 'kb', i < 4 ? i : i + 4], ['j', 'jb', i], ['r', 'bb', Math.min(i + 3, 9)]].forEach(([p, c, b]) => { m.g(p + i, 'AND2', ['I' + b, c], 'x' + p + i); m.g('d' + p + i, 'DIODE', ['x' + p + i], 'B' + i); });
  } });

/* ---------------------------------------------------------------- control */
const CTL = ['pa', 'ra', 'rb', 'br', 'bx', 'bz', 'kb', 'jb', 'bb', 'inv', 'cin', 'sum', 'xor', 'and', 'or', 'shr', 'wr', 'wpc', 'ii', 'mr', 'mw', 'in', 'out', 'fz', 'fc'];
const OPS = [   // name, its control lines, in words
  ['fetch', 'pa cin sum wpc ii', 'Fetch: the program counter chooses a line of the program, and one is added to it.'],
  ['ADD', 'ra rb br sum wr fz fc', 'adds two registers'], ['SUB', 'ra rb br inv cin sum wr fz fc', 'subtracts one register from another'], ['CP', 'ra rb br inv cin sum fz fc', 'compares two registers: it subtracts and keeps only the flags'],
  ['AND', 'ra rb br and wr fz', 'keeps the bits that both registers have'], ['EOR', 'ra rb br xor wr fz', 'turns over the bits that the second register has'], ['OR', 'ra rb br or wr fz', 'puts the bits of two registers together'], ['MOV', 'rb br sum wr', 'copies a register'],
  ['CPI', 'ra kb inv cin sum fz fc', 'compares a register with a number'], ['SUBI', 'ra kb inv cin sum wr fz fc', 'subtracts a number'], ['ORI', 'ra kb or wr fz', 'sets the bits of a number'], ['ANDI', 'ra kb and wr fz', 'keeps only the bits of a number'], ['LDI', 'kb sum wr', 'puts a number into a register'],
  ['LD', 'rb bx mr wr', 'reads the byte that X points to'], ['ST', 'ra rb bx mw', 'writes a byte to where X points'], ['INC', 'ra cin sum wr fz', 'adds one'], ['DEC', 'ra inv sum wr fz', 'takes one away'], ['LSR', 'ra shr wr fz fc', 'moves all bits one place to the right'], ['IJMP', 'rb bz sum wpc', 'jumps to where Z points'],
  ['IN', 'in wr', 'reads the buttons and the timer'], ['OUT', 'ra out', 'writes to the score, or clears a button'], ['RJMP', 'pa jb sum wpc', 'jumps'], ['BR', 'pa bb sum wpc', 'branches, because the flag is right']];
const OPN = OPS.map((o) => o[0]);
def('PHASE', { title: 'Fetch or do?', tier: 2, ports: [['clk', 'in'], ['rst_n', 'in'], ['fe', 'out'], ['ex', 'out']], text: 'One cell that changes over each time the clock falls: fetch, do, fetch, do.',
  build(m) { m.g('n', 'NOT', ['ex'], 'fe'); m.g('c', 'FFN', ['fe', 'clk', 'rst_n'], 'ex'); } });
def('AVRDEC', { title: 'Instruction decoder', tier: 3, ports: [['I', 'in', 16], ['fe', 'in'], ['ex', 'in'], ['C', 'in'], ['Z', 'in'], ['op', 'out', OPN.length, OPN]],
  text: 'Finds out which instruction it is: first from its four leftmost bits, then from the ones beside them. A branch also needs its flag.',
  build(m) {
    m.g('fetch', 'BUF', ['fe'], 'fetch'); for (const i of [0, 1, 2, 3, 9, 10, 11, 12, 13, 14, 15]) m.g('n' + i, 'NOT', ['I' + i], 'In' + i);
    const H = { 0: 'h0', 1: 'h1', 2: 'h2', 3: 'CPI', 5: 'SUBI', 6: 'ORI', 7: 'ANDI', 9: 'h9', 11: 'hb', 12: 'RJMP', 14: 'LDI', 15: 'hf' }; for (const k in H) m.g('t' + k, 'AND5', [...[15, 14, 13, 12].map((b, j) => (k >> (3 - j) & 1 ? 'I' : 'In') + b), 'ex'], H[k]);
    const g = (o, ...i) => m.g('o' + o, 'AND' + i.length, i, o); g('ADD', 'h0', 'I11', 'I10'); g('SUB', 'h1', 'I11', 'In10'); g('CP', 'h1', 'In11', 'I10'); g('AND', 'h2', 'In11', 'In10'); g('EOR', 'h2', 'In11', 'I10'); g('OR', 'h2', 'I11', 'In10'); g('MOV', 'h2', 'I11', 'I10');
    g('LD', 'h9', 'In11', 'In10', 'In9'); g('ST', 'h9', 'In11', 'In10', 'I9'); g('one', 'h9', 'In11', 'I10', 'In9'); g('INC', 'one', 'In3', 'I0'); g('LSR', 'one', 'I2', 'In0'); g('DEC', 'one', 'I3', 'In0'); g('IJMP', 'one', 'I3', 'I0'); g('IN', 'hb', 'In11'); g('OUT', 'hb', 'I11');
    m.g('fc', 'AND2', ['C', 'In0'], 'f0'); m.g('fz', 'AND2', ['Z', 'I0'], 'f1'); m.g('ff', 'OR2', ['f0', 'f1'], 'f'); m.g('want', 'XOR2', ['f', 'I10'], 'yes'); g('BR', 'hf', 'In11', 'yes');
  } });
def('AVRMAT', { title: 'Control matrix', tier: 3, ports: [['op', 'in', OPN.length, OPN], ['c', 'out', CTL.length, CTL]], text: 'What each instruction means, written in diodes: a row for each, and a diode for every control line it needs.',
  build(m) { for (const [o, list] of OPS) for (const c of list.split(' ')) m.g(`d${o}_${c}`, 'DIODE', [o], 'l_' + c); for (const c of CTL) { m.g('pd_' + c, 'PULLDOWN', ['l_' + c], null); m.g('b_' + c, 'BUF', ['l_' + c], c); } } });
def('BSEL', { title: 'Which register on bus B?', tier: 2, ports: [['I', 'in', 4], ['br', 'in'], ['bx', 'in'], ['bz', 'in'], ['s', 'out', 4]], text: 'Usually the instruction says it. For a memory instruction it is r26, called X, and for a jump back r30, called Z.',
  build(m) { for (let i = 0; i < 4; i++) { m.g('a' + i, 'AND2', ['I' + i, 'br'], 'x' + i); m.g('d' + i, 'DIODE', ['x' + i], 's' + i); m.g('pd' + i, 'PULLDOWN', ['s' + i], null); if ((10 >> i) & 1) m.g('dx' + i, 'DIODE', ['bx'], 's' + i); if ((14 >> i) & 1) m.g('dz' + i, 'DIODE', ['bz'], 's' + i); } } });
def('CONTROL16', { title: 'Control unit', tier: 4, ports: [['I', 'in', 16], ['C', 'in'], ['Z', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['c', 'out', CTL.length, CTL], ['s', 'out', 4]], text: 'Knows whether to fetch or to do, finds out which instruction it is, and switches on the control lines for it.',
  build(m) { m.sub('phase', 'PHASE', { clk: 'clk', rst_n: 'rst_n', fe: 'fe', ex: 'ex' }); m.sub('dec', 'AVRDEC', { I: 'I', fe: 'fe', ex: 'ex', C: 'C', Z: 'Z', op: OPN }); m.sub('mat', 'AVRMAT', { op: OPN, c: CTL }); m.sub('bsel', 'BSEL', { I: nn('I', 4), br: 'br', bx: 'bx', bz: 'bz', s: 's' }); } });

/* ---------------------------------------------------------------- memory: 64 bytes for the snake, 32 for the screen */
def('MEMSEL', { title: 'Which byte?', tier: 3, ports: [['B', 'in', 8], ['mr', 'in'], ['mw', 'in'], ['clk', 'in'], ['lo', 'out', 8], ['ra', 'out', 8], ['sc', 'out', 4], ['wp', 'out']],
  text: 'Bus B carries the address. Its lowest three bits choose one line of eight and the next three another; the byte where the two meet is the one. Addresses from 0x40 are the snake’s memory, from 0x80 the screen.',
  build(m) {
    m.g('en', 'OR2', ['mr', 'mw'], 'on'); m.g('w', 'AND2', ['mw', 'clk'], 'wp'); for (let i = 0; i < 8; i++) if (i !== 5) m.g('n' + i, 'NOT', ['B' + i], 'Bn' + i); m.g('n5', 'NOT', ['B5'], 'Bn5');
    m.g('er', 'AND3', ['on', 'Bn7', 'B6'], 'ram'); m.g('es', 'AND2', ['on', 'B7'], 'scr'); const bit = (v, i, o) => ((v >> i) & 1 ? 'B' : 'Bn') + (i + o);
    for (let k = 0; k < 8; k++) { m.g('l' + k, 'AND4', [...range(3).map((i) => bit(k, i, 0)), 'on'], 'lo' + k); m.g('r' + k, 'AND4', [...range(3).map((i) => bit(k, i, 3)), 'ram'], 'ra' + k); } for (let k = 0; k < 4; k++) m.g('s' + k, 'AND3', [bit(k, 0, 3), bit(k, 1, 3), 'scr'], 'sc' + k);
  } });
def('MDATA', { title: 'Byte to memory', tier: 3, ports: [['A', 'in', 8], ['mw', 'in'], ['M', 'out', 8]], text: 'Lets the byte on bus A through to the memory and the screen, but only while something is being written. The rest of the time these long lines stay still.',
  build(m) { for (let i = 0; i < 8; i++) m.g('m' + i, 'AND2', ['A' + i, 'mw'], 'M' + i); } });
def('MWORD', { title: 'One byte of memory', tier: 2, ports: [['M', 'in', 8], ['D', 'out', 8], ['lo', 'in'], ['hi', 'in'], ['mr', 'in'], ['wp', 'in']], text: 'Eight cells and two gates. When both its lines are on, this is the byte that is read or written.',
  build(m) { m.g('rd', 'AND3', ['lo', 'hi', 'mr'], 'read'); m.g('wr', 'AND3', ['lo', 'hi', 'wp'], 'write'); for (let i = 0; i < 8; i++) { m.g('c' + i, 'FF', ['M' + i, 'write', '1'], 'q' + i); m.g('a' + i, 'AND2', ['q' + i, 'read'], 'y' + i); m.g('d' + i, 'DIODE', ['y' + i], 'D' + i); } } });
def('RAM64', { title: 'Memory', tier: 4, ports: [['M', 'in', 8], ['D', 'out', 8], ['lo', 'in', 8], ['ra', 'in', 8], ['mr', 'in'], ['wp', 'in']], text: '64 bytes. The game keeps the snake here, one byte for each piece, so you can see it move through memory as it moves over the screen.',
  build(m) { for (let k = 0; k < 64; k++) m.sub('m' + k, 'MWORD', { M: 'M', D: 'D', lo: 'lo' + (k & 7), hi: 'ra' + (k >> 3), mr: 'mr', wp: 'wp' }); } });
/* a light of the screen with its cell */
def('SCREEN', { title: 'Screen', tier: 4, ports: [['M', 'in', 8], ['D', 'out', 8], ['lo', 'in', 8], ['sc', 'in', 4], ['mr', 'in'], ['wp', 'in']], text: '16 × 16 lights. Every light has its own memory cell, so to the processor the screen is just 32 more bytes of memory.',
  build(m) { for (let k = 0; k < 32; k++) m.sub('p' + k, 'PWORD', { M: 'M', D: 'D', lo: 'lo' + (k & 7), hi: 'sc' + (k >> 3), mr: 'mr', wp: 'wp' }); } });
def('PWORD', { title: 'Eight lights', tier: 2, ports: [['M', 'in', 8], ['D', 'out', 8], ['lo', 'in'], ['hi', 'in'], ['mr', 'in'], ['wp', 'in']], text: 'Half a row of the screen: one byte of memory whose cells each drive a light.',
  build(m) { m.g('rd', 'AND3', ['lo', 'hi', 'mr'], 'read'); m.g('wr', 'AND3', ['lo', 'hi', 'wp'], 'write'); for (let i = 0; i < 8; i++) { m.g('c' + i, 'FF', ['M' + i, 'write', '1'], 'q' + i); m.g('a' + i, 'AND2', ['q' + i, 'read'], 'y' + i); m.g('d' + i, 'DIODE', ['y' + i], 'D' + i); m.g('l' + i, 'PIXEL', ['q' + i], null, { bit: i }); } } });

/* ---------------------------------------------------------------- buttons, timer, score, clock */
const KEY4 = ['up', 'down', 'left', 'right'];
def('KEYS4', { title: 'Buttons and timer', tier: 3, ports: [['e', 'out', 5]], text: 'Four buttons, each with a resistor and a capacitor so that it does not chatter, and an oscillator that ticks a few times a second. The snake moves once for each tick.',
  build(m) { KEY4.forEach((k, i) => { m.g('k' + i, 'KEY', [], 'p' + i, { key: k, k: 6.5 }); m.g('db' + i, 'DELAY', ['p' + i], 'e' + i); }); m.g('tm', 'TIMER', [], 'e4'); } });
def('LATCH5', { title: 'Remembered until seen', tier: 3, ports: [['e', 'in', 5], ['A', 'in', 8], ['D', 'out', 8], ['in', 'in'], ['out', 'in'], ['port', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['sc', 'out']], text: 'Four cells for the buttons and one for the timer. A press sets its cell, and the cell stays set until the program has seen it and clears it, so even a short press is never missed.',
  build(m) {
    m.g('nr', 'NOT', ['rst_n'], 'rst'); m.g('np', 'NOT', ['port'], 'keys'); m.g('w0', 'AND3', ['out', 'clk', 'keys'], 'wk'); m.g('w1', 'AND3', ['out', 'clk', 'port'], 'sc');
    for (let i = 0; i < 5; i++) { const b = i < 4 ? i : 7; m.g('x' + i, 'AND2', ['A' + b, 'wk'], 'z' + i); m.g('y' + i, 'NOR2', ['z' + i, 'rst'], 'cl' + i); m.g('c' + i, 'FF', ['1', 'e' + i, 'cl' + i], 'q' + i); m.g('a' + i, 'AND2', ['q' + i, 'in'], 'o' + i); m.g('d' + i, 'DIODE', ['o' + i], 'D' + b); }
  } });
def('SCORE2', { title: 'Score', tier: 4, ports: [['A', 'in', 8], ['ld', 'in'], ['rst_n', 'in']], text: 'A register that remembers the score, two decimal digits of four bits each, and a decoder for each digit.',
  build(m) { for (let i = 0; i < 8; i++) m.g('c' + i, 'FF', ['A' + i, 'ld', 'rst_n'], 'q' + i); for (const d of [1, 0]) { const s = range(7).map((j) => `s${d}_${j}`); m.sub('d' + d, 'DIGIT9', { B: range(4).map((i) => 'q' + (d * 4 + i)), SEG: s }); m.g('led' + d, 'LED7', s, null, { digit: d, k: 8 }); } } });
def('DIGIT9', { title: 'Digit driver', tier: 3, ports: [['B', 'in', 4], ['SEG', 'out', 7, SEGN.split('').map((s) => 'seg_' + s)]], text: 'The decoder picks one of ten lines, the diodes turn that line into segments, and a transistor for each segment switches the light.',
  build(m) { m.sub('dec', 'DEC10', { B: 'B', en: '1', N: 'n' }); m.sub('rom', 'SEGROM', { N: 'n', SG: SEGN.split('') }); for (const s of SEGN) m.g('tr_' + s, 'DRIVER', [s], 'seg_' + s); } });
def('CLOCK9', { title: 'Clock and reset', tier: 4, ports: [['clk', 'out'], ['rst_n', 'out']], text: 'The clock runs by itself or, on STEP, once for each press of the STEP button.',
  build(m) { m.g('runsw', 'RUNSW', [], 'go'); m.g('step', 'STEPBTN', [], 'one'); m.g('rk', 'KEY', [], 'rk', { key: 'reset' }); m.g('osc', 'OSC', [], 'osc'); m.g('ng', 'NOT', ['go'], 'go_n'); m.sub('sel', 'MUX2', { D: ['osc', 'one'], S: ['go', 'go_n'], y: 'raw' }); m.g('ck', 'BUF', ['raw'], 'clk'); m.g('por', 'POR', [], 'por'); m.g('rs', 'NOR2', ['por', 'rk'], 'rst_n'); } });

def('PORT5', { title: 'Controls', tier: 4, ports: [['A', 'in', 8], ['D', 'out', 8], ['in', 'in'], ['out', 'in'], ['port', 'in'], ['sc', 'out'], ['clk', 'out'], ['rst_n', 'out']], text: 'The four buttons, the timer that sets the pace of the snake, the cells that remember them for the program, and the clock that keeps the whole machine in step.',
  build(m) { m.sub('keys', 'KEYS4', { e: 'e' }); m.sub('cells', 'LATCH5', { e: 'e', A: 'A', D: 'D', in: 'in', out: 'out', port: 'port', clk: 'clk', rst_n: 'rst_n', sc: 'sc' }); m.sub('clock', 'CLOCK9', { clk: 'clk', rst_n: 'rst_n' }); } });

def('CORE', { title: 'Processor core', tier: 4, ports: [['A', 'out', 8], ['B', 'out', 8], ['D', 'in', 8], ['P', 'out', 8], ['M', 'out', 8], ['I', 'in', 16], ['s', 'in', 4], ['c', 'in', CTL.length, CTL], ['clk', 'in'], ['rst_n', 'in'], ['C', 'out'], ['Z', 'out']],
  text: 'Three buses run down it, a column for each bit. Registers put bytes on bus A and bus B, the adder at the top makes an answer from them, and the result bus takes it back to where it is wanted.',
  build(m) {
    const c = (...n) => Object.fromEntries(n.map((x) => [x, x]));
    m.sub('buses', 'BUSES', c('A', 'B', 'D')); m.sub('alu', 'ALU16', { ...c('A', 'B', 'D', 'inv', 'cin', 'fz', 'fc', 'clk', 'rst_n', 'C', 'Z'), op: ALUOUT }); m.sub('pc', 'PC8', c('D', 'A', 'pa', 'wpc', 'clk', 'rst_n', 'P'));
    m.sub('regs', 'REGS16', { ...c('D', 'A', 'B', 'ra', 'rb', 'wr', 'clk'), sa: range(4).map((i) => 'I' + (i + 4)), sb: nn('s', 4) }); m.sub('num', 'OPERAND', c('I', 'B', 'kb', 'jb', 'bb')); m.sub('mdata', 'MDATA', c('A', 'mw', 'M'));
  } });
def('SNAKE8', { title: 'Snake machine', tier: 5, ports: [], text: 'A processor that plays a game. The program is a grid of diodes, the screen is part of its memory, and everything it works out passes through one adder.',
  build(m) {
    const c = (...n) => Object.fromEntries(n.map((x) => [x, x]));
    m.sub('screen', 'SCREEN', { ...c('M', 'D', 'lo', 'mr', 'wp'), sc: nn('hs', 4) }); m.sub('score', 'SCORE2', { A: 'A', ld: 'lsc', rst_n: 'rst_n' }); m.sub('port', 'PORT5', { ...c('A', 'D', 'in', 'out', 'clk', 'rst_n'), port: 'I0', sc: 'lsc' });
    m.sub('core', 'CORE', { ...c('A', 'B', 'D', 'P', 'M', 'I', 's', 'clk', 'rst_n', 'C', 'Z'), c: CTL }); m.sub('mem', 'MEMSEL', { ...c('B', 'mr', 'mw', 'clk', 'lo', 'wp'), ra: nn('hr', 8), sc: nn('hs', 4) });
    m.sub('rom', 'ROM', c('P', 'O')); m.sub('ir', 'IR16', c('O', 'ii', 'clk', 'rst_n', 'I')); m.sub('ctl', 'CONTROL16', { ...c('I', 'C', 'Z', 'clk', 'rst_n', 's'), c: CTL });
    m.sub('ram', 'RAM64', { ...c('M', 'D', 'lo', 'mr', 'wp'), ra: nn('hr', 8) });
  } });

class SnakeMachine extends Machine {
  constructor(seed = 1) {
    defRom(); super('SNAKE8');
    const t = this.top, at = (p, l, n) => range(n).map((i) => this.rep(t.item(p).n(l + i))), w = (p, n) => range(n).map((i) => this.rep(t.n(p + i)));
    this.nets = { a: w('A', 8), b: w('B', 8), d: w('D', 8), pc: w('P', 8), ir: w('I', 16), reg: range(16).map((k) => at('core.regs.r' + (k + 16), 'q', 8)), ram: range(64).map((k) => at('ram.m' + k, 'q', 8)), scr: range(32).map((k) => at('screen.p' + k, 'q', 8)), score: at('score', 'q', 8), keys: at('port.cells', 'q', 5), ex: this.rep(t.item('ctl').n('ex')), C: this.rep(t.n('C')), Z: this.rep(t.n('Z')), op: OPN.map((o) => this.rep(t.item('ctl').n(o))) };
    let r = seed; for (const m of [...this.nets.reg, ...this.nets.ram, ...this.nets.scr]) for (const n of m) { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; this.sim.val[this.sim.idx(n)] = (r >> 16) & 1; }
    this.powerOn();
  }
  regs() { return this.nets.reg.map((r) => this.word(r)); }
  ram() { return this.nets.ram.map((r) => this.word(r)); }
  screen() { return this.nets.scr.map((r) => this.word(r)); }
  tick() { const n = this.src('TIMER'); this.set({ [n]: 1 }); this.set({ [n]: 0 }); }
  opOn() { return this.nets.op.findIndex((n) => this.get(n) === 1); }
}
