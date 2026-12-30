/* ================================================================ the page of the Snake machine */
const NN = { alu: 'Adder and logic', flags: 'Flags', keys: 'Buttons and timer', cells: 'Remembered until seen', clock: 'Clock and reset', phase: 'Fetch or do?', dec: 'Instruction decoder', mat: 'Control matrix', bsel: 'Which register on bus B?', d1: 'Tens', d0: 'Units', head: 'Which of sixteen?', foot: 'The sixteen bits' };
{ const base = niceName; niceName = (k) => {
  const m = /^([a-z]+)(\d+)$/.exec(k.name), n = m && +m[2], u = k.parent && k.parent.type;
  if (k.type === 'ALUBIT') return `Bit ${n}, the ${1 << n}s`; if (k.type === 'RWORD') { const w = PROGRAM.names[n]; return `Register r${n}` + (w ? `, “${w}”` : ''); } if (k.type === 'MWORD') return 'Address ' + hex2(64 + n); if (k.type === 'PWORD') return `Row ${(n >> 1) + 1}, ${n & 1 ? 'right' : 'left'} half`;
  if (k.type === 'HA') return 'Half adder'; if (k.type === 'MUX2') return u === 'CLOCK9' ? 'RUN or STEP?' : 'What goes into C?'; if (k.type === 'DEC10') return 'Digit decoder'; if (k.type === 'SEGROM') return 'Segment diodes';
  return NAMES9[k.name] || CNAME[k.name] || NN[k.name] || (k.t && k.t.title) || base(k);
}; }
Object.assign(KEYLABEL, { up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT', reset: 'RESET' }); TIERS[5].name = 'Machine';
function tapPart() { return false; }
/* the short formulas on the info card */
const RULES = {
  ALUBIT: ['b2 = b ⊕ inv', 'sum = a ⊕ b2 ⊕ carry in', 'result = the one the control lines choose'], FLAGS2: ['C ← last carry ⊕ inv, or the bit shifted out', 'Z ← NOT (any bit of the result)'], PC8: ['bus A = place in the program, when pa = 1', 'place ← result, when wpc = 1 and the clock rises'],
  RWORD: ['bus A = register, when its number is on the first four lines and ra = 1', 'bus B = register, when it is on the second four and rb = 1', 'register ← result, when wr = 1 and the clock rises'], IR16: ['instruction ← program, when ii = 1 and the clock rises'],
  OPERAND: ['kb: bus B = the number in the instruction', 'jb, bb: bus B = how far to jump'], PHASE: ['turns over when the clock falls'], AVRMAT: ['control line = OR of the instructions that have a diode on it'], MEMSEL: ['enabled = read or write, with a 0 in the right place of the address', 'write pulse = mw · clk'], MDATA: ['line = bus A · mw'],
  MWORD: ['read = column line · row line · mr', 'write = column line · row line · write pulse'], PWORD: ['read = column line · row line · mr', 'write = column line · row line · write pulse', 'light = its cell'], LATCH5: ['cell ← 1, when its button goes down', 'cell ← 0, when the program writes a 1 to it'], SCORE2: ['score ← bus A, when the program writes it'], CLOCK9: ['clk = oscillator · RUN + STEP button · NOT RUN', 'rst_n = NOT (power-on + RESET)'],
};
{ const base = eqFor, keep = new Set(['HA', 'MUX2', 'DEC10', 'SEGROM']); eqFor = (t) => RULES[t] || (keep.has(t) ? base(t) : null); }

/* ---------------------------------------------------------------- clock, timer and buttons
   At play speed the page gives the clock as many ticks as the game needs, a few thousand a second, and the timer ticks
   by the clock on the wall, so the snake keeps its pace on a slow computer as well. */
const N = MC.nets, LBL = PROGRAM.labels, SRC = PROGRAM.text, LINEAT = PROGRAM.lines, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let playing = false, hz = 'play', pace = 5, due = 0, tdue = 0, last = 0, frame = 0, high = false, at = 0, told = '', queue = [], sent = false, manual = 0, ran = 0, idle = 0, share = 0, drawn = 0, best = 0, mode = 'ready', snap = null;
try { best = +localStorage.getItem('snake-best') || 0; } catch (e) { /* no storage: the best score lasts as long as the page */ }
const CLKSRC = () => MC.src(MC.run() ? 'OSC' : 'STEPBTN'), doing = () => MC.get(N.ex) === 1, seen = (k) => MC.get(N.keys[k]) !== 1;
const look = () => ({ a: MC.word(N.a), b: MC.word(N.b), d: MC.word(N.d) });   // what the buses carry
const rise = () => { if (!quick()) snap = look(); MC.set({ [CLKSRC()]: 1 }); high = true; if (!quick()) told = ''; };
const fall = () => { MC.set({ [CLKSRC()]: 0 }); high = false; if (!doing()) { at = MC.word(N.pc); ran++; if (at >= LBL.ready && at < LBL.step) { idle++; mode = at < LBL.wait ? 'ready' : 'play'; } else if (at >= LBL.over && at < LBL.push) mode = 'over'; } };
const rate = () => (hz === 'play' ? Math.max(2000, pace * 520) : hz), quick = () => playing && (hz === 'play' || hz > 20);
function timer() { MC.tick(); sent = false; }
function deliver() { if (queue.length && (mode !== 'play' || (!sent && seen(4)))) { MC.press(queue.shift()); sent = true; } }   // one button for each step of the snake, so that two quick turns both count
function loop(now) {
  if (!playing) return; frame = requestAnimationFrame(loop);
  const dt = Math.min(now - last, 100) / 1000; last = now; due += dt * rate() * 2; tdue += dt * pace; if (tdue >= 1) { tdue %= 1; timer(); }
  let n = Math.floor(due); if (n) { due -= n; const stop = performance.now() + 9; for (; n > 0; n--) { if (high) fall(); else { rise(); if (queue.length) deliver(); } if (!(n & 63) && performance.now() > stop) { due = 0; break; } } }
  if (ran > 400) { share = idle / ran; ran = idle = 0; }
  if (now - drawn < (quick() ? 45 : 0) && !tvChanged()) return; if (!n && !quick() && !due) return; drawn = now; show(); requestDraw();
}
function play(on) {
  if (high) fall(); playing = on; MC.setRun(on); $('#runB').textContent = on ? 'Pause' : 'Run'; cancelAnimationFrame(frame);
  if (on) { last = performance.now(); due = tdue = 0; frame = requestAnimationFrame(loop); } else if (queue.length) { MC.press(queue[0]); queue = []; } show(); requestDraw();
}
const oneClock = () => { if (high) fall(); if (!(manual++ & 15)) timer(); rise(); fall(); };
function stepping(f) { if (playing) play(false); told = ''; f(); show(); requestDraw(); }
function reset() { if (high) fall(); queue = []; MC.press('reset'); at = 0; told = ''; show(); requestDraw(); }
/* a button: the one on the board goes down with it */
function flashKey(k) { const u = performance.now() + 160; (function w(I) { for (const it of I.L.items) if (it.kind === 'inst') w(it.obj); else if (it.obj.key === k) it.obj.flash = u; })(MC.top.item('port')); const b = $(`[data-key=${k}]`); if (b) { b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 140); } setTimeout(requestDraw, 180); requestDraw(); }
function steer(k) {
  flashKey(k); if (quick()) { told = ''; if (queue.length < 3 && queue[queue.length - 1] !== k) queue.push(k); if (!MC.get(N.ex) || !high) deliver(); return; }
  MC.press(k); told = `The cell of the ${KEYLABEL[k]} button is set. It waits there until the program looks at the buttons.`; show(); requestDraw();
}
function pressKey(k) { if (k === 'reset') { flashKey(k); reset(); } else if (KEY4.includes(k)) steer(k); }
note = (t) => { told = t.includes('RUN') ? 'The clock is running by itself. Slide the RUN switch to STEP, or choose Pause, to use this button.' : t; show(); };

/* ---------------------------------------------------------------- the copy of the screen in the panel */
const tv = $('#tv'), tc = tv.getContext('2d'); let tvWas = '';
const tvNow = () => MC.screen().join();
function tvChanged() { return tvNow() !== tvWas; }
function drawTv() {
  const k = tvNow(), r = devicePixelRatio || 1, px = Math.round(tv.clientWidth * r) || 176; if (k === tvWas && tv.width === px) return; tvWas = k; tv.width = tv.height = px; const c = px / 16, s = MC.screen();
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const on = (s[y * 2 + (x >> 3)] >> (x & 7)) & 1; tc.fillStyle = on ? '#2bdc62' : '#0d2215'; tc.fillRect(x * c + c * 0.08, y * c + c * 0.08, c * 0.84, c * 0.84); if (on) { tc.fillStyle = '#b9ffd0'; tc.fillRect(x * c + c * 0.3, y * c + c * 0.3, c * 0.4, c * 0.4); } }
}

