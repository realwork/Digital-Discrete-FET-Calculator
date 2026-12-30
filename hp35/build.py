#!/usr/bin/env python3
"""Builds the HP-35 pages.   python3 hp35/build.py [rom file]  ->  hp35/rom.js, hp35/design_full.js, hp35/test.html, hp35/board.html
The engine and shared parts are cut out of logic/design.js; hp35/machine.js is the HP-35 at gate level;
hp35/model.py is the instruction-level reference (and loads the same ROM file)."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import model
romfile = sys.argv[1] if len(sys.argv) > 1 else 'rom_hp35_fixed.obj'
words = model.load_rom(os.path.join(HERE, romfile))
listing = [model.disasm(w) for w in words]
rom = f"const ROMWORDS = {json.dumps(words)};\nconst ROMTEXT = {json.dumps(listing)};\n"
open(os.path.join(HERE, 'rom.js'), 'w').write(rom)
L = open(os.path.join(ROOT, 'logic', 'design.js')).read()
def cut(x, y):
    i = L.index(x); j = L.index(y, i); return L[i:j]
names = """const SEGS = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const SEGN = 'abcdefg';
"""
engine = (L[:L.index("/* ---------------------------------------------------------------- names shared by several modules */")] + names
  + cut("/* ---------------------------------------------------------------- tier 2: building blocks */", "/* ---------------------------------------------------------------- tier 3: units */")
  + cut("def('ADD4',", "def('NEG4',")
  + cut("/* ================================================================ the machine: flatten, simulate, drive */", "// handy views of the calculator's state"))
design = engine + rom + open(os.path.join(HERE, 'machine.js')).read()
open(os.path.join(HERE, 'design_full.js'), 'w').write(design)
for src, dst in (('test_src.html', 'test.html'), ('board_src.html', 'board.html'), ('dbg_src.html', 'dbg.html')):
    p = os.path.join(HERE, src)
    if not os.path.exists(p): continue
    out = open(p).read().replace('/*DESIGN*/', design)
    if '/*TRACE*/' in out: out = out.replace('/*TRACE*/', open(os.path.join(HERE, 'trace.js')).read())
    for tag, f in (('/*VIEWS*/', 'views.js'), ('/*BOARD*/', 'board.js')):
        if tag in out: out = out.replace(tag, open(os.path.join(ROOT, 'logic', f)).read().replace('const MC = new Calculator();', 'const MC = new HP35Machine();').replace("'LOGIC-GATE CALCULATOR'", "'HP-35'"))
    open(os.path.join(HERE, dst), 'w').write(out); print('wrote', dst, f'{len(out) / 1024:.0f} kB')
