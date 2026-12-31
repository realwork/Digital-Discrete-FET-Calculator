/* solder.js: which real part stands where, for the checks (boardcheck.py, metercheck.py, kicadcheck.py); not part of the pages.
   solder(it) gives the parts of one thing on the board as [footprint, x, y, turned, kind, x scale], measured from its corner.  FOOT, put in front of
   this file, holds the pads of those footprints as KiCad's own library has them, in millimeters.  Turning is counterclockwise. */
const U = 8 / 2.9, SMD = { R: 'R_0805_2012Metric', r: 'R_0603_1608Metric', C: 'C_0805_2012Metric', c: 'C_0603_1608Metric', LED: 'LED_0805_2012Metric', XTAL: 'Crystal_SMD_3215-2Pin_3.2x1.5mm' };
const fetAt = (x, y, up, on) => ['SOT-23', x, y, up ? 90 : 270, on ? 'N' : 'P'], chipAt = (k, x, y, vert) => [SMD[k], x, y, vert ? 90 : 180, k.toUpperCase()];
function solder(it) {
  if (it.kind === 'gate') { const g = it.g; return [...g.cols.flatMap((c) => [fetAt(c.px ?? c.x, g.py, false, 0), fetAt(c.x, g.ny, true, 1)]), chipAt('LED', ...g.led, true), chipAt('r', ...g.res, true), ...(g.cap ? [chipAt('c', ...g.cap, true)] : [])]; }
  if (it.g.T) { const T = it.g.T; return [...T.fets.map((f) => fetAt(f[0], f[1], f[2], f[4])), ...T.chips.map(([k, x, y, up]) => chipAt(k, x, y, up)), ...(T.more || [])]; }
  return it.g.parts || [];
}
/* the pads of a part in board units: [number, x, y, half width, half height, hole?] */
function padsOf([fp, x, y, turn]) {
  const F = FOOT[fp], c = Math.round(Math.cos(turn * Math.PI / 180)), s = Math.round(Math.sin(turn * Math.PI / 180)); if (!F) throw new Error('no footprint ' + fp);
  return F.pads.map(([n, px, py, w, h, d]) => [n, x + (px * c + py * s) * U, y + (-px * s + py * c) * U, (c ? w : h) * U / 2, (c ? h : w) * U / 2, d > 0]);
}
/* the ground a part needs for itself (its courtyard) */
function courtOf([fp, x, y, turn]) {
  const [a, b, c, d] = FOOT[fp].court, k = Math.round(Math.cos(turn * Math.PI / 180)), s = Math.round(Math.sin(turn * Math.PI / 180)), P = [[a, b], [c, d]].map(([px, py]) => [x + (px * k + py * s) * U, y + (-px * s + py * k) * U]);
  return [Math.min(P[0][0], P[1][0]), Math.min(P[0][1], P[1][1]), Math.max(P[0][0], P[1][0]), Math.max(P[0][1], P[1][1])];
}
/* every part that does not stand in a block: the power input */
const alone = () => { const [x, y] = powerAt(typeof BOARDS === 'undefined' || !BOARDS ? MC.top : BOARDS[0]); return [{ x, y, name: 'power', kind: 'part', obj: { kind: 'POWER' }, pins: [], g: { T: powerLay() } }]; };
/* the copper inside one thing: [x1, y1, x2, y2, side] and holes [x, y, plane: 0 is 5 V, 1 is 0 V, -1 neither] */
function copperOf(it) {
  if (it.kind === 'gate') return { segs: it.g.segs.map((s) => s.slice(0, 5)), vias: it.g.vias.map((v) => [v[0], v[1], v[4] === 1 ? v[2] : -1]) };
  if (it.g.T) { const T = it.g.T; return { segs: T.segs.map((s) => s.slice(0, 5)), vias: T.vias.map((v) => [v[0], v[1], v[3] === 1 ? v[2] : -1]) }; }
  return { segs: it.g.segs || [], vias: it.g.vias || [] };
}
