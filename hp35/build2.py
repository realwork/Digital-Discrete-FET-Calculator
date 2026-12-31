#!/usr/bin/env python3
"""Builds the second version of the HP-35 board, "Discrete HP35".   python3 hp35/build2.py  ->  hp35/board2.html

It starts from the finished first version (hp35/board.html, from hp35/build.py) and does not change it: hp35/discrete.js is
pasted in after logic/board.js, and the few lines below are swapped.  Each swap says how many times its text must be
found, so a change in the first version that breaks one stops the build instead of passing unseen."""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
MARK = '/* ================================================================ page */'
SWAPS = [
    (1, '<title>HP-35 Patent Rebuild</title>', '<title>Discrete HP35</title>\n<meta name="claude:search" content="A working HP-35 scientific calculator drawn as one big circuit board, every transistor placed. Press the keys on the board or the keyboard and watch transistors light up blue as the 1s move. Zoom from the whole board down to a single transistor. Dark green circuit board look.">'),
    (1, '<h1>HP-35 Patent Rebuild</h1>', '<h1>Discrete HP35</h1>'),
    # layout: a block can ask for the digit row
    (1, "  if ((HINTS[I.type] || {}).selector) return laySelector(", "  if ((HINTS[I.type] || {}).digits) return layDigits(I, items, ports, tier, pad, fz, lh);\n  if ((HINTS[I.type] || {}).selector) return laySelector("),
    (1, 'lay(MC.top); place(MC.top, 0, 0);', 'layLights(); neat(MC.top); place(MC.top, 0, 0); groupUI();'),
    (1, "seg(0, q.y, spL(i), q.y, n, 0); rowSpan[i][0] = q.y;", "seg(0, q.y, spL(i), q.y, n, 0); vias.push([spL(i), q.y, nidx(n)]); rowSpan[i][0] = q.y;"),   # a hole where the row line turns
    # room for the outline around the display and the keyboard, and its name
    (1, "const chNudge = new Array(nch).fill(0), LAST = 40;", "const chNudge = new Array(nch).fill(0), LAST = 40; if (hint.room) { chNudge[chBase[0]] += hint.room.left; chNudge[chRight(1)] += hint.room.right; }"),
    (1, "if (b < k) { bandTop[b] = y;", "if (b < k) { if (!b && hint.room) y += hint.room.top; bandTop[b] = y;"),
    (1, "display: 'Display', keyboard: 'Keyboard', clock:", "ui: 'User interface', display: 'Display', keyboard: 'Keyboard', clock:"),
    (1, "add: 'Adder', cf:", "add: 'ALU (adder)', cf:"),
    (1, "· ${TIERS[t.tier].name}`", "· ${t.level || TIERS[t.tier].name}`"),
    # the keyboard: room for bigger keys, and the column lines leave beside the last row instead of below it
    (1, "const CW = 50 + 8 + GW + 28 + 16;", "const KW = c0.sw.w, CW = KW + 8 + GW + 28 + 16; let lastB = 0;"),
    (1, "c.and.x = x + 58;", "c.and.x = x + KW + 8;"),
    (1, "seg(x + 50, keyY + ko,", "seg(x + KW, keyY + ko,"),
    (1, "      colSpan[j][0] = Math.min(colSpan[j][0], cY.get(n));", "      colSpan[j][0] = Math.min(colSpan[j][0], cY.get(n)); colSpan[j][1] = Math.max(colSpan[j][1], cY.get(n));"),
    (1, "    y = bottom + 6 + usedC.length * 4 + 10;", "    lastB = bottom; y = bottom + 6 + usedC.length * 4 + 10;"),
    (1, "py = y + j * 36;", "py = lastB - (nC - j) * 32;"),
    (1, "seg(spR(j), colSpan[j][0], spR(j), py, n, 1);", "seg(spR(j), colSpan[j][0], spR(j), Math.max(py, colSpan[j][1]), n, 1);"),
    (1, "  y += nC * 36;\n", ""),
    (2, "fitRect(0, 0, MC.top.L.w, MC.top.L.h, 1.05)", "wholeRect()"),
    # drawing: note what changed, then the lights go over the finished board
    (1, "  const T = MC.top;\n  const bg = ctx", "  const T = MC.top; watchNets();\n  const bg = ctx"),
    (1, "  drawInst(T);\n", "  drawInst(T); paintOver();\n"),
    # a block too small to open shows nothing of its own (its lamps are drawn by the lights)
    (1, "  if (I.parent && L.w * S.s < 12) {", "  if (I.parent && L.w * S.s < 3) {"),
    (1, "    else if (it.w * S.s < 0.8 && it.h * S.s < 0.8) continue;", "    else if (it.kind === 'part' && it.obj.kind !== 'DIODE' && it.w * S.s < 0.8 && it.h * S.s < 0.8) continue;"),
    # copper inside the parts: plain unless Traces is on
    (1, "if (st[q[5]] !== v) continue; ctx.moveTo(q[0], q[1])", "if ((LOOK.traces || st[q[5]] === 3 ? st[q[5]] : 0) !== v) continue; ctx.moveTo(q[0], q[1])"),
    (1, "ctx.strokeStyle = v === 1 ? (layer ? COL.litBot : COL.litTop) : v === 0 ? (layer ? COL.cuBot : COL.cuTop) : v === 3 ? '#8a7a55' : COL.unk;\n    ctx.lineWidth = v === 1 ? lw * 1.35 : lw; ctx.stroke();",
        "ctx.strokeStyle = !LOOK.traces ? (layer ? PLAIN.bot : PLAIN.top) : v === 1 ? (layer ? COL.litBot : COL.litTop) : v === 0 ? (layer ? COL.cuBot : COL.cuTop) : v === 3 ? '#8a7a55' : COL.unk;\n    ctx.lineWidth = v === 1 ? lw * 1.35 : lw; ctx.stroke();"),
    (1, "      ctx.fillStyle = st === 1 ? COL.litTop : 'rgba(241,239,226,.85)';\n      if (q.dir", "      ctx.fillStyle = LOOK.traces && st === 1 ? COL.litTop : 'rgba(241,239,226,.85)';\n      if (q.dir"),
    # a register cell too small to open: its LED is drawn with the others, over the finished board
    (1, "ctx.fillStyle = on ? 'rgba(255,70,50,.85)' : 'rgba(241,239,226,.25)'; ctx.fillRect(it.ax", "ctx.fillStyle = 'rgba(241,239,226,.25)'; ctx.fillRect(it.ax"),
    (1, "    if (q != null) { const c = T.chips[0], on = st[q] === 1;", "    if (false) { const c = T.chips[0], on = st[q] === 1;"),
    # diodes light up blue like the transistors
    (1, "    const a = stateOf(pi(0)) === 1;\n", "    const a = LOOK.lights && stateOf(pi(0)) === 1;\n"),
    (1, "ctx.fillStyle = a ? '#8a4a16' : COL.body;", "ctx.fillStyle = a ? BLUE.on : COL.body;"),
    (1, "if (a) glowDot(14, 6, 12, '255,160,50', 0.4);", "if (a) glowDot(14, 6, 14, BLUE.rgb, 0.7);"),
    (1, "if (a) { ctx.fillStyle = 'rgba(255,150,40,.28)';", "if (a) { ctx.fillStyle = 'rgba(47,141,255,.8)';"),
    # inside a gate, the strap between two transistors keeps clear of the supply line, so that its holes can be made
    (2, "gx, yt: rc - 6.2, yb: rc + 6.2 }", "gx, yt: rc - 5.8, yb: rc + 5.8 }"),
    (2, "seg(gx, rc - 6.2, gx, rc + 6.2,", "seg(gx, rc - 5.8, gx, rc + 5.8,"),
    # the legs of a real SOT-23 (see realparts.js): the P transistor stands to the left of the gate line, the N transistor to the right
    (2, "{ x: c.x + 2.6, y: py - 4.6 } : { x: c.x, y: py + 4.6 }", "{ x: c.px - 2.6, y: py - 4.6 } : { x: c.px, y: py + 4.6 }"),
    (1, "const x0 = 6, inset = b === 'XOR' ? 15 : b === 'OR' || b === 'NOR' ? 11 : 4;", "const x0 = /OR$/.test(b) ? 6 : 4, inset = b === 'XOR' ? 18 : b === 'OR' || b === 'NOR' ? 12 : 9;"),
    (1, "x: x0 + inset + 9 + (j++) * GP, s: leafSrc(l) }));", "x: x0 + inset + 9 + (j++) * GP, s: leafSrc(l) })).map((c) => ({ ...c, px: c.x - PDX }));"),
    (1, "const cx1 = cols[cols.length - 1].x + 8;", "const cx1 = cols[cols.length - 1].x + (b === 'OR' || b === 'NOR' ? 7 : 5);"),
    (1, "x: left + 19 + (j++) * GP }));", "x: left + 19 + (j++) * GP })).map((c) => ({ ...c, px: c.x - PDX }));"),
    (2, "gx = sl[sl.length - 1].x + 7.2;", "gx = row === 'P' ? sl[sl.length - 1].px + 4.8 : sl[sl.length - 1].x + 7.2;"),
    (1, "seg(gxl, py - 3.6, c.x - 2.6, py - 3.6, c.s);", "seg(gxl, py - 3.6, c.px + 2.6, py - 3.6, c.s);"),
    (1, "seg(gx, py - 3.6, c.x - 2.6, py - 3.6, c.leaf);", "seg(gx, py - 3.6, c.px + 2.6, py - 3.6, c.leaf);"),
    (1, "T.fets.push([c.x, py, false, c.leaf, 0]", "T.fets.push([c.px, py, false, c.leaf, 0]"),
    (1, "['Q' + (2 * k + 1), c.x - 2.6, py - 6.2,", "['Q' + (2 * k + 1), c.px - 2.6, yV - 1.2,"),
    (1, "['Q' + (2 * k + 2), c.x - 2.6, ny + 8.6,", "['Q' + (2 * k + 2), c.x - 2.6, yG + 3.1,"),
    (1, "['5V', x1, y - 2.3, 2.6, 'center', 2.6] : ['0V', x1, y + 4.5, 2.6, 'center', 2.6]", "['5V', x1 + 2.3, y + 0.9, 2.6, 'left', 2.6] : ['0V', x1, y + 4.5, 2.6, 'center', 2.6]"),
    (1, "yG + 4.8, 2.4, 'center', 2]", "yG + 6, 2.4, 'center', 2]"),
    # the back of an OR is less hollow, so that its first transistor stands clear of the outline
    (2, "ctx.quadraticCurveTo(xs + 9, mid, xs, top);", "ctx.quadraticCurveTo(xs + 4, mid, xs, top);"),
    (1, "ctx.quadraticCurveTo(x0 + 9, mid, x0, bot);", "ctx.quadraticCurveTo(x0 + 4, mid, x0, bot);"),
    # the line of a later stage lies above that of an earlier one, so that the drains of neighbors do not meet
    (1, "const nodeY = { y: yOut, m: yM1, an: yM1, bn: yM2 };", "const nodeY = b === 'XOR' ? { y: yM1, bn: yOut, an: yM2 } : { y: yOut, m: yM2 };"),
    (1, "touch(yOut, w, [out, 0]);", "if (b === 'XOR') { const xj = cols[cols.length - 1].x + 8.5; touch(yM1, xj, [out, 0]); segs.push([xj, yM1, xj, yOut, 0, out, 0], [xj, yOut, w, yOut, 0, out, 0]); } else touch(yOut, w, [out, 0]);"),
    (1, "ctx.arc(-2.6, -d * 1.1, 0.45, 0, 6.29)", "ctx.arc(d * 2.6, -d * 1.1, 0.45, 0, 6.29)"),
    # the page
    (1, "teal = switched on.", "blue = switched on, in a gate that puts out a 1. A gate that puts out a 0 stays dark, though some of its transistors are switched on there too, to hold the output at 0 V. The LED at the output is lit for a 1, and its color is the kind of gate."),
    (1, '      <span style="color:var(--lit)">● orange = 1</span><span style="color:var(--cu)">● copper = 0</span><span style="color:#36f0d4">■ transistor on</span><span style="color:#36f0d4">▬ flash = just changed</span>\n', ''),
    (1, "showSpd();\nif (!new URLSearchParams", "showSpd(); lightsButtons();\nif (!new URLSearchParams"),
    (1, "</style>", ".tools .tog[aria-pressed=true] { background: #17467d; border-color: #6fb2ff; color: #fff; }\n.tools .tog[aria-pressed=false] { color: #93a69b; }\n</style>"),
    # the way back to the list of all machines, on the web page only: a file or an app on its own has no list beside it
    (1, '<span class="sub" id="sub"></span>\n', '<span class="sub" id="sub"></span>\n    <a class="home" id="home" href="index.html" hidden>All machines</a>\n'),
    (1, "header .sub { font", ".home { color: #9cc7ff; font: 600 13px var(--mono); text-decoration: none; } .home:hover { text-decoration: underline; } .home:focus-visible { outline: 2px solid var(--hl); outline-offset: 2px; }\nheader .sub { font"),
    # while fingers move the board they get most of the time; where drawing is slow the machine gets as long as the drawing took
    (1, "(TYPED.wait.length || !taken ? 80 : 28)", "(LOOK.moving && LOOK.moving() ? 3 : TYPED.wait.length || !taken ? 80 : Math.max(28, Math.min(80, dt - (LOOK.ran || 28))))"),
    # flat out, a frame ends one clock later in the word than the last one did, so the bits are seen moving along the
    # registers instead of standing still
    (1, "while (performance.now() < end && n < 8960); }", "while (performance.now() < end && n < 8960); clocks(1); n++; LOOK.ran = performance.now() - now; }"),
]

