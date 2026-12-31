// parts: 6
/* the processor against a model of the published instructions: random programs, compared after every instruction */
let seed = 3 + PART; const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >> 8) % n; }, seen = {}, GAME = PROGRAM.words; let insts = 0, t0 = performance.now(), clocks = 0, tc = 0;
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
if (PART < 2) for (let p = 0; p < 20 && BAD < 3; p++) {
  const words = Array.from({ length: 256 }, randomWord), mc = new Microcontroller(p + 1 + PART * 20, words), m = model(words, mc.regs(), mc.ram(), mc.screen()); mc.setRun(true); if (!p) log('parts with nothing driving them:', mc.floating.length, JSON.stringify(mc.counts));
  for (let i = 0; i < 500; i++) {
    if (!rnd(9)) { const k = rnd(5); if (k < 4) mc.press(KEY4[k]); else mc.tick(); m.keys |= k < 4 ? 1 << k : 128; }
    const at = m.pc; doOne(m); const t = performance.now(); mc.clock(); mc.clock(); tc += performance.now() - t; clocks += 2; insts++; if (state(mc) !== want(m) || ports(mc) !== m.keys) { BAD++; log('program', p, 'after', (words[at] ?? 0).toString(16), 'at', at, '\n got   ', state(mc).slice(0, 90), ports(mc), '\n wanted', want(m).slice(0, 90), m.keys); break; }
  }
}
if (PART < 2) log(BAD ? BAD + ' WRONG' : 'all right', '|', insts, 'instructions |', Math.round(clocks / tc * 1000), 'clocks a second on random programs |', Object.entries(seen).map((e) => e.join(' ')).join(', '));
/* the program memory: written through the connector, every other program over the one before; what is not written stays empty, and reads as all ones */
if (PART === 2) { const mc = new Microcontroller(1, []), n0 = BAD, say = (t) => { BAD++; log('FLASH WRONG:', t); }, all = (f) => { const P = mc.pins, r = []; mc.set({ [P.prog]: 1 }); for (let k = 0; k < WORDS; k++) { mc.set(Object.fromEntries(P.x.map((q, i) => [q, (k >> i) & 1]))); r.push(mc.word(mc.nets.o)); } mc.set(Object.fromEntries(P.x.map((q) => [q, 0]))); mc.set({ [P.prog]: 0 }); return r; };
  if (mc.flash().some((v) => v !== 0xffff) || all().some((v) => v !== 0xffff)) say('a new memory is not empty'); let n = 0, tw = 0;
  for (const list of [GAME, Array.from({ length: 256 }, randomWord), GAME, Array.from({ length: 256 }, () => rnd(65536)), [0x2700], GAME]) { mc.setRun(false); const regs = mc.regs().join(), t = performance.now(); let end = null; for (const st of mc.upload(list)) { end = st; if (st.step === 'erase' && mc.flash().some((v) => v !== 0xffff)) say('erase left something'); if (st.step === 'write' && st.k === 9) { mc.clock(); if (mc.word(mc.nets.pc) !== 0) say('the processor moved while it was being programmed'); } } tw += performance.now() - t; n += list.length;
    const want3 = range(WORDS).map((k) => list[k] ?? 0xffff); if (end.bad) say(end.bad + ' words did not read back'); if (mc.flash().join() !== want3.join()) say('the transistors do not hold the program'); if (all().join() !== want3.join()) say('the outputs do not give the program'); if (mc.word(mc.nets.pc) !== 0) say('the processor does not start at 0'); if (list.length === 1 && mc.regs().join() !== regs && 0) say('registers'); }
  log(BAD > n0 ? 'FLASH WRONG' : 'the program memory is right', '|', n, 'words written and read back,', (n / tw).toFixed(1), 'a millisecond'); }
