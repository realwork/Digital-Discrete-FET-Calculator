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
   At play speed the page gives the clock as many ticks as the game needs, a few thousand a second, and the timer ticks
   by the clock on the wall, so the snake keeps its pace on a slow computer as well. */
const N = MC.nets, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let playing = false, hz = 'play', pace = 5, due = 0, tdue = 0, last = 0, frame = 0, high = false, at = 0, told = '', queue = [], sent = false, manual = 0, ran = 0, idle = 0, share = 0, drawn = 0, best = 0, mode = 'ready', snap = null;
let LBL = PROGRAM.labels, LINEAT = PROGRAM.lines, now1 = 'snake', UP = null, FLASH = MC.flash();   // the program that is in the machine, and what its memory transistors hold; UP: an upload that is going on
try { best = +localStorage.getItem('snake-best') || 0; } catch (e) { /* no storage: the best score lasts as long as the page */ }
const CLKSRC = () => MC.src(MC.run() ? 'OSC' : 'STEPBTN'), doing = () => MC.get(N.ex) === 1, seen = (k) => MC.get(N.keys[k]) !== 1;
const look = () => ({ a: MC.word(N.a), b: MC.word(N.b), d: MC.word(N.d) });   // what the buses carry
const rise = () => { if (!quick()) snap = look(); MC.set({ [CLKSRC()]: 1 }); high = true; if (!quick()) told = ''; };
const fall = () => { MC.set({ [CLKSRC()]: 0 }); high = false; if (!doing()) { at = MC.word(N.pc); ran++; if (now1 !== 'snake') mode = 'other'; else if (at >= LBL.ready && at < LBL.step) { idle++; mode = at < LBL.wait ? 'ready' : 'play'; } else if (at >= LBL.over && at < LBL.push) mode = 'over'; } };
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
  if (q) { put1($('#nowT'), now1 !== 'snake' ? PROGRAMS[now1][0] : mode === 'ready' ? 'Ready' : mode === 'over' ? 'Game over' : hz === 'play' ? 'Playing' : 'Running'); put1($('#say'), told || (now1 !== 'snake' ? SAY[now1] + ' Choose Slow to follow every instruction.' : mode === 'ready' ? 'Press an arrow to start. Walls and the snake’s own body are deadly, and the food makes it longer.' : mode === 'over' ? 'Game over. Press an arrow for a new game.' : hz === 'play' ? `${Math.round(share * 100)}% of the time the program only waits for the timer and looks at the buttons. Choose Slow, or zoom in, to follow one instruction.` : 'About one step of the snake each second or two. Choose Slow to read every instruction.')); return; }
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
   The green board has the transistors; these are the same ones and zeros as numbers. */
