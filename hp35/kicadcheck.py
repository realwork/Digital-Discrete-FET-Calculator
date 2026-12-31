#!/usr/bin/env python3
"""Has KiCad, the program people design real circuit boards with, check the finished boards.   python3 hp35/kicadcheck.py [page.html ...]
                                                            python3 hp35/kicadcheck.py --save board.kicad_pcb page.html

Every part, line and hole of a page is written into a KiCad board: the parts with the pads and the ground they need as KiCad's own
library has them, 5 V and 0 V as the two inner layers.  Then KiCad's design rule check looks for shorts, copper that comes too
close, holes too near each other, parts that stand on each other, and lines that are not joined up.  The limits are those of a
cheap four-layer board.  A machine wider than a meter and a half is checked in pieces that overlap; there the
supply lines must all be joined through the inner layers.  At the same time the whole of it is checked, without those layers, to see that
every other line is joined up; for that it is written smaller, since KiCad cannot hold a board of several meters.
KiCad is looked for as a program (kicad-cli) or as a flatpak (org.kicad.KiCad)."""
import html, json, os, re, shutil, subprocess, sys, tempfile, time, uuid
from concurrent.futures import ThreadPoolExecutor
from metercheck import js, ROOT, HERE
MM = 2.9 / 8; FOOT = json.load(open(os.path.join(HERE, 'footprints.json')))
DUMP = r"""
{ const out = { parts: [], segs: [], vias: [], nets: ['', '5V', '0V'], boards: [] }, num = new Map(), net = (k) => { if (!num.has(k)) { num.set(k, out.nets.length); out.nets.push(k); } return num.get(k); }, main = (i) => (i === 0 ? 1 : i === 1 ? 2 : net('N' + i)), r3 = (v) => Math.round(v * 1000) / 1000;
  const on = (g, x, y, w, h) => Math.min(Math.max(g[0], g[2]), x + w) - Math.max(Math.min(g[0], g[2]), x - w) > -0.3 && Math.min(Math.max(g[1], g[3]), y + h) - Math.max(Math.min(g[1], g[3]), y - h) > -0.3; let count = 0;
  const dist = (px, py, [a, b, c, d]) => { const L = (c - a) ** 2 + (d - b) ** 2, t = L ? Math.max(0, Math.min(1, ((px - a) * (c - a) + (py - b) * (d - b)) / L)) : 0; return Math.hypot(px - a - t * (c - a), py - b - t * (d - b)); };
  function thing(it, ax, ay) {
    const n = ++count, x0 = ax + it.x, y0 = ay + it.y, T = it.g.T, part = !T && it.kind !== 'gate'; let S1, V;
    if (it.kind === 'gate') { const k = (a, b) => (a < 0 ? null : b ? 'g' + n + '~' + a : a); S1 = it.g.segs.map((s) => [...s.slice(0, 5), k(s[5], s[6])]); V = it.g.vias.map((v) => [v[0], v[1], k(v[2], v[3])]); }
    else if (T) { const of = new Map([[0, 0], [1, 1], [2, null]]); it.g.keys && it.g.keys.forEach((q, j) => of.set(T.k[q], it.g.ni[j])); const k = (i) => (of.has(i) ? of.get(i) : 't' + n + '_' + i); S1 = T.segs.map((s) => [...s.slice(0, 5), k(s[5])]); V = T.vias.map((v) => [v[0], v[1], k(v[2])]); }
    else { const pins = (it.pins || []).filter((p) => p.net != null), at = (s) => { const p = pins.find((p) => dist(p.x, p.y, s) < 0.2); return p ? nidx(p.net) : null; }; S1 = (it.g.segs || []).map((s) => [...s.slice(0, 5), at(s)]); V = (it.g.vias || []).map((v) => [v[0], v[1], v[2]]);
      for (let k = 0; k < 4; k++) for (const s of S1) if (s[5] == null) { const q = S1.find((o) => o[5] != null && (dist(s[0], s[1], o) < 0.1 || dist(s[2], s[3], o) < 0.1)), v = V.find((v) => dist(v[0], v[1], s) < 0.1); if (q) s[5] = q[5]; else if (v) s[5] = v[2]; } }
    // the lines without a name of their own, inside a gate or part: each piece is a line
    const L = S1.filter((s) => s[5] == null), id = L.map((_, i) => i), meet = (a, b) => a[4] === b[4] && [[a[0], a[1], b], [a[2], a[3], b], [b[0], b[1], a], [b[2], b[3], a]].some(([x, y, s]) => dist(x, y, s) < 0.1); for (let more = true; more;) { more = false; for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) if (id[i] !== id[j] && (meet(L[i], L[j]) || V.some((v) => v[2] == null && dist(v[0], v[1], L[i]) < 0.5 && dist(v[0], v[1], L[j]) < 0.5))) { const a = id[j], b = id[i]; id.forEach((v, k) => { if (v === b) id[k] = a; }); more = true; } }
    L.forEach((s, i) => (s[5] = 'i' + n + '_' + id[i])); for (const v of V) if (v[2] == null) v[2] = (L.find((s) => dist(v[0], v[1], s) < 0.5) || [])[5];
    const name = (k) => (typeof k === 'number' ? main(k) : net(k));
    for (const s of S1) out.segs.push([r3(x0 + s[0]), r3(y0 + s[1]), r3(x0 + s[2]), r3(y0 + s[3]), s[4], name(s[5]), n]); for (const v of V) out.vias.push([r3(x0 + v[0]), r3(y0 + v[1]), name(v[2]), n]);
    for (const p of solder(it)) { const pads = padsOf(p).map(([q, x, y, w, h, hole]) => { if (!q) return 0; const s = S1.find((s) => (hole || !s[4]) && on(s, x, y, w, h)); return s ? name(s[5]) : 0; }); out.parts.push([p[0], r3(x0 + p[1]), r3(y0 + p[2]), p[3], p[4], pads, n]); } }
  (function go(I, ax, ay) { const L = I.L; if (!L.cables) { for (const s of L.segs) out.segs.push([r3(ax + s[0]), r3(ay + s[1]), r3(ax + s[2]), r3(ay + s[3]), s[4], main(s[5]), 0]); for (const v of L.vias) out.vias.push([r3(ax + v[0]), r3(ay + v[1]), main(v[2]), 0]); } for (const it of L.items) if (it.kind === 'inst') go(it.obj, ax + it.x, ay + it.y); else thing(it, ax, ay); })(MC.top, 0, 0); for (const it of alone()) thing(it, 0, 0);
  const B = typeof BOARDS === 'undefined' || !BOARDS ? [MC.top] : BOARDS; for (const b of B) out.boards.push([b.ax - 30, b.ay - 30, b.ax + b.L.w + 30, b.ay + b.L.h + 30]);
  document.body.textContent = 'RESULT ' + JSON.stringify(out) + ' END'; }
"""
def dump(p):
    s = open(p, encoding='utf-8').read(); chrome = next(filter(None, map(shutil.which, ('chromium', 'chromium-browser', 'google-chrome', 'chrome'))), None) or sys.exit('Chromium or Chrome is needed'); i = s.rindex('</script>')
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, 'p.html'); open(f, 'w', encoding='utf-8').write('<script>onerror = (m, f, l, c, e) => { document.title = "WRONG " + m + " " + (e && e.stack); }</script>' + s[:i] + '{' + js() + DUMP + '}' + s[i:])
        out = subprocess.run([chrome, '--headless=new', '--disable-gpu', '--user-data-dir=' + d + '/u', '--timeout=300000', '--dump-dom', 'file://' + f], capture_output=True, text=True).stdout
    m = re.search(r'RESULT (\{"parts.*\}) END', out, re.S)
    if not m: sys.exit('the page did not answer: ' + ' '.join(re.findall(r'<title>(.*?)</title>', out, re.S)))
    return json.loads(html.unescape(m[1]))