/* ---------------------------------------------------------------- the panel */
const rows = [], codeEl = $('#code'); { const by = Object.fromEntries(LINEAT.map((l) => [l.n, l])); let prev = true;
  SRC.forEach((t, n) => { const l = by[n], [, code, rem] = /^([^;]*)(?:;\s?(.*))?$/.exec(t); if (l) { const d = H('div', { cls: 'ln' }, codeEl), lab = /^\s*(\w+:)/.exec(code); H('i', {}, d, String(l.pc)); H('u', {}, d, lab ? lab[1] : ''); H('span', {}, d, `${l.op.padEnd(5)}${l.args.join(', ')}`); H('q', { title: rem || '' }, d, rem || ''); rows[l.pc] = d; prev = true; } else if (/^; ----/.test(t)) H('div', { cls: 'ln rem' }, codeEl, rem.replace(/^-+\s*/, '')); }); }
const REGS = [['Place', () => MC.word(N.pc)], ['Bus A', () => MC.word(N.a)], ['Bus B', () => MC.word(N.b)], ['Result', () => MC.word(N.d)], ['Carry', () => MC.get(N.C)], ['Zero', () => MC.get(N.Z)]].map(([t, f]) => { const d = H('div', {}, $('#regs')); H('dt', {}, d, t); return [H('dd', {}, d), f]; });
const put1 = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const NETC = Object.fromEntries(CTL.map((c) => [c, MC.rep(MC.top.n(c === 'port' ? 'I0' : c))])), ctl = (c) => MC.get(NETC[c]) === 1, any = (...c) => c.some(ctl);
let marked = null;
function show() {
  drawTv(); const s = (MC.word(N.score) || 0).toString(16), sc = /^\d+$/.test(s) ? +s : 0; put1($('#pts'), String(sc)); if (sc > best && (playing || manual)) { best = sc; try { localStorage.setItem('snake-best', String(best)); } catch (e) { /* as above */ } } put1($('#best'), String(best));
  const q = quick(), l = LINEAT[at]; for (const [el, f] of REGS) put1(el, String(f() ?? '–')); if ($('#regs').hidden !== q) { $('#regs').hidden = q; resize(); }
  const row = q ? null : rows[at]; if (row !== marked) { if (marked) marked.classList.remove('at'); marked = row; if (row) { row.classList.add('at'); const y = row.offsetTop; if (y < codeEl.scrollTop + 20 || y > codeEl.scrollTop + codeEl.clientHeight - 36) codeEl.scrollTop = y - codeEl.clientHeight / 2 + 8; } }
  if (q) { put1($('#nowT'), mode === 'ready' ? 'Ready' : mode === 'over' ? 'Game over' : hz === 'play' ? 'Playing' : 'Running'); put1($('#say'), told || (mode === 'ready' ? 'Press an arrow to start. Walls and the snake’s own body are deadly, and the food makes it longer.' : mode === 'over' ? 'Game over. Press an arrow for a new game.' : hz === 'play' ? `${Math.round(share * 100)}% of the time the program only waits for the timer and looks at the buttons. Choose Slow, or zoom in, to follow one instruction.` : 'About one step of the snake each second or two. Choose Slow to read every instruction.')); return; }
  const doIt = doing(), op = MC.opOn(); put1($('#nowT'), l ? `Line ${at}: ${l.op} ${l.args.join(', ')} · ${doIt ? 'do it' : 'fetch it'}` : 'Past the end of the program');
  let t = told; if (!t) {
    const A = any('pa', 'ra'), B = any('rb', 'kb', 'jb', 'bb'), D = any('sum', 'xor', 'and', 'or', 'shr', 'mr', 'in'), v = high && snap ? snap : look(), c = high ? 'carried' : 'carries', parts = [A && `bus A ${c} ${v.a}`, B && `bus B ${A ? '' : c + ' '}${v.b}`, D && `the result ${high ? 'was' : 'is'} ${v.d}`].filter(Boolean), nums = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0] || '';
    if (!doIt) t = high ? `The clock has gone up: line ${at} is now in the instruction register, and the program counter has moved on to ${at + 1}.` : `Line ${at} of the program is read, and at the same time the adder works out the next place: ${at} + 1.`;
    else if (op < 0) t = l && l.op !== 'nop' ? 'The flag does not call for it, so there is no jump. The program goes on with the next line.' : 'Nothing to do.';
    else t = `${l.op.toUpperCase()} ${OPS[op][2]}. ${nums[0] ? nums[0].toUpperCase() + nums.slice(1) + '.' : ''}`;
  } put1($('#say'), t);
}

