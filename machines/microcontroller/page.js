/* ================================================================ the page of the microcontroller */
const NN = { alu: 'Adder and logic', flags: 'Flags', keys: 'Buttons and timer', clock: 'Clock and reset', phase: 'Fetch or do?', dec: 'Instruction decoder', mat: 'Control matrix', bsel: 'Which register on bus B?', head: 'Which of sixteen?', foot: 'Reading and writing' };
{ const base = niceName; niceName = (k) => {
  const m = /^([a-z]+)(\d+)$/.exec(k.name), n = m && +m[2], u = k.parent && k.parent.type;
  if (k.type === 'ALUBIT') return `Bit ${n}, the ${1 << n}s`; if (k.type === 'RWORD') { const w = PROGRAM.names[n]; return `Register r${n}` + (w ? `, “${w}”` : ''); } if (k.type === 'MWORD') return 'Address ' + hex2(64 + n); if (k.type.startsWith('FPAGE')) return `Instructions ${hex2(n * 32)} to ${hex2(n * 32 + 31)}`;
  if (k.type === 'HA') return 'Half adder'; if (k.type === 'MUX2') return u === 'CLOCK9' ? 'RUN or STEP?' : u === 'ASEL' ? 'Address bit ' + n : 'What goes into C?';
  return NAMES9[k.name] || CNAME[k.name] || NN[k.name] || (k.t && k.t.title) || base(k);
}; }
Object.assign(KEYLABEL, { up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT', reset: 'RESET' }); TIERS[5].name = 'Machine';
function tapPart() { return false; }
/* the short formulas on the info card */
const RULES = {
  ALUBIT: ['b2 = b ⊕ inv', 'sum = a ⊕ b2 ⊕ carry in', 'result = the one the control lines choose'], FLAGS2: ['C ← last carry ⊕ inv, or the bit shifted out', 'Z ← NOT (any bit of the result)'], PC8: ['bus A = place in the program, when pa = 1', 'place ← result, when wpc = 1 and the clock rises'],
  RWORD: ['bus A = register, when its number is on the first four lines and ra = 1', 'bus B = register, when it is on the second four and rb = 1', 'register ← result, when wr = 1 and the clock rises'], IR16: ['instruction ← program, when ii = 1 and the clock rises'],
  OPERAND: ['kb: bus B = the number in the instruction', 'jb, bb: bus B = how far to jump'], PHASE: ['turns over when the clock falls'], AVRMAT: ['control line = OR of the instructions that have a diode on it'], MEMSEL: ['data memory: 0x40 to 0x7F', 'screen: 0x80 to 0xFF', 'write pulse = mw · clk'], MDATA: ['line = bus A · mw'],
  MWORD: ['read = column line · row line · mr', 'write = column line · row line · write pulse'], LATCH5: ['cell ← 1, when its button goes down', 'cell ← 0, when the program writes a 1 to it'], OUT8: ['port ← bus A, when the program writes it'], CLOCK9: ['clk = oscillator · RUN + STEP button · NOT RUN', 'rst_n = NOT (power-on + RESET + PROGRAM)'],
};
{ const base = eqFor, keep = new Set(['HA', 'MUX2']); eqFor = (t) => RULES[t] || (keep.has(t) ? base(t) : null); }

/* ---------------------------------------------------------------- clock, timer and buttons
   Except at Very slow, the page gives the clock as many ticks as the game needs, some 500 for each step of the snake, and the timer ticks
   by the clock on the wall, so the snake keeps its pace on a slow computer as well. */
const N = MC.nets, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let playing = false, speed = 'normal', hz = 2600, pace = 5, due = 0, tdue = 0, last = 0, frame = 0, high = false, at = 0, told = '', queue = [], sent = false, manual = 0, ran = 0, idle = 0, share = 0, drawn = 0, best = 0, mode = 'ready', snap = null;
let LBL = PROGRAM.labels, LINEAT = PROGRAM.lines, now1 = 'snake', UP = null, FLASH = MC.flash();   // the program that is in the machine, and what its memory transistors hold; UP: an upload that is going on
try { best = +localStorage.getItem('snake-best') || 0; } catch (e) { /* no storage: the best score lasts as long as the page */ }
const CLKSRC = () => MC.src(MC.run() ? 'OSC' : 'STEPBTN'), doing = () => MC.get(N.ex) === 1, seen = (k) => MC.get(N.keys[k]) !== 1;
const look = () => ({ a: MC.word(N.a), b: MC.word(N.b), d: MC.word(N.d) });   // what the buses carry
const rise = () => { if (!quick()) snap = look(); MC.set({ [CLKSRC()]: 1 }); high = true; if (!quick()) told = ''; };
const fall = () => { MC.set({ [CLKSRC()]: 0 }); high = false; if (!doing()) { at = MC.word(N.pc); ran++; if (now1 !== 'snake') mode = 'other'; else if (at >= LBL.ready && at < LBL.step) { idle++; mode = at < LBL.wait ? 'ready' : 'play'; } else if (at >= LBL.over && at < LBL.push) mode = 'over'; } };
const quick = () => playing && speed !== 'watch';
function timer() { MC.tick(); sent = false; }
function deliver() { if (queue.length && (mode !== 'play' || (!sent && seen(4)))) { MC.press(queue.shift()); sent = true; } }   // one button for each step of the snake, so that two quick turns both count
function loop(now) {
  if (!playing) return; frame = requestAnimationFrame(loop);
  const dt = Math.min(now - last, 100) / 1000; last = now; due += dt * hz * 2; tdue += dt * pace; if (tdue >= 1) { tdue %= 1; timer(); }
  let n = Math.floor(due); if (n) { due -= n; const stop = performance.now() + 9; for (; n > 0; n--) { if (high) fall(); else { rise(); if (queue.length) deliver(); } if (!(n & 63) && performance.now() > stop) { due = 0; break; } } }
  if (ran > 400) { share = idle / ran; ran = idle = 0; }
  if (now - drawn < (quick() ? 45 : 0) && !tvChanged()) return; if (!n && !quick() && !due) return; drawn = now; show(); requestDraw();
}
function play(on) {
  if (UP) endUpload();
  if (high) fall(); playing = on; MC.setRun(on); $('#runB').textContent = on ? 'Pause' : 'Run'; cancelAnimationFrame(frame);
  if (on) { last = performance.now(); due = tdue = 0; frame = requestAnimationFrame(loop); } else if (queue.length) { MC.press(queue[0]); queue = []; } show(); requestDraw();
}
const oneClock = () => { if (high) fall(); if (!(manual++ & 15)) timer(); rise(); fall(); };
function stepping(f) { if (UP) endUpload(); if (playing) play(false); told = ''; f(); show(); requestDraw(); }
function reset() { if (UP) endUpload(); if (high) fall(); queue = []; MC.press('reset'); at = 0; told = ''; show(); requestDraw(); }
/* a button: the one on the board goes down with it */
function flashKey(k) { const u = performance.now() + 160; (function w(I) { for (const it of I.L.items) if (it.kind === 'inst') w(it.obj); else if (it.obj.key === k) it.obj.flash = u; })(MC.top); const b = $(`[data-key=${k}]`); if (b) { b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 140); } setTimeout(requestDraw, 180); requestDraw(); }
function steer(k) {
  if (UP) return;
  flashKey(k); if (quick()) { told = ''; if (queue.length < 3 && queue[queue.length - 1] !== k) queue.push(k); if (!MC.get(N.ex) || !high) deliver(); return; }
  MC.press(k); told = `The cell of the ${KEYLABEL[k]} button is set. It waits there until the program looks at the buttons.`; show(); requestDraw();
}
function pressKey(k) { if (k === 'reset') { flashKey(k); reset(); } else if (KEY4.includes(k)) steer(k); }
note = (t) => { told = t.includes('RUN') ? 'The clock is running by itself. Slide the RUN switch to STEP, or choose Pause, to use this button.' : t; show(); };

/* ---------------------------------------------------------------- the copy of the screen in the panel */
const tv = $('#tv'), tc = tv.getContext('2d'); let tvWas = '';
const tvNow = () => MC.screen().join() + ',' + MC.word(N.score);
function tvChanged() { return tvNow() !== tvWas; }
function drawTv() {
  const k = tvNow(), r = devicePixelRatio || 1, px = Math.round(tv.clientWidth * r) || 176; if (k === tvWas && tv.width === px) return; tvWas = k; tv.width = px; tv.height = Math.round(px * 1.17); lcdPicture(tc, 0, 0, px, MC.screen(), MC.word(N.score) || 0, 1); lcdWords(tc, 0, 0, px);
}

/* ---------------------------------------------------------------- programs, and putting one into the machine */
const PROGRAMS = { snake: ['Snake', SNAKE_ASM], blink: ['Blink', BLINK_ASM], count: ['Counter', COUNT_ASM], ball: ['Ball', BALL_ASM], draw: ['Draw', DRAW_ASM], pattern: ['Pattern', PATTERN_ASM] };
const WORD16 = { snake: 'SCORE', count: 'COUNT', ball: 'BOUNCES' };   // beside the two digits
const SAY = { blink: 'The first program most people run on an Arduino. The timer sets the pace.', count: 'It counts the ticks of the timer in decimal and adds a dot for each.', ball: 'It bounces off the edges, and the digits count how often.', draw: 'Move the pen with the arrows. Going over a line again rubs it out.', pattern: 'Every row is made from the one above it. A button starts it again.', own: 'This is your own program.' };
try { const t = localStorage.getItem('micro-own'); if (t) PROGRAMS.own = ['My program', t]; } catch (e) { /* no storage */ }
const pick = $('#prog'), src = $('#src'), codeEl = $('#code'), rows = [], put1 = (el, t) => { if (el.textContent !== t) el.textContent = t; };
function fillPick() { pick.innerHTML = ''; for (const k in PROGRAMS) H('option', { value: k }, pick, PROGRAMS[k][0]); pick.value = now1; }
function listCode() {
  codeEl.innerHTML = ''; rows.length = 0; const by = Object.fromEntries(LINEAT.map((l) => [l.n, l]));
  PROGRAM.text.forEach((t, n) => { const l = by[n], [, code, rem] = /^([^;]*)(?:;\s?(.*))?$/.exec(t); if (l) { const d = H('div', { cls: 'ln' }, codeEl), lab = /^\s*(\w+\s*:)/.exec(code); H('i', {}, d, hex2(l.pc).slice(2)); H('u', {}, d, lab ? lab[1] : ''); H('span', {}, d, `${l.op.padEnd(5)}${l.args.join(', ')}`); H('q', { title: rem || '' }, d, rem || ''); rows[l.pc] = d; } else if (/^; ----/.test(t)) H('div', { cls: 'ln rem' }, codeEl, rem.replace(/^-+\s*/, '')); });
  put1($('#full'), `${PROGRAM.words.length} of ${WORDS} instructions`); $('.pts').hidden = now1 !== 'snake';
}
/* an upload, slow enough to watch: everything is erased at once, then each instruction is written and read back */
function upload(k, text) {
  let P; try { P = assemble(text); } catch (e) { return e; } if (UP) endUpload(); if (playing) play(false); if (high) fall(); editing(false); queue = [];
  PROGRAM = P; LBL = P.labels; LINEAT = P.lines; now1 = k; TITLE16 = WORD16[k] || ''; tvWas = ''; mode = k === 'snake' ? 'ready' : 'other'; at = 0; told = ''; marked = null; share = ran = idle = 0; fillPick(); listCode();
  UP = { go: MC.upload(P.words), n: P.words.length, k: -1, t0: 0, step: '' }; if (still) endUpload(); else { UP.id = requestAnimationFrame(uploading); show(); } return null;
}
function upStep() { const r = UP.go.next().value; UP.step = r.step; if (r.step === 'write') UP.k = r.k; if (r.step === 'done') UP.bad = r.bad; FLASH = MC.flash(); return r.step !== 'done'; }
function uploading(now) {
  if (!UP) return; if (!UP.t0) { UP.t0 = now; upStep(); } const t = now - UP.t0 - 1300, each = Math.min(30, 3200 / UP.n);
  if (t > -900 && UP.step === 'hold') upStep(); if (t > 0) { let busy = true; while (busy && (UP.k + 1) * each < t) busy = upStep(); if (!busy) { endUpload(); return; } } show(); requestDraw(); UP.id = requestAnimationFrame(uploading);
}
function endUpload() {
  const u = UP; cancelAnimationFrame(u.id); while (u.step !== 'done') upStep(); UP = null; if (u.bad) { told = `${u.bad} instructions did not read back right.`; show(); requestDraw(); return; }
  play(true);
}
/* the editor */
function editing(on, keep) { const p = $('#panel'); p.classList.toggle('edit', on); if (on && !keep) { src.value = PROGRAM.text.join('\n'); src.scrollTop = 0; put1($('#err'), 'The same assembly language as for an Arduino, with the instructions this machine has. Change it, then upload.'); $('#err').classList.remove('bad'); } resize(); if (on) src.focus({ preventScroll: true }); }
function uploadEdit() {
  const t = src.value, same = t === PROGRAM.text.join('\n'), e = upload(same ? now1 : 'own', t); if (e) { put1($('#err'), e.message); $('#err').classList.add('bad'); if (e.line != null) { const L = t.split('\n'), a = L.slice(0, e.line).join('\n').length + (e.line ? 1 : 0); src.focus(); src.setSelectionRange(a, a + L[e.line].length); src.scrollTop = Math.max(0, (e.line - 5) * parseFloat(getComputedStyle(src).lineHeight)); } return; }
  if (!same) { PROGRAMS.own = ['My program', t]; fillPick(); try { localStorage.setItem('micro-own', t); } catch (x) { /* no storage: it lasts as long as the page */ } }
}

/* ---------------------------------------------------------------- the panel */
const hx = (n) => { const v = MC.word(n); return v == null ? '–' : v.toString(16).toUpperCase().padStart(2, '0'); };
const REGS = [['PC', () => hx(N.pc)], ['Bus A', () => hx(N.a)], ['Bus B', () => hx(N.b)], ['Result', () => hx(N.d)], ['Carry', () => MC.get(N.C)], ['Zero', () => MC.get(N.Z)]].map(([t, f]) => { const d = H('div', {}, $('#regs')); H('dt', {}, d, t); return [H('dd', {}, d), f]; });
const NETC = Object.fromEntries(CTL.map((c) => [c, MC.rep(MC.mcu.n(c === 'port' ? 'I0' : c))])), ctl = (c) => MC.get(NETC[c]) === 1, any = (...c) => c.some(ctl);
let marked = null;
function show() {
  drawTv(); const s = (MC.word(N.score) || 0).toString(16), sc = /^\d+$/.test(s) ? +s : 0; put1($('#pts'), String(sc)); if (now1 === 'snake' && sc > best && (playing || manual)) { best = sc; try { localStorage.setItem('snake-best', String(best)); } catch (e) { /* as above */ } } put1($('#best'), String(best));
  if (UP) { const w = UP.step === 'write'; if (!$('#regs').hidden) { $('#regs').hidden = true; resize(); } rows.forEach((r, k) => r.classList.toggle('no', k > UP.k)); if (w && rows[UP.k]) codeEl.scrollTop = rows[UP.k].offsetTop - codeEl.clientHeight / 2; put1($('#nowT'), w ? `Uploading: ${UP.k + 1} of ${UP.n}` : UP.step === 'erase' ? 'Uploading: erase' : 'Uploading'); put1($('#say'), w ? 'Each instruction is put on the programming connector with its address, and written with one pulse. A transistor that has to hold a 0 gets electrons and goes dark.' : UP.step === 'erase' ? 'Every memory transistor is emptied at once. Empty means 1, so all of them turn red.' : 'The program memory gets a new program. The processor is held in reset meanwhile.'); return; }
  if (rows.some((r) => r.classList.contains('no'))) rows.forEach((r) => r.classList.remove('no'));
  const q = quick(), l = LINEAT[at]; for (const [el, f] of REGS) put1(el, String(f() ?? '–')); if ($('#regs').hidden !== q) { $('#regs').hidden = q; resize(); }
  const row = q ? null : rows[at]; if (row !== marked) { if (marked) marked.classList.remove('at'); marked = row; if (row) { row.classList.add('at'); const y = row.offsetTop; if (y < codeEl.scrollTop + 20 || y > codeEl.scrollTop + codeEl.clientHeight - 36) codeEl.scrollTop = y - codeEl.clientHeight / 2 + 8; } }
  if (q) { put1($('#nowT'), now1 !== 'snake' ? PROGRAMS[now1][0] : mode === 'ready' ? 'Ready' : mode === 'over' ? 'Game over' : 'Playing'); put1($('#say'), told || (now1 !== 'snake' ? SAY[now1] + ' Choose Very slow to follow every instruction.' : mode === 'ready' ? 'Press an arrow to start. Walls and the snake’s own body are deadly, and the food makes it longer.' : mode === 'over' ? 'Game over. Press an arrow for a new game.' : `${Math.round(share * 100)}% of the time the program only waits for the timer and looks at the buttons. Choose Very slow to follow every instruction.`)); return; }
  const doIt = doing(), op = MC.opOn(); put1($('#nowT'), l ? `${hex2(at)}: ${l.op} ${l.args.join(', ')} · ${doIt ? 'do it' : 'fetch it'}` : 'Past the end of the program');
  let t = told; if (!t) {
    const A = any('pa', 'ra'), B = any('rb', 'kb', 'jb', 'bb'), D = any('sum', 'xor', 'and', 'or', 'shr', 'mr', 'in'), v = high && snap ? snap : look(), c = high ? 'carried' : 'carries', parts = [A && `bus A ${c} ${hex2(v.a)}`, B && `bus B ${A ? '' : c + ' '}${hex2(v.b)}`, D && `the result ${high ? 'was' : 'is'} ${hex2(v.d)}`].filter(Boolean), nums = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0] || '';
    if (!doIt) t = high ? `The clock has gone up: instruction ${hex2(at)} is now in the instruction register, and the program counter has moved on to ${hex2(at + 1)}.` : `Instruction ${hex2(at)} is read from the program memory, and at the same time the adder works out the next address: ${hex2(at)} + 1.`;
    else if (op < 0) t = l && l.op !== 'nop' ? 'The flag does not call for it, so there is no jump. The program goes on with the next one.' : 'Nothing to do.';
    else t = `${l.op.toUpperCase()} ${OPS[op][2]}. ${nums[0] ? nums[0].toUpperCase() + nums.slice(1) + '.' : ''}`;
  } put1($('#say'), t);
}

