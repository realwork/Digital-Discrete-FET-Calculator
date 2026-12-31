#!/usr/bin/env python3
"""Checks the finished boards with a meter instead of a rule book.   python3 hp35/metercheck.py [page.html ...]

It forgets which line the layout meant each piece of copper to be.  It puts the pads of real parts (KiCad's library) where the
parts are drawn, follows the copper of the whole board from pad to pad and through every hole, and so finds out what is really
joined to what.  Then it asks:
  1. does every line of the circuit lie on one piece of copper of its own, on the whole board, with every pin on it?
  2. do the transistors found in every single gate and register cell do its job?  They are switched one by one for every
     input, with their built-in diodes, and nothing may join 5 V to 0 V;
  3. is there an LED with a resistor to 0 V on every output, the right way round, and a pad for every leg?"""
import html, json, os, re, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
CHECK = r"""
{ const W = 0.75, HR = 0.9, out = { bad: {}, say: [], n: {} }, count = (k, n = 1) => (out.n[k] = (out.n[k] || 0) + n);
  const wrong = (what, where) => { out.bad[what] = (out.bad[what] || 0) + 1; if (out.say.filter((s) => s.startsWith(what)).length < 4) out.say.push(what + ': ' + where); };
  const pd = (px, py, a, b, c, d) => { const L = (c - a) ** 2 + (d - b) ** 2, t = L ? Math.max(0, Math.min(1, ((px - a) * (c - a) + (py - b) * (d - b)) / L)) : 0; return Math.hypot(px - a - t * (c - a), py - b - t * (d - b)); };
  const side = (ax, ay, bx, by, cx, cy) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  const sd = (a, b, c, d, e, f, g, h) => { const s1 = side(a, b, c, d, e, f), s2 = side(a, b, c, d, g, h), s3 = side(e, f, g, h, a, b), s4 = side(e, f, g, h, c, d); if (s1 * s2 < 0 && s3 * s4 < 0) return 0; return Math.min(pd(a, b, e, f, g, h), pd(c, d, e, f, g, h), pd(e, f, a, b, c, d), pd(g, h, a, b, c, d)); };
  const boxSeg = (x, y, w, h, a, b, c, d) => { if (Math.abs(a - x) <= w && Math.abs(b - y) <= h || Math.abs(c - x) <= w && Math.abs(d - y) <= h) return 0; const q = [[x - w, y - h, x + w, y - h], [x + w, y - h, x + w, y + h], [x + w, y + h, x - w, y + h], [x - w, y + h, x - w, y - h]]; return Math.min(...q.map((e) => sd(a, b, c, d, ...e))); };
  /* every piece of copper of the whole board, in one list: X1 Y1 X2 Y2, sides (1 top, 2 bottom, 3 both), kind (0 line, 1 hole, 2 pad) */
  const A = [], owner = []; const add = (a, b, c, d, s, k, o) => { A.push(a, b, c, d, s, k); owner.push(o); return owner.length - 1; }, planes = [], things = [], ends = [];
  (function go(I, ax, ay) { const L = I.L; for (const s of L.segs) add(ax + s[0], ay + s[1], ax + s[2], ay + s[3], L.cables ? 4 : s[4] ? 2 : 1, 0, I); for (const v of L.vias) { const k = add(ax + v[0], ay + v[1], 0, 0, 3, 1, I); if (v[3]) planes.push([k, v[2]]); }
    for (const it of L.items) { const x = ax + it.x, y = ay + it.y; if (it.kind === 'inst') { go(it.obj, x, y); continue; }
      const c = copperOf(it), ps = solder(it), t = { it, I, x, y, parts: [], pins: (it.pins || []).filter((p) => p.net != null) }; things.push(t);
      for (const s of c.segs) add(x + s[0], y + s[1], x + s[2], y + s[3], s[4] ? 2 : 1, 0, t); for (const v of c.vias) { const k = add(x + v[0], y + v[1], 0, 0, 3, 1, t); if (v[2] >= 0) planes.push([k, v[2]]); }
      t.pins = t.pins.filter((p) => !p.cable); for (const p of ps) { count('parts'); t.parts.push({ p, pads: padsOf(p).map(([n, px, py, w, h, hole]) => [n, add(x + px, y + py, w, h, hole ? (p[4] === 'H' ? 7 : 3) : 1, 2, t), px, py]) }); } } })({ L: { segs: [], vias: [], items: [{ ...{ kind: 'inst' }, x: 0, y: 0, obj: MC.top }, ...alone()] }, type: 'the board' }, 0, 0);
  const N = owner.length, up = new Int32Array(N + 2).map((_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, join = (a, b) => { a = top(a); b = top(b); if (a !== b) up[a] = b; };
  const C = 40, grid = new Map(), box = (i) => { const [a, b, c, d, , k] = A.slice(i * 6, i * 6 + 6); return k === 0 ? [Math.min(a, c) - W, Math.min(b, d) - W, Math.max(a, c) + W, Math.max(b, d) + W] : k === 1 ? [a - HR, b - HR, a + HR, b + HR] : [a - c, b - d, a + c, b + d]; };
  for (let i = 0; i < N; i++) { const [a, b, c, d] = box(i); for (let x = Math.floor(a / C); x <= Math.floor(c / C); x++) for (let y = Math.floor(b / C); y <= Math.floor(d / C); y++) { const k = x * 1000003 + y; let g = grid.get(k); if (!g) grid.set(k, (g = [])); g.push(i); } }
  const touch = (i, j) => { let p = i * 6, q = j * 6; if (!(A[p + 4] & A[q + 4])) return false; if (A[p + 5] > A[q + 5]) [p, q] = [q, p]; const a = A[p], b = A[p + 1], c = A[p + 2], d = A[p + 3], e = A[q], f = A[q + 1], g = A[q + 2], h = A[q + 3], k = A[p + 5], m = A[q + 5];
    if (!k && !m) return sd(a, b, c, d, e, f, g, h) < W - 1e-3; if (!k && m === 1) return pd(e, f, a, b, c, d) < HR + W / 2 - 1e-3; if (!k) return boxSeg(e, f, g, h, a, b, c, d) < W / 2 - 1e-3; if (k === 1 && m === 1) return Math.hypot(a - e, b - f) < 2 * HR - 1e-3;
    if (k === 1) return Math.hypot(Math.max(0, Math.abs(a - e) - g), Math.max(0, Math.abs(b - f) - h)) < HR - 1e-3; return Math.abs(a - e) < c + g - 1e-3 && Math.abs(b - f) < d + h - 1e-3; };
  for (const g of grid.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (top(g[i]) !== top(g[j]) && touch(g[i], g[j])) join(g[i], g[j]);
  const V5 = N, V0 = N + 1; for (const [k, p] of planes) join(k, p ? V0 : V5); count('pieces of copper', N);
  const at = (x, y, t) => { const s = new Set(), own = new Set(); for (const i of grid.get(Math.floor(x / C) * 1000003 + Math.floor(y / C)) || []) { const p = i * 6, k = A[p + 5]; if (k === 0 ? pd(x, y, A[p], A[p + 1], A[p + 2], A[p + 3]) < 0.3 : k === 2 && Math.abs(A[p] - x) < A[p + 2] && Math.abs(A[p + 1] - y) < A[p + 3]) (owner[i] === t ? own : s).add(top(i)); } return own.size ? own : s; };   // what the part itself has there counts: another line may pass below it
  /* 1. lines of the circuit and pieces of copper belong together one to one */
  const where = (t) => `${t.I.type}.${t.it.name} (${t.it.kind === 'gate' ? t.it.obj.kind : t.it.obj.kind})`, copper = new Map(), broken = new Set(), line = new Map([[top(V5), 0], [top(V0), 1]]), users = new Map(); if (top(V5) === top(V0)) wrong('5 V touches 0 V', 'somewhere on the board');
  for (const t of things) for (const p of t.pins) users.set(nidx(p.net), (users.get(nidx(p.net)) || 0) + 1);
  for (const t of things) { t.at = t.pins.map((p) => { const n = nidx(p.net), s = at(t.x + p.x, t.y + p.y, t); count('pins'); if (!s.size) { if (users.get(n) > 1) wrong('a pin on no copper', where(t)); return -1; } if (s.size > 1) { wrong('two lines meet at a pin', where(t)); } const c = [...s][0];
    if (n < 2) { if (c !== top(n ? V0 : V5)) wrong('a supply pin without its supply', where(t)); return c; } if (!copper.has(n)) copper.set(n, c); else if (copper.get(n) !== c) broken.add(n); if (!line.has(c)) line.set(c, n); else if (line.get(c) !== n) wrong('two lines joined', where(t) + ` lines ${line.get(c)} and ${n}`); return c; }); }
  count('lines', copper.size);
  for (const n of broken) { const g = new Map(); for (const t of things) t.pins.forEach((p, k) => { if (nidx(p.net) === n) { const c = t.at[k]; if (!g.has(c)) g.set(c, []); g.get(c).push(`${t.it.name}/${p.dir} ${(t.x + p.x).toFixed(1)},${(t.y + p.y).toFixed(1)}`); } }); wrong('a line in pieces', things.find((t) => t.pins.some((p) => nidx(p.net) === n)).I.type + ` line ${n}: ` + [...g].map(([c, l]) => `#${c} ` + l.slice(0, 3).join(' ') + (l.length > 3 ? ` +${l.length - 3}` : '')).join(' | ')); }
  /* 2. what the transistors of one thing do.  Voltages 0, 1 or unknown; a transistor that is on joins its two ends */
  const work = { NOT: (v) => 1 - v[0], BUF: (v) => v[0], AND: (v) => +v.every(Boolean), NAND: (v) => +!v.every(Boolean), OR: (v) => +v.some(Boolean), NOR: (v) => +!v.some(Boolean), XOR: (v) => v[0] ^ v[1] }, v5 = () => top(V5), v0 = () => top(V0);
  function settle(F, val, say) { // F: [kind, gate, source, drain]; val: Map copper -> 0/1, fixed ones in `fix`
    const fix = new Map(val), old = val.old || new Map(); let now = new Map([...old, ...fix]);
    for (let round = 0; round < 60; round++) {
      const g = new Map(), f = (i) => { let r = i; while (g.has(r) && g.get(r) !== r) r = g.get(r); return r; }, lit = (F) => { const v = now.get(F[1]); return v === undefined ? 2 : F[0] === 'N' ? v : 1 - v; };
      for (const q of F) if (lit(q) === 1) { const a = f(q[2]), b = f(q[3]); if (a !== b) g.set(a, b); }
      const pull = new Map(); for (const [n, v] of fix) { const r = f(n); if (pull.has(r) && pull.get(r) !== v) return say('5 V and 0 V joined'), null; pull.set(r, v); }
      const next = new Map(fix); for (const q of F) for (const n of [q[2], q[3]]) if (!next.has(n)) { const r = f(n), v = pull.has(r) ? pull.get(r) : (old.has(n) ? now.get(n) : undefined); if (v !== undefined) next.set(n, v); }
      let same = next.size === now.size; if (same) for (const [k, v] of next) if (now.get(k) !== v) { same = false; break; } now = next; if (same) { for (const q of F) { const s = now.get(q[2]), d = now.get(q[3]); if (lit(q) === 0 && (q[0] === 'N' ? s === 1 && d === 0 : s === 0 && d === 1)) return say('the built-in diode of a transistor conducts'), null; } return now; } }
    return say('never settles'), null; }
  const memo = new Map();
  for (const t of things) {
    const say = (w) => wrong(w, where(t)), F = [], two = [], K = t.it.kind === 'gate' ? 'gate' : t.it.obj.kind, seen = new Set();
    for (const { p, pads: all } of t.parts) { const pads = all.filter(([n]) => n), c = pads.map(([, i]) => top(i)), bare = pads.filter(([, i]) => { let n = 0; const [a, b, cc, d] = box(i); for (let x = Math.floor(a / C); x <= Math.floor(cc / C); x++) for (let y = Math.floor(b / C); y <= Math.floor(d / C); y++) for (const j of grid.get(x * 1000003 + y) || []) if (A[j * 6 + 5] < 2 && touch(i, j)) n++; return !n; }); if (bare.length) say(`a leg of ${p[0]} on no copper`); count('legs', pads.length);
      const by = {}; pads.forEach(([n], k) => { (by[n] ||= new Set()).add(c[k]); }); if (p[4] === 'N' || p[4] === 'P') { F.push([p[4], c[0], c[1], c[2]]); count('transistors'); } else two.push([p[4], p[0], by, pads.map(([n], k) => [n, c[k]])]); }
    if (K === 'gate') {
      const ins = t.at.slice(0, -1), o = t.at[t.at.length - 1] >= 0 ? t.at[t.at.length - 1] : null, b = t.it.g.b, uniq = [...new Set(ins)].filter((n) => n !== v5() && n !== v0()), n = uniq.length; if (o == null) { count('gates with an unused output'); continue; }
      let ok = true; for (let m = 0; m < 1 << n && ok; m++) { const val = new Map([[v5(), 1], [v0(), 0], ...uniq.map((u, k) => [u, (m >> k) & 1])]), r = settle(F, val, say); if (!r) { ok = false; break; } const want = work[b](ins.map((i) => val.get(i))); if (r.get(o) !== want) { say(`the transistors do not make ${t.it.obj.kind}`); ok = false; } } if (ok) count('gates right');
    } else if (K === 'FF' || K === 'FFN') {
      const keys = t.it.g.keys, P = Object.fromEntries(keys.map((k, i) => [k, t.at[i]])), clr = P.clr === undefined || P.clr === v5() ? null : P.clr, pinQ = P.q; if (pinQ === -1) { count('cells with an unused output'); }
      // a cell whose clear is not connected would float: its pin must be on 5 V or a line
      let q = 2, old = new Map(), ok = true, x = 7; const rnd = () => (x = (x * 1103515245 + 12345) & 0x7fffffff) >> 16, s = { d: 0, clk: 0, clr: clr == null ? 1 : 0 };
      const Qn = pinQ >= 0 ? pinQ : null; for (let k = 0; k < 60 && ok; k++) { const was = { ...s }; if (k) { const w = rnd() % (clr == null ? 2 : 5); if (w === 0) s.d ^= 1; else if (w === 4) s.clr ^= 1; else s.clk ^= 1; if (k === 1 && clr != null) s.clr = 1; } const val = new Map([[v5(), 1], [v0(), 0], [P.d, s.d], [P.clk, s.clk]]); if (new Set([P.d, P.clk, v5(), v0()]).size < 4 && P.d !== v5() && P.d !== v0()) { say('two inputs of a cell are one'); ok = false; break; } if (clr != null) val.set(clr, s.clr); if (P.d === v5() || P.d === v0()) { s.d = P.d === v5() ? 1 : 0; val.set(P.d, s.d); } val.old = old; const r = settle(F, val, say); if (!r) { ok = false; break; } old = r;
        const edge = K === 'FF' ? !was.clk && s.clk : was.clk && !s.clk; if (!s.clr) q = 0; else if (k && edge && was.clr) q = was.d; if (q !== 2 && Qn != null && r.get(Qn) !== q) { say('the transistors do not remember like a flip-flop'); ok = false; } } if (ok) count('cells right');
    } else if (K === 'FLASH' || K === 'WRITER') { const [k, g, s, d] = F[0], [a, b, c] = t.at; if (K === 'FLASH' ? k === 'N' && g === a && s === b && d === c : k === 'P' && g === a && s === v5() && d === b) count('memory transistors right'); else say('a memory transistor with its legs on the wrong lines');
    } else if (F.length && K === 'DELAY' || K === 'POR' || K === 'OSC' || K === 'TIMER') { // inverters: from the node with the capacitor to the output
      const o = t.at[t.at.length - 1], gates = new Set(F.map((f) => f[1])), driven = new Set(F.flatMap((f) => [f[2], f[3]])), first = [...gates].find((n) => !driven.has(n)); let ok = first !== undefined; for (const v of [0, 1]) if (ok) { const r = settle(F, new Map([[v5(), 1], [v0(), 0], [first, v]]), say), want = K === 'POR' ? 1 - v : v; if (!r || r.get(o) !== want) { say('the inverters are wrong'); ok = false; } } else say('no input found'); if (ok) count('other circuits right');
    }
    /* 3. LEDs, resistors, capacitors */
    for (const [k, fp, by, all] of two) { const a = by[1], b = by[2]; if (k === 'SPDT') { if (by[2].has(t.at[0]) && by[3].has(v0()) && by[1].has(v5())) count('switches right'); else say('a switch with its legs on the wrong lines'); continue; } if (k === 'J' || k === 'CP') { if (by[1].has(v5()) && by[2].has(v0())) count('power parts right'); else say('5 V and 0 V the wrong way round'); continue; } if (k === 'D') { if (by[2].has(t.at[0]) && by[1].has(t.at[1])) count('diodes right'); else say('a diode the wrong way round'); continue; } if (k === 'R' && ['PULLDOWN', 'PIN', 'PULLUP', 'KEY', 'STEPBTN'].includes(K)) { const e = new Set([...a, ...b]); if (e.has(t.at[0]) && e.has(K === 'PULLUP' ? v5() : v0())) count('pull resistors right'); else say('a pull resistor on the wrong lines'); continue; }
      if (k === 'SW') { const l = [...a, ...b]; if (a.size !== 1 || b.size !== 1) say('the joined legs of a button go to different lines'); else if (l[0] === l[1]) say('a button that is always pressed'); else if (!a.has(v5()) || !b.has(t.at[0])) say('a button on the wrong lines'); else count('buttons right'); continue; } if (!b) continue; const p = [...a][0], q = [...b][0]; if (a.size === 1 && b.size === 1 && p === q) say(`both ends of ${fp} on one line`);
      if (k === 'LED') { const rs = two.filter((r) => (r[0] === 'R') && (r[2][1].has(p) || r[2][2].has(p))); if (rs.length !== 1 || !(rs[0][2][1].has(v0()) || rs[0][2][2].has(v0()))) say('an LED without a resistor to 0 V'); else { count('LEDs right'); if (K === 'gate' ? q !== t.at[t.at.length - 1] && t.at[t.at.length - 1] >= 0 : (K === 'LED7' || K === 'LAMP') && !t.at.includes(q)) say('an LED on the wrong line'); } }
      if (k === 'C' && fp.startsWith('C_0603')) { if (!((p === v5() && q === v0()) || (p === v0() && q === v5()))) say('a supply capacitor not between 5 V and 0 V'); else count('supply capacitors right'); } }
    if ((K === 'gate' || K === 'FF' || K === 'FFN') && !two.some((q) => q[0] === 'LED')) say('no LED on the output');
    if (!t.parts.length) (out.none ||= {})[K] = (out.none[K] || 0) + 1;
  }
  document.body.textContent = 'RESULT ' + JSON.stringify(out) + ' END'; }
"""
def js(): return 'const FOOT = ' + open(os.path.join(HERE, 'footprints.json')).read().replace('\n', '') + ';\n' + open(os.path.join(HERE, 'solder.js'), encoding='utf-8').read()
def run(p):
    s = open(p, encoding='utf-8').read(); chrome = next(filter(None, map(shutil.which, ('chromium', 'chromium-browser', 'google-chrome', 'chrome'))), None) or sys.exit('Chromium or Chrome is needed'); i = s.rindex('</script>')
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, 'p.html'); open(f, 'w', encoding='utf-8').write('<script>onerror = (m, f, l, c, e) => { document.title = "WRONG " + m + " " + (e && e.stack); }</script>' + s[:i] + '{' + js() + CHECK + '}' + s[i:])
        out = subprocess.run([chrome, '--headless=new', '--disable-gpu', '--user-data-dir=' + d + '/u', '--timeout=300000', '--dump-dom', 'file://' + f], capture_output=True, text=True).stdout
    m = re.search(r'RESULT (\{"bad.*\}) END', out, re.S)
    return p, json.loads(html.unescape(m[1])) if m else {'bad': {'the check did not finish': 1}, 'say': re.findall(r'<title>(.*?)</title>', out, re.S), 'n': {}}
if __name__ == '__main__':
    pages = sys.argv[1:] or [os.path.join(ROOT, f'Discrete-{n}.html') for n in ('Adder', 'Computer', 'HP35', 'Microcontroller')]; bad = 0
    with ThreadPoolExecutor(4) as pool:
        for p, r in pool.map(run, pages):
            bad += bool(r['bad']); print(os.path.basename(p) + ':', 'the meter agrees everywhere' if not r['bad'] else 'WRONG ' + json.dumps(r['bad'])); print('  ' + ', '.join(f'{v} {k}' for k, v in r['n'].items()))
            if r.get('none'): print('   no real part given yet:', r['none'])
            for t in r['say']: print('   ', t)
    sys.exit(1 if bad else 0)