/* ---------------------------------------------------------------- who is on which bus: outlines over the board, if you want them */
LOOK.bus = false;
function talkers() {
  const T = new Map(), core = MC.top.item('core'), reg = (n) => core.item('regs').item('r' + (16 + n)), I = MC.word(N.ir), add = (b, c, t) => { if (b) T.set(b, [...(T.get(b) || []), [c, t]]); }, GA = '#5dffa0', AM = '#ffc14d', BL = '#8fc3ff';
  const X = MC.word(N.b), byte = X >> 7 ? MC.top.item('screen').item('p' + (X & 31)) : X >> 6 ? MC.top.item('ram').item('m' + (X & 63)) : null;
  if (ctl('pa')) add(core.item('pc'), GA, 'ON BUS A'); if (ctl('ra')) add(reg((I >> 4) & 15), GA, 'ON BUS A'); if (ctl('rb')) add(reg(ctl('bx') ? 10 : ctl('bz') ? 14 : I & 15), GA, 'ON BUS B'); if (any('kb', 'jb', 'bb')) add(core.item('num'), GA, 'ON BUS B');
  if (any('sum', 'xor', 'and', 'or', 'shr')) add(core.item('alu'), BL, 'MAKES THE RESULT'); if (ctl('mr')) add(byte, BL, 'GIVES THE RESULT'); if (ctl('in')) add(MC.top.item('port').item('cells'), BL, 'GIVES THE RESULT');
  if (ctl('wr')) add(reg((I >> 4) & 15), AM, 'TAKES THE RESULT'); if (ctl('wpc')) add(core.item('pc'), AM, 'TAKES THE RESULT'); if (ctl('mw')) add(byte, AM, 'TAKES THE BYTE ON BUS A'); if (ctl('out')) add(I & 1 ? MC.top.item('score') : MC.top.item('port').item('cells'), AM, 'TAKES THE BYTE ON BUS A'); if (ctl('ii')) add(MC.top.item('ir'), AM, 'TAKES THE INSTRUCTION');
  return T;
}
{ const base = paintLights; paintLights = () => { base(); if (!LOOK.bus || quick()) return; const s = S.s; for (const [I, list] of talkers()) { ctx.strokeStyle = list[list.length - 1][0]; ctx.lineWidth = Math.max(6, 2.5 / s); ctx.strokeRect(I.ax - 3, I.ay - 3, I.L.w + 6, I.L.h + 6); const fz = Math.max(40, 11 / s); ctx.font = `700 ${fz}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`; let x = I.ax + I.L.w * 0.3; for (const [c, t] of list) { const w = ctx.measureText(t).width; ctx.fillStyle = 'rgba(7,26,16,.92)'; ctx.fillRect(x - fz * 0.3, I.ay - fz * 1.1, w + fz * 0.6, fz * 1.14); ctx.fillStyle = c; ctx.fillText(t, x, I.ay - fz * 0.24); x += w + fz; } } }; }

