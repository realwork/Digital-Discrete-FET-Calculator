/* ================================================================ the 4-bit adder: eight switches, four full adders, five lights */
def('NUMBERS', { title: 'The two numbers', tier: 4, ports: [['A', 'out', 4], ['B', 'out', 4]],
  text: 'Two rows of four switches. A switch puts a 1 or a 0 on its line, and the light beside it shows which. In each row the switches are worth 8, 4, 2 and 1: switch on the 4 and the 1 and you have set 5.',
  build(m) {
    for (const r of ['A', 'B']) for (let i = 0; i < 4; i++) { m.g('s' + r + i, 'SWITCH', [], r + i, { mark: r + i, row: r, bit: i }); m.g('l' + r + i, 'LAMP', [r + i], null, { mark: 1 << i }); }
  } });
def('COLUMNS', { title: 'Four full adders', tier: 4, ports: [['A', 'in', 4], ['B', 'in', 4], ['cin', 'in'], ['S', 'out', 4], ['cout', 'out']],
  text: 'One full adder for each column. Each adds the two bits above it and the carry from the column on its right, then sends its own carry to the left. The green lights show the carries.',
  build(m) {
    for (let i = 0; i < 4; i++) m.sub('fa' + i, 'FA', { a: 'A' + i, b: 'B' + i, cin: i ? 'c' + i : 'cin', s: 'S' + i, cout: i < 3 ? 'c' + (i + 1) : 'cout' });
    for (let i = 0; i < 3; i++) m.g('lc' + i, 'LAMP', ['c' + (i + 1)], null, { mark: '', k: 2, color: 'green' });
  } });
def('ANSWER', { title: 'The answer', tier: 4, ports: [['S', 'in', 4], ['c', 'in']],
  text: 'Five lights, worth 16, 8, 4, 2 and 1. Add up the ones that are lit. The fifth light is the last carry: two 4-bit numbers can add up to 30, which needs a fifth bit.',
  build(m) { for (let i = 0; i < 4; i++) m.g('l' + i, 'LAMP', ['S' + i], null, { mark: 1 << i, k: 4, color: 'amber' }); m.g('l4', 'LAMP', ['c'], null, { mark: 16, k: 4, color: 'amber' }); } });
def('ADDER4', { title: '4-bit adder', tier: 5, ports: [],
  text: 'Sets two numbers with switches, adds them, and shows the answer on lights. It works like adding on paper: each column adds its two bits and whatever was carried from the column on its right.',
  build(m) {
    m.sub('add', 'COLUMNS', { A: 'A', B: 'B', cin: '0', S: 'S', cout: 'c' });   // first, because its full adders set the width of a column
    m.sub('numbers', 'NUMBERS', { A: 'A', B: 'B' });
    m.sub('answer', 'ANSWER', { S: 'S', c: 'c' });
  } });
class AdderMachine extends Machine {
  constructor() {
    super('ADDER4');
    const t = this.top, w = (p) => range(4).map((i) => t.n(p + i)); this.nets = { A: w('A'), B: w('B'), S: [...w('S'), t.n('c')], carry: [1, 2, 3].map((i) => t.items.get('add').n('c' + i)).concat(t.n('c')) };
    this.setTo(0, 0); this.sim.settleAll();
  }
  run() { return false; }
  lines(a, b) { const o = {}; for (let i = 0; i < 4; i++) { o[this.rep(this.nets.A[i])] = (a >> i) & 1; o[this.rep(this.nets.B[i])] = (b >> i) & 1; } return o; }
  setTo(a, b) { this.sim.set(this.lines(a, b)); }
  a() { return this.word(this.nets.A); }
  b() { return this.word(this.nets.B); }
  sum() { return this.word(this.nets.S); }
}
