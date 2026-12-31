#!/usr/bin/env python3
"""Instruction-level model of the real 1972 HP-35, from US patent 4,001,569 and Rob Weinstein's
reconstruction of its chips (gitlab.com/robweinstein/patently-obvious, OpenBSD license).

Every instruction takes one word time = 56 bit times (clocks).  This model does one instruction per step and
keeps the same bookkeeping as the hardware (which ROM chip is active, the one return address, the 12 status
bits, the pointer, the carry flip-flop, the key buffer), so the gate-level machine can be checked against it.

Registers: A..F and M, 14 BCD digits each (digit 0 = lowest = first out of the shift register).
Instruction word: 10 bits.  Low bits: 01 jump subroutine, 11 branch if no carry (8-bit address, same ROM),
10 arithmetic (op = bits 9..5, field = bits 4..2), 0100 status, 1100 pointer, 1000 data/display, 10000 misc.
"""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
FIELD = ['p', 'm', 'x', 'w', 'wp', 'ms', 'xs', 's']           # field code = bits 4..2


def field_range(f, p):
    return {'p': (p, p), 'wp': (0, p), 'x': (0, 2), 'xs': (2, 2), 'm': (3, 12), 'ms': (3, 13), 'w': (0, 13), 's': (13, 13)}[f]


# arithmetic operations: name, X input, Y input, subtract, carry in, destination, kind
AR = {
    0b00000: ('if b = 0', None, 'b', 1, 0, None, 'alu'), 0b00001: ('0 -> b', None, None, 0, 0, 'b', 'clr'),
    0b00010: ('if a >= c', 'a', 'c', 1, 0, None, 'alu'), 0b00011: ('if c >= 1', 'c', None, 1, 1, None, 'alu'),
    0b00100: ('b -> c', None, None, 0, 0, 'c', 'mov b'), 0b00101: ('0 - c -> c', None, 'c', 1, 0, 'c', 'alu'),
    0b00110: ('0 -> c', None, None, 0, 0, 'c', 'clr'), 0b00111: ('0 - c - 1 -> c', None, 'c', 1, 1, 'c', 'alu'),
    0b01000: ('shift left a', None, None, 0, 0, 'a', 'sl'), 0b01001: ('a -> b', None, None, 0, 0, 'b', 'mov a'),
    0b01010: ('a - c -> c', 'a', 'c', 1, 0, 'c', 'alu'), 0b01011: ('c - 1 -> c', 'c', None, 1, 1, 'c', 'alu'),
    0b01100: ('c -> a', None, None, 0, 0, 'a', 'mov c'), 0b01101: ('if c = 0', None, 'c', 1, 0, None, 'alu'),
    0b01110: ('a + c -> c', 'a', 'c', 0, 0, 'c', 'alu'), 0b01111: ('c + 1 -> c', 'c', None, 0, 1, 'c', 'alu'),
    0b10000: ('if a >= b', 'a', 'b', 1, 0, None, 'alu'), 0b10001: ('b exchange c', None, None, 0, 0, 'bc', 'xch'),
    0b10010: ('shift right c', None, None, 0, 0, 'c', 'sr'), 0b10011: ('if a >= 1', 'a', None, 1, 1, None, 'alu'),
    0b10100: ('shift right b', None, None, 0, 0, 'b', 'sr'), 0b10101: ('c + c -> c', 'c', 'c', 0, 0, 'c', 'alu'),
    0b10110: ('shift right a', None, None, 0, 0, 'a', 'sr'), 0b10111: ('0 -> a', None, None, 0, 0, 'a', 'clr'),
    0b11000: ('a - b -> a', 'a', 'b', 1, 0, 'a', 'alu'), 0b11001: ('a exchange b', None, None, 0, 0, 'ab', 'xch'),
    0b11010: ('a - c -> a', 'a', 'c', 1, 0, 'a', 'alu'), 0b11011: ('a - 1 -> a', 'a', None, 1, 1, 'a', 'alu'),
    0b11100: ('a + b -> a', 'a', 'b', 0, 0, 'a', 'alu'), 0b11101: ('a exchange c', None, None, 0, 0, 'ac', 'xch'),
    0b11110: ('a + c -> a', 'a', 'c', 0, 0, 'a', 'alu'), 0b11111: ('a + 1 -> a', 'a', None, 0, 1, 'a', 'alu'),
}
# keyboard: key -> code (the state of the system counter when the scanner finds it: row q5..3, column q2..0)
KEYCODE = {'pow': 0o06, 'log': 0o04, 'ln': 0o03, 'exp': 0o02, 'clr': 0o00, 'sqrt': 0o56, 'arc': 0o54, 'sin': 0o53, 'cos': 0o52, 'tan': 0o50,
           'inv': 0o16, 'xy': 0o14, 'rdn': 0o13, 'sto': 0o12, 'rcl': 0o10, 'enter': 0o76, 'chs': 0o73, 'eex': 0o72, 'clx': 0o70,
           '-': 0o66, '7': 0o64, '8': 0o63, '9': 0o62, '+': 0o26, '4': 0o24, '5': 0o23, '6': 0o22,
           '*': 0o36, '1': 0o34, '2': 0o33, '3': 0o32, '/': 0o46, '0': 0o44, '.': 0o43, 'pi': 0o42}