def neat(folder, routes=True):
    """the last step of a layout (neat.js) with the shorter ways found for this board (routes.json, from neaten.py)"""
    p = os.path.join(folder, 'routes.json'); r = json.load(open(p)) if routes and os.path.exists(p) else {}
    return 'const ROUTES = ' + json.dumps(r, separators=(',', ':')) + ';\n' + open(os.path.join(HERE, 'neat.js'), encoding='utf-8').read()

PARTS = '/* ================================================================ parts */'
def fast(s):
    """the simulator with its quick inner loop"""
    assert s.count(PARTS) == 1
    return s.replace(PARTS, open(os.path.join(os.path.dirname(HERE), 'logic', 'fastsim.js'), encoding='utf-8').read() + '\n' + PARTS)

def build(routes=True):
    s = fast(open(os.path.join(HERE, 'board.html'), encoding='utf-8').read())
    assert s.count(MARK) == 1
    s = s.replace(MARK, open(os.path.join(HERE, 'realparts.js'), encoding='utf-8').read() + '\n' + open(os.path.join(HERE, 'discrete.js'), encoding='utf-8').read() + '\n' + neat(HERE, routes) + '\n' + MARK)
    for n, old, new in SWAPS:
        assert s.count(old) == n, f'{s.count(old)} times, not {n}: {old[:90]}'
        s = s.replace(old, new)
    # fingers and small screens, last so that they can stand in for what is there
    for name, end in (('phone.css', '</style>'), ('phone.js', '</script>')):
        i = s.rindex(end); s = s[:i] + open(os.path.join(HERE, name), encoding='utf-8').read() + s[i:]
    return s

if __name__ == '__main__':
    out = build(); open(os.path.join(HERE, 'board2.html'), 'w', encoding='utf-8').write(out); print('wrote board2.html', f'{len(out) / 1024:.0f} kB')
