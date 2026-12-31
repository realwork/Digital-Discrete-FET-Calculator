/* ================================================================ phones and fingers
   Shared by the HP-35's second version and by machines/.  A mouse works as it always did; this is for touch:
   one finger moves the board and lets it glide, two fingers zoom and move it together, a double tap zooms in, a tap with two
   fingers zooms out, and a tap on a block goes one level in.  On a small screen the board gets most of the room: the buttons
   fold into one row, the panel shows only what is needed to use the machine, and the card about a block is two lines high. */
{
  const root = document.documentElement, stage = $('#stage'), info = $('#info'), panel = $('#panel'), calc = $('#front'), bar = $('.tools'), SMALL = matchMedia('(max-width: 620px), (max-height: 520px)');
  let small = false, fingers = matchMedia('(pointer: coarse)').matches;

  /* -------------------------------------------------------------- drawing without stutter.  A phone may need a fifth of a second to draw a
     whole board.  So while the view moves, the last picture is only slid and stretched, which costs nothing, and the board is
     drawn again when it stops, or on the way if too little of the screen is covered or the picture has become too coarse. */
  const SLOW = 8, drawAll = draw, go0 = goTo, size0 = resize; let pic = null, cost = 0, rested = 0, moving = false, till = 0;
  const onTheWay = () => moving || performance.now() < till; LOOK.moving = () => fingers && onTheWay();   // a machine that runs flat out leaves the time to the fingers meanwhile
  function slide() {
    const k = S.s / pic.s, x = (pic.vx - S.vx) * S.s, y = (pic.vy - S.vy) * S.s; cv.style.transform = `matrix(${k},0,0,${k},${x},${y})`;
    const cover = Math.max(0, Math.min(S.cw, x + S.cw * k) - Math.max(0, x)) * Math.max(0, Math.min(S.ch, y + S.ch * k) - Math.max(0, y)) / (S.cw * S.ch); return cover > 0.6 && k < 3;
  }
  draw = () => {
    if (fingers && pic && cost > SLOW && onTheWay() && (slide() || performance.now() - rested < 150 + 2.5 * cost)) return;
    const t = performance.now(); drawAll(); rested = performance.now(); cost = Math.max(rested - t, cost * 0.7 + (rested - t) * 0.3); pic = { s: S.s, vx: S.vx, vy: S.vy }; if (cv.style.transform) cv.style.transform = '';
  };
  requestDraw = () => {   // a running machine asks for a picture all the time: half of the time stays free for the fingers
    if (drawQueued) return; drawQueued = true; const go = () => requestAnimationFrame(() => { drawQueued = false; draw(); }), w = fingers && pic && cost > SLOW ? rested + Math.min(cost, 250) - performance.now() : 0; if (w > 3) setTimeout(go, w); else go();
  };
  goTo = (t, ms = 450) => { if (fingers && cost > SLOW) { till = performance.now() + ms + 80; setTimeout(requestDraw, ms + 90); } go0(t, ms); };
  onViewChanged = () => { if (till) { till = 0; requestDraw(); } };
  const dots = () => (small || fingers ? Math.min(2, devicePixelRatio || 1) : devicePixelRatio || 1);
  resize = () => {
    const r = stage.getBoundingClientRect(), d = dots(), w = Math.round(r.width * d), h = Math.round(r.height * d);
    if (cv.width === w && cv.height === h && S.cw === r.width && S.ch === r.height && S.dpr === d) { root.style.setProperty('--panelh', (!panel || panel.hidden ? 0 : panel.offsetHeight) + 'px'); requestDraw(); return; }
    size0(); if (S.dpr !== d) { S.dpr = d; cv.width = w; cv.height = h; } pic = null; if (cv.style.transform) cv.style.transform = '';
  };

  /* -------------------------------------------------------------- the free part of a small screen, and views that fit into it */
  function room() {
    const top = barFoot(), r = { x: 6, y: top, w: S.cw - 12, h: S.ch - top - 6 }, side = root.classList.contains('side'), C = [info, panel, calc].filter((c) => c && !c.hidden);
    if (!C.length) r.h -= 44; for (const c of C) if (side && !(c === info && calc && !calc.hidden)) { r.x = Math.max(r.x, c.offsetLeft + c.offsetWidth + 8); r.w = S.cw - r.x - 6; } else r.h = Math.min(r.h, c.offsetTop - top - 6); return r;
  }
  if (typeof fitFree === 'function') { const f = freeRect; freeRect = () => (small ? room() : f()); }
  else {
    const fit = (x, y, w, h, m) => { const r = room(), s = Math.min(r.w / (w * m), r.h / (h * m)); return { s, vx: x + w / 2 - (r.x + r.w / 2) / s, vy: y + h / 2 - (r.y + r.h / 2) / s }; }, f = fitRect, a = wholeRect;
    fitRect = (x, y, w, h, m = 1.12) => (small ? fit(x, y, w, h, m) : f(x, y, w, h, m)); wholeRect = () => (small ? fit(-40, -40, MC.top.L.w + 80 + tableW(), MC.top.L.h + 80, 1.01) : a());
  }
  let whole = null; const near = (a, b) => a && b && Math.abs(a.s / b.s - 1) < 0.02 && Math.hypot(a.vx - b.vx, a.vy - b.vy) * b.s < 6, isWhole = () => near(S, whole);
  /* do something that changes the room there is; a board that was seen as a whole stays so, and what was
     in the middle of the free part comes to the middle of the new one */
  function change(f) {
    whole = wholeRect(); const w = isWhole(), a = room(); f(); flag(); resize(); whole = wholeRect(); const b = room(), dx = a.x + a.w / 2 - b.x - b.w / 2, dy = a.y + a.h / 2 - b.y - b.h / 2;
    if (w) goTo(whole, 250); else if (Math.abs(dx) + Math.abs(dy) > 2) goTo({ s: S.s, vx: S.vx + dx / S.s, vy: S.vy + dy / S.s }, 250);
  }

  /* -------------------------------------------------------------- fingers on the board */
  const F = new Map(); let two = false, far = false, again = false, t0 = 0, at0 = null, trail = [], fling = 0, last = null;
  const here = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const mid = () => { const [a, b] = F.values(); return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)) } : { x: a.x, y: a.y, d: 0 }; };
  const least = () => Math.min(minScale(), wholeRect().s * 0.8), scale = (s) => Math.min(40, Math.max(least(), s)), wide = () => MC.top.L.w + (typeof ASIDE !== 'undefined' ? (ASIDE ? 76 + ASIDE.w : 0) : TGAP + TW);
  function keep() { const r = small ? room() : { x: 0, y: 0, w: S.cw, h: S.ch }, cx = S.vx + (r.x + r.w / 2) / S.s, cy = S.vy + (r.y + r.h / 2) / S.s; S.vx += Math.min(wide(), Math.max(0, cx)) - cx; S.vy += Math.min(MC.top.L.h, Math.max(0, cy)) - cy; }   // the board cannot get lost off the screen
  const look = () => { if (pic && cost > SLOW) draw(); else requestDraw(); }, settle = () => { moving = false; requestDraw(); };
  function down(e) {
    if (e.pointerType !== 'touch' || e.target !== cv) return; e.stopPropagation(); fingers = true; hint(false); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* already gone */ }
    cancelAnimationFrame(anim); cancelAnimationFrame(fling); till = 0; if (F.size > 1) return;
    F.set(e.pointerId, here(e)); if (F.size === 1) { two = far = false; t0 = e.timeStamp; at0 = mid(); if (moving) far = 'stop'; again = !!last && e.timeStamp - last.t < 330 && Math.hypot(at0.x - last.x, at0.y - last.y) < 40; if (again) { clearTimeout(last.id); last = null; } } else { two = true; if (far !== true) at0 = mid(); } trail = [];
  }
  function move(e) {
    if (e.pointerType !== 'touch') return; const p = F.get(e.pointerId); if (!p) return; e.stopPropagation(); const a = mid(); Object.assign(p, here(e)); const b = mid();
    if (far !== true) { if (Math.hypot(b.x - at0.x, b.y - at0.y) < 9 && Math.abs(b.d - at0.d) < 9) return; far = true; if (!a.d === !at0.d) Object.assign(a, at0); }   // a finger that only trembles is still a tap
    moving = true; const wx = S.vx + a.x / S.s, wy = S.vy + a.y / S.s; if (a.d && b.d) S.s = scale(S.s * b.d / a.d); S.vx = wx - b.x / S.s; S.vy = wy - b.y / S.s; keep();
    trail.push({ t: e.timeStamp, x: b.x, y: b.y }); while (trail.length > 2 && e.timeStamp - trail[0].t > 90) trail.shift(); look();
  }
  function up(e) {
    if (e.pointerType !== 'touch' || !F.delete(e.pointerId)) return; e.stopPropagation(); if (F.size) { trail = []; return; }
    if (e.type === 'pointercancel') { settle(); return; }
    if (far !== true) { if (far === 'stop') { settle(); return; } if (e.timeStamp - t0 > 600) return; if (two) step(at0, 1 / 2.4); else tapped(at0, e.timeStamp); return; }
    const p = trail[0], q = trail[trail.length - 1]; if (!q || q === p || e.timeStamp - q.t > 60 || matchMedia('(prefers-reduced-motion: reduce)').matches) { settle(); return; }
    let vx = (q.x - p.x) / (q.t - p.t || 1), vy = (q.y - p.y) / (q.t - p.t || 1), was = performance.now(); const v = Math.hypot(vx, vy); if (v < 0.2) { settle(); return; } if (v > 4) { vx *= 4 / v; vy *= 4 / v; }
    const glide = (now) => { const dt = Math.min(50, now - was); was = now; S.vx -= vx * dt / S.s; S.vy -= vy * dt / S.s; keep(); const f = Math.exp(-dt / 300); vx *= f; vy *= f; if (Math.hypot(vx, vy) < 0.03) { settle(); return; } look(); fling = requestAnimationFrame(glide); }; fling = requestAnimationFrame(glide);
  }
  stage.addEventListener('pointerdown', down, true); stage.addEventListener('pointermove', move, true); stage.addEventListener('pointerup', up, true); stage.addEventListener('pointercancel', up, true);
  for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (e) => e.preventDefault());   // an iPhone would zoom the whole page
  const step = (p, f) => { const s = scale(S.s * f); goTo({ s, vx: S.vx + p.x / S.s - p.x / s, vy: S.vy + p.y / S.s - p.y / s }, 260); };
  /* a tap: a key or a switch works at once if it is big enough to be meant; anything else waits a moment for a second tap */
  function tapped(p, t) {
    const h = hitAt(S.vx + p.x / S.s, S.vy + p.y / S.s), q = h.prim; if (bar.classList.contains('open')) { menu(false); return; }
    if (q && ['KEY', 'SWITCH', 'STEPBTN', 'RUNSW'].includes(q.obj.kind) && Math.min(q.w, q.h) * S.s >= 13) { last = null; tap(p.x, p.y); return; }
    if (again) { step(p, 2.4); return; }
    if (last) clearTimeout(last.id); last = { t, x: p.x, y: p.y, id: setTimeout(() => { last = null; into(h, p); }, 310) };
  }
  /* one level in: the biggest block under the finger that is not yet filling the screen */
  function into({ I, prim }, p) {
    const solid = prim && (prim.kind === 'gate' || prim.kind === 'part'), box = (x) => (x === prim ? fitRect(prim.ax - 10, prim.ay - 10, prim.w + 20, prim.h + 24, 1.6) : fitRect(x.ax, x.ay, x.L.w, x.L.h)), all = chainOf(I).slice(1).concat(solid ? [prim] : []), to = all.find((x) => box(x).s > S.s * 1.3) || (solid ? prim : null);
    if (!to) { if (info.hidden && I !== MC.top) { focusI = I; showInfo(I); } else info.hidden = true; return; }
    if (box(to).s > S.s * 10) { focusI = I; showInfo(I); step(p, 3); return; }   // from a memory to one gate in it is too far for one step
    pinnedNet = to === prim && prim.kind === 'gate' ? prim.g.outIdx : -1; focusI = to === prim ? I : to; showInfo(focusI, to === prim ? prim.obj : undefined); goTo(box(to));
  }

  /* -------------------------------------------------------------- the small screen: one row of buttons, a small panel, a small card */
  const more = H('button', { type: 'button', id: 'moreB', 'aria-expanded': 'false', title: 'More places to go, and what to show' }, null, 'More ▾'); $('#inB').after(more);
  function menu(on) { bar.classList.toggle('open', on); more.setAttribute('aria-expanded', String(on)); more.textContent = on ? 'Close ▴' : 'More ▾'; }
  more.addEventListener('click', () => menu(!bar.classList.contains('open')));
  bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!small || !b || b === more) return; hint(false); if (!b.classList.contains('tog')) menu(false); if (!b.classList.contains('tog') && !['inB', 'outB'].includes(b.id)) info.hidden = true; }, true);   // before the button does its work, so that the view fits what is left free
  $('#fitB').addEventListener('click', () => { if (small) { info.hidden = true; goTo(wholeRect()); } });
  { const z = zoomTo; zoomTo = (I) => { if (!small) { z(I); return; } focusI = I; if (I === MC.top) { info.hidden = true; goTo(wholeRect()); return; } showInfo(I); goTo(fitRect(I.ax, I.ay, I.L.w, I.L.h)); }; }
  { const s = showInfo; showInfo = (I, prim) => { s(I, prim); info.classList.remove('full'); const f = info.querySelector('.fold'), b = H('button', { cls: 'fold about', type: 'button', 'aria-expanded': 'false' }, null, 'more ▴'); f.after(b); if (small) { f.textContent = '✕'; f.setAttribute('aria-label', 'Close'); }
    b.addEventListener('click', () => { const on = info.classList.toggle('full'); b.textContent = on ? 'less ▾' : 'more ▴'; b.setAttribute('aria-expanded', String(on)); }); }; }
  if (panel) {
    const h = $('#hideF'), b = H('button', { cls: 'hide', type: 'button', id: 'moreP', 'aria-expanded': 'false' }, null, 'more ▴'), p = showPanel; h.before(b);
    b.addEventListener('click', () => change(() => { const on = panel.classList.toggle('full'); b.textContent = on ? 'less ▾' : 'more ▴'; b.setAttribute('aria-expanded', String(on)); panel.scrollTop = 0; }));
    showPanel = (on) => { if (small) change(() => p(on)); else p(on); };
  }
  /* the pocket calculator: on a small screen it takes the lower part (or the left one) and leaves the board the rest.  Its
     speed buttons and the button that puts it away move into its top row */
  const row = calc && H('div', { cls: 'crow' }), casing = calc && calc.querySelector('.case'); let dressed = false;
  function dress() {
    if (!calc || dressed === small) return; dressed = small; const ctl = $('.ctl'), hide = $('#hideF'), n = $('#note'), sw = $('.swrow'), bench = $('#bench');
    if (small) { row.append(ctl, hide); casing.prepend(row); $('.bezel').after(sw); calc.append(n); } else { $('.bh').append(hide); bench.append($('#st')); $('.bh').after(ctl); bench.append(n); $('.deck').prepend(sw); row.remove(); }
  }
  let show0 = null; if (calc) { const s = show0 = showCalc; showCalc = (on) => { if (small && calc.hidden === on) change(() => s(on)); else s(on); }; }
  const flag = () => { stage.classList.toggle('calcd', !!calc && !calc.hidden); if (calc) root.style.setProperty('--calch', calc.offsetHeight + 'px'); stage.classList.toggle('carded', !info.hidden); stage.classList.toggle('left', !info.hidden || !!(panel && !panel.hidden)); }; new MutationObserver(flag).observe(info, { attributes: true, attributeFilter: ['hidden'] }); for (const p of [panel, calc]) if (p) new MutationObserver(flag).observe(p, { attributes: true, attributeFilter: ['hidden'] }); flag();
  /* a line that says what fingers do, until the first of them comes */
  let tip = null; function hint(on) { if (on && !tip) { tip = H('div', { cls: 'tip' }, stage); H('b', {}, tip, 'Pinch to zoom, drag to move'); H('span', {}, tip, 'Tap a block to go to it, tap twice to zoom in'); setTimeout(() => hint(false), 8000); } else if (!on && tip) { const t = tip; tip = null; t.classList.add('gone'); setTimeout(() => t.remove(), 400); } }

  function shape() {   // which layout, whenever the window changes
    const was = small; small = SMALL.matches; root.classList.toggle('small', small); root.classList.toggle('side', small && innerWidth > innerHeight); const w = isWhole(), cx = S.vx + S.cw / S.s / 2, cy = S.vy + S.ch / S.s / 2;
    dress(); if (small && !was) { info.hidden = true; if (calc) show0(innerHeight > innerWidth); } if (!small) menu(false); flag(); const cw = S.cw, ch = S.ch; resize(); const all = wholeRect(); cancelAnimationFrame(anim);
    if (w || (small && !was)) Object.assign(S, all); else if (cw !== S.cw || ch !== S.ch) { S.vx = cx - S.cw / S.s / 2; S.vy = cy - S.ch / S.s / 2; } whole = all; requestDraw();
  }
  whole = wholeRect(); shape(); let wh = innerWidth + 'x' + innerHeight; new ResizeObserver(() => { const n = innerWidth + 'x' + innerHeight; if (n !== wh) { wh = n; shape(); } else resize(); }).observe(stage); SMALL.addEventListener('change', shape);
  if (small || fingers) hint(true);
}