def on(D, k):
    """what stands on board k of the machine"""
    a, b, c, d = D['boards'][k]; inside = lambda x, y: a < x < c and b < y < d
    return {**D, 'segs': [s for s in D['segs'] if inside(s[0], s[1]) or inside(s[2], s[3])], 'vias': [v for v in D['vias'] if inside(v[0], v[1])], 'parts': [p for p in D['parts'] if inside(p[1], p[2])]}
RULES = {'min_clearance': 0.127, 'min_track_width': 0.127, 'min_via_diameter': 0.5, 'min_through_hole_diameter': 0.3, 'min_via_annular_width': 0.13, 'min_hole_clearance': 0.2, 'min_hole_to_hole': 0.25, 'min_copper_edge_clearance': 0.3, 'min_connection': 0, 'min_microvia_diameter': 0.2, 'min_microvia_drill': 0.1, 'solder_mask_to_copper_clearance': 0, 'max_error': 0.01, 'min_resolved_spokes': 1}
QUIET = ['silk_over_copper', 'silk_overlap', 'silk_edge_clearance', 'text_height', 'text_thickness', 'lib_footprint_issues', 'lib_footprint_mismatch', 'missing_courtyard', 'track_dangling', 'via_dangling', 'isolated_copper', 'footprint_symbol_mismatch', 'extra_footprint', 'missing_footprint', 'net_conflict', 'pth_inside_courtyard', 'npth_inside_courtyard', 'nonmirrored_text_on_back_layer', 'footprint_type_mismatch', 'padstack', 'holes_co_located']
TYPES = ['clearance', 'creepage', 'tracks_crossing', 'shorting_items', 'items_not_allowed', 'hole_clearance', 'hole_to_hole', 'courtyards_overlap', 'malformed_courtyard', 'annular_width', 'drill_out_of_range', 'track_width', 'via_diameter', 'copper_sliver', 'solder_mask_bridge', 'starved_thermal', 'connection_width', 'text_on_edge_cuts', 'invalid_outline', 'track_angle', 'track_segment_length', 'assertion_failure', 'microvia_drill_out_of_range', 'unresolved_variable', 'duplicate_footprints', 'too_many_vias', 'length_out_of_range', 'skew_out_of_range', 'diff_pair_gap_out_of_range', 'diff_pair_uncoupled_length_too_long', 'mirrored_text_on_front_layer', 'net_not_bridge_free']   # what is looked at piece by piece
WIDE, HOLE, DRILL = 0.75 * MM, 1.8 * MM, 0.3
def project(cut, joined=False, k=1): return {'board': {'design_settings': {'rules': {r: v * k for r, v in RULES.items()}, 'rule_severities': {**{k: 'ignore' for k in QUIET + (['copper_edge_clearance'] if cut else []) + (TYPES if joined else [])}, 'holes_co_located': 'ignore' if joined else 'error'}}}, 'net_settings': {'classes': [{'name': 'Default', 'clearance': 0.127 * k, 'track_width': round(WIDE * k, 5), 'via_diameter': round(HOLE * k, 5), 'via_drill': DRILL * k, 'microvia_diameter': 0.3 * k, 'microvia_drill': 0.1 * k}], 'meta': {'version': 4}}, 'meta': {'filename': 'board.kicad_pro', 'version': 3}}
def write(D, path, win=None, edge=None, joined=False):
    """a board, or the part of it in the window [x0, y0, x1, y1] (in board units)"""
    x0, y0, x1, y1 = win or edge; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; K = min(1, 1600 / MM / max(x1 - x0, y1 - y0)) if joined else 1; X = lambda v: f'{(v - cx) * MM * K + 0.0:.6f}'; Y = lambda v: f'{(v - cy) * MM * K + 0.0:.6f}'; z = lambda v: f'{v * K:.6f}';
    uid = lambda: f'(uuid "{uuid.uuid4()}")'
    inside = lambda a, b, c, d: max(a, c) > x0 and min(a, c) < x1 and max(b, d) > y0 and min(b, d) < y1
    whole = {s[6] for s in D['segs'] if s[6] and inside(*s[:4])} | {p[6] for p in D['parts'] if inside(p[1], p[2], p[1], p[2])} if win else ()   # a gate or part is never cut
    segs = [s for s in D['segs'] if (s[6] in whole or not s[6] and inside(*s[:4]) if win else 1) and (s[0], s[1]) != (s[2], s[3])]
    if win: segs = [[min(max(s[0], x0 - 30), x1 + 30), min(max(s[1], y0 - 30), y1 + 30), min(max(s[2], x0 - 30), x1 + 30), min(max(s[3], y0 - 30), y1 + 30), *s[4:]] if not s[6] and (s[0] == s[2] or s[1] == s[3]) else s for s in segs]   # a line is cut off with the piece
    vias = [v for v in D['vias'] if not win or v[3] in whole or not v[3] and inside(v[0], v[1], v[0], v[1])]; parts = [p for p in D['parts'] if not win or p[6] in whole]
    if joined: bare = lambda n: 0 if n < 3 else n; segs = [[*s[:5], bare(s[5]), 0] for s in segs]; vias = [[v[0], v[1], bare(v[2]), 0] for v in vias]; parts = [[*p[:5], [bare(n) for n in p[5]], 0] for p in parts]
    used = sorted({1, 2} | {s[5] for s in segs} | {v[2] for v in vias} | {n for p in parts for n in p[5]} - {0}); N = lambda n: f'(net {n} "{D["nets"][n]}")' if n else ''
    o = ['(kicad_pcb (version 20241229) (generator "kicadcheck") (generator_version "9.0") (general (thickness 1.6)) (paper "User" 2000 2000)',
         '(layers (0 "F.Cu" signal) (4 "In1.Cu" power) (6 "In2.Cu" power) (2 "B.Cu" signal) (5 "F.SilkS" user) (7 "B.SilkS" user) (1 "F.Mask" user) (3 "B.Mask" user) (13 "F.Paste" user) (25 "Edge.Cuts" user) (31 "F.CrtYd" user) (29 "B.CrtYd" user) (35 "F.Fab" user))', '(setup (pad_to_mask_clearance 0))', '(net 0 "")'] + [f'(net {n} "{D["nets"][n]}")' for n in used]
    refs = {}
    for fp, x, y, rot, kind, nets, _ in parts:
        F = FOOT[fp]; pre = {'N': 'Q', 'P': 'Q', 'LED': 'D', 'SW': 'SW', 'SPDT': 'SW', 'CP': 'C', 'XTAL': 'Y', 'H': 'J'}.get(kind, kind); refs[pre] = refs.get(pre, 0) + 1; a, b, c, d = F['court']
        val = {'N': '2N7002', 'P': 'BSS84', 'LED': 'LED', 'D': 'SS14', 'C': '100n'}.get(kind, fp.split('_')[0]); lib = (F['lib'] + ':' if F['lib'] else 'own:') + fp
        o.append(f'(footprint "{lib}" (layer "F.Cu") {uid()} (at {X(x)} {Y(y)} {rot}) (property "Reference" "{pre}{refs[pre]}" (at 0 0 0) (layer "F.Fab") (effects (font (size 0.8 0.8) (thickness 0.1)))) (property "Value" "{val}" (at 0 0 0) (layer "F.Fab") (hide yes) (effects (font (size 0.8 0.8) (thickness 0.1)))) (attr {"through_hole" if F["pads"][0][5] else "smd"}) (fp_rect (start {z(a)} {z(b)}) (end {z(c)} {z(d)}) (stroke (width 0.05) (type solid)) (fill no) (layer "F.CrtYd"))')
        for (n, px, py, w, h, drill), k in zip(F['pads'], nets):
            if not n: o.append(f'(pad "" np_thru_hole circle (at {z(px)} {z(py)} {rot}) (size {z(drill)} {z(drill)}) (drill {z(drill)}) (layers "*.Cu" "*.Mask"))')
            else: o.append(f'(pad "{n}" {"thru_hole" if drill else "smd"} {"oval" if drill else "rect"} (at {z(px)} {z(py)} {rot}) (size {z(w)} {z(h)}) ' + (f'(drill {z(drill)}) (layers "*.Cu" "*.Mask")' if drill else '(layers "F.Cu" "F.Mask" "F.Paste")') + f' {N(k)})')
        o.append(')')
    for a, b, c, d, side, n, _ in segs: o.append(f'(segment (start {X(a)} {Y(b)}) (end {X(c)} {Y(d)}) (width {z(WIDE)}) (layer "{"B" if side else "F"}.Cu") (net {n}))')
    for a, b, n, _ in vias: o.append(f'(via (at {X(a)} {Y(b)}) (size {z(HOLE)}) (drill {z(DRILL)}) (layers "F.Cu" "B.Cu") (net {n}))')
    ex = edge or [x0 - 400, y0 - 400, x1 + 400, y1 + 400]; o.append(f'(gr_rect (start {X(ex[0])} {Y(ex[1])}) (end {X(ex[2])} {Y(ex[3])}) (stroke (width 0.1) (type solid)) (fill no) (layer "Edge.Cuts"))')
    if not joined:
        poly = ' '.join(f'(xy {X(a)} {Y(b)})' for a, b in ((ex[0] + 3, ex[1] + 3), (ex[2] - 3, ex[1] + 3), (ex[2] - 3, ex[3] - 3), (ex[0] + 3, ex[3] - 3)))
        for n, layer in ((1, 'In1.Cu'), (2, 'In2.Cu')): o.append(f'(zone (net {n}) (net_name "{D["nets"][n]}") (layer "{layer}") (hatch edge 0.5) (connect_pads (clearance {z(0.2)})) (min_thickness {z(0.2)}) (fill yes (thermal_gap {z(0.3)}) (thermal_bridge_width {z(0.5)})) (polygon (pts {poly})))')
    open(path, 'w').write('\n'.join(o) + '\n)\n'); json.dump(project(not edge, joined, K), open(path[:-4] + '_pro', 'w')); return len(parts), len(segs), len(vias)
