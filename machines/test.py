#!/usr/bin/env python3
"""Tests a machine's circuit, without its board or its page.   python3 machines/test.py [name ...]
Puts the engine, the circuit and tests/<name>.js into a bare page and runs it in Chromium with no window."""
import os, shutil, subprocess, sys, tempfile, html, re
import build
HERE = build.HERE

def circuit(name): return build.engine() + build.read(HERE, 'parts.js') + build.machine(os.path.join(HERE, name))
def run(name):
    chrome = next(filter(None, map(shutil.which, ('chromium', 'chromium-browser', 'google-chrome', 'chrome'))), None)
    if not chrome: sys.exit('Chromium or Chrome is needed to run the tests')
    js = "const FET = null, LINES = [], log = (...a) => LINES.push(a.join(' '));\n" + circuit(name) + '\nlet BAD = 0;\ntry {\n' + build.read(HERE, 'tests', name + '.js') + "\n} catch (e) { BAD++; log(e.stack); }\ndocument.body.textContent = LINES.join('\\n') + '\\nRESULT ' + BAD;"
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, 't.html'); open(p, 'w', encoding='utf-8').write('<!doctype html><meta charset="utf-8"><body><script>onerror = (m, f, l) => { document.body.textContent = m + " at line " + l + "\\nRESULT 1"; }</script><script>\n' + js + '\n</script>')
        out = subprocess.run([chrome, '--headless=new', '--disable-gpu', '--user-data-dir=' + d + '/u', '--timeout=300000', '--dump-dom', 'file://' + p], capture_output=True, text=True).stdout
    m = re.search(r'<body>(.*?)\nRESULT (\d+)', out, re.S)
    if not m: print(name, 'did not finish:', re.sub(r'<script>.*?</script>', '', out, flags=re.S)[:400]); return 1
    print(html.unescape(m[1])); return int(m[2])

if __name__ == '__main__':
    sys.exit(1 if sum(run(n) for n in sys.argv[1:] or build.MACHINES) else 0)
