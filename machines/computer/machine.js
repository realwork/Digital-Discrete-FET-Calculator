/* ================================================================ the tiny 8-bit computer
   16 bytes of memory, two registers, an adder, a program counter and eleven instructions.  Everything meets on one bus of
   eight lines: in each step one block puts its byte on the bus and another takes it.  An output reaches the bus through an
   AND gate and a diode, and a pull-down resistor holds each line at 0 while nobody drives it.

   The clock has two halves.  When it rises, the registers that were told to load take the byte on the bus.  When it falls,
   the step counter moves on and the control lines change, ready for the next rise. */
const CTL = ['co', 'ci', 'jp', 'mi', 'ro', 'ri', 'ii', 'io', 'ai', 'ao', 'eo', 'su', 'fi', 'bi', 'oi', 'hl'];
const CTLNAME = { co: 'counter out', ci: 'count', jp: 'jump', mi: 'address in', ro: 'memory out', ri: 'memory in', ii: 'instruction in', io: 'operand out', ai: 'A in', ao: 'A out', eo: 'sum out', su: 'subtract', fi: 'flags in', bi: 'B in', oi: 'display in', hl: 'halt' };
const OPC = { NOP: 0, LDA: 1, ADD: 2, SUB: 3, STA: 4, LDI: 5, JMP: 6, JC: 7, JZ: 8, OUT: 14, HLT: 15 };
/* the program inside the control unit: which lines are on in each step of each instruction, and what that does.
   Steps 1 and 2 fetch the instruction and are the same for all of them. */
const STEPS = [
  [null, 0, ['co', 'mi'], 'Fetch: the program counter says which address comes next.'],
  [null, 1, ['ro', 'ii', 'ci'], 'Fetch: the byte at that address goes into the instruction register, and the counter moves on by one.'],
  ['LDA', 2, ['io', 'mi'], 'The instruction’s own number goes to the address register.'], ['LDA', 3, ['ro', 'ai'], 'The byte at that address goes into A.'],
  ['ADD', 2, ['io', 'mi'], 'The instruction’s own number goes to the address register.'], ['ADD', 3, ['ro', 'bi'], 'The byte at that address goes into B.'], ['ADD', 4, ['eo', 'ai', 'fi'], 'The adder’s answer, A + B, goes back into A.'],
  ['SUB', 2, ['io', 'mi'], 'The instruction’s own number goes to the address register.'], ['SUB', 3, ['ro', 'bi'], 'The byte at that address goes into B.'], ['SUB', 4, ['eo', 'ai', 'su', 'fi'], 'The adder’s answer, A − B, goes back into A.'],
  ['STA', 2, ['io', 'mi'], 'The instruction’s own number goes to the address register.'], ['STA', 3, ['ao', 'ri'], 'A is written into memory at that address.'],
  ['LDI', 2, ['io', 'ai'], 'The instruction’s own number goes straight into A.'],
  ['JMP', 2, ['io', 'jp'], 'The instruction’s own number goes into the program counter.'],
  ['JC', 2, ['io', 'jp'], 'The last sum carried, so the program jumps.'], ['JZ', 2, ['io', 'jp'], 'The last answer was 0, so the program jumps.'],
  ['OUT', 2, ['ao', 'oi'], 'A goes to the display register.'], ['HLT', 2, ['hl'], 'The clock stops here.']];
const rowName = ([op, t]) => (op ? op.toLowerCase() + (t + 1) : 'fetch' + (t + 1));

