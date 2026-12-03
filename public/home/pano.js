// Street-view style visit of one apartment for the home page's plan cards. No library: the six baked faces of each
// point (tools/bake_pano.mjs → home/pano/<apt>/) form a CSS 3D cube around the viewer. Drag to look around, wheel to
// zoom, arrows on the floor (and the room names below) move to the next point with a zoom-and-blend.
//   const v = await pano(element, { base: 'home/pano/61/', onReady })      v.destroy()
//
// Conventions (same as the bake): faces f = −Z, r = +X, b = +Z, l = −X, u = up, d = down of the three.js world;
// CSS has y pointing down, so a world point (x, y, z) sits at CSS (x, −y, z). The view is
// translateZ(P) rotateX(pitch) rotateY(−yaw) – yaw > 0 turns left, pitch > 0 looks up.
const FACE_T = { f: '', r: 'rotateY(-90deg) ', b: 'rotateY(180deg) ', l: 'rotateY(90deg) ', u: 'rotateX(-90deg) ', d: 'rotateX(90deg) ' };
const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export async function pano(el, { base, onReady } = {}) {
  const data = await (await fetch(new URL('pano.json', new URL(base, document.baseURI)))).json();
  const S = data.face, H = S / 2, PX = 150;                       // PX: CSS px per metre for the floor arrows (inside the cube)
  el.classList.add('pv');
  el.innerHTML = '<div class="pv-cam"></div><div class="pv-hots"></div><nav class="pv-rooms" aria-label="Ambientes"></nav>';
  const cam = el.querySelector('.pv-cam'), hotsEl = el.querySelector('.pv-hots'), nav = el.querySelector('.pv-rooms');
  let hots = [], lastAct = performance.now(), overUI = false;
  const map = data.plan ? planMap(el, data, i => go(i)) : null;
  let yaw = 0, pitch = -0.06, fov = 146, vf = 80, P = 600, cur = -1, cube = null, busy = false, dead = false, intro = 0, trans = 0;   // fov: horizontal (°), vf: the vertical it gives
  const url = (i, f) => new URL(`${i}_${f}.jpg`, new URL(base, document.baseURI)).href;

  const view = () => { placeHots(); cam.style.transform = `translateZ(${P.toFixed(1)}px) rotateX(${pitch.toFixed(4)}rad) rotateY(${(-yaw).toFixed(4)}rad)`; map?.look(yaw, 2 * Math.atan(Math.tan(vf * Math.PI / 360) * w2h()) * 180 / Math.PI); };
  const w2h = () => Math.max(el.clientWidth, 1) / Math.max(el.clientHeight, 1);
  // zoom is set by the horizontal angle (very wide by default, 146°: the rooms read bigger), capped at 128° vertically (tall phone screens)
  const fit = () => {
    const w = Math.max(el.clientWidth, 1), h = Math.max(el.clientHeight, 1);
    vf = Math.min(128, 2 * Math.atan(Math.tan(Math.min(fov, 170) * Math.PI / 360) * h / w) * 180 / Math.PI);
    P = h / 2 / Math.tan(vf * Math.PI / 360); el.style.perspective = P.toFixed(1) + 'px'; view();
  };
  const ro = new ResizeObserver(fit); ro.observe(el);

  // one point's cube (+ its floor arrows), resolved once all six faces are decoded
  async function build(i) {
    const c = document.createElement('div'); c.className = 'pv-cube';
    const imgs = Object.keys(FACE_T).map(f => {
      const im = new Image(); im.className = 'pv-face'; im.alt = ''; im.draggable = false; im.decoding = 'async'; im.src = url(i, f);
      im.style.cssText = `width:${S}px;height:${S}px;margin:${-H}px 0 0 ${-H}px;transform:${FACE_T[f]}translateZ(${-H}px) scale(1.004)`;
      c.appendChild(im); return im;
    });
    // one button per doorway: links leaving in about the same direction share it. It is named after the room you SEE through
    // that door (the one whose straight-line bearing is closest to the doorway's), not the nearest by walking – from the living
    // room the hall door shows Banho 02, though the Closet is a shorter walk. The other rooms behind it come along as chips.
    const p = data.points[i], groups = [], dif = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    for (const l of [...p.links].sort((a, b) => a.len - b.len)) {
      const a = Math.atan2(l.dx, -l.dz), g = groups.find(g => dif(a, g.a) < 0.5);
      if (g) g.list.push(l); else groups.push({ a, dx: l.dx, dz: l.dz, list: [l] });
    }
    c._links = groups.map(g => {
      const seen = l => dif(Math.atan2(data.points[l.to].x - p.x, -(data.points[l.to].z - p.z)), g.a);
      const n0 = g.list[0], alt = g.list.filter(l => l.len <= n0.len + 2.5 && seen(l) < 0.35).sort((a, b) => seen(a) - seen(b))[0];
      const main = seen(n0) > 0.6 && alt ? alt : n0;   // renamed only when the nearest room is clearly off to the side and another, just past the door, is in front
      return { dx: g.dx, dz: g.dz, to: main.to, also: g.list.filter(l => l !== main).map(l => l.to) };
    });
    await Promise.all(imgs.map(im => im.decode().catch(() => {})));
    return c;
  }
  const prefetch = i => data.points[i].links.forEach(l => Object.keys(FACE_T).forEach(f => { const im = new Image(); im.src = url(l.to, f); }));

  // Google Street View style move: turn towards where you are going, then the camera glides forward THROUGH the current photo
  // (its cube slides back past you, so the picture stretches towards you) while it dissolves into the next photo, which settles
  // in from slightly behind. Only the old cube is ever half-transparent (two of them showed their face edges as squares).
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const tween = (dur, f) => new Promise(res => { const t0 = performance.now();
    const step = now => { if (dead) return res(); const t = Math.min(1, (now - t0) / dur); f(t); if (t < 1) trans = requestAnimationFrame(step); else res(); };
    trans = requestAnimationFrame(step); });
  async function go(i, first = false) {
    if (busy || i === cur || dead) return; busy = true; el.classList.add('moving'); lastAct = performance.now();
    const from = data.points[cur], to = data.points[i], link = from?.links.find(k => k.to === i);
    let dx = link ? link.dx : to.x - (from?.x ?? to.x), dz = link ? link.dz : to.z - (from?.z ?? to.z); const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const nextP = build(i);
    const old = cube;
    if (old && !first) {
      cancelAnimationFrame(intro); cancelAnimationFrame(trans);
      const y0 = yaw, dy = wrap(Math.atan2(-dx, -dz) - y0);           // 1) turn to face the way (skipped when already facing it)
      if (Math.abs(dy) > 0.12) await tween(Math.min(520, 180 + Math.abs(dy) * 260), t => { yaw = y0 + dy * ease(t); view(); });
    }
    const next = await nextP; if (dead) return;
    cam.prepend(next); cube = next; cur = i;
    [...nav.children].forEach(b => b.classList.toggle('on', +b.dataset.i === i));
    setHots(next._links);
    map?.at(i);
    if (old && !first) {                                              // 2) glide forward and dissolve into the next photo
      const T = H * 0.62, n0 = 0.38, mv = (el2, k) => { el2.style.transform = `translate3d(${(dx * k).toFixed(1)}px, 0, ${(dz * k).toFixed(1)}px)`; };
      old.style.transition = 'none'; mv(next, T * n0);
      await tween(720, t => { const e = ease(t), f = Math.min(1, Math.max(0, (t - 0.18) / 0.62));
        mv(old, -T * e); old.style.opacity = String(1 - f * f * (3 - 2 * f)); mv(next, T * n0 * (1 - e)); });
      old.remove(); next.style.transform = '';
    } else old?.remove();
    busy = false; el.classList.remove('moving'); lastAct = performance.now();
    prefetch(i);
  }

  // room names along the bottom: jump straight to a room – the best rooms first, the bathrooms last
  const RANK = [/estar/i, /^terraço$/i, /suíte/i, /closet/i, /adega/i, /dorm/i, /cozinha/i, /servi/i, /banho/i];
  const rank = n => { const k = RANK.findIndex(r => r.test(n)); return k < 0 ? RANK.length - 1.5 : k; };
  data.points.map((p, i) => [p, i]).sort((a, b) => rank(a[0].name) - rank(b[0].name) || a[0].name.localeCompare(b[0].name, 'pt', { numeric: true })).forEach(([p, i]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.textContent = p.name; b.addEventListener('click', () => go(i)); nav.appendChild(b); });

  // the way to the next rooms: flat round buttons pinned a little below the horizon in each doorway's direction (always facing
  // you, always the same size – easy to hit); one that is out of view waits at the left/right edge, its chevron pointing the way
  function setHots(links) {
    hotsEl.replaceChildren();
    const btn = (to, cls, html) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.innerHTML = html;
      b.setAttribute('aria-label', `Ir para ${data.points[to].name}`);
      b.addEventListener('click', e => { e.stopPropagation(); go(to); }); b.addEventListener('pointerdown', e => e.stopPropagation()); return b; };
    hots = (links || []).map(l => {
      const L = Math.hypot(l.dx, l.dz) || 1, w = document.createElement('div'); w.className = 'pv-hot';
      const go1 = btn(l.to, 'pv-go', `<i>${ARROW}</i><span>${data.points[l.to].name}</span>`); w.appendChild(go1);
      const also = [...l.also].sort((a, b) => rank(data.points[a].name) - rank(data.points[b].name)).slice(0, 3);
      if (also.length) { const m = document.createElement('div'); m.className = 'pv-more'; also.forEach(t => m.appendChild(btn(t, '', data.points[t].name))); w.appendChild(m); }
      hotsEl.appendChild(w); return { b: w, svg: go1.firstChild, hgt: 78, ux: l.dx / L, uz: l.dz / L, ty: Math.atan2(-l.dx, -l.dz) };
    });
    placeHots();
  }
  function placeHots() {
    if (!hots.length) return;
    const W = el.clientWidth, Hh = el.clientHeight, m = 56, dep = 0.5, cd = Math.cos(dep), sd = Math.sin(dep);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), side = { l: Hh * 0.42, r: Hh * 0.42 };
    const yMax = Hh - 150, yMin = Math.min(yMax, Hh * 0.5);   // low, on the floor: the room stays clear
    const mapEl = el.querySelector('.pv-map'), er = el.getBoundingClientRect(), mr = mapEl?.getBoundingClientRect();   // keep clear of the mini-map
    for (const h of hots) {
      const xr = cd * (h.ux * cy - h.uz * sy), zf = cd * (-h.ux * sy - h.uz * cy), zf2 = zf * cp - sd * sp, yu2 = -sd * cp - zf * sp;
      const rel = wrap(h.ty - yaw); let x, y, edge = false;
      if (zf2 > 0.12) { x = W / 2 + P * xr / zf2; y = Hh / 2 - P * yu2 / zf2; }
      if (x === undefined || x < m || x > W - m) {               // out of view: stacked at the side it is on
        edge = true; const k = rel > 0 ? 'l' : 'r'; x = k === 'l' ? m : W - m; y = side[k]; side[k] += h.hgt;
      } else { y = Math.max(yMin, Math.min(yMax, y));
        if (mr && mr.width && x > mr.left - er.left - 50 && x < mr.right - er.left + 50 && y > mr.top - er.top - h.hgt + 30 && y < mr.bottom - er.top + 40) y = mr.top - er.top > Hh / 2 ? mr.top - er.top - h.hgt + 30 : mr.bottom - er.top + 44; }   // map low: above it; map high: below it
      h.b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      h.b.classList.toggle('edge', edge); h.b.classList.toggle('l', edge && rel > 0); h.b.classList.toggle('r', edge && rel <= 0);
      h.svg.style.transform = `rotate(${(edge ? (rel > 0 ? -1 : 1) * Math.PI / 2 : -rel).toFixed(3)}rad)`;   // off view: a plain left/right chevron
    }
  }

  // drag to look, wheel to zoom
  let drag = null;
  el.addEventListener('pointerover', e => { overUI = !!e.target.closest('.pv-hot button, .pv-rooms, .pv-map'); });
  el.addEventListener('pointerleave', () => { overUI = false; });
  el.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') lastAct = performance.now(); });   // a moving mouse brings the buttons back
  el.addEventListener('pointerdown', e => { lastAct = performance.now(); if (e.target.closest('.pv-rooms')) return; cancelAnimationFrame(intro); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch }; el.setPointerCapture(e.pointerId); el.classList.add('drag'); });
  el.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const k = (vf * Math.PI / 180) / Math.max(el.clientHeight, 1);   // the image follows the finger
    yaw = drag.yaw + (e.clientX - drag.x) * k; pitch = Math.max(-1.35, Math.min(1.35, drag.pitch + (e.clientY - drag.y) * k)); view();
  });
  const up = e => { if (drag && e.pointerId === drag.id) { drag = null; el.classList.remove('drag'); lastAct = performance.now(); } };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', e => { e.preventDefault(); cancelAnimationFrame(intro); lastAct = performance.now(); fov = Math.max(60, Math.min(160, fov + Math.sign(e.deltaY) * 6)); fit(); }, { passive: false });

  // start in the living room, looking towards the terrace when there is one
  let start = data.points.findIndex(p => /estar/i.test(p.name)); if (start < 0) start = 0;
  const toTerrace = data.points[start].links.find(l => /^terraço$/i.test(data.points[l.to].name)) || data.points[start].links[0];
  if (toTerrace) yaw = Math.atan2(-toTerrace.dx, -toTerrace.dz);
  // opening: like dropping into Street View – looking down at the floor with an extra-wide angle, then the view lifts
  // up and opens into the room (a drag or the wheel takes over at once)
  const endFov = fov, endPitch = pitch, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!calm) { fov = 165; pitch = -1.3; }
  fit(); await go(start, true); onReady?.();
  if (!calm) {
    const t0 = performance.now(), D = 1900, ease = t => 1 - Math.pow(1 - t, 4), from = { fov, pitch, yaw }, turn = 0.35;   // + a slight turn while rising
    yaw -= turn; from.yaw = yaw;
    const step = now => {
      const t = Math.min(1, (now - t0) / D), e = ease(t);
      fov = from.fov + (endFov - from.fov) * e; pitch = from.pitch + (endPitch - from.pitch) * e; yaw = from.yaw + turn * e; fit();
      if (t < 1 && !dead) intro = requestAnimationFrame(step);
    };
    intro = requestAnimationFrame(step);
  }
  // standing still in a room: after a few quiet seconds the view turns slowly on its own (eases in; any touch stops it)
  let idle = 0, tPrev = performance.now();
  const drift = now => {
    if (dead) return; const dt = Math.min(0.1, (now - tPrev) / 1000); tPrev = now;
    const q = (now - lastAct - 3500) / 1800;
    const turning = !calm && q > 0 && !drag && !busy && !overUI && !document.hidden;
    if (turning) { yaw -= 0.07 * Math.min(1, q) * dt; view(); }
    if (turning !== el.classList.contains('idle')) el.classList.toggle('idle', turning);   // the buttons fade while the room turns
    idle = requestAnimationFrame(drift);
  };
  lastAct = performance.now() + (calm ? 0 : 1900); idle = requestAnimationFrame(drift);
  return { destroy() { dead = true; cancelAnimationFrame(idle); ro.disconnect(); el.replaceChildren(); el.classList.remove('pv'); } };
}