OWN = shutil.which('kicad-cli')
def drc(path, fill):
    rep, conf = path + '.json', path + '.settings'; os.makedirs(conf, exist_ok=True)   # settings of its own: several run side by side, and yours stay as they are
    cli = [OWN] if OWN else ['flatpak', 'run', '--filesystem=/tmp', '--filesystem=home', '--env=KICAD_CONFIG_HOME=' + conf, '--command=kicad-cli', 'org.kicad.KiCad']
    for _ in range(3):
        r = subprocess.run(cli + ['pcb', 'drc', '--format', 'json', '--severity-error', '--severity-warning', '-o', rep] + (['--refill-zones', '--save-board'] if fill else []) + [path], capture_output=True, text=True, env={**os.environ, 'KICAD_CONFIG_HOME': conf})
        if os.path.exists(rep): break
    shutil.rmtree(conf, ignore_errors=True)
    return json.load(open(rep)) if os.path.exists(rep) else {'violations': [{'type': 'KiCad did not finish', 'description': f'{r.returncode} {(r.stdout + r.stderr)[-600:]}', 'items': []}], 'unconnected_items': []}
LAP = 40   # how far two pieces overlap
def job(a):
    path, D, win, edge, *joined = a; n = write(D, path, win, edge, bool(joined)); t = time.time(); r = drc(path, not joined); r['time'] = time.time() - t
    if win or joined:   # which lines are asked for here: in a piece the supply, in the whole the others
        supply = lambda v: '[5V]' in v['items'][0]['description'] or '[0V]' in v['items'][0]['description']; full = len(r['unconnected_items']) > 490   # KiCad stops at 499
        r['unconnected_items'] = [{'type': 'more than KiCad lists', 'description': path, 'items': []}] * full + [v for v in r['unconnected_items'] if supply(v) != bool(joined)]
    return path, n, r, win or edge
