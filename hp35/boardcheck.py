#!/usr/bin/env python3
"""Checks the finished boards the way a board house would, without trusting what laid them.   python3 hp35/boardcheck.py [page.html ...]

Two copper sides with holes between them, and 5 V and 0 V planes inside.  For every kind of block, and for the transistors inside
every kind of gate and part: no two lines touch or come too close, no hole too close to another line, no copper over a part,
every pin reached, every line in one piece, no loose end.  The legs are the pads of real parts, as KiCad's library has them.  One unit is 2.9 mm / 8."""
import html, json, os, re, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
from metercheck import js   # the real parts and their pads
CHECK = r"""
{ const MM = 2.9 / 8, WIDE = 0.75, HOLE = 0.9, LEAST = 0.127 / MM, E = 0.08, out = { kinds: 0, legs: 0, lines: 0, runs: 0, holes: 0, gap: 1e9, hgap: 1e9, bad: {}, say: [] };
  const wrong = (what, where, x, y) => { out.bad[what] = (out.bad[what] || 0) + 1; if (out.say.filter((s) => s.startsWith(what)).length < 5) out.say.push(`${what}: ${where} at ${x.toFixed(1)}, ${y.toFixed(1)}`); };
  const pd = (px, py, [a, b, c, d]) => { const L = (c - a) ** 2 + (d - b) ** 2, t = L ? Math.max(0, Math.min(1, ((px - a) * (c - a) + (py - b) * (d - b)) / L)) : 0; return Math.hypot(px - a - t * (c - a), py - b - t * (d - b)); };
  const side = (ax, ay, bx, by, cx, cy) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  const sd = (p, q) => { const s1 = side(p[0], p[1], p[2], p[3], q[0], q[1]), s2 = side(p[0], p[1], p[2], p[3], q[2], q[3]), s3 = side(q[0], q[1], q[2], q[3], p[0], p[1]), s4 = side(q[0], q[1], q[2], q[3], p[2], p[3]); if (s1 * s2 < 0 && s3 * s4 < 0) return 0; return Math.min(pd(p[0], p[1], q), pd(p[2], p[3], q), pd(q[0], q[1], p), pd(q[2], q[3], p)); };
  const joined = new Map(), spotOf = (x, y, i) => Math.round(x * 5) + ',' + Math.round(y * 5) + ',' + i;
  /* segs [x1, y1, x2, y2, side, net], holes [x, y, net, to a plane], pins [x, y, net], rects [x0, y0, x1, y1] */
  const check = (name, segs, holes, pins, rects, w, h, ends) => {
    out.kinds++; out.runs += segs.length; out.holes += holes.length; const C = 24, grid = new Map(), cells = (a, b, c, d, f) => { for (let i = Math.floor(a / C); i <= Math.floor(c / C); i++) for (let j = Math.floor(b / C); j <= Math.floor(d / C); j++) f(i * 100003 + j); };
    segs.forEach((g, n) => cells(Math.min(g[0], g[2]) - 2, Math.min(g[1], g[3]) - 2, Math.max(g[0], g[2]) + 2, Math.max(g[1], g[3]) + 2, (k) => { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(n); }));
    const near = (a, b, c, d) => { const s = new Set(); cells(Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d), (k) => { for (const n of grid.get(k) || []) s.add(n); }); return s; };
    const N = segs.length, up = Array.from({ length: N + holes.length }, (_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, join = (a, b) => { up[top(a)] = top(b); };
    segs.forEach((g, n) => { for (const m of near(g[0], g[1], g[2], g[3])) { if (m <= n) continue; const q = segs[m]; if (q[4] !== g[4]) continue; const d = sd(g, q); if (q[5] === g[5]) { if (d < E) join(n, m); continue; } if (d - WIDE < out.gap) out.gap = d - WIDE; if (d - WIDE < LEAST - 1e-6) wrong(d < WIDE ? 'two lines touch' : 'two lines too close', name, g[0], g[1]); } });
    holes.forEach((v, k) => { let on = 0; for (const n of near(v[0] - 3, v[1] - 3, v[0] + 3, v[1] + 3)) { const g = segs[n], d = pd(v[0], v[1], g); if (g[5] === v[2]) { if (d < 0.5) { join(N + k, n); on++; } continue; } const gap = d - HOLE - WIDE / 2; if (gap < out.hgap) out.hgap = gap; if (gap < LEAST - 1e-6) wrong('a hole too close to a line', name, v[0], v[1]); } if (!on && !pins.some((p) => p[2] === v[2] && Math.hypot(p[0] - v[0], p[1] - v[1]) < 0.5)) wrong('a hole on no line', name, v[0], v[1]); });
    const hs = holes.map((v, k) => [v, k]).sort((a, b) => a[0][0] - b[0][0]); for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length && hs[j][0][0] - hs[i][0][0] < 3.4; j++) { const [a, b] = [hs[i][0], hs[j][0]]; if (a[2] === b[2]) continue; const gap = Math.hypot(a[0] - b[0], a[1] - b[1]) - 2 * HOLE; if (gap < out.hgap) out.hgap = gap; if (gap < LEAST - 1e-6) wrong('two holes too close', name, a[0], a[1]); }
    const nets = new Map(), plane = new Set(holes.map((v, k) => (v[3] ? top(N + k) : -1))), touch = (x, y, i) => { for (const n of near(x - 1, y - 1, x + 1, y + 1)) if (segs[n][5] === i && pd(x, y, segs[n]) < E) return n; return -1; };
    // a pin is reached by a line, or stands right against another pin of the same line; a block inside joins those of its pins that it was found to join
    const P0 = up.length, by = new Map(); pins.forEach((p, k) => { up.push(P0 + k); const [x, y, i, what, block] = p, n = touch(x, y, i); let ok = n >= 0; if (ok) up[top(P0 + k)] = top(n); const spot = Math.round(x * 5) + ',' + Math.round(y * 5) + ',' + i; if (by.has(spot)) { join(P0 + k, P0 + by.get(spot)[0]); by.get(spot).push(k); } else by.set(spot, [k]); if (block) { const b = 'in ' + block + ',' + i; if (by.has(b)) join(P0 + k, P0 + by.get(b)[0]); else by.set(b, [k]); } });
    const count = new Map(); for (const p of pins) count.set(p[2], (count.get(p[2]) || 0) + 1);   // an output nobody needs has no line
    pins.forEach((p, k) => { const [x, y, i, what] = p; if (touch(x, y, i) < 0 && by.get(Math.round(x * 5) + ',' + Math.round(y * 5) + ',' + i).length < 2 && (count.get(i) > 1 || what.startsWith('port')) && what !== 'cable') wrong('a pin with no line', name + ' ' + what, x, y); if (what === 'cable') return; if (!nets.has(i)) nets.set(i, new Set()); nets.get(i).add(top(P0 + k)); if (i < 2 && /^(port|input)/.test(what)) plane.add('port' + i + top(P0 + k)); });
    const flat = new Set([...plane].map((t) => (typeof t === 'number' && t >= 0 ? top(t) : t)));
    for (const [i, s] of nets) { out.lines++; const ported = new Set(pins.map((p, k) => (p[2] === i && (p[3] === 'cable' || p[3].startsWith('port')) ? top(P0 + k) : -1)));
      if (i > 1 && s.size > 1 && [...s].every((t) => ported.has(t))) continue;   // each piece leaves the block: whoever holds the block must join them, and is checked for it
      if (i < 2 ? [...s].some((t) => !flat.has(t) && !flat.has('port' + i + t)) : s.size > 1) wrong(i < 2 ? 'a supply pin that does not reach its plane' : 'a line in pieces', name + ' net ' + i + ' ' + pins.map((p, k) => [p, k]).filter(([p]) => p[2] === i).filter(([, k], n, all) => top(P0 + k) !== top(P0 + all[0][1]) || !n).map(([p, k]) => `${p[3]}(${p[0].toFixed(0)},${p[1].toFixed(0)})#${top(P0 + k)}`).slice(0, 9).join(' '), 0, 0); }
    if (ends) joined.set(ends, new Map(pins.map((p, k) => [p, k]).filter(([p]) => p[3] === 'cable' || p[3].startsWith('port')).map(([p, k]) => [spotOf(p[0], p[1], p[2]), top(P0 + k)])));
    if (ends) segs.forEach((g, n) => { for (const e of [0, 2]) { const x = g[e], y = g[e + 1]; if (pins.some((p) => Math.abs(p[0] - x) < E && Math.abs(p[1] - y) < E) || holes.some((v) => Math.hypot(v[0] - x, v[1] - y) < 0.6)) continue; let ok = false; for (const m of near(x, y, x, y)) if (m !== n && segs[m][5] === g[5] && segs[m][4] === g[4] && pd(x, y, segs[m]) < E) { ok = true; break; } if (!ok) wrong('a loose end', name, x, y); } });
    for (const r of rects) for (const n of near(r[0], r[1], r[2], r[3])) { const g = segs[n], x0 = Math.min(g[0], g[2]), x1 = Math.max(g[0], g[2]), y0 = Math.min(g[1], g[3]), y1 = Math.max(g[1], g[3]); if (Math.min(x1, r[2]) - Math.max(x0, r[0]) > -E && Math.min(y1, r[3]) - Math.max(y0, r[1]) > -E && Math.min(x1, r[2] - 0.6) - Math.max(x0, r[0] + 0.6) > (x1 === x0 ? -1e-9 : 0.01) && Math.min(y1, r[3] - 0.6) - Math.max(y0, r[1] + 0.6) > (y1 === y0 ? -1e-9 : 0.01) && !(r[4] || []).some((p) => pd(p[0], p[1], g) < E)) wrong('a line over a part', name + ' ' + r[5], g[0], g[1]); }
  };
  const seen = new Set(), inside = new Set(), legsOf = (it) => solder(it).flatMap((p) => padsOf(p).map(([n, x, y, w, h, hole]) => [x, y, w, h, 'leg ' + n + ' of ' + p[0].split('_').slice(0, 2).join(' '), hole, n]));
  const gate = (g, name) => { const k = g.b + g.n + ':' + g.segs.map((s) => s.slice(0, 5).map((v) => (+v).toFixed(1))).join('|'); if (inside.has(k)) return; inside.add(k);
    const key = (a, b) => (a < 0 ? -5 : a * 2 + b), S1 = g.segs.map((s) => [s[0], s[1], s[2], s[3], s[4], key(s[5], s[6])]), V = g.vias.map((v) => [v[0], v[1], key(v[2], v[3]), v[4] === 1]); 
    parts(name, S1, V, -5, [...g.ins.map(([x, y], k) => [x, y, key(g.insIdx[k], 0), 'input ' + (k + 1)]), [g.out[0], g.out[1], key(g.outIdx, 0), 'output']], legsOf({ kind: 'gate', g })); };
  const parts = (name, S1, V, INT, pins, legs) => {   // lines that have no name of their own: each piece is a line
    const L = S1.filter((s) => s[5] === INT), id = L.map((_, i) => i); let more = true; while (more) { more = false; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (id[i] !== id[j] && L[i][4] === L[j][4] ? sd(L[i], L[j]) < E : id[i] !== id[j] && V.some((v) => v[2] === INT && pd(v[0], v[1], L[i]) < 0.5 && pd(v[0], v[1], L[j]) < 0.5)) { const a = id[i], b = id[j]; id.forEach((v, k) => { if (v === b) id[k] = a; }); more = true; } }
    L.forEach((s, i) => (s[5] = 1e6 + id[i])); for (const v of V) if (v[2] === INT) { const i = L.findIndex((s) => pd(v[0], v[1], s) < 0.5); v[2] = i < 0 ? -9 : 1e6 + id[i]; } check(name, S1, V, pins, [], 0, 0, false);
    // every leg stands on copper of one line, and the copper of others keeps off it
    for (const [x, y, w, h, what, thru, named] of legs) { const own = new Set(), box = (g, m) => Math.min(Math.max(g[0], g[2]), x + w + m) - Math.max(Math.min(g[0], g[2]), x - w - m) > -1e-6 && Math.min(Math.max(g[1], g[3]), y + h + m) - Math.max(Math.min(g[1], g[3]), y - h - m) > -1e-6; for (const g of S1) if ((thru || !g[4]) && box(g, 0)) own.add(g[5]); if (named ? own.size !== 1 : own.size) wrong(own.size ? 'a leg on two lines' : 'a leg on no copper', name + ' ' + what, x, y); else { for (const g of S1) if ((thru || !g[4]) && !own.has(g[5]) && (g[0] === g[2] || g[1] === g[3]) && box(g, WIDE / 2 + LEAST)) wrong('a line too close to a leg', name + ' ' + what, x, y); for (const v of V) if (!own.has(v[2]) && Math.hypot(Math.max(0, Math.abs(v[0] - x) - w), Math.max(0, Math.abs(v[1] - y) - h)) < HOLE + LEAST) wrong('a hole too close to a leg', name + ' ' + what, x, y); } out.legs++; } };
  (function go(I) { const L = I.L; for (const it of L.items) if (it.kind === 'inst') go(it.obj); else if (it.kind === 'gate') gate(it.g, it.g.b + it.g.n); else if (it.g.T && !inside.has(it.g.T)) { inside.add(it.g.T); const T = it.g.T; parts(it.obj.kind, T.segs.map((s) => s.slice(0, 6)), T.vias.map((v) => [v[0], v[1], v[2], v[3] === 1]), T.k.INT, [], legsOf(it)); }
    const k = I.type + L.segs.length + L.w + L.h + (L.segs[0] || '').toString().slice(0, 20); if (!L.segs.length && !L.items.length || L.cables) return; const again = seen.has(k); seen.add(k); const pins = [], P = (it) => (it.pins || []).filter((p) => !p.cable && p.net != null).map((p) => [it.x + p.x, it.y + p.y, nidx(p.net), it.name, it.kind !== 'inst' || !joined.has(it.obj) ? it.name : it.name + ' ' + (joined.get(it.obj).get(spotOf(p.x, p.y, nidx(p.net))) ?? 'alone ' + p.x + ' ' + p.y)]);
    for (const it of L.items) pins.push(...P(it)); const plug = new Set(L.items.flatMap((it) => (it.pins || []).filter((p) => p.cable).map((p) => nidx(p.net))));   // a connector: the line goes on in a cable
    for (const p of L.ports) pins.push([p.x, p.y, nidx(p.net), plug.has(nidx(p.net)) || !p.label ? 'cable' : 'port ' + p.label]);
    const keep = again && [out.kinds, out.lines, out.runs, out.holes]; check(I.type, L.segs, L.vias, pins, L.items.map((it) => [it.x, it.y, it.x + it.w, it.y + it.h, P(it), it.name]), L.w, L.h, I); if (keep) [out.kinds, out.lines, out.runs, out.holes] = keep; })(MC.top);
  out.size = [MC.top.L.w * MM / 10, MC.top.L.h * MM / 10].map((v) => Math.round(v)); out.gap *= MM; out.hgap *= MM; document.body.textContent = 'RESULT ' + JSON.stringify(out) + ' END'; }
"""
def run(p):
    s = open(p, encoding='utf-8').read(); chrome = next(filter(None, map(shutil.which, ('chromium', 'chromium-browser', 'google-chrome', 'chrome'))), None) or sys.exit('Chromium or Chrome is needed'); i = s.rindex('</script>')
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, 'p.html'); open(f, 'w', encoding='utf-8').write('<script>onerror = (m, f, l, c, e) => { document.title = "WRONG " + m + " " + (e && e.stack); }</script>' + s[:i] + '{' + js() + CHECK + '}' + s[i:])
        out = subprocess.run([chrome, '--headless=new', '--disable-gpu', '--user-data-dir=' + d + '/u', '--timeout=300000', '--dump-dom', 'file://' + f], capture_output=True, text=True).stdout
    m = re.search(r'RESULT (\{"kinds.*\}) END', out, re.S)
    return p, json.loads(html.unescape(m[1])) if m else {'bad': {'the check did not finish': 1}, 'say': re.findall(r'<title>(.*?)</title>', out, re.S)}
if __name__ == '__main__':
    pages = sys.argv[1:] or [os.path.join(ROOT, f'Discrete-{n}.html') for n in ('Adder', 'Computer', 'HP35', 'Microcontroller')]; wrong = 0
    with ThreadPoolExecutor(4) as pool:
        for p, r in pool.map(run, pages):
            wrong += bool(r['bad']); print(os.path.basename(p) + ':', 'every rule kept' if not r['bad'] else 'WRONG ' + json.dumps(r['bad']))
            if 'kinds' in r: print(f"  {r['kinds']} kinds of block and part, {r['lines']} lines, {r['runs']} runs, {r['holes']} holes, {r['legs']} legs; closest two lines {r['gap']:.2f} mm, closest to a hole {r['hgap']:.2f} mm; at real size {r['size'][0]} x {r['size'][1]} cm")
            for t in r['say']: print('   ', t)
    sys.exit(1 if wrong else 0)