const HEXF = 104, HEXL = 134, h2 = (v) => (v == null ? '--' : v.toString(16).toUpperCase().padStart(2, '0')), h4 = (v) => v.toString(16).toUpperCase().padStart(4, '0'); let win = 0;
ASIDE = { w: 5300, draw(x0, s) {
  x0 += 130;
  const y0 = MC.mcu.ay, mono = '"IBM Plex Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace', q = quick() || !!UP, C = { t: '#dde8e1', s: '#8fa598', d: '#566b60', w: INK.warm, h: '#ffffff' }; ctx.font = `500 ${HEXF}px ${mono}`; const cw = ctx.measureText('0').width;
  const put = (t, x, y, c = 't') => { if (HEXF * s < 3.6) { ctx.fillStyle = C[c]; ctx.globalAlpha = 0.35; ctx.fillRect(x, y - HEXF * 0.6, t.trimEnd().length * cw, HEXF * 0.5); ctx.globalAlpha = 1; return; } ctx.fillStyle = C[c]; ctx.fillText(t, x, y); }, box = (x, y, n, c = '#1d5fb0') => { ctx.fillStyle = c; ctx.fillRect(x - cw * 0.3, y - HEXF * 0.86, (n + 0.6) * cw, HEXF * 1.16); };
  const head = (t, u, x, y) => { ctx.fillStyle = INK.big; ctx.font = `700 118px ${ASIDE_FONT}`; ctx.fillText(t, x, y); const w = ctx.measureText(t).width; ctx.fillStyle = INK.small; ctx.font = `500 96px ${ASIDE_FONT}`; if (96 * s >= 5) ctx.fillText(u, x + w + 50, y); ctx.font = `500 ${HEXF}px ${mono}`; };
  ctx.fillStyle = INK.big; ctx.font = `700 ${CAPTION}px ${ASIDE_FONT}`; ctx.fillText('MEMORY IN HEX', x0, y0 - 90); { const w = ctx.measureText('MEMORY IN HEX').width; if (110 * s >= 6) { ctx.fillStyle = INK.small; ctx.font = `500 110px ${ASIDE_FONT}`; ctx.fillText('the same ones and zeros as on the board, as a programmer reads them', x0 + w + 60, y0 - 90); } }
  // the program memory
  const xb = x0 + 47 * cw + 240, used = PROGRAM.words.length, cur = UP ? UP.step === 'write' ? UP.k : -1 : q ? -1 : at; let y = y0 + 90; head('PROGRAM MEMORY', `flash, ${WORDS} words of 16 bits`, x0, y);
  for (let r = 0; r < WORDS / 8; r++) { const Y = y + (r + 1) * HEXL, ws = FLASH.slice(r * 8, r * 8 + 8), empty = ws.every((v) => v === 0xffff); put(hex2(r * 8), x0, Y, 's'); if (cur >> 3 === r) { box(x0 + (6 + (cur & 7) * 5) * cw, Y, 4); } put(ws.map(h4).join(' '), x0 + 6 * cw, Y, empty ? 'd' : 't'); }
  // the instructions around the one that is being done
  head('INSTRUCTIONS', 'what those numbers mean', xb, y); const rowsN = WORDS / 8, a = UP ? Math.max(0, UP.k) : at; if (!quick() && (a < win || a >= win + rowsN)) win = Math.max(0, Math.min(WORDS - rowsN, a - 6)); if (win + rowsN > Math.max(rowsN, used + 2) && a < used) win = Math.max(0, used + 1 - rowsN);
  for (let r = 0; r < rowsN; r++) { const k = win + r, Y = y + (r + 1) * HEXL, w = FLASH[k], l = LINEAT[k]; if (k === cur) box(xb, Y, 29); put(h2(k), xb, Y, k === cur ? 'h' : 's'); put(h4(w), xb + 4 * cw, Y, w === 0xffff ? 'd' : k === cur ? 'h' : 's'); put(l && w === PROGRAM.words[k] ? `${l.op.padEnd(5)}${l.args.join(', ')}`.slice(0, 19) : w === 0xffff ? 'empty' : '', xb + 10 * cw, Y, w === 0xffff ? 'd' : k === cur ? 'h' : 't'); }
  // data memory, screen, registers
  y += (rowsN + 2.2) * HEXL; const X = MC.word(N.b), wr = !q && ctl('mw'), rd = !q && ctl('mr'), I = MC.word(N.ir), table = (list, base, x, Y) => { for (let r = 0; r < list.length / 8; r++) { const yy = Y + (r + 1) * HEXL; put(hex2(base + r * 8), x, yy, 's'); for (let k = 0; k < 8; k++) { const v = list[r * 8 + k], on = (wr || rd) && (base === 64 ? X >> 6 === 1 && (X & 63) === r * 8 + k : X >> 7 === 1 && (X & 31) === r * 8 + k); if (on) box(x + (6 + k * 3) * cw, yy, 2, wr ? '#8a5a12' : undefined); put(h2(v), x + (6 + k * 3) * cw, yy, on ? 'h' : v ? 't' : 'd'); } } };
  head('DATA MEMORY', '64 bytes', x0, y); table(MC.ram(), 64, x0, y); const y3 = y + 10.2 * HEXL; head('SCREEN MEMORY', '32 bytes, inside the LCD', x0, y3); table(MC.screen(), 128, x0, y3);
  head('REGISTERS', '', xb, y); MC.regs().forEach((v, k) => { const Y = y + ((k & 7) + 1) * HEXL, x = xb + (k >> 3) * 15 * cw, w = !q && ctl('wr') && ((I >> 4) & 15) === k; if (w) box(x + 11 * cw, Y, 2, '#8a5a12'); put('r' + (16 + k), x, Y, 's'); put((PROGRAM.names[16 + k] || '').slice(0, 6), x + 4 * cw, Y, 'w'); put(h2(v), x + 11 * cw, Y, w ? 'h' : v ? 't' : 'd'); });
  head('AND THE REST', '', xb, y3); [['PC', h2(MC.word(N.pc)), 'the next instruction'], ['IR', h4(I || 0), 'this instruction'], ['C Z', `${MC.get(N.C)} ${MC.get(N.Z)}`, 'carry and zero flag'], ['OUT', h2(MC.word(N.score)), 'output port'], ['IN', h2(N.keys.reduce((v, n, i) => v | (MC.get(n) === 1 ? 1 : 0) << (i < 4 ? i : 7), 0)), 'input port']].forEach(([n, v, t], k) => { const Y = y3 + (k + 1) * HEXL; put(n, xb, Y, 's'); put(v, xb + 4 * cw, Y); put(t, xb + 10 * cw, Y, 's'); });
} };

