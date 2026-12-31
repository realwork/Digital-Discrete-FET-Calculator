/* ================================================================ the computer's page */
const NN = { ...NAMES8, step: 'Step counter', dec: 'Instruction decoder', rom: 'Control matrix', flags: 'Flags', bcd: 'Binary to decimal', zeros: 'Hide leading zeros', d2: 'Hundreds driver', d1: 'Tens driver', d0: 'Units driver' };
{ const base = niceName; niceName = (k) => {
  const m = /^(m|fa|ha|s|c)(\d+)$/.exec(k.name), bit = m && 1 << m[2];
  if (k.type === 'WORD8') return 'Address ' + m[2]; if (k.type === 'FA' && m) return `Full adder, ${bit}s`; if (k.type === 'HA' && m && k.parent.type === 'PC4') return `Plus one, ${bit}s`; if (k.type === 'MUX2' && m) return `Selector, ${bit}s`;
  if (k.parent && k.parent.type === 'CLOCK8') return 'RUN or STEP?'; if (k.type === 'DEC10') return 'Digit decoder'; if (k.type === 'SEGROM') return 'Segment diodes'; return NN[k.name] || (k.t && k.t.title) || base(k);
}; }
TIERS[5].name = 'Machine';
/* the short formulas on the info card */
const RULES = {
  CLOCK8: ['clk = (oscillator·RUN + STEP button·NOT RUN) · NOT halt', 'rst_n = NOT (power-on + RESET + PROGRAM)'], ALU8: ['answer = A + (B ⊕ su) + su', 'su = 1 to subtract'], FLAG2: ['C ← last carry', 'Z ← NOT (any bit of the answer)'],
  PC4: ['next = counter + 1, or the bus when jumping', 'load = clk · (count + jump)'], MAR4: ['address = register, or the switches while programming'], WORD8: ['row = the four address lines, each straight or inverted', 'read = row · memory out;  write = row · write pulse'], RAM16: ['write pulse = memory in · clk + WRITE button'],
  REGA8: ['A ← bus, when “A in” is on and the clock rises'], REGB8: ['B ← bus, when “B in” is on and the clock rises'], REGOUT: ['display ← bus, when “display in” is on and the clock rises'], REGIR: ['instruction ← bus, when “instruction in” is on and the clock rises'],
  STEPPER: ['step 1 = none of the four cells is set', 'each cell takes the one before it when the clock falls'], OPDEC: ['line = the four bits of its own instruction, each straight or inverted'], ROWSEL: ['row = instruction · step  (· flag)'], CTLROM: ['control line = OR of the rows that have a diode in its column'], ZEROS: ['tens off = no hundreds · no tens'], FIX3: ['X ≥ 5:  Y = X + 3', 'otherwise:  Y = X'],
};
{ const base = eqFor, keep = new Set(['HA', 'FA', 'MUX2', 'DEC10', 'SEGROM']); eqFor = (t) => RULES[t] || (keep.has(t) ? base(t) : null); }
KEYLABEL.reset = 'RESET'; KEYLABEL.write = 'WRITE';

/* ---------------------------------------------------------------- programs: [name, what it does, {address: text}] */
const PROGRAMS = [
  ['Add two numbers', '28 + 14, shown on the display. Change the numbers at addresses 14 and 15.', ['LDA 14', 'ADD 15', 'OUT', 'HLT'], { 14: 28, 15: 14 }],
  ['Multiply 7 × 6', 'It has no multiplier, so it adds 7 again and again, and counts down from 6.', ['LDA 15', 'SUB 13', 'JC 6', 'LDA 12', 'OUT', 'HLT', 'STA 15', 'LDA 12', 'ADD 14', 'STA 12', 'JMP 0'], { 12: 0, 13: 1, 14: 7, 15: 6 }],
  ['Count up and down', 'Up to 255, then down to 0, for ever.', ['OUT', 'ADD 15', 'JC 4', 'JMP 0', 'SUB 15', 'OUT', 'JZ 0', 'JMP 4'], { 15: 1 }],
  ['Fibonacci numbers', 'Each number is the sum of the two before it: 0, 1, 1, 2, 3, 5, 8 … up to 233.', ['LDA 14', 'OUT', 'ADD 15', 'JC 10', 'STA 13', 'LDA 15', 'STA 14', 'LDA 13', 'STA 15', 'JMP 0', 'LDA 15', 'OUT', 'HLT'], { 13: 0, 14: 0, 15: 1 }],
  ['Doubling', '1, 2, 4, 8 … 128. In register A a single light walks to the left.', ['LDI 1', 'OUT', 'STA 15', 'ADD 15', 'JC 0', 'JMP 1'], { 15: 0 }],
  ['Empty: write your own', 'Choose a line in the list and type an instruction, such as ADD 15, or a number from 0 to 255.', [], {}],
];
const OPNAME = Object.fromEntries(Object.entries(OPC).map(([k, v]) => [v, k])), NOARG = new Set(['NOP', 'OUT', 'HLT']), bin = (v, n) => v.toString(2).padStart(n, '0');
/* "ADD 15" or "42" or "0010 1111" to a byte; null if it is none of these */
function readLine(t) {
  t = t.trim().toUpperCase(); let m = /^([A-Z]+)\s*(\d+)?$/.exec(t);
  if (m) { if (!(m[1] in OPC) || NOARG.has(m[1]) !== (m[2] == null) || +(m[2] || 0) > 15) return null; return { v: OPC[m[1]] * 16 + +(m[2] || 0), num: false }; }
  const b = t.replace(/\s/g, ''); if (/^[01]{8}$/.test(b)) return { v: parseInt(b, 2), num: true };
  return /^\d{1,3}$/.test(t) && +t < 256 ? { v: +t, num: true } : null;
}
function words(v, num) { const op = OPNAME[v >> 4]; return num || !op ? String(v) : NOARG.has(op) ? op : `${op} ${v & 15}`; }

