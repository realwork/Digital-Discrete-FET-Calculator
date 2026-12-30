/* the tiny computer against a model of what each instruction should do: random programs, every step of the way */
const mc = new TinyMachine(); log('floating nets:', mc.floating.length, JSON.stringify(mc.counts));
let seed = 5; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
const NAMES = Object.fromEntries(Object.entries(OPC).map(([k, v]) => [v, k])), seen = {};
let bad = 0, insts = 0, t0 = Date.now(), clocks = 0;
function check(prog, max) {
  mc.toggleIn(prog); if (mc.mem().join() !== prog.join()) { log('memory did not take the program'); bad++; return; }
  const m = { mem: prog.slice(), a: 0, b: 0, pc: 0, c: 0, z: 0, out: 0, halt: false }; mc.setRun(true);
  for (let k = 0; k < max && !m.halt; k++) {
    const ir = m.mem[m.pc], op = NAMES[ir >> 4], n = ir & 15; m.pc = (m.pc + 1) & 15; seen[op || 'other'] = (seen[op || 'other'] || 0) + 1;
    if (op === 'LDA') m.a = m.mem[n]; else if (op === 'ADD') { m.b = m.mem[n]; const s = m.a + m.b; m.c = s >> 8; m.a = s & 255; m.z = +!m.a; } else if (op === 'SUB') { m.b = m.mem[n]; const s = m.a - m.b; m.c = +(s >= 0); m.a = s & 255; m.z = +!m.a; }
    else if (op === 'STA') m.mem[n] = m.a; else if (op === 'LDI') m.a = n; else if (op === 'JMP') m.pc = n; else if (op === 'JC') { if (m.c) m.pc = n; } else if (op === 'JZ') { if (m.z) m.pc = n; } else if (op === 'OUT') m.out = m.a; else if (op === 'HLT') m.halt = true;
    const n0 = m.halt ? 4 : 5; for (let i = 0; i < n0; i++) mc.clock(); clocks += n0; insts++;
    const g = [mc.word(mc.nets.a), mc.word(mc.nets.b), mc.word(mc.nets.pc), mc.get(mc.nets.C), mc.get(mc.nets.Z), mc.word(mc.nets.out), mc.mem().join()].join(' '), w = [m.a, m.b, m.pc, m.c, m.z, m.out, m.mem.join()].join(' ');
    if (g !== w) { bad++; if (bad < 4) log('after', op, n, 'got ', g, '\n   wanted', w); return; }
    if (m.halt !== mc.halted()) { bad++; log('halt wrong'); return; }
  }
}
const digits = () => [2, 1, 0].map((i) => SEGCHAR.get(SEGN.split('').filter((s, j) => mc.get(mc.top.n(`s${i}_${j}`)) === 1).join('')) ?? '?').join('');
const L = (o, n = 0) => OPC[o] * 16 + n, pad = (p, data) => { const m = Array(16).fill(0); p.forEach((b, i) => (m[i] = b)); for (const k in data) m[k] = data[k]; return m; };
check(pad([L('LDA', 14), L('ADD', 15), L('OUT'), L('HLT')], { 14: 28, 15: 14 }), 10); log('28 + 14 shows', JSON.stringify(digits()));
check(pad([L('LDA', 15), L('SUB', 13), L('JC', 6), L('LDA', 12), L('OUT'), L('HLT'), L('STA', 15), L('LDA', 12), L('ADD', 14), L('STA', 12), L('JMP', 0)], { 13: 1, 14: 7, 15: 6 }), 200); log('7 x 6 shows', JSON.stringify(digits()));
for (let v = 0; v < 256; v++) { mc.toggleIn(pad([L('LDA', 15), L('OUT'), L('HLT')], { 15: v })); for (let i = 0; i < 15; i++) mc.clock(); if (+digits() !== v || digits().trim() !== String(v)) { bad++; log('display', v, digits()); } }
for (let k = 0; k < 400; k++) check(range(16).map(() => (rnd(5) ? OPC[Object.keys(OPC)[1 + rnd(rnd(3) ? 9 : 10)]] * 16 + rnd(16) : rnd(256))), 60);
// a reset in the middle, the STEP button, and RUN again
mc.press('reset'); log('reset:', mc.word(mc.nets.pc) === 0 && mc.word(mc.nets.a) === 0 && mc.step() === 0 ? 'ok' : (bad++, 'WRONG'));
log(bad ? `${bad} WRONG` : 'all right', '|', insts, 'instructions,', clocks, 'clocks in', Date.now() - t0, 'ms |', Object.entries(seen).map((e) => e.join(' ')).join(', '));
BAD = bad;
