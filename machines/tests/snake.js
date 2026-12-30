/* the processor against a model of the published instructions: random programs, compared after every instruction */
let seed = 3; const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >> 8) % n; }, seen = {}, GAME = PROGRAM; let insts = 0, t0 = performance.now(), clocks = 0, tc = 0;
function model(words, regs, ram, scr) { return { w: words, r: regs.slice(), m: ram.slice(), s: scr.slice(), pc: 0, c: 0, z: 0, score: 0, keys: 0 }; }
function doOne(m) {
  const w = m.w[m.pc] ?? 0, d = (w >> 4) & 15, r = w & 15, k = ((w >> 4) & 0xf0) | (w & 15), h = w >> 12; m.pc = (m.pc + 1) & 255; const A = m.r[d], B = m.r[r];
  const sub = (x, y, keep) => { m.c = +(y > x); const v = (x - y) & 255; m.z = +!v; if (keep) m.r[d] = v; }, log1 = (v) => { m.r[d] = v & 255; m.z = +!(v & 255); }, top6 = w >> 10; let n = '?';
  if (top6 === 3) { n = 'add'; const v = A + B; m.c = v >> 8; log1(v); } else if (top6 === 6) { n = 'sub'; sub(A, B, 1); } else if (top6 === 5) { n = 'cp'; sub(A, B); } else if (top6 === 8) { n = 'and'; log1(A & B); } else if (top6 === 9) { n = 'eor'; log1(A ^ B); } else if (top6 === 10) { n = 'or'; log1(A | B); } else if (top6 === 11) { n = 'mov'; m.r[d] = B; }
  else if (h === 3) { n = 'cpi'; sub(A, k); } else if (h === 5) { n = 'subi'; sub(A, k, 1); } else if (h === 6) { n = 'ori'; log1(A | k); } else if (h === 7) { n = 'andi'; log1(A & k); } else if (h === 14) { n = 'ldi'; m.r[d] = k; }
  else if ((w & 0xfe0f) === 0x900c) { n = 'ld'; const x = m.r[10]; m.r[d] = x >> 7 ? m.s[x & 31] : x >> 6 ? m.m[x & 63] : 0; } else if ((w & 0xfe0f) === 0x920c) { n = 'st'; const x = m.r[10]; if (x >> 7) m.s[x & 31] = A; else if (x >> 6) m.m[x & 63] = A; }
  else if (w === 0x9409) { n = 'ijmp'; m.pc = m.r[14]; } else if ((w & 0xfe0f) === 0x9403) { n = 'inc'; log1(A + 1); } else if ((w & 0xfe0f) === 0x940a) { n = 'dec'; log1(A - 1); } else if ((w & 0xfe0f) === 0x9406) { n = 'lsr'; m.c = A & 1; log1(A >> 1); }
  else if (w >> 11 === 22) { n = 'in'; m.r[d] = m.keys; } else if (w >> 11 === 23) { n = 'out'; if (w & 1) m.score = A; else m.keys &= ~A; } else if (h === 12) { n = 'rjmp'; m.pc = (m.pc + (w & 255)) & 255; } else if (h === 15) { const f = w & 1 ? m.z : m.c, set = !((w >> 10) & 1); n = (set ? 'brbs' : 'brbc') + (w & 1 ? ' z' : ' c'); if (!!f === set) { n += ' taken'; m.pc = (m.pc + (((w >> 3) & 127) << 25 >> 25)) & 255; } } else if (w === 0) n = 'nop';
  seen[n] = (seen[n] || 0) + 1;
}
const state = (mc) => [mc.word(mc.nets.pc), mc.get(mc.nets.C), mc.get(mc.nets.Z), mc.word(mc.nets.score), mc.regs(), mc.ram(), mc.screen()].join(), want = (m) => [m.pc, m.c, m.z, m.score, m.r, m.m, m.s].join(), ports = (mc) => mc.nets.keys.reduce((s, n, i) => s | mc.get(n) << (i < 4 ? i : 7), 0);
const RR = [0x0c00, 0x1800, 0x1400, 0x2000, 0x2400, 0x2800, 0x2c00], RK = [0x3000, 0x5000, 0x6000, 0x7000, 0xe000], O1 = [0x9403, 0x9406, 0x940a];
function randomWord() { const d = rnd(16) << 4, r = rnd(16), k = rnd(16) << 8 | r; switch (rnd(12)) { case 0: case 1: return RR[rnd(7)] | 0x300 | d | r; case 2: case 3: return RK[rnd(5)] | d | k; case 4: return 0xe000 | 0xa0 | (4 + rnd(6)) << 8 | r; case 5: return 0x910c | d; case 6: return 0x930c | d; case 7: return O1[rnd(3)] | 0x100 | d; case 8: return [0xb100, 0xb900][rnd(2)] | d | rnd(2); case 9: return 0xf000 | rnd(2) << 10 | rnd(20) << 3 | rnd(2); case 10: return rnd(6) ? 0xf000 | rnd(2) << 10 | rnd(128) << 3 | rnd(2) : rnd(3) ? 0xc000 | rnd(4096) : 0; default: return rnd(4) ? RR[rnd(7)] | 0x300 | d | r : 0x9409; } }
for (let p = 0; p < 40 && BAD < 3; p++) {
  PROGRAM = { words: Array.from({ length: 256 }, randomWord) }; const mc = new SnakeMachine(p + 1), m = model(PROGRAM.words, mc.regs(), mc.ram(), mc.screen()); mc.setRun(true); if (!p) log('parts with nothing driving them:', mc.floating.length, JSON.stringify(mc.counts));
  for (let i = 0; i < 500; i++) {
    if (!rnd(9)) { const k = rnd(5); if (k < 4) mc.press(KEY4[k]); else mc.tick(); m.keys |= k < 4 ? 1 << k : 128; }
    const at = m.pc; doOne(m); const t = performance.now(); mc.clock(); mc.clock(); tc += performance.now() - t; clocks += 2; insts++; if (state(mc) !== want(m) || ports(mc) !== m.keys) { BAD++; log('program', p, 'after', (PROGRAM.words[at] ?? 0).toString(16), 'at', at, '\n got   ', state(mc).slice(0, 90), ports(mc), '\n wanted', want(m).slice(0, 90), m.keys); break; }
  }
}
log(BAD ? BAD + ' WRONG' : 'all right', '|', insts, 'instructions |', Math.round(clocks / tc * 1000), 'clocks a second on random programs |', Object.entries(seen).map((e) => e.join(' ')).join(', '));
/* the game: speed, and how much work a step of the snake is */
PROGRAM = GAME; { const mc = new SnakeMachine(7); mc.setRun(true); log('the game:', PROGRAM.words.length, 'instructions,', PROGRAM.words.reduce((s, w) => s + w.toString(2).replace(/0/g, '').length, 0), 'diodes,', JSON.stringify(mc.counts));
  const show = () => { const s = mc.screen(); for (let y = 0; y < 16; y++) log(range(16).map((x) => ((s[y * 2 + (x >> 3)] >> (x & 7)) & 1 ? '#' : '.')).join('')); };
  for (let i = 0; i < 1500; i++) mc.clock(); mc.press('right'); for (let i = 0; i < 40; i++) mc.clock(); const steps = [];
  const waiting = () => { const p = mc.word(mc.nets.pc); return p === PROGRAM.labels.wait && mc.get(mc.nets.ex) === 0; };
  for (const k of ['', '', 'up', '', '', 'left', '', '', '', 'down', '']) { if (k) mc.press(k); for (let i = 0; i < 60; i++) mc.clock(); while (!waiting()) mc.clock(); mc.tick(); let n = 0; do { mc.clock(); n++; } while (ports(mc) & 128 || !waiting()); steps.push(n); }
  show(); log('clocks for one step of the snake:', steps.join()); mc.sim.evals = 0; const t = performance.now(); for (let i = 0; i < 60000; i++) { mc.clock(); if (i % 2000 === 0) mc.tick(); } const s = (performance.now() - t) / 1000; log('speed:', Math.round(60000 / s), 'clocks a second,', Math.round(mc.sim.evals / 60000), 'gates looked at per clock'); }

