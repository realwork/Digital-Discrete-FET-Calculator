/* The simulator's inner loop again, for the pages and the tests: the same steps with the same results as Sim.settle in
   design.js, but on flat tables of numbers, which a browser runs several times faster.  A phone needs that.
   Most of the work used to be the register cells.  A cell does something only when its clock moves (or its clear), so a change
   at its data input wakes nobody here, and all the cells on one clock line are done in one go. */
{
  const flatten = (sim) => {
    const ev = sim.ev, E = ev.length, at = new Int32Array(E + 1), out = new Int32Array(E), kind = new Uint8Array(E), tab = new Int32Array(E), last = new Uint8Array(E), ins = [], bits = [], seen = new Map();
    ev.forEach((e, k) => {
      at[k] = ins.length; ins.push(...e.ins); out[k] = e.out; kind[k] = e.ff ? (e.ff > 0 ? 2 : 3) : e.or ? 1 : e.tab ? 0 : 4;   // 4: a part with ways of its own, such as a line of the flash memory
      if (e.tab) { const key = e.tab.join(''); if (!seen.has(key)) { seen.set(key, bits.length); bits.push(...e.tab); } tab[k] = seen.get(key); }
      if (e.ff) { last[k] = e.lc; Object.defineProperty(e, 'lc', { get: () => last[k], set: (v) => { last[k] = v; }, configurable: true }); }   // saving and restoring the machine goes through e.lc
    });
    at[E] = ins.length; const n = sim.names.length, fanAt = new Int32Array(n + 1), fan = [], cellAt = new Int32Array(n + 1), cells = [];
    for (let i = 0; i < n; i++) {
      fanAt[i] = fan.length; cellAt[i] = cells.length; const mine = new Set();
      for (const e of sim.fan[i]) { const a = at[e]; if (kind[e] < 2 || kind[e] === 4 || ins[a + 2] === i && at[e + 1] - a > 2) fan.push(e); else if (ins[a + 1] === i && !mine.has(e)) { mine.add(e); cells.push(e); } }
    }
    fanAt[n] = fan.length; cellAt[n] = cells.length;
    return { size: E, at, out, kind, tab, last, ins: Int32Array.from(ins), bits: Uint8Array.from(bits), fanAt, fan: Int32Array.from(fan), cellAt, cells: Int32Array.from(cells), D: Int32Array.from(cells, (e) => ins[at[e]]), R: Int32Array.from(cells, (e) => (at[e + 1] - at[e] > 2 ? ins[at[e] + 2] : 0)), U: Uint8Array.from(cells, (e) => (kind[e] === 2 ? 1 : 0)), O: Int32Array.from(cells, (e) => out[e]), now: new Int32Array(E), next: new Int32Array(E), chO: new Int32Array(E * 2), chV: new Uint8Array(E * 2) };
  };
  Sim.prototype.settle = function (changed) {
    if (!this.flat || this.flat.size !== this.ev.length) this.flat = flatten(this);   // parts can be added later
    const { at, out, kind, tab, last, ins, bits, fanAt, fan, cellAt, cells, D, R, U, O, now, next, chO, chV } = this.flat, v = this.val, mark = this.mark;
    let A = now, B = next, n = 0, steps = 0, clocks = [], soon = [];
    for (const i of changed) if (cellAt[i] < cellAt[i + 1]) clocks.push(i);
    for (const i of changed) for (let f = fanAt[i], z = fanAt[i + 1]; f < z; f++) { const e = fan[f]; if (mark[e] === 0) { mark[e] = 1; A[n++] = e; } }
    while (n || clocks.length) {
      if (++steps > 10000) throw new Error('logic does not settle (oscillation?)');
      let c = 0; this.evals += n;
      for (const i of clocks) {   // no net but a clear is looked at besides the data; a cell without one has the 5 V line there, always 1
        const ck = v[i]; this.evals += cellAt[i + 1] - cellAt[i];
        for (let g = cellAt[i], z = cellAt[i + 1]; g < z; g++) {
          const e = cells[g], was = last[e]; last[e] = ck; const o = O[g], r = v[R[g]] === 0 ? 0 : ck === U[g] && was === 1 - ck ? v[D[g]] : v[o];
          if (v[o] !== r) { chO[c] = o; chV[c++] = r; }
        }
      }
      soon.length = 0;
      for (let p = 0; p < n; p++) {
        const e = A[p], a = at[e], z = at[e + 1], k = kind[e], o = out[e]; let r; mark[e] = 0;
        if (k === 0) { let t = 0, x = 0; for (let b = a; b < z; b++) { const s = v[ins[b]]; x |= s; t |= (s & 1) << (b - a); } r = x & 2 ? this.evalOne(this.ev[e]) : bits[tab[e] + t]; }
        else if (k === 1) { r = 0; for (let b = a; b < z; b++) { const s = v[ins[b]]; if (s === 1) { r = 1; break; } if (s === 2) r = 2; } }
        else if (k === 4) r = this.evalOne(this.ev[e]);
        else { const ck = v[ins[a + 1]], was = last[e]; last[e] = ck; r = z - a > 2 && v[ins[a + 2]] === 0 ? 0 : (k === 2 ? ck === 1 && was === 0 : ck === 0 && was === 1) ? v[ins[a]] : v[o]; }
        if (v[o] !== r) { chO[c] = o; chV[c++] = r; }
      }
      n = 0;
      for (let q = 0; q < c; q++) { const o = chO[q]; v[o] = chV[q]; if (cellAt[o] < cellAt[o + 1] && !soon.includes(o)) soon.push(o); for (let f = fanAt[o], z = fanAt[o + 1]; f < z; f++) { const e = fan[f]; if (mark[e] === 0) { mark[e] = 1; B[n++] = e; } } }
      const s = A; A = B; B = s; const t = clocks; clocks = soon; soon = t;
    }
    return steps;
  };
}