/* ---------------------------------------------------------------- the clock */
let playing = false, hz = 1.5, due = 0, last = 0, frame = 0, high = false, at = 0, ran = 0, isNum = Array(16).fill(true), told = '', loading = 0, queue = [];
const N = MC.nets, CLKSRC = () => MC.src(MC.run() ? 'OSC' : 'STEPBTN');
const rise = () => { const t = MC.step(); if (t === 1) { at = MC.word(N.pc); ran++; } else if (t === 0) at = MC.word(N.pc); MC.set({ [CLKSRC()]: 1 }); high = true; told = ''; };
const fall = () => { MC.set({ [CLKSRC()]: 0 }); high = false; if (MC.step() === 0) at = MC.word(N.pc); };
const oneClock = () => { if (high) fall(); rise(); fall(); };
const programming = () => MC.get(N.sw.prog[0]) === 1;
function loop(now) {
  if (!playing) return; frame = requestAnimationFrame(loop);
  due += Math.min(now - last, 100) / 1000 * hz * 2; last = now;                   // in half ticks, so that at low speed the clock is seen going up and down
  let n = Math.floor(due); if (!n) return; due -= n; const stop = performance.now() + 9;
  for (; n > 0 && !MC.halted(); n--) { if (high) fall(); else rise(); if (!(n & 63) && performance.now() > stop) { due = 0; break; } }
  if (MC.halted()) { if (high) fall(); play(false); }
  show(); requestDraw();
}
function play(on) {
  if (on) { finishLoading(); if (programming()) MC.setSw('prog', 0); if (MC.halted()) MC.press('reset'); }
  if (high) fall(); playing = on; MC.setRun(on); $('#runB').textContent = on ? 'Pause' : 'Run'; cancelAnimationFrame(frame);
  if (on) { last = performance.now(); due = 0; frame = requestAnimationFrame(loop); } show(); requestDraw();
}
function stepping(f) { finishLoading(); if (playing) play(false); if (programming()) MC.setSw('prog', 0); if (MC.halted()) told = 'The computer has halted. Reset starts it again.'; else f(); show(); requestDraw(); }
function reset() { finishLoading(); if (high) fall(); MC.press('reset'); at = 0; ran = 0; told = ''; show(); requestDraw(); }

/* ---------------------------------------------------------------- writing into memory, with the switches and the WRITE button */
const put = (a, v) => [() => { MC.setSw('addr', a); MC.setSw('data', v); }, () => { flashKey('write'); MC.press('write'); }];
function flashKey(k) { const u = performance.now() + 90; (function w(I) { for (const it of I.L.items) if (it.kind === 'inst') w(it.obj); else if (it.obj.key === k) it.obj.flash = u; })(MC.top.item('clock')); setTimeout(requestDraw, 110); }
function write(list, slow) {   // list: [address, byte] pairs
  finishLoading(); if (playing) play(false); if (high) fall(); at = 0; ran = 0;
  queue = [() => MC.setSw('prog', 1), ...list.flatMap(([a, v]) => put(a, v)), () => { MC.setSw('prog', 0); }];
  if (!slow || matchMedia('(prefers-reduced-motion: reduce)').matches) { finishLoading(); return; }
  const go = () => { queue.shift()(); show(); requestDraw(); loading = queue.length ? setTimeout(go, 42) : 0; if (!queue.length) show(); }; go();
}
function finishLoading() { if (!queue.length) return; clearTimeout(loading); loading = 0; while (queue.length) queue.shift()(); show(); requestDraw(); }
function load(k, slow) {
  const [, about, code, data] = PROGRAMS[k], mem = Array(16).fill(0); isNum = Array(16).fill(true);
  code.forEach((t, a) => { mem[a] = readLine(t).v; isNum[a] = false; }); for (const a in data) mem[a] = data[a];
  write(mem.map((v, a) => [a, v]), slow); told = about; show();
}