LFSR = [0, 1, 3, 6, 5, 2, 4]          # the column counter counts 0-1-3-6-5-2-4 (modulo 7)


def scan_time(code):
    """Bit time in the word when the keyboard scanner looks at this key."""
    return (code >> 3) * 7 + LFSR.index(code & 7)


def load_rom(path):
    w = [0] * 768
    for line in open(path):
        if ':' in line:
            a, v = line.strip().split(':'); w[int(a, 8)] = int(v, 8)
    return w


def disasm(w):
    if w & 3 == 1: return f'jsb {w >> 2:03o}'
    if w & 3 == 3: return f'if no carry go to {w >> 2:03o}'
    if w & 3 == 2: return f'{AR[w >> 5][0]} [{FIELD[(w >> 2) & 7]}]'
    n = w >> 6
    if w & 15 == 4: return ['1 -> s%d', 'if s%d # 1', '0 -> s%d', 'clear status (%d)'][(w >> 4) & 3] % n
    if w & 15 == 12: return ['%d -> p', 'p - 1 -> p (%d)', 'if p # %d', 'p + 1 -> p (%d)'][(w >> 4) & 3] % n
    if w & 15 == 8:
        if (w >> 4) & 3 == 1: return f'load constant {n}'
        k = (w >> 4) & 63
        return {0b000010: 'display toggle', 0b001010: 'c exchange m', 0b010010: 'c -> stack', 0b011010: 'stack -> a', 0b100010: 'display off',
                0b101010: 'm -> c', 0b110010: 'down rotate', 0b111010: 'clear registers'}.get(k, f'type5 {k:06b}')
    if w & 31 == 16:
        k = w >> 5
        if k & 3 == 0: return f'select rom {k >> 2}'
        if k & 3 == 1: return 'return'
        if k & 7 == 6: return 'keys -> rom address'
        return f'type6 {k:05b}'
    if w == 0: return 'no operation'
    return f'?{w:04o}'