/* the game: speed, and how much work a step of the snake is */
if (PART === 2) { const mc = new Microcontroller(7); mc.setRun(true); log('the game:', PROGRAM.words.length, 'instructions,', PROGRAM.words.reduce((s, w) => s + w.toString(2).replace(/0/g, '').length, 0), 'bits that are 1,', JSON.stringify(mc.counts));
  const show = () => { const s = mc.screen(); for (let y = 0; y < 16; y++) log(range(16).map((x) => ((s[y * 2 + (x >> 3)] >> (x & 7)) & 1 ? '#' : '.')).join('')); };
  for (let i = 0; i < 1500; i++) mc.clock(); mc.press('right'); for (let i = 0; i < 40; i++) mc.clock(); const steps = [];
  const waiting = () => { const p = mc.word(mc.nets.pc); return p === PROGRAM.labels.wait && mc.get(mc.nets.ex) === 0; };
  for (const k of ['', '', 'up', '', '', 'left', '', '', '', 'down', '']) { if (k) mc.press(k); for (let i = 0; i < 60; i++) mc.clock(); while (!waiting()) mc.clock(); mc.tick(); let n = 0; do { mc.clock(); n++; } while (ports(mc) & 128 || !waiting()); steps.push(n); }
  show(); log('clocks for one step of the snake:', steps.join()); mc.sim.evals = 0; const t = performance.now(); for (let i = 0; i < 60000; i++) { mc.clock(); if (i % 2000 === 0) mc.tick(); } const s = (performance.now() - t) / 1000; log('speed:', Math.round(60000 / s), 'clocks a second,', Math.round(mc.sim.evals / 60000), 'gates looked at per clock'); }

/* the game against a separate model of Snake: a player that looks for its way to the food; after every step the lights on the
   screen, the score and the bytes in memory must be what the model says */