/* ---------------------------------------------------------------- the panel */
const SPEAK = { co: 'The program counter', ro: 'Memory', io: 'The instruction register', ao: 'Register A', eo: 'The adder' }, LISTEN = { mi: 'the address register', ri: 'memory', ii: 'the instruction register', ai: 'register A', bi: 'register B', oi: 'the display register', jp: 'the program counter' };
const ctlOn = () => CTL.filter((c, i) => MC.get(N.ctl[i]) === 1);
const lines = range(16).map((a) => { const b = H('button', { cls: 'ln', type: 'button' }, $('#list')); b.addEventListener('click', () => edit(a)); return b; }), shown = Array(16).fill('');
let editing = -1;
function edit(a) {
  if (editing >= 0) return; finishLoading(); if (playing) play(false); editing = a; const b = lines[a], v = MC.word(N.mem[a]); b.innerHTML = ''; H('i', {}, b, String(a));
  const f = H('input', { type: 'text', maxlength: 9, 'aria-label': 'Address ' + a, autocomplete: 'off', spellcheck: 'false' }, b); f.value = words(v, isNum[a]); f.focus(); f.select();
  let over = false; const end = (keep) => { if (over) return; const r = keep ? readLine(f.value) : null; over = true; editing = -1; shown[a] = '';
    if (keep && !r) told = `“${f.value}” is not something the computer knows. Type an instruction, such as ADD 15, or a number from 0 to 255.`; else if (r) { isNum[a] = r.num; if (r.v !== v) { write([[a, r.v]], true); told = `Address ${a} now holds ${bin(r.v, 8)}. The computer starts again from address 0.`; } } show(); };
  f.addEventListener('click', (e) => e.stopPropagation()); f.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); end(true); b.focus(); } else if (e.key === 'Escape') { end(false); b.focus(); } }); f.addEventListener('keyup', (e) => e.stopPropagation()); f.addEventListener('blur', () => end(true));
}
const REGS = [['A', () => MC.word(N.a)], ['B', () => MC.word(N.b)], ['Bus', () => MC.word(N.bus)], ['Carry', () => MC.get(N.C)], ['Zero', () => MC.get(N.Z)], ['Display', () => MC.word(N.out)]].map(([t, f]) => { const d = H('div', {}, $('#regs')); H('dt', {}, d, t); return [H('dd', {}, d), f]; });
const put1 = (el, t) => { if (el.textContent !== t) el.textContent = t; };
function show() {
  const prog = programming(), mem = MC.mem();
  mem.forEach((v, a) => { if (a === editing) return; const k = v + '|' + isNum[a]; if (shown[a] !== k) { shown[a] = k; const b = lines[a], num = isNum[a] || !OPNAME[v >> 4]; b.innerHTML = ''; H('i', {}, b, String(a)); H('b', {}, b, words(v, isNum[a])); H('code', {}, b, bin(v, 8).replace(/^(....)/, '$1 ')); b.classList.toggle('dat', num); b.setAttribute('aria-label', `Address ${a}: ${words(v, isNum[a])}. Change it.`); } });
  lines.forEach((b, a) => b.classList.toggle('at', !prog && a === at));
  for (const [el, f] of REGS) put1(el, String(f() ?? '–'));
  const t = MC.step(), row = MC.rowOn(), v = mem[at], name = words(v, false), quick = playing && hz > 20;
  put1($('#nowT'), prog ? 'Programming' : MC.halted() ? 'Halted' : quick ? `Running · ${ran.toLocaleString('en')} instructions` : `Address ${at}: ${name} · step ${t + 1} of 5`);
  let s = told; if (!s) {
    const on = ctlOn(), sp = on.find((c) => SPEAK[c]), li = on.find((c) => LISTEN[c]);
    if (prog) s = queue.length ? 'The switches spell each byte, and WRITE puts it into memory.' : 'Set the address and data switches on the board and press WRITE. Slide PROGRAM back to 0 when you are done.';
    else if (MC.halted()) s = 'The program has ended. Run starts it again from address 0.'; else if (quick) s = 'Too fast to follow in words. Choose Slow to read every step.';
    else if (row >= 0) s = STEPS[row][3] + (sp && li ? ` ${SPEAK[sp]} ${high ? 'has put' : 'puts'} ${MC.word(N.bus)} on the bus, and ${LISTEN[li]} ${high ? 'has taken it' : 'takes it when the clock rises'}.` : '');
    else { const op = OPNAME[v >> 4]; s = t === 2 && op === 'JC' ? 'The last sum did not carry, so there is no jump.' : t === 2 && op === 'JZ' ? 'The last answer was not 0, so there is no jump.' : 'Nothing left to do. The step counter still counts to 5, and then the next instruction starts.'; }
  }
  put1($('#say'), s);
}
/* parts on the board */
function pressKey(k) {
  if (k === 'reset') return reset();
  if (!programming()) { told = 'WRITE only works while PROGRAM is at 1.'; show(); return; }
  finishLoading(); const a = MC.word(N.addr); isNum[a] = isNum[a] && !OPNAME[MC.word(N.bus) >> 4]; MC.press('write'); told = ''; show(); requestDraw();
}
note = (t) => { told = t.includes('RUN') ? 'The clock is running by itself. Slide the RUN switch to STEP, or choose Pause, to use this button.' : t; show(); };
function tapPart(prim) {
  const p = prim.obj; if (p.kind !== 'SWITCH') return false; finishLoading(); told = '';
  if (p.row === 'prog') { if (playing) play(false); if (high) fall(); at = 0; ran = 0; }
  const n = MC.rep(p.out); MC.set({ [n]: MC.get(n) ? 0 : 1 }); show(); requestDraw(); return true;
}