/* ---------------------------------------------------------------- who is on which bus: outlines over the board, if you want them */
LOOK.bus = false;
function talkers() {
  const T = new Map(), U = MC.mcu, core = U.item('core'), reg = (n) => core.item('regs').item('r' + (16 + n)), I = MC.word(N.ir), add = (b, c, t) => { if (b) T.set(b, [...(T.get(b) || []), [c, t]]); }, GA = '#5dffa0', AM = '#ffc14d', BL = '#8fc3ff';
  const X = MC.word(N.b), byte = X >> 7 ? MC.top.item('lcd') : X >> 6 ? U.item('ram').item('m' + (X & 63)) : null;
  if (ctl('pa')) add(core.item('pc'), GA, 'ON BUS A'); if (ctl('ra')) add(reg((I >> 4) & 15), GA, 'ON BUS A'); if (ctl('rb')) add(reg(ctl('bx') ? 10 : ctl('bz') ? 14 : I & 15), GA, 'ON BUS B'); if (any('kb', 'jb', 'bb')) add(core.item('num'), GA, 'ON BUS B');
  if (any('sum', 'xor', 'and', 'or', 'shr')) add(core.item('alu'), BL, 'MAKES THE RESULT'); if (ctl('mr')) add(byte, BL, 'GIVES THE RESULT'); if (ctl('in')) add(U.item('inp'), BL, 'GIVES THE RESULT');
  if (ctl('wr')) add(reg((I >> 4) & 15), AM, 'TAKES THE RESULT'); if (ctl('wpc')) add(core.item('pc'), AM, 'TAKES THE RESULT'); if (ctl('mw')) add(byte, AM, 'TAKES THE BYTE ON BUS A'); if (ctl('out')) add(I & 1 ? U.item('outp') : U.item('inp'), AM, 'TAKES THE BYTE ON BUS A'); if (ctl('ii')) add(U.item('ir'), AM, 'TAKES THE INSTRUCTION');
  return T;
}
{ const base = paintLights; paintLights = () => { base(); if (!LOOK.bus || quick()) return; const s = S.s; for (const [I, list] of talkers()) { ctx.strokeStyle = list[list.length - 1][0]; ctx.lineWidth = Math.max(6, 2.5 / s); ctx.strokeRect(I.ax - 3, I.ay - 3, I.L.w + 6, I.L.h + 6); const fz = Math.max(40, 11 / s); ctx.font = `700 ${fz}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`; let x = I.ax + I.L.w * 0.3; for (const [c, t] of list) { const w = ctx.measureText(t).width; ctx.fillStyle = 'rgba(7,26,16,.92)'; ctx.fillRect(x - fz * 0.3, I.ay - fz * 1.1, w + fz * 0.6, fz * 1.14); ctx.fillStyle = c; ctx.fillText(t, x, I.ay - fz * 0.24); x += w + fz; } } }; }