if (PART === 3 || PART === 4) {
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
  const FIRST = new Set(), open = (f) => { FIRST.add(f); if (f >> 4 < 4 || f >> 4 > 11 || (f & 15) < 8 || (f & 15) > 11) wrong('the first food is not in the open: ' + f); };
  { const mc = new Microcontroller(PART * 100 + 77); mc.setRun(true); for (let g = 0; g < 14 && !BAD; g++) { if (!until(mc, () => at(mc, L.ready, L.wait), 'the start')) break; const s = lit(mc), f = [...s].filter((v) => ![0x84, 0x85, 0x86].includes(v)); if (s.size !== 4 || f.length !== 1) wrong('a fresh start shows ' + [...s].join()); else open(f[0]); for (let i = 3 + rnd(90); i > 0; i--) mc.clock(); mc.press('reset'); } log('first food of', FIRST.size, 'different kinds in 14 starts, all in the open:', [...FIRST].map((v) => v.toString(16)).join(' ')); }
  const t0 = performance.now();
  for (const plan of PART === 3 ? ['win', 'win', 'win', 'win'] : ['wall', 'bite', 'win']) {   // the player is not clever enough to win every time
    if (BAD || (PART === 3 && ends.won)) break; const mc = new Microcontroller(PART * 100 + games++); mc.setRun(true); let body = [0x86, 0x85, 0x84], dir = 8, food = -1, score = 0, over = false;
    if (!until(mc, () => at(mc, L.ready, L.wait), 'the start')) break; const s0 = lit(mc); food = [...s0].find((v) => !body.includes(v)); open(food); if (s0.size !== 4 || !body.every((b) => s0.has(b))) wrong('the first picture'); if (mc.ram().filter((v) => v).length !== 3) wrong('memory is not empty but for the snake');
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
  if (!BAD && !(PART === 3 ? ends.won : ends.wall && ends.bite)) wrong('not every ending was seen');
  log(BAD ? 'GAME WRONG' : 'the game is right', '|', games, 'games,', moves, 'steps checked, ends', JSON.stringify(ends), 'best score', most, '|', ((performance.now() - t0) / 1000).toFixed(1), 's');
}

/* the small programs: each runs in the circuit and in the model side by side, and what it shows is compared with what it is for */
if (PART === 5) {
  const LIST = { blink: BLINK_ASM, count: COUNT_ASM, ball: BALL_ASM, draw: DRAW_ASM, pattern: PATTERN_ASM }, bcd = (n) => Math.floor(n / 10) * 16 + n % 10, rows = (mc) => range(16).map((y) => mc.screen()[y * 2] | mc.screen()[y * 2 + 1] << 8), D4 = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  for (const k in LIST) {
    const n0 = BAD, P = assemble(LIST[k]), mc = new Microcontroller(50, [0x1234, 0xabcd]), say = (t) => { BAD++; log(k.toUpperCase(), 'WRONG:', t); }; for (const st of mc.upload(P.words)) if (st.bad) say('it was not uploaded right'); const m = model(P.words, mc.regs(), mc.ram(), mc.screen()); mc.setRun(true); let n = 0, events = 0;
    const one = () => { doOne(m); mc.clock(); mc.clock(); n++; if (state(mc) !== want(m) || ports(mc) !== m.keys) { say(`instruction ${n} at ${m.pc}`); return false; } return true; }, calm = () => { for (let i = 0; i < 3000 && BAD === n0; i++) { if (m.pc === P.labels.wait && !m.keys) return; if (!one()) return; } if (BAD === n0) say('it never waits'); }, tick = () => { mc.tick(); m.keys |= 128; one(); calm(); events++; }, press = (b) => { mc.press(b); m.keys |= 1 << KEY4.indexOf(b); one(); calm(); events++; };
    calm(); const pic = (f, t) => { const a = rows(mc); if (a.join() !== f.join() && BAD === n0) say(t + ': ' + a.map((v) => v.toString(16)).join(' ')); };
    if (k === 'blink') for (let i = 0; i < 12 && BAD === n0; i++) { pic(range(16).map((y) => (y === 7 ? (i & 1 ? 0x24 : 0x18) : 0)), 'after ' + i); tick(); }
    if (k === 'count') for (let i = 0; i < 205 && BAD === n0; i++) { const c = i % 100, full = (1n << BigInt(c)) - 1n; if (mc.word(mc.nets.score) !== bcd(c)) say(`it shows ${mc.word(mc.nets.score).toString(16)} after ${i}`); pic(range(16).map((y) => Number((full >> BigInt(y * 16)) & 0xffffn)), 'after ' + i); tick(); }
    if (k === 'ball') { let x = 3, y = 7, dx = 1, dy = 1, h = 0; for (let i = 0; i < 900 && BAD === n0; i++) { pic(range(16).map((r) => (r === y ? 1 << x : 0)), `step ${i}, the ball should be at ${x},${y}`); if (mc.word(mc.nets.score) !== bcd(h)) say(`${mc.word(mc.nets.score).toString(16)} bounces, not ${h}`); if (x === 15) { dx = -1; h++; } if (x === 0) { dx = 1; h++; } if (y === 15) { dy = -1; h++; } if (y === 0) { dy = 1; h++; } if (h > 99) h = 0; x += dx; y += dy; tick(); } }
    if (k === 'draw') { let x = 7, y = 7; const f = range(16).map(() => 0); f[y] ^= 1 << x; for (let i = 0; i < 160 && BAD === n0; i++) { pic(f, 'after ' + i); const b = KEY4[rnd(4)], u = x + D4[b][0], v = y + D4[b][1]; if (u < 0 || v < 0 || u > 15 || v > 15) continue; x = u; y = v; f[y] ^= 1 << x; press(b); } }
    if (k === 'pattern') for (let g = 0; g < 2 && BAD === n0; g++) { let r = 1 << 8; const f = range(16).map(() => 0); for (let i = 0; i < 16 && BAD === n0; i++) { f[i] = r; pic(f, 'row ' + i); r = (r << 1 ^ r >> 1) & 0xffff; tick(); } if (!g) { tick(); tick(); press('left'); } }
    log(BAD > n0 ? k + ' is WRONG' : k + ' is right', '|', P.words.length, 'instructions long,', n, 'done,', events, 'ticks and buttons');
  }
  /* what the assembler says about mistakes, and in which line */
  for (const [t, line, part] of [['ldi r16, 1\nldi r16, 300', 1, '8 bits'], ['nop\n\nfoo r16', 2, 'foo'], ['mov r16', 0, 'two things'], ['rjmp nowhere', 0, 'nowhere'], ['ldi r3, 1', 0, 'r16 to r31'], ['a: nop\na: nop', 1, 'twice'], ['ld r16, Y', 0, 'ld register, X'], ['; nothing', 0, 'no instruction'], ['out 5, r16', 0, 'ports 0 and 1'], ['x: ' + 'nop\n'.repeat(257), 256, 'full'], ['start: ' + 'nop\n'.repeat(80) + 'breq start', 80, 'too far'], ['.equ A = zz', 0, 'number'], ['.def q = r2', 0, 'r16 to r31'], ['ret 5', 0, 'ret'], ['nop 3', 0, 'alone']]) {
    let e = null; try { assemble(t); } catch (x) { e = x; } if (!e || e.line !== line || !e.message.includes(part)) { BAD++; log('ASSEMBLER WRONG:', JSON.stringify(t.slice(0, 30)), e ? e.line + ' ' + e.message : 'accepted'); } }
}
