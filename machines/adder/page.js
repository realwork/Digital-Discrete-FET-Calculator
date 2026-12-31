/* ================================================================ the adder's floorplan: a column for each bit, as on paper
   The ones are on the right.  In a column: its two switches, its full adder, its light.  A and B come down the left of the
   column; the carry leaves each adder on its right and crosses underneath to the next column on the left. */
const NN = { numbers: 'Two numbers, in binary', add: 'Four full adders', answer: 'Answer, in binary', ha1: 'half adder 1', ha2: 'half adder 2' };
{ const base = niceName; niceName = (k) => { const m = /^fa(\d)$/.exec(k.name); return m ? `Full adder, ${['ones', 'twos', 'fours', 'eights'][m[1]]}` : NN[k.name] || base(k); }; }
TIERS[5].name = 'Machine';
const COLX = 40, GAP = 74;                 // left edge of the first column in its block; clear room between columns
let PITCH = 0, FAW = 0;
HINTS.FA = { bandStart: ['ha2'] };          // the second half adder under the first, so a column stays narrow
MACHINE.led = '● light on = 1';
const colX = (i) => COLX + (3 - i) * PITCH; // bit 3 on the left, bit 0 on the right
HINTS.COLUMNS = { custom(I, items, ports, tier, pad, fz) {
  const W = wires(), by = (n) => items.find((x) => x.name === n), port = (l) => ports.find((q) => q.label === l), pinOf = (it, net, dir) => it.pins.find((p) => p.net === net && p.dir === dir);
  const f0 = by('fa0'); FAW = f0.w; PITCH = f0.w + GAP;
  const top = 74, foot = top + f0.h, rowC = (i) => foot + 24 + (i % 2) * 24, rowS = foot + 152, notes = [], net = (l) => R(I.n(l));
  for (let i = 0; i < 4; i++) {
    const f = by('fa' + i), x = colX(i), a = net('A' + i), b = net('B' + i), s = net('S' + i), ci = i ? net('c' + i) : null, co = net(i < 3 ? 'c' + (i + 1) : 'cout'), xr = x + f.w;
    f.x = x; f.y = top;
    const pa = pinOf(f, a, 'in'), pb = pinOf(f, b, 'in'), ps = pinOf(f, s, 'out'), pc = pinOf(f, co, 'out');
    const qa = port('A' + i), qb = port('B' + i), qs = port('S' + i); qa.x = x - 8; qb.x = x - 15; qa.y = qb.y = 0; qs.x = x + f.w / 2 - 88; qs.y = rowS + 24;
    W.run(a, [[qa.x, 0], [qa.x, top + pa.y], [x, top + pa.y]]); W.run(b, [[qb.x, 0], [qb.x, top + pb.y], [x, top + pb.y]]);
    if (i) { const pi = pinOf(f, ci, 'in'), from = colX(i - 1) + f.w + 8; W.run(ci, [[from, rowC(i - 1)], [x - 8, rowC(i - 1)], [x - 8, top + pi.y], [x, top + pi.y]]); W.dot(ci, from, rowC(i - 1)); }
    else { const pi = f.pins.find((p) => p.dir === 'in' && p !== pa && p !== pb); W.supply(pi.net, x, top + pi.y); }
    W.run(co, [[xr, top + pc.y], [xr + 8, top + pc.y], [xr + 8, rowC(i)]], false);
    W.run(s, [[xr, top + ps.y], [xr + 15, top + ps.y], [xr + 15, rowS], [qs.x, rowS], [qs.x, qs.y]], false);
    notes.push([`CARRY TO THE ${['TWOS', 'FOURS', 'EIGHTS', '16s'][i]}`, x + 26, foot + 104, 21, 'left', 600]);
    const l = by('lc' + i); if (l) { l.x = xr - 92; l.y = foot + 58; W.run(co, [[l.x - 8, rowC(i)], [l.x - 8, l.y + l.pins[0].y], [l.x, l.y + l.pins[0].y]]); W.dot(co, l.x - 8, rowC(i)); }
  }
  const qc = port('cout'); qc.x = 0; qc.y = rowC(3); W.run(qc.net, [[colX(3) + f0.w + 8, qc.y], [0, qc.y]]); W.dot(qc.net, colX(3) + f0.w + 8, qc.y);
  for (const q of ports) if (q.x == null) { q.x = 0; q.y = rowS; q.skip = true; }
  finish(I, W, colX(0) + f0.w + 34, rowS + 24, items, ports.filter((q) => !q.skip), tier, pad, fz, { notes });
} };
HINTS.NUMBERS = { custom(I, items, ports, tier, pad, fz) {
  const W = wires(), by = (n) => items.find((x) => x.name === n), port = (l) => ports.find((q) => q.label === l), notes = [];
  const s0 = by('sA0'), l0 = by('lA0'), GW = s0.w + 14 + l0.w, dx = Math.max(0, (FAW - GW) / 2), rowY = { A: 64, B: 64 + s0.h + 26 }, H = rowY.B + s0.h + 26;
  for (const r of ['A', 'B']) for (let i = 0; i < 4; i++) {
    const s = by('s' + r + i), l = by('l' + r + i), x = colX(i) + dx, q = port(r + i), net = R(I.n(r + i)), out = s.pins[0].y;
    s.x = x; s.y = rowY[r]; l.x = x + s.w + 14; l.y = rowY[r] + 14; q.x = colX(i) - (r === 'A' ? 8 : 15); q.y = H;
    const ys = s.y + out, yl = l.y + l.pins[0].y;
    W.run(net, [[x, ys], [q.x, ys], [q.x, H]], false); W.run(net, [[x + s.w, ys], [x + s.w + 7, ys], [x + s.w + 7, yl], [l.x, yl]]);
  }
  finish(I, W, colX(0) + FAW + 34, H, items, ports, tier, pad, fz, { notes });
} };
HINTS.ANSWER = { custom(I, items, ports, tier, pad, fz) {
  const W = wires(), port = (l) => ports.find((q) => q.label === l), H = 48 + items[0].h;
  for (const it of items) {
    const i = +it.name[1], q = port(i < 4 ? 'S' + i : 'c'), x = COLX + (4 - i) * PITCH; it.x = x + FAW / 2 - it.w / 2; it.y = 34; q.x = x + FAW / 2 - 88; q.y = 0;
    const y = it.y + it.pins[0].y; W.run(q.net, [[q.x, 0], [q.x, y], [it.x, y]]);
  }
  finish(I, W, COLX + 4 * PITCH + FAW + 34, H, items, ports, tier, pad, fz);
} };
HINTS.ADDER4 = { custom(I, items, ports, tier, pad, fz) {
  const W = wires(), by = (n) => items.find((x) => x.name === n), N = by('numbers'), D = by('add'), Z = by('answer'), x = pad + PITCH, G = 40;
  N.x = x; N.y = 40; D.x = x; D.y = N.y + N.h + G; Z.x = pad; Z.y = D.y + D.h + G;
  for (const q of N.pins) W.run(q.net, [[x + q.x, N.y + N.h], [x + q.x, D.y]]);
  for (const q of Z.pins) { const d = D.pins.find((p) => p.net === q.net); W.run(q.net, d.x ? [[x + d.x, D.y + D.h], [Z.x + q.x, Z.y]] : [[x, D.y + d.y], [Z.x + q.x, D.y + d.y], [Z.x + q.x, Z.y]]); }
  const say = [['1', 'Set two numbers on the switches.'], ['2', 'Each column adds its two bits'], ['', 'and the carry from its right.'], ['3', 'Read the answer on the lights.']], notes = [];
  say.forEach(([n, t], k) => { const y = N.y + 330 + k * 42; if (n) notes.push([n, pad + 4, y, 31]); notes.push([t, pad + 32, y, 28, 'left', 600]); });
  finish(I, W, x + N.w + pad, Z.y + Z.h + pad, items, ports, tier, pad, fz, { notes });
} };
/* the power comes in at the free corner, top left */
{ const base = drawPowerIn; drawPowerIn = (T) => base({ ax: T.ax + 34, ay: T.ay + 100, L: { w: 150 } }); }