/* ---------------------------------------------------------------- rows on the bus */
/* a register: w cells with one load clock.  D and Y are the same eight lines, the bus. */
function defReg(name, title, w, out, text, tier = 3) {
  const outs = out === true ? range(w) : out || [];
  def(name, { title, tier, ports: [['D', 'in', w], ...(outs.length ? [['Y', 'out', outs.length], ['oe', 'in']] : []), ['ld', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['Q', 'out', w]], text,
    build(m) {
      m.g('ck', 'AND2', ['ld', 'clk'], 'load');
      for (let i = 0; i < w; i++) m.g('c' + i, 'FF', ['D' + i, 'load', 'rst_n'], 'Q' + i);
      for (const i of outs) { m.g('a' + i, 'AND2', ['Q' + i, 'oe'], 'y' + i); m.g('d' + i, 'DIODE', ['y' + i], 'Y' + i); }
    } });
}
defReg('REGOUT', 'Display register', 8, false, 'Holds the byte to show. It keeps showing it while the computer works on.');
defReg('REGB8', 'Register B', 8, false, 'Holds the second number for the adder. Programs cannot use it directly.');
defReg('REGA8', 'Register A', 8, true, 'The accumulator: the one register a program works with. Every sum is made from it and ends up in it.');
defReg('REGIR', 'Instruction register', 8, [0, 1, 2, 3], 'Holds the instruction being carried out. Its left half says what to do and goes to the control unit. Its right half is the instruction’s own number, usually an address, and can go back on the bus.');
def('PC4', { title: 'Program counter', tier: 3, ports: [['D', 'in', 4], ['Y', 'out', 4], ['oe', 'in'], ['ci', 'in'], ['jp', 'in'], ['clk', 'in'], ['rst_n', 'in']],
  text: 'Holds the address of the next instruction. Each bit has a half adder that works out “plus one”, and a selector that takes either that or, for a jump, the number on the bus.',
  build(m) {
    m.g('or', 'OR2', ['ci', 'jp'], 'ld'); m.g('ck', 'AND2', ['ld', 'clk'], 'load'); m.g('nj', 'NOT', ['jp'], 'jp_n');
    for (let i = 0; i < 4; i++) {
      m.sub('ha' + i, 'HA', { a: 'Q' + i, b: i ? 'k' + i : '1', s: 'n' + i, c: 'k' + (i + 1) });
      m.sub('s' + i, 'MUX2', { D: ['n' + i, 'D' + i], S: ['jp_n', 'jp'], y: 'x' + i });
      m.g('c' + i, 'FF', ['x' + i, 'load', 'rst_n'], 'Q' + i); m.g('a' + i, 'AND2', ['Q' + i, 'oe'], 'y' + i); m.g('d' + i, 'DIODE', ['y' + i], 'Y' + i);
    }
  } });
def('MAR4', { title: 'Address register', tier: 3, ports: [['D', 'in', 4], ['ld', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['run', 'in'], ['prog', 'in'], ['A', 'out', 4]],
  text: 'Holds the address the memory is looking at. While you are programming, its selectors pass on the four address switches instead.',
  build(m) {
    m.g('ck', 'AND2', ['ld', 'clk'], 'load');
    for (let i = 0; i < 4; i++) { m.g('c' + i, 'FF', ['D' + i, 'load', 'rst_n'], 'q' + i); m.g('sw' + i, 'SWITCH', [], 'w' + i, { mark: String(1 << i), row: 'addr', bit: i, k: 2.4, one: 1 }); m.sub('s' + i, 'MUX2', { D: ['q' + i, 'w' + i], S: ['run', 'prog'], y: 'A' + i }); }
  } });
/* one byte of memory */
def('WORD8', { title: 'One byte of memory', tier: 2, ports: [['D', 'in', 8], ['Y', 'out', 8], ['A', 'in', 4], ['An', 'in', 4], ['ro', 'in'], ['wp', 'in'], ['addr', 'in', 4]],
  text: 'Eight cells and the gate that knows this byte’s address. When the four address lines spell it, the row is chosen: “memory out” then puts its bits on the bus, and a write pulse makes its cells take what is on the bus.',
  build(m) {
    m.g('sel', 'AND4', range(4).map((i) => 'addr' + i), 'row'); m.g('rd', 'AND2', ['row', 'ro'], 'read'); m.g('wr', 'AND2', ['row', 'wp'], 'write');
    for (let i = 0; i < 8; i++) { m.g('c' + i, 'FF', ['D' + i, 'write', '1'], 'q' + i); m.g('a' + i, 'AND2', ['q' + i, 'read'], 'y' + i); m.g('d' + i, 'DIODE', ['y' + i], 'Y' + i); }
  } });
def('RAM16', { title: 'Memory', tier: 4, ports: [['D', 'in', 8], ['Y', 'out', 8], ['A', 'in', 4], ['ro', 'in'], ['ri', 'in'], ['clk', 'in'], ['pw', 'in']],
  text: 'Sixteen bytes, one to a row, holding both the program and its numbers. There is nothing here but cells and gates, so you can read the whole memory off its lights.',
  build(m) {
    for (let i = 0; i < 4; i++) m.g('n' + i, 'NOT', ['A' + i], 'An' + i);
    m.g('w1', 'AND2', ['ri', 'clk'], 'cw'); m.g('w2', 'OR2', ['cw', 'pw'], 'wp');
    for (let k = 0; k < 16; k++) m.sub('m' + k, 'WORD8', { D: 'D', Y: 'Y', A: 'A', An: 'An', ro: 'ro', wp: 'wp', addr: range(4).map((i) => ((k >> i) & 1 ? 'A' : 'An') + i) });
  } });
def('DATASW', { title: 'Data switches', tier: 3, ports: [['Y', 'out', 8], ['prog', 'in']],
  text: 'Eight switches that spell one byte. While you are programming they drive the bus, and the WRITE button puts the byte into memory at the address set on the address switches.',
  build(m) { for (let i = 0; i < 8; i++) { m.g('sw' + i, 'SWITCH', [], 'w' + i, { mark: String(1 << i), row: 'data', bit: i, one: 1 }); m.g('a' + i, 'AND2', ['w' + i, 'prog'], 'y' + i); m.g('d' + i, 'DIODE', ['y' + i], 'Y' + i); } } });
def('BUSEND', { title: 'Bus', tier: 3, ports: [['D', 'in', 8]],
  text: 'The end of the eight bus lines. A light shows what each one carries, and a 10 kΩ resistor holds it at 0 while nothing drives it.',
  build(m) { for (let i = 0; i < 8; i++) { m.g('l' + i, 'LAMP', ['D' + i], null, { mark: 1 << i, k: 3, color: 'amber' }); m.g('pd' + i, 'PULLDOWN', ['D' + i], null); } } });

/* ---------------------------------------------------------------- arithmetic */
def('FLAG2', { title: 'Flags', tier: 2, ports: [['cy', 'in'], ['any', 'in'], ['fi', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['C', 'out'], ['Z', 'out']],
  text: 'Two cells that remember how the last sum came out: C, that it carried, and Z, that the answer was 0. The conditional jumps look at them.',
  build(m) { m.g('ck', 'AND2', ['fi', 'clk'], 'load'); m.g('nz', 'NOT', ['any'], 'zero'); m.g('c', 'FF', ['cy', 'load', 'rst_n'], 'C'); m.g('z', 'FF', ['zero', 'load', 'rst_n'], 'Z'); } });
def('ALU8', { title: 'Adder', tier: 4, ports: [['A', 'in', 8], ['B', 'in', 8], ['su', 'in'], ['eo', 'in'], ['Y', 'out', 8], ['fi', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['C', 'out'], ['Z', 'out']],
  text: 'Eight full adders, one to a column, adding A and B all the time. To subtract, the XOR gates flip every bit of B and a 1 goes in as the first carry, because A − B = A + (NOT B) + 1. The answer only reaches the bus when “sum out” is on.',
  build(m) {
    for (let i = 0; i < 8; i++) {
      m.g('x' + i, 'XOR2', ['B' + i, 'su'], 'b' + i); m.sub('fa' + i, 'FA', { a: 'A' + i, b: 'b' + i, cin: i ? 'c' + i : 'su', s: 's' + i, cout: 'c' + (i + 1) });
      m.g('a' + i, 'AND2', ['s' + i, 'eo'], 'y' + i); m.g('d' + i, 'DIODE', ['y' + i], 'Y' + i); m.g('z' + i, 'DIODE', ['s' + i], 'any');
    }
    m.g('pdz', 'PULLDOWN', ['any'], null);
    m.sub('flags', 'FLAG2', { cy: 'c8', any: 'any', fi: 'fi', clk: 'clk', rst_n: 'rst_n', C: 'C', Z: 'Z' });
  } });

/* ---------------------------------------------------------------- control */
def('STEPPER', { title: 'Step counter', tier: 3, ports: [['clk', 'in'], ['rst_n', 'in'], ['run', 'in'], ['T', 'out', 5]],
  text: 'Five steps to every instruction. A 1 walks along the cells, one place each time the clock falls; when they are all 0 it is step 1 again.',
  build(m) {
    m.g('t0', 'NOR4', range(4).map((i) => 't' + (i + 1)), 't0');
    for (let i = 1; i < 5; i++) m.g('c' + i, 'FFN', ['t' + (i - 1), 'clk', 'rst_n'], 't' + i);
    for (let i = 0; i < 5; i++) m.g('r' + i, 'AND2', ['t' + i, 'run'], 'T' + i);
  } });
const OPLIST = Object.keys(OPC).filter((o) => o !== 'NOP');
def('OPDEC', { title: 'Instruction decoder', tier: 3, ports: [['I', 'in', 4], ['op', 'out', OPLIST.length, OPLIST]],
  text: 'One gate for each instruction. Each watches for its own pattern in the left half of the instruction register.',
  build(m) { for (let i = 0; i < 4; i++) m.g('n' + i, 'NOT', ['I' + i], 'I' + i + '_n'); for (const o of OPLIST) m.g(o, 'AND4', [3, 2, 1, 0].map((i) => 'I' + i + ((OPC[o] >> i) & 1 ? '' : '_n')), o); } });
const ROWN = STEPS.map(rowName);
def('ROWSEL', { title: 'Which row?', tier: 3, ports: [['T', 'in', 5], ['op', 'in', OPLIST.length, OPLIST], ['C', 'in'], ['Z', 'in'], ['row', 'out', ROWN.length, ROWN]],
  text: 'Turns “this instruction” and “this step” into one row of the control matrix. The rows for the conditional jumps also need their flag.',
  build(m) { STEPS.forEach((s, k) => { if (!s[0]) m.g('g' + k, 'BUF', ['T' + s[1]], ROWN[k]); else { const f = s[0] === 'JC' ? ['C'] : s[0] === 'JZ' ? ['Z'] : []; m.g('g' + k, 'AND' + (2 + f.length), ['T' + s[1], s[0], ...f], ROWN[k]); } }); } });
def('CTLROM', { title: 'Control matrix', tier: 3, ports: [['row', 'in', ROWN.length, ROWN], ['c', 'out', CTL.length, CTL]],
  text: 'The program inside the computer. A diode where a row meets a column means “in this step, switch on this line”. One row is on at a time.',
  build(m) { STEPS.forEach((s, k) => s[2].forEach((c) => m.g(`d${k}_${c}`, 'DIODE', [ROWN[k]], 'l_' + c))); for (const c of CTL) { m.g('pd_' + c, 'PULLDOWN', ['l_' + c], null); m.g('b_' + c, 'BUF', ['l_' + c], c); } } });
def('CONTROL8', { title: 'Control unit', tier: 4, ports: [['I', 'in', 4], ['C', 'in'], ['Z', 'in'], ['clk', 'in'], ['rst_n', 'in'], ['run', 'in'], ['c', 'out', CTL.length, CTL]],
  text: 'Reads the instruction, counts the steps, and in each step switches on the control lines that make the right byte move to the right place.',
  build(m) {
    m.sub('step', 'STEPPER', { clk: 'clk', rst_n: 'rst_n', run: 'run', T: 'T' }); m.sub('dec', 'OPDEC', { I: 'I', op: OPLIST });
    m.sub('sel', 'ROWSEL', { T: 'T', op: OPLIST, C: 'C', Z: 'Z', row: ROWN }); m.sub('rom', 'CTLROM', { row: ROWN, c: CTL });
  } });

/* ---------------------------------------------------------------- the part you use */
def('CLOCK8', { title: 'Clock and buttons', tier: 4, ports: [['hl', 'in'], ['clk', 'out'], ['rst_n', 'out'], ['prog', 'out'], ['run', 'out'], ['pw', 'out']],
  text: 'The clock runs by itself or, on STEP, once for each press of the STEP button. A halt instruction holds it still. PROGRAM keeps the computer in reset while you write into its memory with the switches and WRITE.',
  build(m) {
    m.g('osc', 'OSC', [], 'osc'); m.g('runsw', 'RUNSW', [], 'go'); m.g('step', 'STEPBTN', [], 'one'); m.g('por', 'POR', [], 'por');
    m.g('rk', 'KEY', [], 'rk', { key: 'reset' }); m.g('ps', 'SWITCH', [], 'prog', { mark: 'PROGRAM', row: 'prog', one: 1 }); m.g('wk', 'KEY', [], 'wk', { key: 'write' });
    m.g('ng', 'NOT', ['go'], 'go_n'); m.sub('sel', 'MUX2', { D: ['osc', 'one'], S: ['go', 'go_n'], y: 'raw' });
    m.g('nh', 'NOT', ['hl'], 'hl_n'); m.g('ck', 'AND2', ['raw', 'hl_n'], 'clk');
    m.g('np', 'NOT', ['prog'], 'run'); m.g('rs', 'NOR3', ['por', 'rk', 'prog'], 'rst_n');
    m.g('deb', 'DELAY', ['wk'], 'wd'); m.g('wa', 'AND2', ['wd', 'prog'], 'pw');
  } });
def('ZEROS', { title: 'Hide leading zeros', tier: 2, ports: [['H', 'in', 2], ['T', 'in', 4], ['bt', 'out']],
  text: 'Turns the tens digit off when it and the hundreds are both 0, so 7 shows as 7 and not as 07.',
  build(m) { m.g('t', 'NOR6', ['H0', 'H1', 'T0', 'T1', 'T2', 'T3'], 'bt'); } });
def('FIX3', { title: 'Add 3 if 5 or more', tier: 2, ports: [['X', 'in', 4], ['Y', 'out', 4]],
  text: 'One step of turning binary into decimal. A decimal digit must carry once it reaches 10, but four bits carry at 16. So before a digit is doubled, 5 or more gets 3 added, and the carry then comes at the right moment. Each output has its own few gates.',
  build(m) {
    for (let i = 0; i < 4; i++) m.g('n' + i, 'NOT', ['X' + i], 'n' + i);
    m.g('o1', 'OR2', ['X1', 'X0'], 'o1'); m.g('a1', 'AND2', ['X2', 'o1'], 'a1'); m.g('y3', 'OR2', ['X3', 'a1'], 'Y3');
    m.g('a2', 'AND3', ['X2', 'n1', 'n0'], 'a2'); m.g('a3', 'AND2', ['X3', 'X0'], 'a3'); m.g('y2', 'OR2', ['a2', 'a3'], 'Y2');
    m.g('o2', 'OR2', ['n2', 'X0'], 'o2'); m.g('a4', 'AND2', ['X1', 'o2'], 'a4'); m.g('a5', 'AND2', ['X3', 'n0'], 'a5'); m.g('y1', 'OR2', ['a4', 'a5'], 'Y1');
    m.g('a6', 'AND3', ['n3', 'n2', 'X0'], 'a6'); m.g('a7', 'AND3', ['X2', 'X1', 'n0'], 'a7'); m.g('y0', 'OR3', ['a5', 'a6', 'a7'], 'Y0');
  } });
def('TODEC', { title: 'Binary to decimal', tier: 3, ports: [['V', 'in', 8], ['U', 'out', 4], ['T', 'out', 4], ['H', 'out', 2]],
  text: 'Turns the eight bits into hundreds, tens and units. The bits move along seven cells; each time a decimal digit is about to be doubled, its cell adds 3 first if it is 5 or more.',
  build(m) {
    const c = (name, x3, x2, x1, x0, y) => m.sub(name, 'FIX3', { X: [x0, x1, x2, x3], Y: y });
    c('c1', '0', 'V7', 'V6', 'V5', 'c1y'); c('c2', 'c1y2', 'c1y1', 'c1y0', 'V4', 'c2y'); c('c3', 'c2y2', 'c2y1', 'c2y0', 'V3', 'c3y'); c('c4', 'c3y2', 'c3y1', 'c3y0', 'V2', 'c4y');
    c('c5', 'c4y2', 'c4y1', 'c4y0', 'V1', ['U1', 'U2', 'U3', 'T0']); c('c6', '0', 'c1y3', 'c2y3', 'c3y3', ['c6y0', 'c6y1', 'c6y2', 'H1']); c('c7', 'c6y2', 'c6y1', 'c6y0', 'c4y3', ['T1', 'T2', 'T3', 'H0']);
    m.alias('U0', 'V0');
  } });
const SEG21 = range(21).map((k) => `s${2 - Math.floor(k / 7)}_${k % 7}`);   // hundreds first
def('SHOW8', { title: 'Display driver', tier: 4, ports: [['V', 'in', 8], ['SEG', 'out', 21, SEG21]],
  text: 'Turns the byte in the display register into an ordinary number, 0 to 255: first into three decimal digits, then into the segments of each.',
  build(m) {
    m.sub('bcd', 'TODEC', { V: 'V', U: 'U', T: 'T', H: 'H' }); m.sub('zeros', 'ZEROS', { H: 'H', T: 'T', bt: 'bt' });
    const S = (i) => range(7).map((j) => `s${i}_${j}`);
    m.sub('d2', 'DIGITH', { H: 'H', SEG: S(2) }); m.sub('d1', 'DIGIT8', { B: 'T', blank: 'bt', SEG: S(1) }); m.sub('d0', 'DIGIT8', { B: 'U', blank: '0', SEG: S(0) });
  } });
def('DIGITS3', { title: 'Display', tier: 4, ports: [['SEG', 'in', 21, SEG21]],
  text: 'Three digits of seven lights each. They show what the program last sent to the display register.',
  build(m) { for (const i of [2, 1, 0]) m.g('led' + i, 'LED7', range(7).map((j) => `s${i}_${j}`), null, { digit: i, k: 6 }); } });
def('DIGITH', { title: 'Hundreds driver', tier: 3, ports: [['H', 'in', 2], ['SEG', 'out', 7, SEGN.split('').map((s) => 'seg_' + s)]],
  text: 'The hundreds digit can only be 1, 2 or dark, so it needs no decoder: one line has the diodes of a 1, the other those of a 2.',
  build(m) {
    [1, 2].forEach((v, i) => { for (const s of SEGS[v]) m.g(`d${v}${s}`, 'DIODE', ['H' + i], s); });
    for (const s of SEGN) { if (s !== 'f') { m.g('pd_' + s, 'PULLDOWN', [s], null); m.g('tr_' + s, 'DRIVER', [s], 'seg_' + s); } else m.g('tr_f', 'DRIVER', ['0'], 'seg_f'); }
  } });
def('DIGIT8', { title: 'Digit driver', tier: 3, ports: [['B', 'in', 4], ['blank', 'in'], ['SEG', 'out', 7, SEGN.split('').map((s) => 'seg_' + s)]],
  text: 'Drives one digit. The decoder picks one of ten lines, the diodes turn that line into segments, and a transistor for each segment switches the light.',
  build(m) {
    m.g('nb', 'NOT', ['blank'], 'en'); m.sub('dec', 'DEC10', { B: 'B', en: 'en', N: 'n' }); m.sub('rom', 'SEGROM', { N: 'n', SG: SEGN.split('') });
    for (const s of SEGN) m.g('tr_' + s, 'DRIVER', [s], 'seg_' + s);
  } });

def('TINY8', { title: 'Tiny 8-bit computer', tier: 5, ports: [],
  text: 'A whole computer. The bus runs down the board, one column to a bit, and every register is a row hanging on it. The control unit on the left decides, step by step, which row speaks and which row listens.',
  build(m) {
    const c = (...n) => Object.fromEntries(n.map((x) => (Array.isArray(x) ? x : [x, x])));
    m.sub('digits', 'DIGITS3', { SEG: SEG21 });
    m.sub('show', 'SHOW8', { V: 'O', SEG: SEG21 });
    m.sub('clock', 'CLOCK8', c('hl', 'clk', 'rst_n', 'prog', 'run', 'pw'));
    m.sub('ctl', 'CONTROL8', { I: ['I4', 'I5', 'I6', 'I7'], ...c('C', 'Z', 'clk', 'rst_n', 'run'), c: CTL });
    m.sub('bus', 'BUSEND', { D: 'W' });
    m.sub('out', 'REGOUT', { D: 'W', ...c(['ld', 'oi'], 'clk', 'rst_n'), Q: 'O' });
    m.sub('rega', 'REGA8', { D: 'W', Y: 'W', ...c(['oe', 'ao'], ['ld', 'ai'], 'clk', 'rst_n'), Q: 'A' });
    m.sub('alu', 'ALU8', { A: 'A', B: 'B', ...c('su', 'eo', 'fi', 'clk', 'rst_n', 'C', 'Z'), Y: 'W' });
    m.sub('regb', 'REGB8', { D: 'W', ...c(['ld', 'bi'], 'clk', 'rst_n'), Q: 'B' });
    m.sub('ir', 'REGIR', { D: 'W', Y: range(4).map((i) => 'W' + i), ...c(['oe', 'io'], ['ld', 'ii'], 'clk', 'rst_n'), Q: 'I' });
    m.sub('pc', 'PC4', { D: range(4).map((i) => 'W' + i), Y: range(4).map((i) => 'W' + i), ...c(['oe', 'co'], 'ci', 'jp', 'clk', 'rst_n') });
    m.sub('mar', 'MAR4', { D: range(4).map((i) => 'W' + i), ...c(['ld', 'mi'], 'clk', 'rst_n', 'run', 'prog'), A: 'M' });
    m.sub('ram', 'RAM16', { D: 'W', Y: 'W', A: 'M', ...c('ro', 'ri', 'clk', 'pw') });
    m.sub('data', 'DATASW', { Y: 'W', prog: 'prog' });
  } });

class TinyMachine extends Machine {
  constructor() {
    super('TINY8');
    const t = this.top, w = (p, n) => range(n).map((i) => this.rep(t.n(p + i))), at = (p, l, n) => range(n).map((i) => this.rep(t.item(p).n(l + i)));
    this.nets = { bus: w('W', 8), a: w('A', 8), b: w('B', 8), out: w('O', 8), ir: w('I', 8), pc: at('pc', 'Q', 4), mar: at('mar', 'q', 4), addr: w('M', 4), t: at('ctl.step', 'T', 5),
      mem: range(16).map((k) => at('ram.m' + k, 'q', 8)), row: ROWN.map((r) => this.rep(t.item('ctl').n(r))), ctl: CTL.map((c) => this.rep(t.n(c))), C: this.rep(t.n('C')), Z: this.rep(t.n('Z')), hl: this.rep(t.n('hl')),
      sw: { data: range(8).map((i) => this.rep(t.item('data').n('w' + i))), addr: range(4).map((i) => this.rep(t.item('mar').n('w' + i))), prog: [this.rep(t.n('prog'))] } };
    // memory wakes up with whatever its cells fall into
    let r = 77; for (const m of this.nets.mem) for (const n of m) { r = (r * 1103515245 + 12345) & 0x7fffffff; this.sim.val[this.sim.idx(n)] = (r >> 16) & 1; }
    this.powerOn();
  }
  setSw(kind, v) { const o = {}; this.nets.sw[kind].forEach((n, i) => (o[n] = (v >> i) & 1)); this.set(o); }
  /* write a program in the way a person would: PROGRAM on, then for each byte its address, its bits and WRITE */
  toggleIn(bytes) { this.setSw('prog', 1); bytes.forEach((b, a) => { this.setSw('addr', a); this.setSw('data', b); this.press('write'); }); this.setSw('prog', 0); }
  halted() { return this.get(this.nets.hl) === 1; }
  mem() { return this.nets.mem.map((m) => this.word(m)); }
  step() { return this.nets.t.findIndex((n) => this.get(n) === 1); }
  rowOn() { return this.nets.row.findIndex((n) => this.get(n) === 1); }
}
