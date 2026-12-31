#!/usr/bin/env python3
"""Finds shorter ways for the lines of the boards.   python3 hp35/neaten.py [hp35 adder computer microcontroller]

Run it after a floorplan has changed, then build the pages again.  It opens each page in Chromium with no window, lets
router.js work on every kind of block, several side by side, and writes what is better to routes.json beside the machine."""
import html, json, os, re, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); sys.path[:0] = [os.path.join(ROOT, 'machines'), HERE]; sys.path.remove(HERE); sys.path.append(HERE)   # machines/ first: both folders have a build.py
import build2, build as machines
PARTS = {'hp35': 6, 'microcontroller': 4, 'computer': 2}
WORK = """
function tryRoutes() {
  const kinds = new Map(); (function go(I) { if (I.L.segs.length && !I.L.cables) { const k = neatKey(I.L)[0]; if (!kinds.has(k)) kinds.set(k, I); } for (const it of I.L.items) if (it.kind === 'inst') go(it.obj); })(MC.top);
  const list = [...kinds].sort((a, b) => b[1].L.segs.length - a[1].L.segs.length).filter((_, i) => { const r = i % (2 * OF); return (r < OF ? r : 2 * OF - 1 - r) === PART; }), out = {}, stats = [], E = 0.06;
  for (const [k, I] of list) {
    const nets = neatKey(I.L)[1], { lines, stat } = reroute(I.L), ways = [];
    for (const q of lines) if (q.segs !== q.was) {   // an arrow stands where a line goes into something; a run between two such places is cut in two
      const into = q.pins.filter((p) => p.sink), at = (x, y) => into.some((p) => Math.abs(p.x - x) < E && Math.abs(p.y - y) < E), runs = [];
      for (const [a, b, c, d] of q.segs) {
        const s = at(a, b), e = at(c, d), h = b === d; if (!(s && e)) { runs.push(s ? [c, d, a, b, 1] : [a, b, c, d, e]); continue; }
        const T = q.at.find(([x, y]) => (h ? Math.abs(y - b) < E && x > a + 1 && x < c - 1 : Math.abs(x - a) < E && y > b + 1 && y < d - 1)) || [(a + c) / 2, (b + d) / 2]; runs.push(h ? [T[0], b, a, b, 1] : [a, T[1], a, b, 1], h ? [T[0], b, c, d, 1] : [a, T[1], c, d, 1]);
      }
      ways.push(packLine(nets.indexOf(q.i), runs));
    }
    if (ways.length) out[k] = ways.join(';'); stats.push([I.type, stat]);
  }
  document.body.textContent = 'RESULT ' + JSON.stringify([out, stats]) + ' END'; throw new Error('done');
}
"""
def run(job):
    name, part, of = job; s = build2.build(False) if name == 'hp35' else machines.build(name, False)
    js = open(os.path.join(HERE, 'neat.js'), encoding='utf-8').read(); assert s.count(js) == 1 and s.count('neat(MC.top); place(') == 1
    s = s.replace('neat(MC.top); place(', 'tryRoutes(); place(').replace(js, js + open(os.path.join(HERE, 'router.js'), encoding='utf-8').read() + WORK + f'const PART = {part}, OF = {of};\n')
    chrome = next(filter(None, map(shutil.which, ('chromium', 'chromium-browser', 'google-chrome', 'chrome'))), None) or sys.exit('Chromium or Chrome is needed')
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, 'p.html'); open(p, 'w', encoding='utf-8').write('<!doctype html><meta charset="utf-8"><script>onerror = (m, f, l, c, e) => { if (!/done/.test(m)) document.title = "WRONG " + m + " " + (e && e.stack); }</script>' + s)
        out = subprocess.run([chrome, '--headless=new', '--disable-gpu', '--user-data-dir=' + d + '/u', '--timeout=600000', '--dump-dom', 'file://' + p], capture_output=True, text=True).stdout
    m = re.search(r'RESULT (\[\{.*\]) END', out, re.S)
    if not m: sys.exit(f'{name} part {part} did not finish: ' + str(re.findall(r'<title>(.*?)</title>', out, re.S))[:900])
    return name, json.loads(html.unescape(m[1]))

if __name__ == '__main__':
    names = [a for a in sys.argv[1:] if not a.startswith('-')] or ['hp35', *machines.MACHINES]; jobs = [(n, k, PARTS.get(n, 1)) for n in names for k in range(PARTS.get(n, 1))]; got = {n: {} for n in names}; rows = []
    with ThreadPoolExecutor(max(1, (os.cpu_count() or 4) - 2)) as pool:
        for n, (out, stats) in pool.map(run, jobs): got[n].update(out); rows += [(n, t, s) for t, s in stats]
    for n in names:
        p = os.path.join(HERE if n == 'hp35' else os.path.join(ROOT, 'machines', n), 'routes.json'); json.dump(dict(sorted(got[n].items())), open(p, 'w'), indent=0); R = [s for m, _, s in rows if m == n]; t = lambda k: sum(s[k] for s in R)
        print(f"{n}: {t('better')} of {t('nets')} lines have a better way; copper {t('before'):.0f} -> {t('after'):.0f} ({100 * t('after') / max(1, t('before')) - 100:+.0f}%), turns {t('turnsBefore')} -> {t('turnsAfter')}; {os.path.getsize(p) / 1024:.0f} kB; slowest block {max(s['ms'] for s in R) / 1000:.0f} s")
    if '-v' in sys.argv:
        for n, t, s in rows: print(f"  {n:15} {t:12} {s['better']:4} of {s['nets']:<4} {s['before']:9.0f} -> {s['after']:<9.0f} turns {s['turnsBefore']:5} -> {s['turnsAfter']:<5} {s['ms'] / 1000:.1f} s")
