/* ================================================================ the 8-bit microcontroller
   An 8-bit processor with its memories, ports, timer and clock on one board, as in the chip of the first Arduinos, and it
   speaks part of that chip's language (AVR), with the same machine code.  The circuit is not Atmel's: it was made for this
   board, from the published list of what each instruction does.  Two things are plugged into it: a ready-made screen with
   a memory of its own, and a small board with four buttons.

   The program is not part of the circuit.  It lies in flash memory, one transistor to a bit, and can be erased and
   written again through a connector, as in the real chip.  Snake is just the program it comes with.

   Three buses run through it.  A register puts its byte on bus A, another register or a number out of the instruction on
   bus B, the adder and its neighbors make an answer from the two, and the answer goes over the result bus to where it is
   wanted.  Even "the next instruction" is worked out there: the program counter is just another register.

   Every instruction takes two ticks: fetch (read the program, count on by one) and do. */

/* ---------------------------------------------------------------- a small assembler, for the instructions this machine has */
const WORDS = 256;   // what fits in the program memory
function assemble(text) {
  const def = { XL: 26, ZL: 30 }, sym = {}, lines = [], out = []; let pc = 0;
  const bad = (n, w) => { throw Object.assign(new Error(`Line ${n + 1}: ${w}.`), { line: n }); }, name = (n, s) => { if (s in sym || s in def) bad(n, `the name ${s} is used twice`); };
  text.split('\n').forEach((src, n) => {
    let t = src.replace(/;.*/, '').trim(), m; if (!t) return;
    if ((m = /^\.def\s+(\w+)\s*=\s*[rR](\d+)$/.exec(t))) { if (+m[2] < 16 || +m[2] > 31) bad(n, 'this machine has the registers r16 to r31'); name(n, m[1]); def[m[1]] = +m[2]; return; }
    if ((m = /^\.equ\s+(\w+)\s*=\s*(\w+)$/.exec(t))) { name(n, m[1]); sym[m[1]] = Number(m[2]); if (Number.isNaN(sym[m[1]])) bad(n, `“${m[2]}” is not a number`); return; }
    if ((m = /^(\w+)\s*:\s*(.*)$/.exec(t))) { name(n, m[1]); sym[m[1]] = pc; t = m[2]; if (!t) return; }
    if (!(m = /^(\w+)\s*(.*)$/.exec(t))) bad(n, `“${t}” is not an instruction`); let op = m[1].toLowerCase(), args = m[2] ? m[2].split(',').map((a) => a.trim()) : [];
    const same = { clr: 'eor', lsl: 'add', tst: 'and' }[op]; if (same && args.length === 1) { op = same; args = [args[0], args[0]]; }   // three short names every AVR assembler knows
    lines.push({ n, pc: pc++, op, args });
  });
  const reg = (l, a) => { const r = a in def ? def[a] : /^[rR](1[6-9]|2\d|3[01])$/.test(a) ? +a.slice(1) : -1; if (r < 0) bad(l.n, /^[rR]\d+$/.test(a) ? 'this machine has the registers r16 to r31' : `“${a}” is not a register`); return r; };
  const val = (l, a) => { const s = a.replace('-', ''), v = s in sym ? sym[s] : s ? Number(s) : NaN; if (Number.isNaN(v)) bad(l.n, `there is no “${a}”`); return a[0] === '-' ? -v : v; }, byte = (l, a) => { const v = val(l, a); if (v < -128 || v > 255) bad(l.n, `${a} does not fit into 8 bits`); return v; }, io = (l, a) => { const v = val(l, a); if (v !== 0 && v !== 1) bad(l.n, 'this machine has the ports 0 and 1'); return v; };
  const RR = { add: 0x0c00, sub: 0x1800, cp: 0x1400, and: 0x2000, eor: 0x2400, or: 0x2800, mov: 0x2c00 }, RK = { cpi: 0x3000, subi: 0x5000, ori: 0x6000, andi: 0x7000, ldi: 0xe000 }, R1 = { inc: 0x9403, lsr: 0x9406, dec: 0x940a }, BR = { brcs: 0xf000, breq: 0xf001, brcc: 0xf400, brne: 0xf401 };
  for (const l of lines) {
    const { op, args: a } = l, d = () => (reg(l, a[0]) & 31) << 4, k8 = (v) => ((v & 0xf0) << 4) | (v & 15), need = op in RR || op in RK || ['ld', 'st', 'in', 'out'].includes(op) ? 2 : op in R1 || op in BR || op === 'rjmp' ? 1 : op === 'ijmp' || op === 'nop' ? 0 : -1;
    if (need < 0) bad(l.n, `this machine has no instruction “${op}”`); if (a.length !== need) bad(l.n, need ? `${op} needs ${need === 1 ? 'one thing' : 'two things, with a comma between them,'} after it` : `${op} stands alone`);
    let w; if (op in RR) { const r = reg(l, a[1]); w = RR[op] | d() | (r & 15) | ((r & 16) << 5); } else if (op in RK) w = RK[op] | (d() & 0xf0) | k8(byte(l, a[1])); else if (op in R1) w = R1[op] | d();
    else if (op in BR) { const k = val(l, a[0]) - l.pc - 1; if (k < -64 || k > 63) bad(l.n, `${a[0]} is too far away for a branch; use rjmp`); w = BR[op] | ((k & 127) << 3); } else if (op === 'rjmp') w = 0xc000 | ((val(l, a[0]) - l.pc - 1) & 0xfff);
    else if (op === 'ijmp') w = 0x9409; else if (op === 'nop') w = 0; else if (op === 'ld') { if (a[1] !== 'X') bad(l.n, 'write it as  ld register, X'); w = 0x900c | d(); } else if (op === 'st') { if (a[0] !== 'X') bad(l.n, 'write it as  st X, register'); w = 0x920c | (reg(l, a[1]) & 31) << 4; }
    else if (op === 'in') w = 0xb000 | d() | io(l, a[1]); else w = 0xb800 | (reg(l, a[1]) & 31) << 4 | io(l, a[0]);
    out.push(w);
  }
  if (out.length > WORDS) bad(lines[WORDS].n, `the program memory is full, it holds ${WORDS} instructions`); if (!out.length) bad(0, 'there is no instruction in this program');
  return { words: out, lines, labels: sym, names: Object.fromEntries(Object.entries(def).map(([k, v]) => [v, k])), text: text.split('\n') };
}
let PROGRAM = assemble(SNAKE_ASM);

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
  text: 'A full adder does most of it. Its first half adder also knows a XOR b and a AND b, and one more gate makes a OR b. The five control lines choose which of them goes out, or the neighbor’s bit for a shift.',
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
  build(m) { for (const b of ['A', 'B', 'D']) for (let i = 0; i < 8; i++) { m.g('l' + b + i, 'LAMP', [b + i], null, { mark: 1 << i, bus: b, bit: i }); m.g('p' + b + i, 'PULLDOWN', [b + i], null); } } });

