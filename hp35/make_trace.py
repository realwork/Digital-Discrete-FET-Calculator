#!/usr/bin/env python3
"""Writes hp35/trace.js: key sequences and what the model shows after each (registers, display)."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import model as M
SCEN = [('typing and +', '1 2 . 5 enter 3 +'), ('stack and memory', '7 enter 2 xy - 5 sto clx rcl'), ('functions', '2 sqrt 3 0 sin pi'),
        ('more', 'clr 2 ln 1 exp 4 5 tan'), ('chs eex', '6 . 0 2 eex 2 3 chs enter 2 /')]
HOLD = 40
def run_key(h, k):
    h.key = k; h.keybuf = M.KEYCODE[k]
    for _ in range(HOLD): h.step()
    h.key = None
    for _ in range(20000):
        h.step()
        if h.romno == 0 and h.pc in (0o307, 0o310, 0o311, 0o315, 0o316) and h.dsp: break
def main():
    rom = M.load_rom(os.path.join(HERE, sys.argv[1] if len(sys.argv) > 1 else 'rom_hp35_fixed.obj'))
    h = M.HP35(rom)
    for _ in range(3000):
        h.step()
        if h.romno == 0 and h.pc in (0o307, 0o310, 0o311, 0o315, 0o316) and h.dsp: break
    out = []
    for name, seq in SCEN:
        steps = []
        for k in seq.split():
            run_key(h, k)
            want = {R: ''.join('%x' % d for d in reversed(h.r[R])) for R in 'abcdefm'}; want['disp'] = h.display().strip()
            steps.append({'k': k, 'want': want})
        out.append({'name': name, 'steps': steps})
    open(os.path.join(HERE, 'trace.js'), 'w').write('const TRACE = ' + json.dumps(out) + ';\n')
    print(len(out), 'sequences', sum(len(s['steps']) for s in out), 'keys')
if __name__ == '__main__': main()