// line plan of the apartment (walls as thin strokes, window panes as hairlines), one dot per photo point – click a dot to
// go there; the current point carries a cone showing where you look. World x → right, z → down (same frame as the bake).
function planMap(el, data, onPick) {
  const { box: [x0, z0, x1, z1], walls, glass, rail = [] } = data.plan, w = x1 - x0, h = z1 - z0, NS = 'http://www.w3.org/2000/svg';
  const wrap = document.createElement('div'); wrap.className = 'pv-map';
  const r = a => `<rect x="${(a[0] - x0).toFixed(2)}" y="${(a[1] - z0).toFixed(2)}" width="${(a[2] - a[0]).toFixed(2)}" height="${(a[3] - a[1]).toFixed(2)}"/>`;
  wrap.innerHTML = `<svg viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}" aria-label="Planta">
    <g class="pv-map-glass">${glass.map(r).join('')}</g><g class="pv-map-rail">${rail.map(r).join('')}</g><g class="pv-map-walls">${walls.map(r).join('')}</g>
    <path class="pv-map-cone" d=""/><g class="pv-map-pts"></g></svg>`;
  const svg = wrap.firstElementChild, cone = svg.querySelector('.pv-map-cone'), pts = svg.querySelector('.pv-map-pts');
  const dots = data.points.map((p, i) => {
    const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'pv-map-pt'); g.setAttribute('transform', `translate(${(p.x - x0).toFixed(2)} ${(p.z - z0).toFixed(2)})`);
    g.innerHTML = `<title>${p.name}</title><circle class="hit" r="0.55"/><circle class="dot" r="0.2"/>`;
    g.addEventListener('click', e => { e.stopPropagation(); onPick(i); });
    g.addEventListener('pointerdown', e => e.stopPropagation());
    pts.appendChild(g); return g;
  });
  wrap.addEventListener('pointerdown', e => e.stopPropagation());
  el.appendChild(wrap);
  let cur = 0, yaw = 0, hf = 90;
  const draw = () => {
    const p = data.points[cur]; if (!p) return;
    const cx = p.x - x0, cz = p.z - z0, R = 1.6, half = Math.min(hf, 150) * Math.PI / 360;
    const pt = a => `${(cx - Math.sin(a) * R).toFixed(2)} ${(cz - Math.cos(a) * R).toFixed(2)}`;   // view direction = (−sin yaw, −cos yaw)
    cone.setAttribute('d', `M${cx.toFixed(2)} ${cz.toFixed(2)} L${pt(yaw - half)} A${R} ${R} 0 0 0 ${pt(yaw + half)} Z`);
  };
  return {
    at(i) { cur = i; dots.forEach((d, k) => d.classList.toggle('on', k === i)); pts.appendChild(dots[i]); draw(); },
    look(y, horizFov) { yaw = y; hf = horizFov; draw(); },
  };
}