/* ---------------------------------------------------------------- beside the board: the same numbers, not in binary */
const places = (v) => range(5).map((i) => 16 >> i).filter((p) => v & p).join(' + ') || 'no light on';   // 5 is 4 + 1
const switchRow = (r) => { const p = MC.top.item('numbers').L.items.find((x) => x.name === 's' + r + '0'); return [p.ay - 8, p.ay + p.h - 6]; };
ASIDE = { w: 610, rows() {
  const a = MC.a(), b = MC.b(), s = MC.sum(), busy = SLOW.pend.length > 0 || s == null, F = MC.top.item('add'), Z = MC.top.item('answer'), y = F.ay + F.L.h / 2 - 90;
  return [{ t: [['In everyday numbers', 0, 4, 48, 'big'], ['not part of the machine', 0, 54, 38, 'small']] },
    reading(...switchRow('A'), `A = ${a}`, `${bin(a, 4)} in binary:  ${places(a)}`, 92, 42), reading(...switchRow('B'), `B = ${b}`, `${bin(b, 4)} in binary:  ${places(b)}`, 92, 42),
    { t: ['How to read the lights', 'Each light has its own value,', 'printed above it.', 'Add up the ones that are on.'].map((t, k) => [t, 0, y + k * 60, 42, k ? 'small' : 'big']) },
    reading(Z.ay, Z.ay + Z.L.h, busy ? 'A + B = …' : `A + B = ${s}`, busy ? 'still adding' : `${bin(s, 5)} in binary:  ${places(s)}`, 112, 42, 'warm')];
} };