/* ---------------------------------------------------------------- who is talking on the bus: outlines over the board, if you want them */
const BLOCKOF = { co: 'pc', ro: 'ram', io: 'ir', ao: 'rega', eo: 'alu', mi: 'mar', ri: 'ram', ii: 'ir', ai: 'rega', bi: 'regb', oi: 'out', jp: 'pc' };
LOOK.bus = false;
{ const base = paintLights; paintLights = () => { base(); if (!LOOK.bus) return; const s = S.s, on = ctlOn(), prog = programming(), sp = prog ? 'data' : BLOCKOF[on.find((c) => SPEAK[c])], li = prog ? 'ram' : BLOCKOF[on.find((c) => LISTEN[c])]; if (!sp || !li) return;
  const mark = (n, c, t) => { const I = MC.top.item(n), fz = Math.max(TS8, 11 / s); ctx.strokeStyle = c; ctx.lineWidth = Math.max(8, 2.5 / s); ctx.strokeRect(I.ax - 4, I.ay - 4, I.L.w + 8, I.L.h + 8); ctx.font = `700 ${fz}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`; ctx.textAlign = 'right'; const w = ctx.measureText(t).width, x = I.ax + I.L.w - 20; ctx.fillStyle = 'rgba(7,26,16,.92)'; ctx.fillRect(x - w - fz * 0.3, I.ay - 10 - fz, w + fz * 0.6, fz * 1.14); ctx.fillStyle = c; ctx.fillText(t, x, I.ay - 14); ctx.textAlign = 'start'; };
  const a = MC.top.item(sp), b = MC.top.item(li), y0 = Math.min(a.ay, b.ay), y1 = Math.max(a.ay + a.L.h, b.ay + b.L.h), X = MC.top.item('ram').ax; ctx.fillStyle = 'rgba(255,193,77,.75)'; for (let i = 0; i < 8; i++) if (MC.get(N.bus[i]) === 1) ctx.fillRect(X + busX(i) - Math.max(5, 1.6 / s) / 2, y0, Math.max(5, 1.6 / s), y1 - y0);
  mark(sp, '#ffc14d', 'PUTS ITS BYTE ON THE BUS'); mark(li, '#5dffa0', 'TAKES THE BYTE'); }; }
const TS8 = 58;

