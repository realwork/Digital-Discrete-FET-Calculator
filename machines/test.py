#!/usr/bin/env python3
"""Tests a machine's circuit, without its board or its page.   python3 machines/test.py [name ...]
Puts the engine, the circuit and tests/<name>.js into a bare page and runs it in Chromium with no window.  A test whose
first line says "// parts: N" is run N times side by side, with PART = 0 ... N - 1, and does a share of the work each time."""
import os, shutil, subprocess, sys, tempfile, html, re
from concurrent.futures import ThreadPoolExecutor
import build
HERE = build.HERE

def circuit(name): return build.engine() + build.read(HERE, 'parts.js') + build.machine(os.path.join(HERE, name))
def run(job):
    name, part = job; what = name if part is None else f"{name}, part {part + 1}"
    chrome = next(filter(None, map(shutil.which, ('chromium', 'chromium-browser', 'google-chrome', 'chrome'))), None)
    if not chrome: sys.exit('Chromium or Chrome is needed to run the tests')
    js = "const FET = null, LINES = [], log = (...a) => LINES.push(a.join(' ')), PART = %d;\n" % (part or 0) + circuit(name) + '\nlet BAD = 0;\ntry {\n' + build.read(HERE, 'tests', name + '.js') + "\n} catch (e) { BAD++; log(e.stack); }\ndocument.body.textContent = LINES.join('\\n') + '\\nRESULT ' + BAD;"
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, 't.html'); open(p, 'w', encoding='utf-8').write('<!doctype html><meta charset="utf-8"><body><script>onerror = (m, f, l) => { document.body.textContent = m + " at line " + l + "\\nRESULT 1"; }</script><script>\n' + js + '\n</script>')
        out = subprocess.run([chrome, '--headless=new', '--disable-gpu', '--user-data-dir=' + d + '/u', '--timeout=300000', '--dump-dom', 'file://' + p], capture_output=True, text=True).stdout
    m = re.search(r'<body>(.*?)\nRESULT (\d+)', out, re.S)
    if not m: return 1, f"{what} did not finish: {re.sub(r'<script>.*?</script>', '', out, flags=re.S)[:400]}"
    return int(m[2]), f'{what}:\n' + html.unescape(m[1])

if __name__ == '__main__':
    jobs = []
    for n in sys.argv[1:] or build.MACHINES:
        m = re.match(r'// parts: (\d+)', build.read(HERE, 'tests', n + '.js')); jobs += [(n, k) for k in range(int(m[1]))] if m else [(n, None)]
    bad = 0
    with ThreadPoolExecutor(min(len(jobs), max(1, (os.cpu_count() or 2) // 2))) as pool:
        for b, text in pool.map(run, jobs): bad += b; print(text)
    sys.exit(1 if bad else 0)