/* ---------------------------------------------------------------- beside the board: the memories in hex, as a programmer reads them.
   The green board has the transistors; these are the same ones and zeros as numbers.  Every number stands level with its own
   parts: each byte of the data memory beside its row, eight words to a line and four lines beside each page of the flash
   memory, each register at the height of its cells, and each row of the screen at the height of its dots. */
const HEXF = 92, HEXL = 110, COLS = [[70, 800], [1000, 2600], [3730, 1000], [4860, 960]], h2 = (v) => (v == null ? '--' : v.toString(16).toUpperCase().padStart(2, '0')), h4 = (v) => v.toString(16).toUpperCase().padStart(4, '0'); let win = 0;
const REMS = new Map(), remark = (k, room) => { const l = LINEAT[k], id = now1 + k + (l ? l.n : ''); let t = (PROGRAM.text[l ? l.n : -1] || '').split(';')[1]; if (!t) return ''; t = t.trim(); if (!REMS.has(id + t)) { let u = t; while (u && ctx.measureText(u + (u === t ? '' : '…')).width > room) u = u.slice(0, -1).trimEnd(); REMS.set(id + t, u === t ? u : u + '…'); } return REMS.get(id + t); };
ASIDE = { w: 5860, draw(x0, s) {
  const U = MC.mcu, core = U.item('core'), y0 = U.ay, mono = '"IBM Plex Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace', q = quick() || !!UP, C = { t: '#dde8e1', s: '#8fa598', d: '#566b60', w: INK.warm, h: '#ffffff' }, font = `500 ${HEXF}px ${mono}`; ctx.font = font; const cw = ctx.measureText('0').width, top = S.vy - HEXL, end = S.vy + S.ch / s + HEXL;
  const put = (t, x, y, c = 't') => { if (y < top || y > end) return; ctx.fillStyle = C[c]; if (HEXF * s < 3.6) { ctx.globalAlpha = 0.35; ctx.fillRect(x, y - HEXF * 0.6, t.trimEnd().length * cw, HEXF * 0.5); ctx.globalAlpha = 1; } else ctx.fillText(t, x, y); }, box = (x, y, n, c = '#1d5fb0') => { ctx.fillStyle = c; ctx.fillRect(x - cw * 0.3, y - HEXF * 0.88, (n + 0.6) * cw, HEXF * 1.16); };
  const small = (t, x, y, room, f = 84) => { if (f * s < 5) return; ctx.fillStyle = INK.small; ctx.font = `500 ${f}px ${ASIDE_FONT}`; ctx.fillText(t, x, y, room); ctx.font = font; }, mid = (y, h) => y + h / 2 + HEXF * 0.36;   // the line of text that is level with a part
  // an outline as high as the block on the board it belongs to
  const frame = (c, y, h, t, u) => { const x = x0 + COLS[c][0], w = COLS[c][1]; ctx.strokeStyle = '#3f6b54'; ctx.lineWidth = Math.max(7, 1 / s); ctx.strokeRect(x, y, w, h); ctx.fillStyle = INK.big; ctx.font = `700 98px ${ASIDE_FONT}`; ctx.fillText(t, x + 50, y + 116, w - 90); const tw = ctx.measureText(t).width; if (u) small(u, x + 90 + tw, y + 116, w - tw - 130); ctx.font = font; return x + 50; };
  ctx.fillStyle = INK.big; ctx.font = `700 ${CAPTION}px ${ASIDE_FONT}`; ctx.fillText('MEMORY IN HEX', x0 + 70, y0 - 90); small('the same ones and zeros as on the board, each number level with its own transistors', x0 + 130 + ctx.measureText('MEMORY IN HEX').width, y0 - 90, 4600, 110);
  const cur = UP ? UP.step === 'write' ? UP.k : -1 : q ? -1 : at, X = MC.word(N.b), wr = !q && ctl('mw'), rd = !q && ctl('mr'), I = MC.word(N.ir), busy = (wr || rd) && X, mark = wr ? '#8a5a12' : undefined;
  // the data memory: a byte beside each row, and a line from the one to the other
  { const R = U.item('ram'), x = frame(0, R.ay, R.L.h, 'DATA MEMORY'), xs = x0 - 34; ctx.strokeStyle = '#3f6b54'; ctx.lineWidth = Math.max(5, 0.6 / s); ctx.beginPath(); range(64).forEach((k) => { const m = R.item('m' + k), y = m.ay + m.L.h / 2; ctx.moveTo(xs, y); ctx.lineTo(x - 20, y); }); ctx.stroke();
    MC.ram().forEach((v, k) => { const m = R.item('m' + k), y = mid(m.ay, m.L.h), on = busy && X >> 6 === 1 && (X & 63) === k; if (on) box(x + 20, y, 8, mark); put(hex2(64 + k), x + 20, y, on ? 'h' : 's'); put(h2(v), x + 20 + 6 * cw, y, on ? 'h' : v ? 't' : 'd'); }); }
  // the program memory: four lines beside each page
  { const R = U.item('rom'), x = frame(1, R.ay, R.L.h, 'PROGRAM MEMORY', `flash, ${WORDS} words of 16 bits`); range(WORDS / 32).forEach((g) => { const P = R.item('page' + g); ctx.strokeStyle = '#2b4d3b'; ctx.lineWidth = Math.max(5, 0.6 / s); ctx.beginPath(); ctx.moveTo(x0 + COLS[1][0], P.ay - 5); ctx.lineTo(x0 + COLS[1][0] + COLS[1][1], P.ay - 5); if (g === WORDS / 32 - 1) { ctx.moveTo(x0 + COLS[1][0], P.ay + P.L.h + 5); ctx.lineTo(x0 + COLS[1][0] + COLS[1][1], P.ay + P.L.h + 5); } ctx.stroke();
      for (let r = 0; r < 4; r++) { const k = g * 32 + r * 8, h = P.L.h / 4, y = mid(P.ay + r * h, h), ws = FLASH.slice(k, k + 8); put(hex2(k), x, y, 's'); if (cur >= 0 && cur >> 3 === k >> 3) box(x + (6 + (cur & 7) * 5) * cw, y, 4); put(ws.map(h4).join(' '), x + 6 * cw, y, ws.every((v) => v === 0xffff) ? 'd' : 't'); } }); }
  { const R = U.item('ir'), x = frame(1, R.ay, R.L.h, 'INSTRUCTION REGISTER', 'the instruction that is being done'); put(h4(I || 0), x, R.ay + 250); }
  // what the words mean, around the one that is being done, beside the control unit that takes them apart
  { const R = U.item('ctl'), x = frame(1, R.ay, R.L.h, 'INSTRUCTIONS', 'what those numbers mean'), rowsN = 16, used = PROGRAM.words.length, a = UP ? Math.max(0, UP.k) : at; if (!quick() && (a < win || a >= win + rowsN)) win = Math.max(0, Math.min(WORDS - rowsN, a - 5)); if (win + rowsN > Math.max(rowsN, used + 2) && a < used) win = Math.max(0, used + 1 - rowsN);
    for (let r = 0; r < rowsN; r++) { const k = win + r, y = R.ay + 150 + (r + 0.86) * HEXL, w = FLASH[k], l = LINEAT[k], same = l && w === PROGRAM.words[k]; if (k === cur) box(x, y, 45); put(h2(k), x, y, k === cur ? 'h' : 's'); put(h4(w), x + 4 * cw, y, w === 0xffff ? 'd' : k === cur ? 'h' : 's'); put(same ? `${l.op.padEnd(5)}${l.args.join(', ')}`.slice(0, 19) : w === 0xffff ? 'empty' : '', x + 10 * cw, y, w === 0xffff ? 'd' : k === cur ? 'h' : 't');
      if (same && 80 * s >= 5) { ctx.font = `500 84px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`; const t = remark(k, COLS[1][1] - 90 - 29.5 * cw); ctx.fillStyle = INK.small; ctx.fillText(t, x + 29.5 * cw, y); ctx.font = font; } } }
  // the processor core, from the flags down to the last register
  { const R = core.item('alu').item('flags'), x = frame(2, R.ay, R.L.h, 'FLAGS'); [['C', N.C, 'carry'], ['Z', N.Z, 'zero']].forEach(([n, net, t], k) => { const y = R.ay + 290 + k * 160; put(n, x, y, 's'); put(String(MC.get(net)), x + 4 * cw, y); small(t, x + 7 * cw, y, 500); }); }
  { const R = U.item('outp'), x = frame(2, R.ay, R.L.h, 'OUTPUT PORT'); put(h2(MC.word(N.score)), x, R.ay + 226); small('the two digits', x + 7 * cw, R.ay + 226, 500); }
  { const R = core.item('pc'), x = frame(2, R.ay, R.L.h, 'PROGRAM COUNTER'); put(h2(MC.word(N.pc)), x, R.ay + 220); small('comes next', x + 7 * cw, R.ay + 220, 500); }
  { const R = core.item('regs'), x = frame(2, R.ay, R.L.h, 'REGISTERS'); MC.regs().forEach((v, k) => { const r = R.item('r' + (16 + k)), y = mid(r.ay, r.L.h), w = !q && ctl('wr') && ((I >> 4) & 15) === k; if (w) box(x + 12 * cw, y, 2, '#8a5a12'); put('r' + (16 + k), x, y, 's'); put((PROGRAM.names[16 + k] || '').slice(0, 7), x + 4 * cw, y, 'w'); put(h2(v), x + 12 * cw, y, w ? 'h' : v ? 't' : 'd'); }); }
  // the screen's own memory: two bytes for each row of dots; and the port the buttons and the timer come in by
  { const G = glass(), R = MC.top.item('lcd'), y = R.ay, x = frame(3, y, G.y + 16 * G.d - y + 60, 'SCREEN MEMORY'), m = MC.screen(); small('inside the LCD, two bytes', x, y + 260, 870); small('for each row of dots', x, y + 370, 870); for (let r = 0; r < 16; r++) { const Y = mid(G.y + r * G.d, G.d); put(hex2(128 + r * 2), x, Y, 's'); for (const k of [0, 1]) { const v = m[r * 2 + k], on = busy && X >> 7 === 1 && (X & 31) === r * 2 + k; if (on) box(x + (6 + k * 3) * cw, Y, 2, mark); put(h2(v), x + (6 + k * 3) * cw, Y, on ? 'h' : v ? 't' : 'd'); } } }
  { const R = U.item('inp'), x = frame(3, R.ay, R.L.h, 'INPUT PORT'); put(h2(N.keys.reduce((v, n, i) => v | (MC.get(n) === 1 ? 1 : 0) << (i < 4 ? i : 7), 0)), x, R.ay + 235); small('first digit: the timer', x, R.ay + 350, 870); small('second digit: the buttons', x, R.ay + 455, 870); }
} };

