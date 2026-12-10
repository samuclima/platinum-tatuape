// The corretor's video of the decorated 93 m², bottom-left (#vpop). Closed: a tiny muted loop at half speed.
// Hover (mouse) grows it into the full video and tries sound; leaving shrinks it back. A click / tap / Enter opens it
// "pinned" with sound until ✕, Esc or a click outside. Browsers block sound without a click, so a hover-open may
// start muted: the speaker button then pulses and a click anywhere on the video turns the sound on.
const box = document.getElementById('vpop');
if (box) {
  document.body.append(box);   // out of .ct-bg's stacking context, above the fixed hero
  const dim = document.createElement('div'); dim.className = 'vpop-dim'; dim.setAttribute('aria-hidden', 'true'); box.before(dim);
  const hit = document.getElementById('vpopHit'), snd = document.getElementById('vpopSnd'), x = document.getElementById('vpopX');
  const mini = box.querySelector('.vpop-mini'), full = box.querySelector('.vpop-full'), bar = box.querySelector('.vpop-bar');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  let open = false, pinned = false, leaveT = 0;

  // the closed loop: slow, and only while on screen / the tab is visible
  mini.playbackRate = mini.defaultPlaybackRate = 0.5;
  mini.addEventListener('loadedmetadata', () => { mini.playbackRate = 0.5; });
  const playMini = () => { if (!open && !document.hidden && !reduce) mini.play().catch(() => {}); };
  playMini();
  document.addEventListener('visibilitychange', () => (document.hidden ? (mini.pause(), full.pause()) : playMini()));

  const setMuted = m => { full.muted = m; box.classList.toggle('muted', m); snd.setAttribute('aria-label', m ? 'Ativar som' : 'Desativar som'); };
  async function play(withSound) {
    if (!full.src) full.src = full.dataset.src;
    setMuted(!withSound);
    try { await full.play(); }
    catch { setMuted(true); full.play().catch(() => {}); }   // no gesture yet: play muted, the speaker asks for a click
  }
  function show(pin) {
    clearTimeout(leaveT);
    if (pin) { pinned = true; dim.classList.add('on'); }
    if (open) { if (pin && full.muted) setMuted(false), full.play().catch(() => {}); return; }
    open = true; box.classList.add('open'); hit.setAttribute('aria-expanded', 'true');
    mini.pause();
    play(true);
  }
  function hide() {
    if (!open) return;
    open = pinned = false; box.classList.remove('open'); dim.classList.remove('on'); hit.setAttribute('aria-expanded', 'false');
    full.pause();
    playMini();
  }

  hit.addEventListener('click', () => show(true));
  if (hover) {
    box.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { clearTimeout(leaveT); leaveT = setTimeout(() => show(false), 140); } });
    box.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { clearTimeout(leaveT); if (!pinned) leaveT = setTimeout(hide, 350); } });
  }
  snd.addEventListener('click', e => { e.stopPropagation(); pinned = true; dim.classList.add('on'); setMuted(!full.muted); if (full.paused) full.play().catch(() => {}); });
  x.addEventListener('click', e => { e.stopPropagation(); hide(); hit.focus({ preventScroll: true }); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && open) hide(); });
  document.addEventListener('pointerdown', e => { if (open && !box.contains(e.target)) hide(); });

  full.addEventListener('timeupdate', () => bar.style.setProperty('--t', full.duration ? full.currentTime / full.duration : 0));
  full.addEventListener('ended', () => { full.currentTime = 0; hide(); });

  // a tour (html.walking) or the contact block on screen: close it; the cookie banner (also bottom-left): sit above it
  new MutationObserver(() => { if (document.documentElement.classList.contains('walking')) hide(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  const sec = document.getElementById('contato');
  if (sec) new IntersectionObserver(es => es.forEach(e => { box.classList.toggle('off', e.isIntersecting); if (e.isIntersecting && !pinned) hide(); }),
    { rootMargin: '-30% 0px -30% 0px' }).observe(sec);
  // after each scroll, if a button or link sits under the closed video, tuck it aside (a sliver stays at the edge)
  let tuckT = 0;
  const tuck = () => {
    if (open) return;
    // where it sits untucked (offset* ignore the slide); anything clickable under it counts, whole-card buttons too
    // (the apartment slides and the visit panel keep their text and button at the bottom left)
    const L = box.offsetLeft, T = box.offsetTop, W = box.offsetWidth, H = box.offsetHeight;
    let under = false;
    box.style.visibility = 'hidden';
    for (const fx of [.2, .5, .8]) for (const fy of [.15, .5, .85]) {
      const c = document.elementFromPoint(L + W * fx, T + H * fy)?.closest('a, button, input, select, [role="button"], [role="tab"]');
      if (c && !c.closest('.wa-fab')) { under = true; break; }
    }
    box.style.visibility = '';
    box.classList.toggle('tuck', under);
  };
  addEventListener('scroll', () => { clearTimeout(tuckT); tuckT = setTimeout(tuck, 180); }, { passive: true });
  setTimeout(tuck, 2500);

  const lift = () => { const b = document.querySelector('.ptc'); box.style.setProperty('--ptc', b ? b.offsetHeight + 12 + 'px' : '0px'); };
  new MutationObserver(lift).observe(document.body, { childList: true });
  addEventListener('resize', lift);
  lift();
}
