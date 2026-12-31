#!/usr/bin/env python3
"""Builds the pages of the smaller machines.   python3 machines/build.py [name ...]   ->  Discrete-<Name>.html in the project folder

Each machine is a folder here: machine.js is its circuit (gates and parts, nothing else), page.js its floorplan and its
panel, panel.html the panel's markup.  The engine, the board drawing and the lights are the HP-35's own, cut out of
logic/ and hp35/ as they are; every cut and swap is checked, so a change there that breaks one stops the build."""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, 'hp35'))
import build2
MACHINES = {
    'adder': dict(file='Discrete-Adder.html', title='4-bit adder', cls='AdderMachine',
                  about='A 4-bit adder drawn as one circuit board of single transistors. Set two numbers with the switches and watch the carry move along.'),
    'computer': dict(file='Discrete-Computer.html', title='Tiny 8-bit computer', cls='TinyMachine',
                     about='A complete 8-bit computer with 16 bytes of memory, drawn as one circuit board of single transistors. Pick a program or write your own and watch it run.'),
    'microcontroller': dict(file='Discrete-Microcontroller.html', title='8-bit microcontroller', cls='Microcontroller',
                            about='An 8-bit microcontroller like the one in the first Arduinos, drawn as one circuit board of single transistors, with a screen and four buttons plugged in. Play Snake on it, upload another program or write your own, and watch every instruction.'),
}
def read(*p): return open(os.path.join(*p), encoding='utf-8').read()
def cut(s, x, y):
    assert s.count(x) == 1, (s.count(x), x); i = s.index(x); return s[i:s.index(y, i)]
def swap(s, n, a, b):
    assert s.count(a) == n, (s.count(a), n, a[:90]); return s.replace(a, b)

def engine():
    L = read(ROOT, 'logic', 'design.js'); B = read(ROOT, 'hp35', 'build.py')
    names = "const SEGS = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };\nconst SEGN = 'abcdefg';\n"
    return build2.fast(L[:L.index("/* ---------------------------------------------------------------- names shared by several modules */")] + names
            + cut(L, "/* ---------------------------------------------------------------- tier 2: building blocks */", "/* ---------------------------------------------------------------- tier 3: units */")
            + cut(L, "def('ADD4',", "def('NEG4',") + cut(L, "def('ADD3',", "def('BCD4',") + cut(L, "def('DIGIT',", "def('MAG',")
            + cut(L, "/* ================================================================ the machine: flatten, simulate, drive */", "// handy views of the calculator's state"))

def board():
    """logic/board.js with the lights of the HP-35's second version; its own floorplan and display are left out"""
    s = read(ROOT, 'logic', 'board.js'); used = 0
    for n, a, b in build2.SWAPS:
        if s.count(a) == n and 'layDigits' not in b: s = s.replace(a, b); used += 1
    assert used == 44, f'{used} of the 44 drawing swaps found their text'   # the other 13 are for the HP-35's page and display
    a = s.index("  const bg = ctx.createLinearGradient("); b = s.index("  drawInst(T);", a); s = s[:a] + "  drawGround(T);\n" + s[b:]   # a machine may stand on more than one board
    s = swap(s, 1, "  drawPowerIn(T);\n", "  drawPowerIn(BOARDS ? BOARDS[0] : T);\n")
    s = swap(s, 1, "if (dio.length > 40) return layMatrix(", "if (dio.length > 40 || (HINTS[I.type] || {}).matrix) return layMatrix(")
    s = swap(s, 1, "  if ((HINTS[I.type] || {}).selector) return laySelector(", "  if ((HINTS[I.type] || {}).custom) return HINTS[I.type].custom(I, items, ports, tier, pad, fz, lh);\n  if ((HINTS[I.type] || {}).selector) return laySelector(")
    D = read(ROOT, 'hp35', 'discrete.js')
    lights = (cut(D, "/* what the buttons switch:", "/* ---------------------------------------------------------------- layout: the display above the keyboard */")
              + cut(D, "/* ---------------------------------------------------------------- the lights\n", "/* a block's name: across its middle")
              + cut(D, "/* where the buttons along the top end:", "/* the digits and the keyboard under them")
              + cut(D, "/* the whole board, clear of the buttons */", "function lightsButtons()") + D[D.index("/* the kinds of LED this board has */"):])
    return s + read(ROOT, 'hp35', 'realparts.js') + '\n' + lights

