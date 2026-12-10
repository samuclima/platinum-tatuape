// Touch screens: the pinned sections (the words opening onto the video, the floors, the statement, the apartments) rest
// at each step. A flick used to fly through several steps and stop halfway through one, so the page looked shifted.
// Invisible markers at each resting place + `scroll-snap-type: y proximity` on the page (html.snap, see home.css):
// the scroll settles on a step when it ends near one, and the free-flowing parts (info, contact, footer) scroll as before.
// The resting places are the same the section scripts in home.js use for their buttons.
const coarse = matchMedia('(pointer: coarse)'), touch = { get matches() { return coarse.matches || /[?&]snap=1/.test(location.search); } };   // ?snap=1: try it with a mouse
const $ = id => document.getElementById(id);

function marks(sec, tops) {                                  // the markers already there are moved, not replaced: a snap holding on to one follows it
  const ms = [...sec.querySelectorAll(':scope > .snap-at')];
  ms.slice(tops.length).forEach(m => m.remove());
  tops.forEach((t, i) => {
    let m = ms[i];
    if (!m) { m = document.createElement('i'); m.className = 'snap-at'; m.setAttribute('aria-hidden', 'true'); sec.append(m); }
    m.style.top = Math.round(t) + 'px';
  });
}

function place() {
  document.documentElement.classList.toggle('snap', touch.matches);
  if (!touch.matches) { document.querySelectorAll('.snap-at').forEach(m => m.remove()); return; }
  // the pins follow the visible height (100dvh), so the resting places move when the address bar shows / hides: re-placed on every resize
  const feel = $('feel'), pin = feel?.querySelector('.pin');
  if (feel && pin) { const run = feel.offsetHeight - pin.offsetHeight; marks(feel, [0, run * 0.6]); }   // closed words · the picture open
  const stack = $('stack'), mag = $('mag');
  if (stack && mag) {                                                       // each floor resting in the middle of its step
    const range = stack.offsetHeight - mag.offsetHeight, last = 2, over = Math.max(0, mag.offsetHeight - (pin?.offsetHeight || innerHeight));
    marks(stack, [0, 1, 1.9].map(k => Math.max(range * k / last, k === 0 ? Math.min(over, range * 0.08) : 0)));   // (the last one a little before the end: restAt in home.js)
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
addEventListener('resize', later);   // width and height: with the bar hidden the panels are taller and each step ends sooner
addEventListener('load', place);
place();