/* ---------------------------------------------------------------- the panel */
let slow = true, timer = 0, want = [0, 0], turns = 0;
const STEP_MS = 170, bin = (v, n) => v.toString(2).padStart(n, '0');
function front(done) {
  const a = MC.a(), b = MC.b(), s = MC.sum();
  $('#nA').textContent = a; $('#nB').textContent = b; $('#bA').textContent = bin(a, 4); $('#bB').textContent = bin(b, 4);
  $('#nS').textContent = done ? s : '…'; $('#bS').textContent = s == null ? '' : bin(s, 5);
}
function told(done) {
  const a = MC.a(), b = MC.b(), n = MC.nets.carry.filter((c) => MC.get(c) === 1).length;
  if (!done) return `The change is passing through the gates: ${SLOW.steps} gate${SLOW.steps === 1 ? '' : 's'} deep so far.`;
  const c = n ? `${n} column${n === 1 ? '' : 's'} carried a 1 to the left.` : 'No column had to carry.';
  return `${a} + ${b} = ${a + b}. ${c}` + (SLOW.steps ? ` It took ${SLOW.steps} gate delays, which on a real board is well under a millionth of a second.` : '');
}
function show(done) { front(done); $('#say').textContent = told(done); $('#sum').classList.toggle('busy', !done); requestDraw(); }
function tick() {
  clearTimeout(timer); const more = slowStep(); show(!more);
  if (more) timer = setTimeout(tick, STEP_MS); else setTimeout(requestDraw, 200);
}
/* put numbers on the switches: at once, or letting the change through one gate delay at a time */
function setNumbers(a, b) {
  const o = MC.lines(a, b), ch = [];
  if (!SLOW.pend.length) SLOW.steps = 0;
  for (const k in o) { const i = MC.sim.idx(k); if (VALS[i] !== o[k]) { VALS[i] = o[k]; ch.push(i); } }
  if (!ch.length) return;
  slowStart(ch); clearTimeout(timer);
  if (slow) { show(false); timer = setTimeout(tick, STEP_MS); return; }
  while (slowStep()); show(true);
}
function tapPart(prim) {
  const p = prim.obj; if (p.kind !== 'SWITCH') return false;
  const v = p.row === 'A' ? [MC.a() ^ (1 << p.bit), MC.b()] : [MC.a(), MC.b() ^ (1 << p.bit)]; setNumbers(...v); return true;
}
document.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => { const d = +b.dataset.d, a = MC.a(), c = MC.b(); setNumbers(b.dataset.n === 'A' ? (a + d + 16) % 16 : a, b.dataset.n === 'B' ? (c + d + 16) % 16 : c); }));
document.querySelectorAll('[data-try]').forEach((b) => b.addEventListener('click', () => {   // from zero, so the whole way is seen
  const [x, y] = b.dataset.try.split(',').map(Number); clearTimeout(timer); while (slowStep()); SLOW.steps = 0; MC.setTo(0, 0); setNumbers(x, y);
}));
$('#slow').addEventListener('click', () => { slow = !slow; $('#slow').setAttribute('aria-pressed', String(slow)); if (!slow && SLOW.pend.length) { clearTimeout(timer); while (slowStep()); show(true); } });

startBoard([['oneB', 'One column', 'Zoom to the full adder of the ones column', () => { pinnedNet = -1; zoomTo(MC.top.item('add.fa0')); if (innerWidth < 720) $('#info').hidden = true; }]]);
{ const c = counts(MC.top); $('#sub').textContent = `${c.gates} gates · ${c.fets} transistors · 8 switches · 16 lights`; }
showPanel(true); MC.setTo(5, 3); show(true); showInfo(MC.top); if (innerWidth < 900) $('#info').hidden = true;