/* ---------------------------------------------------------------- start */
const whole = (n) => MC.top.item(n) || MC.mcu.item(n), hideInfo = () => { pinnedNet = -1; if (innerWidth < 900) $('#info').hidden = true; }, view = (a, b = a) => { hideInfo(); const p = whole(a), q = whole(b), x = Math.min(p.ax, q.ax), y = Math.min(p.ay, q.ay) - 90; goTo(fitRect(x, y, Math.max(p.ax + p.L.w, q.ax + q.L.w) - x, Math.max(p.ay + p.L.h, q.ay + q.L.h) - y, 1.03)); };
startBoard([['gameB', 'Screen', 'Zoom to the screen and the buttons', () => view('lcd', 'keys')], ['coreB', 'Core', 'Zoom to the registers and the adder', () => view('core')], ['progB', 'Program', 'Zoom to the program and the instruction register', () => view('rom', 'ir')], ['ctlB', 'Control', 'Zoom to the control unit', () => view('ctl')], ['hexB', 'Hex', 'Zoom to the memories as numbers, beside the board', () => { hideInfo(); const f = freeRect(), up = S.cw < S.ch, w = up ? 3350 : asideW() + 40; goTo(fitFree(MC.top.L.w + 50, MC.mcu.ay - 260, w, up ? w * f.h / f.w : 7500, up ? 1 : 1.02)); }]]);
{ const b = H('button', { type: 'button', id: 't_bus', cls: 'tog', title: 'Outline the blocks that are on the buses, at the slower speeds', 'aria-pressed': 'false' }, $('.tools'), 'Bus'); b.addEventListener('click', () => { LOOK.bus = !LOOK.bus; b.setAttribute('aria-pressed', String(LOOK.bus)); if (LOOK.bus && quick()) { told = 'At this speed the outlines would only flicker. Choose Medium or Slow, or Pause, to see them.'; show(); } requestDraw(); }); }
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
const setHz = (v) => { hz = v; due = 0; told = ''; press1('[data-hz]', 'hz', v); $('#paceR').hidden = v !== 'play'; if (queue.length && !quick()) { MC.press(queue[0]); queue = []; } resize(); show(); }, setPace = (v) => { pace = v; press1('[data-pace]', 'pace', v); };
document.querySelectorAll('[data-hz]').forEach((b) => b.addEventListener('click', () => { setHz(b.dataset.hz === 'play' ? 'play' : +b.dataset.hz); if (!playing) play(true); })); document.querySelectorAll('[data-pace]').forEach((b) => b.addEventListener('click', () => setPace(+b.dataset.pace)));
{ const c = counts(MC.mcu); $('#sub').textContent = `${c.fets.toLocaleString('en')} transistors · ${c.diodes.toLocaleString('en')} diodes · every one simulated while you play`; }
setPace(5); setHz('play'); showPanel(true); showInfo(MC.top); if (innerWidth < 900 || innerHeight < 820) $('#info').hidden = true; Object.assign(S, wholeRect());
{ let n = 0; do { oneClock(); n++; } while (MC.word(N.pc) !== LBL.ready && n < 9000); manual = 0; at = MC.word(N.pc); }   // the screen is dark and the snake is there when the page opens
if (still) { told = 'Choose Run, then press an arrow. It starts paused because this device asks for less motion.'; show(); } else play(true); requestDraw();