if __name__ == '__main__':
    if sys.argv[1:2] == ['--save']: D = dump(sys.argv[3]); print(write(on(D, 0), os.path.abspath(sys.argv[2]), None, D['boards'][0])); r = drc(os.path.abspath(sys.argv[2]), True); print(len(r['violations']), 'faults,', len(r['unconnected_items']), 'not joined'); sys.exit()
    pages = sys.argv[1:] or [os.path.join(ROOT, f'Discrete-{n}.html') for n in ('Adder', 'Computer', 'HP35', 'Microcontroller')]; bad = 0; keep = os.environ.get('KEEP'); tmp = keep or tempfile.mkdtemp(dir=os.path.expanduser('~/.cache')); os.makedirs(tmp, exist_ok=True)
    with ThreadPoolExecutor(4) as pool, ThreadPoolExecutor(max(2, (os.cpu_count() or 4) // 2)) as desk:
        for p, D in zip(pages, pool.map(dump, pages)):
            jobs = []; name = os.path.basename(p)[:-5]
            for k, (a, b, c, d) in enumerate(D['boards']):
                M = on(D, k)
                if max(c - a, d - b) * MM < 1500: jobs.append((f'{tmp}/{name}_{k}.kicad_pcb', M, None, [a, b, c, d])); continue
                jobs.append((f'{tmp}/{name}_{k}_whole.kicad_pcb', M, None, [a, b, c, d], True))
                nx, ny = int((c - a) * MM // 650) + 1, int((d - b) * MM // 650) + 1; w, h = (c - a) / nx, (d - b) / ny
                jobs += [(f'{tmp}/{name}_{k}_{i}_{j}.kicad_pcb', M, [a + i * w - LAP, b + j * h - LAP, a + (i + 1) * w + LAP, b + (j + 1) * h + LAP], None) for i in range(nx) for j in range(ny) if any(a + i * w < q[1] < a + (i + 1) * w and b + j * h < q[2] < b + (j + 1) * h for q in M['parts']) or any(a + i * w < v[0] < a + (i + 1) * w and b + j * h < v[1] < b + (j + 1) * h for v in M['vias'])]   # an empty piece has only lines, which both neighbors and the whole have seen
            B = D['boards']; off = sum(not any(a + 1 < x < c - 1 and b + 1 < y < d - 1 for a, b, c, d in B) for s in D['segs'] for x, y in ((s[0], s[1]), (s[2], s[3]))); seen = {'copper off the board': off} if off else {}; say = []; tot = [0, 0, 0]
            for path, n, r, (x0, y0, x1, y1) in desk.map(job, jobs):
                if keep: print('   ', os.path.basename(path), n, round(r['time']), 's')
                tot = [u + v for u, v in zip(tot, n)] if '_whole' not in path else tot
                for v in r['violations'] + r['unconnected_items']:
                    seen[v['type']] = seen.get(v['type'], 0) + 1; at = [(round(i['pos']['x'] / MM + (x0 + x1) / 2, 1), round(i['pos']['y'] / MM + (y0 + y1) / 2, 1), i['description'][:70]) for i in v['items']]
                    if sum(s.startswith(v['type'] + ':') for s in say) < 4: say.append(f"{v['type']}: {v['description'][:150]} {at}")
            bad += bool(seen); print(name + ':', 'KiCad finds nothing wrong' if not seen else 'WRONG ' + json.dumps(seen)); print(f"  {tot[0]} parts, {tot[1]} runs, {tot[2]} holes, in {len(jobs)} board{'s' * (len(jobs) > 1)}"); [print('   ', t) for t in say]; sys.stdout.flush()
    if not keep: shutil.rmtree(tmp)
    sys.exit(1 if bad else 0)