/* ---------------------------------------------------------------- start */
const whole = (n) => MC.top.item(n) || MC.mcu.item(n), hideInfo = () => { pinnedNet = -1; if (innerWidth < 900) $('#info').hidden = true; }, view = (a, b = a) => { hideInfo(); const p = whole(a), q = whole(b), x = Math.min(p.ax, q.ax), y = Math.min(p.ay, q.ay) - 90; goTo(fitRect(x, y, Math.max(p.ax + p.L.w, q.ax + q.L.w) - x, Math.max(p.ay + p.L.h, q.ay + q.L.h) - y, 1.03)); };
startBoard([['gameB', 'Screen', 'Zoom to the screen and the buttons', () => view('lcd', 'keys')], ['coreB', 'Core', 'Zoom to the registers and the adder', () => view('core')], ['progB', 'Program', 'Zoom to the program and the instruction register', () => view('rom', 'ir')], ['ctlB', 'Control', 'Zoom to the control unit', () => view('ctl')], ['hexB', 'Hex', 'Zoom to the memories as numbers, beside the board', () => { hideInfo(); const f = freeRect(), R = MC.mcu.item('ram'), x1 = MC.top.L.w + 76 + ASIDE.w; if (f.w < 700) { const w = 3700; goTo(fitFree(MC.top.L.w + 20, R.ay - 60, w, w * f.h / f.w, 1)); } else goTo(fitFree(R.ax - 120, MC.mcu.ay - 260, x1 - R.ax + 160, MC.mcu.L.h + 320, 1.02)); }]]);
{ const b = H('button', { type: 'button', id: 't_bus', cls: 'tog', title: 'Outline the blocks that are on the buses, at Very slow and when stopped', 'aria-pressed': 'false' }, $('.tools'), 'Bus'); b.addEventListener('click', () => { LOOK.bus = !LOOK.bus; b.setAttribute('aria-pressed', String(LOOK.bus)); if (LOOK.bus && quick()) { told = 'At this speed the outlines would only flicker. Choose Medium or Slow, or Pause, to see them.'; show(); } requestDraw(); }); }
const ARROW = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = ARROW[e.key] || ARROW[e.key.toLowerCase()]; if (e.target === src || e.target === pick || (e.target === codeEl && e.key.startsWith('Arrow'))) return; if (k) { e.preventDefault(); e.stopPropagation(); if (!e.repeat || now1 === 'draw') steer(k); } else if (e.key.toLowerCase() === 'p' && !e.repeat) $('#runB').click(); }, true);
document.querySelectorAll('.key').forEach((b) => { b.addEventListener('pointerdown', (e) => { e.preventDefault(); steer(b.dataset.key); }); b.addEventListener('click', (e) => { if (!e.detail) steer(b.dataset.key); }); });
tv.addEventListener('click', () => view('lcd'));
fillPick(); listCode(); pick.addEventListener('change', () => { upload(pick.value, PROGRAMS[pick.value][1]); pick.blur(); }); $('#editB').addEventListener('click', () => { if (UP) endUpload(); editing(true); }); $('#noB').addEventListener('click', () => editing(false)); $('#loadB').addEventListener('click', uploadEdit);
$('#runB').addEventListener('click', () => { if (UP) { endUpload(); return; } told = ''; play(!playing); });
$('#stepB').addEventListener('click', () => { flashKind('STEPBTN'); stepping(oneClock); });
$('#instB').addEventListener('click', () => stepping(() => { do oneClock(); while (doing()); }));
$('#resetB').addEventListener('click', () => { flashKey('reset'); reset(); });
const press1 = (q, k, v) => document.querySelectorAll(q).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[k] === String(v))));
/* how fast: [clock ticks a second, timer ticks a second].  Except at Very slow, the timer is what the snake goes by, and the clock is just fast enough for the program to be done in time */
const SPEEDS = { watch: [1.5, 5], slow: [520, 1], normal: [2600, 5], fast: [4160, 8] };
const setSpeed = (v) => { speed = v; [hz, pace] = SPEEDS[v]; due = 0; told = ''; press1('[data-speed]', 'speed', v); if (queue.length && !quick()) { MC.press(queue[0]); queue = []; } resize(); show(); };
document.querySelectorAll('[data-speed]').forEach((b) => b.addEventListener('click', () => { setSpeed(b.dataset.speed); if (!playing) play(true); }));
{ const c = counts(MC.mcu); $('#sub').textContent = `${c.fets.toLocaleString('en')} transistors · ${c.diodes.toLocaleString('en')} diodes · every one simulated while you play`; }
setSpeed('normal'); showPanel(true); showInfo(MC.top); if (innerWidth < 900 || innerHeight < 820) $('#info').hidden = true; Object.assign(S, wholeRect());
{ let n = 0; do { oneClock(); n++; } while (MC.word(N.pc) !== LBL.ready && n < 9000); manual = 0; at = MC.word(N.pc); }   // the screen is dark and the snake is there when the page opens
if (still) { told = 'Choose Run, then press an arrow. It starts paused because this device asks for less motion.'; show(); } else play(true); requestDraw();