/* ---------------------------------------------------------------- start */
const hideInfo = () => { pinnedNet = -1; if (innerWidth < 900) $('#info').hidden = true; }, view = (a, b = a) => { hideInfo(); const p = MC.top.item(a), q = MC.top.item(b), x = Math.min(p.ax, q.ax), y = Math.min(p.ay, q.ay) - 90; goTo(fitRect(x, y, Math.max(p.ax + p.L.w, q.ax + q.L.w) - x, Math.max(p.ay + p.L.h, q.ay + q.L.h) - y, 1.03)); };
startBoard([['gameB', 'Game', 'Zoom to the screen, the score and the buttons', () => view('screen', 'port')], ['coreB', 'Core', 'Zoom to the registers and the adder', () => view('core')], ['progB', 'Program', 'Zoom to the program and the instruction register', () => view('rom', 'ir')], ['ctlB', 'Control', 'Zoom to the control unit', () => view('ctl')]]);
{ const b = H('button', { type: 'button', id: 't_bus', cls: 'tog', title: 'Outline the blocks that are on the buses, at the slower speeds', 'aria-pressed': 'false' }, $('.tools'), 'Bus'); b.addEventListener('click', () => { LOOK.bus = !LOOK.bus; b.setAttribute('aria-pressed', String(LOOK.bus)); if (LOOK.bus && quick()) { told = 'At this speed the outlines would only flicker. Choose Medium or Slow, or Pause, to see them.'; show(); } requestDraw(); }); }
const ARROW = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = ARROW[e.key] || ARROW[e.key.toLowerCase()]; if (e.target === codeEl && e.key.startsWith('Arrow')) return; if (k) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) steer(k); } else if (e.key.toLowerCase() === 'p' && !e.repeat) $('#runB').click(); }, true);
document.querySelectorAll('.key').forEach((b) => { b.addEventListener('pointerdown', (e) => { e.preventDefault(); steer(b.dataset.key); }); b.addEventListener('click', (e) => { if (!e.detail) steer(b.dataset.key); }); });
tv.addEventListener('click', () => view('screen'));
$('#runB').addEventListener('click', () => { told = ''; play(!playing); });
$('#stepB').addEventListener('click', () => { flashKind('STEPBTN'); stepping(oneClock); });
$('#instB').addEventListener('click', () => stepping(() => { do oneClock(); while (doing()); }));
$('#resetB').addEventListener('click', () => { flashKey('reset'); reset(); });
const press1 = (q, k, v) => document.querySelectorAll(q).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[k] === String(v))));
const setHz = (v) => { hz = v; due = 0; told = ''; press1('[data-hz]', 'hz', v); $('#paceR').hidden = v !== 'play'; if (queue.length && !quick()) { MC.press(queue[0]); queue = []; } resize(); show(); }, setPace = (v) => { pace = v; press1('[data-pace]', 'pace', v); };
document.querySelectorAll('[data-hz]').forEach((b) => b.addEventListener('click', () => { setHz(b.dataset.hz === 'play' ? 'play' : +b.dataset.hz); if (!playing) play(true); })); document.querySelectorAll('[data-pace]').forEach((b) => b.addEventListener('click', () => setPace(+b.dataset.pace)));
{ const c = counts(MC.top); $('#sub').textContent = `${c.fets.toLocaleString('en')} transistors · ${c.diodes.toLocaleString('en')} diodes · every one simulated while you play`; }
setPace(5); setHz('play'); showPanel(true); showInfo(MC.top); if (innerWidth < 900 || innerHeight < 820) $('#info').hidden = true; Object.assign(S, wholeRect());
{ let n = 0; do { oneClock(); n++; } while (MC.word(N.pc) !== LBL.ready && n < 9000); manual = 0; at = MC.word(N.pc); }   // the screen is dark and the snake is there when the page opens
if (still) { told = 'Choose Run, then press an arrow. It starts paused because this device asks for less motion.'; show(); } else play(true); requestDraw();
