/* ---------------------------------------------------------------- parts the HP-35 did not have
   SWITCH: a slide switch that puts a 1 (5 V) or a 0 (0 V) on its line.  LAMP: an LED with its resistor, on a line.
   TIMER: a slow oscillator, a few ticks a second.
   HP: a pin of a connector that a cable is plugged onto.  PIN: a pin that waits for a plug, held at 0 V by a resistor.
   FLASH: a transistor that remembers one bit.  WRITER, PULLUP: what its bit line needs. */
SOURCES.add('SWITCH'); SOURCES.add('TIMER'); SOURCES.add('PIN');
for (const k of ['SWITCH', 'LAMP', 'TIMER', 'PIN', 'HP', 'FLASH', 'WRITER', 'PULLUP']) PARTS.add(k);

/* ---------------------------------------------------------------- flash memory, one transistor for each bit
   Every FLASH is a transistor between its bit line and the source line, with a second gate that nothing touches.  Empty,
   it switches on when its word line does and pulls the bit line down: that reads as a 1.  With electrons on that gate it
   stays off, and reads as a 0.  The source line is 0 V, except for a moment to erase: then it pulls the electrons out of
   all its transistors at once.  Writing puts electrons where a 0 has to be: the bit line is held up while the word line
   is on.  They stay there when the power goes.  The simulator looks at a whole bit line in one go.
   FLASH: ins = [word line, source line], out = bit line, w = number of the word, page = net of the gate that picks its
   sixteen words.  WRITER: ins = [0 to write a 0, bit line]. */
function addFlash(M) {
  const S1 = M.sim, id = (n) => S1.idx(M.rep(n)), cols = new Map(), wr = new Map(M.prims.filter((p) => p.kind === 'WRITER').map((p) => [id(p.ins[1]), id(p.ins[0])])), out = [];
  for (const p of M.prims) if (p.kind === 'FLASH') { const o = id(p.out); if (!cols.has(o)) cols.set(o, []); cols.get(o).push(p); }
  for (const [o, list] of cols) {
    list.sort((a, b) => a.w - b.w); const first = list.filter((p) => !(p.w & 15)), wl = list.map((p) => id(p.ins[0])), sl = first.map((p) => id(p.ins[1])), e = { tab: null, or: false, ins: [...wl, ...new Set(sl), wr.get(o)], out: o, flash: true, wl, sl, wr: wr.get(o), pg: first.map((p) => id(p.owner.n(p.page))), cell: new Uint8Array(wl.length).fill(1) };
    list.forEach((p) => (p.cell = e.cell)); const k = S1.ev.push(e) - 1; e.ins.forEach((i) => S1.fan[i].push(k)); out.push(e);
  }
  S1.mark = new Uint8Array(S1.ev.length); M.floating = M.floating.filter((n) => !cols.has(S1.idx(n))); S1.settleAll(); return out;
}
{ const base = Sim.prototype.evalOne; Sim.prototype.evalOne = function (e) { return e.flash ? flashLine(this.val, e) : base.call(this, e); }; }
function flashLine(v, e) {
  const { wl, sl, pg, cell } = e, w0 = v[e.wr] === 0; let low = 0;
  for (let g = 0; g < pg.length; g++) {
    if (v[sl[g]] === 1) cell.fill(1, g * 16, g * 16 + 16);
    else if (v[pg[g]] !== 0) for (let k = g * 16; k < g * 16 + 16; k++) if (v[wl[k]] === 1) { if (w0) cell[k] = 0; else if (cell[k]) low = 1; }   // where the page gate is 0 no word line is on
  }
  return low ? 0 : 1;
}
