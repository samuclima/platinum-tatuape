// Touch screens: the pinned sections (the words opening onto the video, the floors, the statement, the apartments) rest
// at each step. A flick used to fly through several steps and stop halfway through one, so the page looked shifted.
// Invisible markers at each resting place + `scroll-snap-type: y proximity` on the page (html.snap, see home.css):
// the scroll settles on a step when it ends near one, and the free-flowing parts (info, contact, footer) scroll as before.
// The resting places are the same the section scripts in home.js use for their buttons.
const coarse = matchMedia('(pointer: coarse)'), touch = { get matches() { return coarse.matches || /[?&]snap=1/.test(location.search); } };   // ?snap=1: try it with a mouse
const $ = id => document.getElementById(id);

function marks(sec, tops) {
  sec.querySelectorAll(':scope > .snap-at').forEach(m => m.remove());
  for (const t of tops) {
    const m = document.createElement('i'); m.className = 'snap-at'; m.setAttribute('aria-hidden', 'true');
    m.style.top = Math.round(t) + 'px'; sec.append(m);
  }
}

function place() {
  document.documentElement.classList.toggle('snap', touch.matches);
  if (!touch.matches) { document.querySelectorAll('.snap-at').forEach(m => m.remove()); return; }
  // the pins' height at load (address bar shown); a height-only resize (the bar hiding) does not move the markers
  const feel = $('feel'), pin = feel?.querySelector('.pin');
  if (feel && pin) { const run = feel.offsetHeight - pin.offsetHeight; marks(feel, [0, run * 0.6]); }   // closed words · the picture open
  const stack = $('stack'), mag = $('mag');
  if (stack && mag) {                                                       // each floor resting in the middle of its step
    const range = stack.offsetHeight - mag.offsetHeight, last = 2, over = Math.max(0, mag.offsetHeight - (pin?.offsetHeight || innerHeight));
    marks(stack, [0, 1, 2].map(k => Math.max(range * k / last, k === 0 ? Math.min(over, range * 0.08) : 0)));
  }
  const say = $('say'), sayIn = say?.querySelector('.say-in');
  if (say && sayIn) marks(say, [(say.offsetHeight - sayIn.offsetHeight) * 0.92]);   // the sentence fully written
  const units = $('units'), uPin = units?.querySelector('.units-pin');
  if (units && uPin) { const n = units.querySelectorAll('.unit').length, run = units.offsetHeight - uPin.offsetHeight;
    marks(units, Array.from({ length: n }, (_, i) => run * i / Math.max(1, n - 1) + 1)); }   // each apartment
}

let t = 0;
const later = () => { clearTimeout(t); t = setTimeout(place, 200); };
coarse.addEventListener?.('change', place);
addEventListener('resize', () => { if (Math.abs(innerWidth - (later.w || 0)) > 1) { later.w = innerWidth; later(); } });   // width only: not the address bar
addEventListener('load', place);
later.w = innerWidth;
place();