/* ---------------------------------------------------------------- beside the board: every row of lights as an everyday number */
const SUMNET = range(8).map((i) => MC.rep(MC.top.item('alu').n('s' + i))), SUMC = MC.rep(MC.top.item('alu').n('c8')), SUBNET = MC.rep(MC.top.n('su'));
const bin8 = (v) => bin(v, 8).replace(/^(....)/, '$1 ');
ASIDE = { w: 1010, rows() {
  const box = (n) => { const I = MC.top.item(n); return [I.ay, I.ay + I.L.h]; }, W = (n) => MC.word(n) ?? 0, row = (n, name, v, small) => reading(...box(n), `${name} = ${v}`, small || bin8(v) + ' in binary', 108, 50);
  const a = W(N.a), b = W(N.b), sum = W(SUMNET), c = MC.get(SUMC) === 1, minus = MC.get(SUBNET) === 1, ir = W(N.ir), pc = W(N.pc), ad = W(N.addr), d = W(N.sw.data);
  const extra = minus ? (a < b ? ', below 0: +256' : '') : c ? ', 256 carried' : '';
  const out = [{ t: [['In everyday numbers', 0, 6, 72, 'big'], ['not part of the machine', 0, 74, 54, 'small']] },
    row('bus', 'Bus', W(N.bus)), row('out', 'Display', W(N.out)), row('rega', 'A', a), reading(...box('alu'), `${a} ${minus ? '−' : '+'} ${b} = ${sum}`, bin8(sum) + ' in binary' + extra, 124, 50, 'warm'), row('regb', 'B', b),
    reading(...box('ir'), words(ir, false), bin8(ir) + ' in binary', 108, 50), row('pc', 'Counter', pc, bin(pc, 4) + ' in binary: the next address'), row('mar', 'Address', ad, bin(ad, 4) + ' in binary'), row('data', 'Switches', d)];
  MC.mem().forEach((v, k) => { const I = MC.top.item('ram.m' + k), num = isNum[k] || !OPNAME[v >> 4], y = I.ay + I.L.h / 2;
    out.push({ y0: I.ay + 6, y1: I.ay + I.L.h - 6, t: [[String(k), 0, y + 22, 64, 'small'], [words(v, isNum[k]), 110, y + 32, 90, num ? 'warm' : 'big'], [bin8(v) + ' in binary', 490, y + 18, 50, 'small']] }); });
  return out;
} };

/* ---------------------------------------------------------------- start */
const rowsRect = (a, b) => { const p = MC.top.item(a), q = MC.top.item(b), x = Math.min(p.ax, q.ax); return fitRect(x, p.ay - 70, Math.max(p.ax + p.L.w, q.ax + q.L.w) - x, q.ay + q.L.h - p.ay + 90, 1.03); };
const hideInfo = () => { pinnedNet = -1; if (innerWidth < 900) $('#info').hidden = true; };
startBoard([['regB', 'Registers', 'Zoom to the registers and the adder', () => { hideInfo(); goTo(rowsRect('bus', 'ir')); }], ['memB', 'Memory', 'Zoom to the sixteen bytes', () => { hideInfo(); goTo(rowsRect('ram', 'data')); }], ['ctlB', 'Control', 'Zoom to the control unit', () => { hideInfo(); zoomTo(MC.top.item('ctl')); if (innerWidth < 900) $('#info').hidden = true; }]]);
{ const b = H('button', { type: 'button', id: 't_bus', cls: 'tog', title: 'Outline the block that speaks on the bus and the one that listens', 'aria-pressed': 'false' }, $('.tools'), 'Bus'); b.addEventListener('click', () => { LOOK.bus = !LOOK.bus; b.setAttribute('aria-pressed', String(LOOK.bus)); requestDraw(); }); }
PROGRAMS.forEach(([n], k) => { const o = H('option', {}, $('#prog'), n); o.value = k; });
$('#prog').addEventListener('change', (e) => { load(+e.target.value, true); });
$('#runB').addEventListener('click', () => { told = ''; play(!playing); });
$('#stepB').addEventListener('click', () => { flashKind('STEPBTN'); told = ''; stepping(oneClock); });
$('#instB').addEventListener('click', () => { told = ''; stepping(() => { do oneClock(); while (MC.step() !== 0 && !MC.halted()); }); });
$('#resetB').addEventListener('click', () => { flashKey('reset'); reset(); });
const speeds = [...document.querySelectorAll('[data-hz]')], setHz = (v) => { hz = v; due = 0; speeds.forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.hz === v))); show(); };
speeds.forEach((b) => b.addEventListener('click', () => setHz(+b.dataset.hz)));
{ const c = counts(MC.top); $('#sub').textContent = `${c.fets.toLocaleString('en')} transistors · ${c.diodes} diodes · 16 bytes of memory`; }
setHz(1.5); showPanel(true); load(0, false); showInfo(MC.top); if (innerWidth < 900) $('#info').hidden = true; Object.assign(S, wholeRect()); requestDraw();