class HP35:
    def __init__(self, rom):
        self.rom = rom; self.reset()

    def reset(self):
        self.r = {k: [0] * 14 for k in 'abcdefm'}
        self.p = 0; self.s = [0] * 12; self.carry = 0; self.pc = 0; self.romno = 0; self.ret = 0
        self.keybuf = 0; self.key = None; self.dsp = 0; self.words = 0

    def step(self):
        """One word time: one instruction."""
        w = self.rom[self.romno * 256 + self.pc]
        npc = (self.pc + 1) & 255; nrom = self.romno; carry = 0
        r = self.r; t = w & 3
        if t == 1: self.ret = npc; npc = w >> 2                               # jump subroutine
        elif t == 3:                                                           # branch if no carry
            if not self.carry: npc = w >> 2
        elif t == 2: carry = self.arith(w >> 5, FIELD[(w >> 2) & 7])
        elif w & 15 == 4:                                                      # status
            k, n = (w >> 4) & 3, w >> 6
            if k == 0: self.s[n] = 1
            elif k == 1: carry = self.s[n]
            elif k == 2: self.s[n] = 0
            else:
                for i in range(n, 12): self.s[i] = 0
        elif w & 15 == 12:                                                     # pointer
            k, n = (w >> 4) & 3, w >> 6
            if k == 0: self.p = n
            elif k == 1: self.p = (self.p - 1) & 15
            elif k == 2: carry = 1 if self.p == n else 0
            else: self.p = (self.p + 1) & 15
        elif w & 15 == 8:                                                      # data entry and display
            k = (w >> 4) & 63
            if k & 3 == 1:                                                     # load constant at P, P - 1
                if self.p < 14: r['c'][self.p] = w >> 6
                self.p = (self.p - 1) & 15
            elif k == 0b000010 or k == 0b000011: self.dsp ^= 1
            elif k == 0b100010 or k == 0b100011: self.dsp = 0
            elif k in (0b001010, 0b001011): r['c'], r['m'] = r['m'][:], r['c'][:]
            elif k in (0b101010, 0b101011): r['c'] = r['m'][:]
            elif k in (0b010010, 0b010011): r['f'], r['e'], r['d'] = r['e'][:], r['d'][:], r['c'][:]
            elif k in (0b011010, 0b011011): r['a'], r['d'], r['e'] = r['d'][:], r['e'][:], r['f'][:]
            elif k in (0b110010, 0b110011): r['c'], r['d'], r['e'], r['f'] = r['d'][:], r['e'][:], r['f'][:], r['c'][:]
            elif k in (0b111010, 0b111011):
                for q in 'abcdefm': r[q] = [0] * 14
            else: raise RuntimeError(f'unhandled type 5 {w:04o} at {self.romno}:{self.pc:03o}')
        elif w & 31 == 16:                                                     # rom select, return, keys
            k = w >> 5
            if k & 3 == 0: nrom = k >> 2
            elif k & 3 == 1: npc = self.ret
            elif k & 7 == 6: npc = self.keybuf
            else: raise RuntimeError(f'unhandled type 6 {w:04o}')
        elif w != 0: raise RuntimeError(f'unknown instruction {w:04o} at {self.romno}:{self.pc:03o}')
        self.carry = carry; self.pc = npc; self.romno = nrom; self.words += 1
        if self.key is not None: self.s[0] = 1                                 # a key held down keeps status bit 0 set

    def arith(self, op, f):
        name, xs, ys, sub, cin, dst, kind = AR[op]
        lo, hi = field_range(f, self.p)
        if lo > 13: return 0
        hi = min(hi, 13)
        r = self.r; old = {q: r[q][:] for q in 'abc'}; carry = cin
        for t in range(lo, hi + 1):
            if kind == 'alu':
                x = old[xs][t] if xs else 0; y = old[ys][t] if ys else 0
                if sub:
                    v = x - y - carry; carry = 1 if v < 0 else 0
                    if v < 0: v += 10
                else:
                    v = x + y + carry; carry = 1 if v > 9 else 0
                    if v > 9: v -= 10
                if dst: r[dst][t] = v
            elif kind == 'clr': r[dst][t] = 0
            elif kind.startswith('mov'): r[dst][t] = old[kind[-1]][t]
            elif kind == 'xch': p, q = dst; r[p][t] = old[q][t]; r[q][t] = old[p][t]
            elif kind == 'sr': r[dst][t] = 0 if t == hi else old[dst][t + 1]
            elif kind == 'sl': r[dst][t] = 0 if t == lo else old[dst][t - 1]
        return carry if kind == 'alu' else 0

    def display(self):
        """What the 14 display positions show (digit or - or blank, with '.' after a lit point)."""
        a, b = self.r['a'], self.r['b']; out = ''
        for i in range(13, -1, -1):
            if not self.dsp or b[i] & 8: out += ' '; continue
            if i in (13, 2): ch = '-' if a[i] == 9 else ' '
            else: ch = str(a[i]) if a[i] <= 9 else ' '
            out += ch + ('.' if b[i] & 2 else '')
        return out


def run_until_idle(h, words, quiet=40):
    """Run until the display has been on and nothing changed for a while."""
    raise NotImplementedError


if __name__ == '__main__':
    rom = load_rom(os.path.join(HERE, sys.argv[1] if len(sys.argv) > 1 else 'rom_hp35_fixed.obj'))
    for a in range(0, 64):
        print(f'{a // 256}:{a % 256:03o}  {rom[a]:04o}  {disasm(rom[a])}')