/* ---------------------------------------------------------------- the program and the way through it */
def('PC8', { title: 'Program counter', tier: 3, ports: [['D', 'in', 8], ['A', 'out', 8], ['pa', 'in'], ['wpc', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['P', 'out', 8]],
  text: 'Holds the place in the program. To move on it goes over bus A into the adder, one is added, and the answer comes back. A jump adds more.',
  build(m) { m.g('ck', 'AND2', ['wpc', 'clk'], 'load'); for (let i = 0; i < 8; i++) { m.g('c' + i, 'FF', ['D' + i, 'load', 'rst_n'], 'P' + i); m.g('a' + i, 'AND2', ['P' + i, 'pa'], 'y' + i); m.g('d' + i, 'DIODE', ['y' + i], 'A' + i); } } });
def('PLUG', { title: 'Programming connector', tier: 3, ports: [['x', 'out', 8], ['w', 'out', 16], ['prog', 'out'], ['we', 'out'], ['er', 'out']],
  text: 'Here a new program comes in. The programmer holds PROGRAM at 1, which also holds the processor in reset; it empties the memory with ERASE, then for every instruction puts its address on eight pins and its 16 bits on sixteen, and gives a pulse on WRITE. With nothing plugged in, the resistors keep all pins at 0.',
  build(m) { m.g('prog', 'PIN', [], 'prog', { mark: 'PROGRAM' }); m.g('er', 'PIN', [], 'er', { mark: 'ERASE' }); m.g('we', 'PIN', [], 'we', { mark: 'WRITE' }); for (let i = 7; i >= 0; i--) m.g('x' + i, 'PIN', [], 'x' + i, { mark: 'A' + i }); for (let i = 15; i >= 0; i--) m.g('w' + i, 'PIN', [], 'w' + i, { mark: 'D' + i }); } });
def('ASEL', { title: 'Whose address?', tier: 3, ports: [['P', 'in', 8], ['x', 'in', 8], ['prog', 'in'], ['Q', 'out', 8]],
  text: 'The program counter says which instruction is read, except while a new program is coming in: then it is the programmer.',
  build(m) { m.g('n', 'NOT', ['prog'], 'run'); for (let i = 7; i >= 0; i--) m.sub('s' + i, 'MUX2', { D: ['P' + i, 'x' + i], S: ['run', 'prog'], y: 'Q' + i }); } });
def('ROMHEAD', { title: 'Which instruction of sixteen?', tier: 3, ports: [['P', 'in', 8], ['H', 'out', 4], ['Hn', 'out', 4], ['lo', 'out', 16]],
  text: 'Turns the last hex digit of the address into one line out of sixteen. Each line runs down through all the pages below. The first digit goes down as it is, and turned over.',
  build(m) { for (let i = 0; i < 8; i++) m.g('n' + i, 'NOT', ['P' + i], i < 4 ? 'Pn' + i : 'Hn' + (i - 4)); for (let i = 0; i < 4; i++) m.alias('H' + i, 'P' + (i + 4)); for (let k = 0; k < 16; k++) m.g('lo' + k, 'AND4', range(4).map((i) => ((k >> i) & 1 ? 'P' : 'Pn') + i), 'lo' + k); } });
for (let g = 0; g < WORDS / 32; g++) def('FPAGE' + g, { title: 'Thirty-two instructions', tier: 3, ports: [['H', 'in', 4], ['Hn', 'in', 4], ['lo', 'in', 16], ['bl', 'out', 16], ['er', 'in']],
  text: 'Thirty-two instructions, one to a column, with a transistor for each bit. These transistors remember: a red one holds a 1. The two gates at the left know the first digit of the address; where one of them meets a line from above, that column is read, and the transistors in it that hold a 1 switch on (blue). Where there is no program everything is 1: that is what empty flash looks like.',
  build(m) { m.g('er', 'BUF', ['er'], 'sl'); for (const h of [0, 1]) { m.g('page' + h, 'AND4', range(4).map((i) => (((g * 2 + h) >> i) & 1 ? 'H' : 'Hn') + i), 'h' + h); for (let k = 0; k < 16; k++) { const n = h * 16 + k; m.g('s' + n, 'AND2', ['h' + h, 'lo' + k], 'w' + n); for (let b = 15; b >= 0; b--) m.g(`f${n}_${b}`, 'FLASH', ['w' + n, 'sl'], 'bl' + b, { w: g * 32 + n, bit: b, page: 'h' + h }); } } } });
def('FFOOT', { title: 'Reading and writing', tier: 3, ports: [['bl', 'in', 16], ['w', 'in', 16], ['we', 'in'], ['O', 'out', 16]],
  text: 'Reading: a resistor holds each bit line at 1, a transistor that holds a 1 pulls it down, and the NOT gate turns that round again. Writing: where the new bit is a 0, a transistor joins the bit line to 5 volts, and electrons jump onto the second gate of the one transistor whose word line is on. (A real chip raises the word line to 12 volts for that; the parts that make the 12 volts are left out here.)',
  build(m) { m.g('n', 'NOT', ['we'], 'wn'); for (let b = 15; b >= 0; b--) { m.g('z' + b, 'OR2', ['w' + b, 'wn'], 'z' + b); m.g('t' + b, 'WRITER', ['z' + b, 'bl' + b], null); m.g('p' + b, 'PULLUP', ['bl' + b], null); m.g('s' + b, 'NOT', ['bl' + b], 'O' + b); } } });
def('ROM', { title: 'Program memory', tier: 4, ports: [['P', 'in', 8], ['O', 'out', 16], ['w', 'in', 16], ['we', 'in'], ['er', 'in']],
  text: `Flash memory for ${WORDS} instructions of 16 bits: ${(WORDS * 16).toLocaleString('en')} transistors that remember, even without power. It is the same kind of memory as in the chip of an Arduino, which has 32 thousand bytes of it; this one has ${WORDS * 2}. Upload another program and the same board does something else.`,
  build(m) { m.sub('head', 'ROMHEAD', { P: 'P', H: 'H', Hn: 'Hn', lo: 'lo' }); for (let g = 0; g < WORDS / 32; g++) m.sub('page' + g, 'FPAGE' + g, { H: 'H', Hn: 'Hn', lo: 'lo', bl: 'bl', er: 'er' }); m.sub('foot', 'FFOOT', { bl: 'bl', w: 'w', we: 'we', O: 'O' }); } });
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
def('MEMSEL', { title: 'Which byte?', tier: 3, ports: [['B', 'in', 8], ['mr', 'in'], ['mw', 'in'], ['clk', 'in'], ['lo', 'out', 8], ['ra', 'out', 8], ['wp', 'out'], ['sr', 'out'], ['sw', 'out']],
  text: 'Bus B carries the address. Its lowest three bits choose one line of eight and the next three another; the byte where the two meet is the one. Addresses from 0x40 are the data memory. From 0x80 it is the screen that is meant: it gets the address, and a line that says read or one that says write.',
  build(m) {
    m.g('en', 'OR2', ['mr', 'mw'], 'on'); m.g('w', 'AND2', ['mw', 'clk'], 'wp'); for (let i = 0; i < 6; i++) m.g('n' + i, 'NOT', ['B' + i], 'Bn' + i); m.g('n7', 'NOT', ['B7'], 'Bn7');
    m.g('er', 'AND3', ['on', 'Bn7', 'B6'], 'ram'); m.g('sr', 'AND2', ['mr', 'B7'], 'sr'); m.g('sw', 'AND2', ['wp', 'B7'], 'sw'); const bit = (v, i, o) => ((v >> i) & 1 ? 'B' : 'Bn') + (i + o);
    for (let k = 0; k < 8; k++) { m.g('l' + k, 'AND4', [...range(3).map((i) => bit(k, i, 0)), 'ram'], 'lo' + k); m.g('r' + k, 'AND4', [...range(3).map((i) => bit(k, i, 3)), 'ram'], 'ra' + k); }
  } });
def('MDATA', { title: 'Byte to memory', tier: 3, ports: [['A', 'in', 8], ['mw', 'in'], ['M', 'out', 8]], text: 'Lets the byte on bus A through to the data memory and out to the screen, but only while something is being written. The rest of the time these long lines stay still.',
  build(m) { for (let i = 0; i < 8; i++) m.g('m' + i, 'AND2', ['A' + i, 'mw'], 'M' + i); } });
def('MWORD', { title: 'One byte of memory', tier: 2, ports: [['M', 'in', 8], ['D', 'out', 8], ['lo', 'in'], ['hi', 'in'], ['mr', 'in'], ['wp', 'in']], text: 'Eight cells and two gates. When both its lines are on, this is the byte that is read or written.',
  build(m) { m.g('rd', 'AND3', ['lo', 'hi', 'mr'], 'read'); m.g('wr', 'AND3', ['lo', 'hi', 'wp'], 'write'); for (let i = 0; i < 8; i++) { m.g('c' + i, 'FF', ['M' + i, 'write', '1'], 'q' + i); m.g('a' + i, 'AND2', ['q' + i, 'read'], 'y' + i); m.g('d' + i, 'DIODE', ['y' + i], 'D' + i); } } });
def('RAM64', { title: 'Data memory', tier: 4, ports: [['M', 'in', 8], ['D', 'out', 8], ['lo', 'in', 8], ['ra', 'in', 8], ['mr', 'in'], ['wp', 'in']], text: '64 bytes for whatever the program wants to remember. Snake keeps the snake here, one byte for each piece, so you can see it move through memory as it moves over the screen.',
  build(m) { for (let k = 0; k < 64; k++) m.sub('m' + k, 'MWORD', { M: 'M', D: 'D', lo: 'lo' + (k & 7), hi: 'ra' + (k >> 3), mr: 'mr', wp: 'wp' }); } });
/* the screen: a module bought ready-made.  What is inside (its own memory and what drives the glass) is simulated, but it
   is not part of the microcontroller, so it is neither drawn nor counted */
def('SCREEN', { title: 'LCD screen', tier: 4, ready: true, ports: [['M', 'in', 8], ['D', 'out', 8], ['B', 'in', 5], ['sr', 'in'], ['sw', 'in'], ['sc', 'in', 8]],
  text: 'A ready-made screen of 16 × 16 dots with two digits above it, drawn much bigger than such screens are. It plugs in, and it is not part of the microcontroller. It has 32 bytes of memory of its own, one bit for each dot, which the program reads and writes like any other memory. The two digits show the byte on the output port.',
  build(m) {
    m.g('on', 'OR2', ['sr', 'sw'], 'on'); for (let i = 0; i < 5; i++) m.g('n' + i, 'NOT', ['B' + i], 'Bn' + i); const bit = (v, i, o) => ((v >> i) & 1 ? 'B' : 'Bn') + (i + o);
    for (let k = 0; k < 8; k++) m.g('l' + k, 'AND4', [...range(3).map((i) => bit(k, i, 0)), 'on'], 'lo' + k); for (let k = 0; k < 4; k++) m.g('h' + k, 'AND3', [bit(k, 0, 3), bit(k, 1, 3), 'on'], 'hi' + k);
    for (let k = 0; k < 32; k++) m.sub('p' + k, 'MWORD', { M: 'M', D: 'D', lo: 'lo' + (k & 7), hi: 'hi' + (k >> 3), mr: 'sr', wp: 'sw' });
  } });

/* ---------------------------------------------------------------- buttons, timer, score, clock */
const KEY4 = ['up', 'down', 'left', 'right'];
const KEYPINS = [['5V', '1'], ['0V', '0'], ...KEY4.map((k, i) => ['IN' + i, 'e' + i])];
def('KEYS4', { title: 'Buttons', tier: 4, ports: [['e', 'out', 4]], text: 'A small board of its own with four buttons. Behind each one is a little circuit that waits until the button has stopped bouncing. It plugs in, and it is not part of the microcontroller.',
  build(m) { KEY4.forEach((k, i) => { m.g('k' + i, 'KEY', [], 'p' + i, { key: k, k: 7 }); m.g('db' + i, 'DELAY', ['p' + i], 'e' + i); }); KEYPINS.forEach(([t, n], k) => m.g('h' + k, 'HP', [n], null, { mark: t, right: 1 })); } });
def('LATCH5', { title: 'Input port and timer', tier: 4, ports: [['e', 'in', 4], ['A', 'in', 8], ['D', 'out', 8], ['in', 'in'], ['out', 'in'], ['port', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['sc', 'out']], text: 'The way in. Four cells for the buttons and one for the timer, an oscillator that ticks a few times a second. A press sets its cell, and the cell stays set until the program has seen it and clears it, so even a short press is never missed.',
  build(m) {
    m.g('tm', 'TIMER', [], 'e4'); m.g('nr', 'NOT', ['rst_n'], 'rst'); m.g('np', 'NOT', ['port'], 'keys'); m.g('w0', 'AND3', ['out', 'clk', 'keys'], 'wk'); m.g('w1', 'AND3', ['out', 'clk', 'port'], 'sc');
    for (let i = 0; i < 5; i++) { const b = i < 4 ? i : 7; m.g('x' + i, 'AND2', ['A' + b, 'wk'], 'z' + i); m.g('y' + i, 'NOR2', ['z' + i, 'rst'], 'cl' + i); m.g('c' + i, 'FF', ['1', 'e' + i, 'cl' + i], 'q' + i); m.g('a' + i, 'AND2', ['q' + i, 'in'], 'o' + i); m.g('d' + i, 'DIODE', ['o' + i], 'D' + b); }
  } });
def('OUT8', { title: 'Output port', tier: 4, ports: [['A', 'in', 8], ['ld', 'in'], ['rst_n', 'in'], ['sc', 'out', 8]], text: 'The way out: eight cells whose outputs leave the microcontroller. The program puts a byte here, and it stays until the next one. On this board it goes to the two digits of the screen.',
  build(m) { for (let i = 7; i >= 0; i--) m.g('c' + i, 'FF', ['A' + i, 'ld', 'rst_n'], 'sc' + i); } });
/* what a cable is plugged onto: a row of pins at the edge of the board */
const LCDPINS = [['5V', '1'], ['0V', '0'], ...range(8).map((i) => ['OUT' + i, 'M' + i]), ...range(8).map((i) => ['IN' + i, 'D' + i]), ...range(5).map((i) => ['ADR' + i, 'B' + i]), ['READ', 'sr'], ['WRITE', 'sw'], ...range(8).map((i) => ['PORT' + i, 'sc' + i])];
def('JLCD', { title: 'Connector for the screen', tier: 3, ports: [['M', 'in', 8], ['D', 'in', 8], ['B', 'in', 5], ['sr', 'in'], ['sw', 'in'], ['sc', 'in', 8]], text: 'The cable to the screen is plugged in here: eight lines for a byte going out, eight for one coming in, five for the address, one for read, one for write, and the eight lines of the output port.',
  build(m) { LCDPINS.forEach(([t, n], k) => m.g('h' + k, 'HP', [n], null, { mark: t })); } });
def('JKEY', { title: 'Connector for the buttons', tier: 3, ports: [['e', 'in', 4]], text: 'The cable from the four buttons is plugged in here.', build(m) { KEYPINS.forEach(([t, n], k) => m.g('h' + k, 'HP', [n], null, { mark: t })); } });
def('CLOCK9', { title: 'Clock and reset', tier: 4, ports: [['clk', 'out'], ['rst_n', 'out'], ['prog', 'in']], text: 'The clock runs by itself or, on STEP, once for each press of the STEP button. Reset starts the program again from the top, and holds everything still while a new program is coming in.',
  build(m) { m.g('runsw', 'RUNSW', [], 'go'); m.g('step', 'STEPBTN', [], 'one'); m.g('rk', 'KEY', [], 'rk', { key: 'reset' }); m.g('osc', 'OSC', [], 'osc'); m.g('ng', 'NOT', ['go'], 'go_n'); m.sub('sel', 'MUX2', { D: ['osc', 'one'], S: ['go', 'go_n'], y: 'raw' }); m.g('ck', 'BUF', ['raw'], 'clk'); m.g('por', 'POR', [], 'por'); m.g('rs', 'NOR3', ['por', 'rk', 'prog'], 'rst_n'); } });

def('CORE', { title: 'Processor core', tier: 4, ports: [['A', 'out', 8], ['B', 'out', 8], ['D', 'in', 8], ['P', 'out', 8], ['M', 'out', 8], ['I', 'in', 16], ['s', 'in', 4], ['c', 'in', CTL.length, CTL], ['clk', 'in'], ['rst_n', 'in'], ['C', 'out'], ['Z', 'out']],
  text: 'Three buses run down it, a column for each bit. Registers put bytes on bus A and bus B, the adder at the top makes an answer from them, and the result bus takes it back to where it is wanted.',
  build(m) {
    const c = (...n) => Object.fromEntries(n.map((x) => [x, x]));
    m.sub('buses', 'BUSES', c('A', 'B', 'D')); m.sub('alu', 'ALU16', { ...c('A', 'B', 'D', 'inv', 'cin', 'fz', 'fc', 'clk', 'rst_n', 'C', 'Z'), op: ALUOUT }); m.sub('pc', 'PC8', c('D', 'A', 'pa', 'wpc', 'clk', 'rst_n', 'P'));
    m.sub('regs', 'REGS16', { ...c('D', 'A', 'B', 'ra', 'rb', 'wr', 'clk'), sa: range(4).map((i) => 'I' + (i + 4)), sb: nn('s', 4) }); m.sub('num', 'OPERAND', c('I', 'B', 'kb', 'jb', 'bb')); m.sub('mdata', 'MDATA', c('A', 'mw', 'M'));
  } });
def('MCU8', { title: '8-bit microcontroller', tier: 5, ports: [['M', 'out', 8], ['D', 'in', 8], ['B', 'out', 5], ['sr', 'out'], ['sw', 'out'], ['sc', 'out', 8], ['e', 'in', 4]],
  text: 'Everything on this board is the microcontroller: the processor, its program memory, its data memory, its ports, a timer and a clock. In an Arduino all of it is one chip.',
  build(m) {
    const c = (...n) => Object.fromEntries(n.map((x) => [x, x])); for (let i = 5; i < 8; i++) m.n('B' + i); const B5 = nn('B', 5);
    m.sub('jlcd', 'JLCD', { ...c('M', 'D', 'sr', 'sw', 'sc'), B: B5 }); m.sub('jkey', 'JKEY', c('e'));
    m.sub('core', 'CORE', { ...c('A', 'B', 'D', 'P', 'M', 'I', 's', 'clk', 'rst_n', 'C', 'Z'), c: CTL }); m.sub('mem', 'MEMSEL', { ...c('B', 'mr', 'mw', 'clk', 'lo', 'wp', 'sr', 'sw'), ra: nn('hr', 8) });
    m.sub('asel', 'ASEL', { ...c('P', 'prog'), x: nn('px', 8), Q: 'Q' }); m.sub('rom', 'ROM', { P: 'Q', O: 'O', w: nn('pw', 16), we: 'pwe', er: 'per' }); m.sub('ir', 'IR16', c('O', 'ii', 'clk', 'rst_n', 'I')); m.sub('plug', 'PLUG', { x: nn('px', 8), w: nn('pw', 16), prog: 'prog', we: 'pwe', er: 'per' });
    m.sub('ctl', 'CONTROL16', { ...c('I', 'C', 'Z', 'clk', 'rst_n', 's'), c: CTL }); m.sub('inp', 'LATCH5', { ...c('e', 'A', 'D', 'in', 'out', 'clk', 'rst_n'), port: 'I0', sc: 'lsc' }); m.sub('outp', 'OUT8', { ...c('A', 'rst_n', 'sc'), ld: 'lsc' }); m.sub('clock', 'CLOCK9', c('clk', 'rst_n', 'prog'));
    m.sub('ram', 'RAM64', { ...c('M', 'D', 'lo', 'mr', 'wp'), ra: nn('hr', 8) });
  } });
def('SNAKE8', { title: '8-bit microcontroller with a screen and buttons', tier: 6, ports: [], text: 'An 8-bit microcontroller, like the one in the first Arduinos, built from single transistors on the big green board. A ready-made screen and a small board with four buttons are plugged into it.',
  build(m) { const c = (...n) => Object.fromEntries(n.map((x) => [x, x])), t = { ...c('M', 'D', 'sr', 'sw', 'sc'), B: nn('B', 5) }; m.sub('lcd', 'SCREEN', t); m.sub('keys', 'KEYS4', c('e')); m.sub('mcu', 'MCU8', { ...t, e: 'e' }); } });

class Microcontroller extends Machine {
  constructor(seed = 1, words = PROGRAM.words) {
    super('SNAKE8');
    const t = (this.mcu = this.top.item('mcu')), at = (p, l, n) => range(n).map((i) => this.rep(this.top.item(p).n(l + i))), w = (p, n) => range(n).map((i) => this.rep(t.n(p + i)));
    this.nets = { a: w('A', 8), b: w('B', 8), d: w('D', 8), pc: w('P', 8), ir: w('I', 16), o: w('O', 16), reg: range(16).map((k) => at('mcu.core.regs.r' + (k + 16), 'q', 8)), ram: range(64).map((k) => at('mcu.ram.m' + k, 'q', 8)), scr: range(32).map((k) => at('lcd.p' + k, 'q', 8)), score: w('sc', 8), keys: at('mcu.inp', 'q', 5), ex: this.rep(t.item('ctl').n('ex')), C: this.rep(t.n('C')), Z: this.rep(t.n('Z')), op: OPN.map((o) => this.rep(t.item('ctl').n(o))) };
    this.pins = { x: w('px', 8), w: w('pw', 16), prog: this.rep(t.n('prog')), we: this.rep(t.n('pwe')), er: this.rep(t.n('per')) };
    this.bits = addFlash(this); { const by = new Map(this.bits.map((e) => [e.out, e])), foot = t.item('rom'); this.bits = range(16).map((b) => by.get(this.sim.idx(this.rep(foot.n('bl' + b))))); }
    let r = seed; for (const m of [...this.nets.reg, ...this.nets.ram, ...this.nets.scr]) for (const n of m) { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; this.sim.val[this.sim.idx(n)] = (r >> 16) & 1; }
    this.burn(words); this.powerOn();
  }
  regs() { return this.nets.reg.map((r) => this.word(r)); }
  ram() { return this.nets.ram.map((r) => this.word(r)); }
  screen() { return this.nets.scr.map((r) => this.word(r)); }
  tick() { const n = this.src('TIMER'); this.set({ [n]: 1 }); this.set({ [n]: 0 }); }
  opOn() { return this.nets.op.findIndex((n) => this.get(n) === 1); }
  /* what the transistors of the program memory hold; and putting a program there as the factory would, all at once */
  flash() { return range(WORDS).map((k) => this.bits.reduce((v, e, b) => v | e.cell[k] << b, 0)); }
  burn(words) { this.bits.forEach((e, b) => { for (let k = 0; k < WORDS; k++) e.cell[k] = ((words[k] ?? 0xffff) >> b) & 1; }); this.sim.settle([this.sim.idx(this.pins.er)]); }
  /* the way a programmer does it, through the connector, a step at a time: PROGRAM on, ERASE, then address, bits and a pulse
     on WRITE for each instruction, and reading it back.  Yields what it is doing; ends with PROGRAM off, and the processor starts */
  *upload(words) {
    const P = this.pins, put = (nets, v) => Object.fromEntries(nets.map((n, i) => [n, (v >> i) & 1])); let bad = 0;
    this.set({ [P.prog]: 1 }); yield { step: 'hold' }; this.set({ [P.er]: 1 }); yield { step: 'erase' }; this.set({ [P.er]: 0 });
    for (let k = 0; k < words.length; k++) { this.set({ ...put(P.x, k), ...put(P.w, words[k]) }); this.set({ [P.we]: 1 }); yield { step: 'write', k }; this.set({ [P.we]: 0 }); if (this.word(this.nets.o) !== words[k]) bad++; }
    this.set({ ...put(P.x, 0), ...put(P.w, 0) }); this.set({ [P.prog]: 0 }); yield { step: 'done', bad };
  }
}