def page_code():
    """moving about the board and the info card: the HP-35 page's own code"""
    s = cut(read(ROOT, 'hp35', 'board_src.html'), "/* ---------------------------------------------------------------- info card */", "/* ---------------------------------------------------------------- the front panel */")
    s = swap(s, 1, "(I.parent ? niceName(I) : 'Calculator')", "(I.parent ? niceName(I) : MACHINE.title)")
    s = swap(s, 1, "teal = switched on.", "blue = switched on, in a gate that puts out a 1. A gate that puts out a 0 stays dark, though some of its transistors are switched on there too, to hold the output at 0 V. The LED at the output is lit for a 1, and its color is the kind of gate.")
    s = swap(s, 1, "· ${TIERS[t.tier].name}`", "· ${t.level || TIERS[t.tier].name}`")
    s = swap(s, 1, "  // parts you can press:", "  if (prim && prim.kind === 'part' && tapPart(prim)) return;\n  // parts you can press:")
    s = swap(s, 1, "(prim.obj.kind === 'KEY' ? ' (tap to press)' : '')", "(prim.obj.kind === 'KEY' ? ' (tap to press)' : prim.obj.kind === 'SWITCH' ? ' (tap to flip)' : '')")
    return swap(s, 1, "goTo(fitRect(0, 0, MC.top.L.w, MC.top.L.h, 1.05))", "goTo(wholeRect())")

def style():
    s = cut(read(ROOT, 'hp35', 'board_src.html'), "<style>\n", "/* the machine readout beside the calculator")
    return re.sub(r'^<style>\n/\*.*?\*/\n', '', s, count=1, flags=re.S)

def machine(D):   # the circuit, and before it the program it runs if that is a file of its own
    asm = [f for f in sorted(os.listdir(D)) if f.endswith('.asm')]
    return ''.join(f'const {os.path.splitext(f)[0].upper()}_ASM = {json.dumps(read(D, f))};\n' for f in asm) + read(D, 'machine.js')

def build(name, routes=True):
    m = MACHINES[name]; D = os.path.join(HERE, name)
    views = swap(read(ROOT, 'logic', 'views.js'), 1, 'const MC = new Calculator();', f'const MC = new {m["cls"]}();')
    b = swap(board(), 1, "'LOGIC-GATE CALCULATOR'", 'MACHINE.title.toUpperCase()')
    js = '\n'.join([engine(), read(HERE, 'parts.js'), machine(D), swap(views, 1, 'const eqFor =', 'let eqFor ='), b, read(HERE, 'shared.js'), read(HERE, 'route.js'), build2.neat(D, routes), page_code(), read(D, 'layout.js') if os.path.exists(os.path.join(D, 'layout.js')) else '', read(D, 'page.js'), read(ROOT, 'hp35', 'phone.js')])
    s = read(HERE, 'page.html')
    if os.path.exists(os.path.join(D, 'style.css')): s = s.replace('</style>', read(D, 'style.css') + '</style>', 1)
    s = s.replace('</style>', read(ROOT, 'hp35', 'phone.css') + (read(D, 'phone.css') if os.path.exists(os.path.join(D, 'phone.css')) else '') + '</style>', 1)
    for tag, text in (('/*STYLE*/', style()), ('<!--PANEL-->', read(D, 'panel.html')), ('/*CODE*/', js), ('{{TITLE}}', m['title']), ('{{ABOUT}}', m['about'])): assert tag in s, tag; s = s.replace(tag, text)
    s = s.replace("'Arial Narrow'", "'Liberation Sans Narrow', 'Arial Narrow'").replace('"Arial Narrow"', '"Liberation Sans Narrow", "Arial Narrow"')
    assert 'fonts.googleapis' not in s
    return s

if __name__ == '__main__':
    for n in sys.argv[1:] or MACHINES:
        s = build(n); open(os.path.join(ROOT, MACHINES[n]['file']), 'w', encoding='utf-8').write(s); print('wrote', MACHINES[n]['file'], f'{len(s) / 1024:.0f} kB')