/* the game against a separate model of Snake: a player that looks for its way to the food; after every step the lights on the
   screen, the score and the bytes in memory must be what the model says */
{
  const D4 = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }, BIT4 = { up: 1, down: 2, left: 4, right: 8 }, L = PROGRAM.labels, key = (x, y) => y * 16 + x; let games = 0, moves = 0, ends = {}, most = 0;
  const lit = (mc) => { const s = mc.screen(), o = new Set(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((s[y * 2 + (x >> 3)] >> (x & 7)) & 1) o.add(key(x, y)); return o; };
  const same = (a, b) => a.size === b.size && [...a].every((v) => b.has(v)), wrong = (t) => { BAD++; log('GAME WRONG:', t); };
  const at = (mc, a, b) => { const p = mc.word(mc.nets.pc); return mc.get(mc.nets.ex) === 0 && p >= a && p < b; };
  const until = (mc, f, what) => { for (let i = 0; i < 6000; i++) { if (f()) return true; mc.clock(); } wrong('never came to ' + what); return false; };
  function way(body, food, dir) {   // the first move of a shortest way to the food, or else into the biggest open space
    const no = new Set(body.slice(0, -1)), h = body[0], hx = h & 15, hy = h >> 4, step = (x, y, d) => { const u = x + D4[d][0], v = y + D4[d][1]; return u < 0 || v < 0 || u > 15 || v > 15 || no.has(key(u, v)) ? -1 : key(u, v); }; let bestD = null, room = -1;
    const flood = (s, goal) => { const seen2 = new Map([[s, 0]]), q = [s]; for (const c of q) { if (c === goal) return [seen2.get(c), seen2.size]; for (const d in D4) { const n = step(c & 15, c >> 4, d); if (n >= 0 && !seen2.has(n)) { seen2.set(n, seen2.get(c) + 1); q.push(n); } } } return [Infinity, seen2.size]; };
    let near = Infinity; for (const d in D4) { if ((BIT4[d] | dir) === 3 || (BIT4[d] | dir) === 12) continue; const n = step(hx, hy, d); if (n < 0) continue; const [far] = flood(n, food), [, size] = flood(n, -1); if (far < near && size > body.length) { near = far; bestD = d; } else if (near === Infinity && size > room) { room = size; bestD = d; } }
    return bestD;
  }
  const t0 = performance.now();
  for (const plan of ['win', 'wall', 'bite', 'win']) {
    if (BAD) break; const mc = new SnakeMachine(100 + games++); mc.setRun(true); let body = [0x86, 0x85, 0x84], dir = 8, food = -1, score = 0, over = false;
    if (!until(mc, () => at(mc, L.ready, L.wait), 'the start')) break; const s0 = lit(mc); food = [...s0].find((v) => !body.includes(v)); if (s0.size !== 4 || !body.every((b) => s0.has(b))) wrong('the first picture'); if (mc.ram().filter((v) => v).length !== 3) wrong('memory is not empty but for the snake');
    let want2 = plan === 'win' ? way(body, food, dir) : 'right';
    for (let n = 0; n < 4000 && !BAD; n++) {
      if (n === 3) { const back = { 1: 'down', 2: 'up', 4: 'right', 8: 'left' }[dir]; mc.press(back); for (let i = 0; i < 60; i++) mc.clock(); }   // straight back: nothing must come of it
      if (want2) mc.press(want2); if (n === 0 && !until(mc, () => at(mc, L.wait, L.step), 'the game')) break; for (let i = 0; i < 70; i++) mc.clock(); until(mc, () => at(mc, L.wait, L.step), 'the waiting loop');
      mc.tick(); const nd = want2 ? BIT4[want2] : dir; dir = nd; const name = Object.keys(BIT4).find((k) => BIT4[k] === dir), hx = (body[0] & 15) + D4[name][0], hy = (body[0] >> 4) + D4[name][1], nh = key(hx, hy); moves++;
      if (hx < 0 || hy < 0 || hx > 15 || hy > 15) over = 'wall'; else if (nh === food) { body = [nh, ...body]; score++; if (score === 60) over = 'won'; } else { body = [nh, ...body.slice(0, -1)]; if (body.indexOf(nh, 1) > 0) over = 'bite'; }
      const ate = nh === food; if (!until(mc, () => (over ? at(mc, L.over, L.over + 1) : at(mc, L.wait, L.wait + 1)) && mc.get(mc.nets.keys[4]) === 0, over ? 'the end after ' + over : 'the next step')) break;
      const s = lit(mc), sc = mc.word(mc.nets.score); if (sc !== (Math.floor(score / 10) * 16 + score % 10)) wrong(`score ${sc.toString(16)}, should be ${score}`); if (over) { ends[over] = (ends[over] || 0) + 1; most = Math.max(most, score); for (let i = 0; i < 9; i++) { mc.tick(); for (let j = 0; j < 400; j++) mc.clock(); } if (!at(mc, L.over, L.start + 999)) wrong('it does not wait for a key after the end'); mc.press('up'); if (!until(mc, () => at(mc, L.ready, L.wait), 'a new game')) break; if (mc.word(mc.nets.score) !== 0 || lit(mc).size !== 4) wrong('the new game does not start clean'); break; }
      const b = new Set(body); if (ate) { const nf = [...s].filter((v) => !b.has(v)); if (nf.length !== 1) { wrong('after eating there are ' + nf.length + ' new lights'); break; } food = nf[0]; } const wf = new Set([...body, food]); if (!same(s, b) && !same(s, wf)) wrong(`step ${n}: the lights are not where the model has them`);
      const m = mc.ram(), tail = mc.word(mc.nets.reg[11]), got = body.map((_, i) => m[(tail - i) & 63]); if (got.join() !== body.join()) wrong('the snake in memory is ' + got.join() + ', should be ' + body.join()); if (m.filter((v) => v).length !== body.filter((v) => v).length) wrong('memory holds more than the snake');
      want2 = plan === 'win' ? way(body, food, dir) : plan === 'wall' ? null : body.length < 6 ? way(body, food, dir) : { 1: 'right', 8: 'down', 2: 'left', 4: 'up' }[dir]; if (plan === 'win' && !want2) want2 = null;
    }
  }
  if (!BAD && !(ends.won && ends.wall && ends.bite)) wrong('not every ending was seen');
  log(BAD ? 'GAME WRONG' : 'the game is right', '|', games, 'games,', moves, 'steps checked, ends', JSON.stringify(ends), 'best score', most, '|', ((performance.now() - t0) / 1000).toFixed(1), 's');
}
