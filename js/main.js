/* ===========================================================================
   Wiring.

   The engine knows nothing about this file; everything here attaches to it
   from outside. That is the seam an audio or replay module uses later:

     window.deck.on('change', fn)   react to where we are
     window.deck.goto(n)            drive the deck from somewhere else
     window.deck.bind(id, fn)       feed a live number into the markup
   =========================================================================== */

import { Deck } from './engine.js';
import { bindKeys, toggleFullscreen } from './keys.js';
import { Elapsed, tick } from './clock.js';
import { createChannel } from './sync.js';
import { load } from './data.js';
import { drawFigures } from './figures/registry.js';
import { Polyphony } from './audio.js';
import { timeline } from './timeline.js';
import { paintPages } from './paper.js';
import { Finale } from './finale.js';
import { Bread } from './bread.js';
import { applyLength } from './version.js';

const stage = document.getElementById('stage');

// ?minutes=10 leaves out the slides marked data-cut="10"; before the engine counts.
applyLength(stage);

const deck = new Deck(stage);

// hook: the single global the rest of the system talks to.
window.deck = deck;

// Every slide is a page of an old book, each one a little different.
paintPages(deck.slides, deck.state.index);

/* --- figures ---------------------------------------------------------------
   Each region is drawn once, lazily, the first time its slide comes up. The
   table of which figure goes where lives in figures/registry.js, because the
   presenter window draws from the same table into its preview. */

async function drawFiguresFor(slideId) {
  await drawFigures(stage, slideId);
  // A figure drawn after its slide is already up has to catch up on steps.
  applySteps();
}

/* Steps declared inside a figure's SVG are toggled by the engine on render,
   but a lazily drawn figure misses that pass. Re-apply for the current slide. */
function applySteps() {
  const { stepIndex } = deck.state;
  deck.slide.querySelectorAll('[data-step]').forEach((el) => {
    el.classList.toggle('is-shown', Number(el.dataset.step) <= stepIndex);
  });
}

/* --- chrome ---------------------------------------------------------------- */

const elapsed = new Elapsed();
const clockEl = document.getElementById('clock');
const blankEl = document.getElementById('blank');
const hintEl = document.getElementById('keyhint');

tick(clockEl, elapsed);

const state = {
  clock: false,     // off by default, per the brief
  blank: false,
};

function setTheme(name) {
  document.documentElement.dataset.theme = name;
  channel.post({ type: 'theme', name });
}

// index.html?theme=night opens straight into the dark variant, for a room that
// is already dim. D still toggles it from there.
if (new URLSearchParams(location.search).get('theme') === 'night') {
  document.documentElement.dataset.theme = 'night';
}

/* --- presenter sync --------------------------------------------------------- */

let presenterWindow = null;

const channel = createChannel((msg) => {
  if (msg.type === 'hello') publish();
  if (msg.type === 'command') {
    const { name, args } = msg;
    if (name === 'next') advance(() => deck.next());
    if (name === 'prev') advance(() => deck.prev());
    if (name === 'goto') advance(() => deck.goto(args.index, args));
  }
});

function publish() {
  channel.post({
    type: 'state',
    ...deck.state,
    startedAt: elapsed.startedAt,
    theme: document.documentElement.dataset.theme,
  });
}

/* --- sound ------------------------------------------------------------------
   Slide 4 plays two sessions together (audio.js),
   starting when the slide arrives and stopping when it is left. S plays or
   stops it by hand. Browsers keep audio off until the page is touched, so the
   first key or click anywhere in this window unlocks it — before the key's
   own action runs, so the key that brings slide 4 up can also start it.

   hook: any slide can have sound the same way — a timeline and a play(). */

const SOUND_SLIDE = 's4';
const poly = new Polyphony();

/* The last piece (finale.js): it starts as its slide arrives; S stops or
   restarts it, M mutes it. */
const FINALE_SLIDE = 's16';
const finaleSlide = document.getElementById(FINALE_SLIDE);
const finale = finaleSlide ? new Finale(finaleSlide, deck.slides.indexOf(finaleSlide)) : null;
// hook: window.piece is the player, once it exists (see finale.js)
Object.defineProperty(window, 'piece', { get: () => finale?.player ?? null });

// When the piece has played to its end and its last bells have rung out, the
// deck goes on to the next slide by itself (THANK YOU). Only a piece that
// ends on its own does this: S stops it without moving on.
finale?.ready.then((player) => player.on('end', () => {
  if (deck.state.id === FINALE_SLIDE) deck.next();
}));

/* The bread slide's schedule, played in strict time (bread.js): it starts
   as the slide arrives, like s4. */
const BREAD_SLIDE = 's3b';
const breadSlide = document.getElementById(BREAD_SLIDE);
const bread = breadSlide ? new Bread(breadSlide) : null;

const unlock = () => { poly.unlock(); finale?.unlock(); bread?.unlock(); };
addEventListener('keydown', unlock, { capture: true });
addEventListener('pointerdown', unlock, { capture: true });

let piece = null;
load('polyphony').then((d) => { if (d) piece = timeline(d); });

// The playhead on slide 4's staves follows the audio clock.
poly.onProgress = (p) => {
  const head = document.querySelector('#region-score-scene .playhead');
  if (!head) return;
  if (p === null) { head.setAttribute('opacity', 0); return; }
  const x = Number(head.dataset.x0) + p * (Number(head.dataset.x1) - Number(head.dataset.x0));
  head.setAttribute('x1', x);
  head.setAttribute('x2', x);
  head.setAttribute('opacity', 1);
};

function toggleSound() {
  if (deck.state.id === FINALE_SLIDE) { finale?.toggle(); return; }
  if (deck.state.id === BREAD_SLIDE) {
    if (bread?.playing) bread.stop();
    else bread?.play();
    return;
  }
  if (deck.state.id !== SOUND_SLIDE || !piece) return;
  if (poly.playing) poly.stop();
  else poly.play(piece);
}

function toggleMute() {
  if (deck.state.id === FINALE_SLIDE) finale?.mute();
}

deck.on('change', (s) => {
  if (s.id === SOUND_SLIDE && piece && !poly.playing) poly.play(piece);
  if (s.id !== SOUND_SLIDE && poly.playing) poly.stop();
  if (s.id === BREAD_SLIDE && !bread?.playing) bread?.play();
  if (s.id !== BREAD_SLIDE && bread?.playing) bread.stop();
  if (s.id === FINALE_SLIDE) finale?.start();
  if (s.id !== FINALE_SLIDE && finale?.playing) finale.stop();
});

deck.on('change', (s) => {
  drawFiguresFor(s.id);
  // The key hint belongs to the title slide only, and only in rehearsal.
  hintEl.hidden = s.index !== 0;
  // The blank closing slide carries no chrome at all.
  clockEl.hidden = !state.clock || s.id === 's17';
  publish();
});

/* The clock starts on the first advance, not on load: opening the deck early
   to check the projector should not eat into the twenty minutes. */
function advance(fn) {
  elapsed.start();
  channel.post({ type: 'clock', startedAt: elapsed.startedAt });
  fn();
}

/* --- keys ------------------------------------------------------------------- */

bindKeys({
  sound: toggleSound,
  mute: toggleMute,
  next: () => advance(() => deck.next()),
  prev: () => advance(() => deck.prev()),
  first: () => deck.goto(0),
  last: () => deck.goto(deck.total - 1),
  fullscreen: toggleFullscreen,
  blank: () => {
    state.blank = !state.blank;
    blankEl.hidden = !state.blank;
  },
  night: () => {
    setTheme(document.documentElement.dataset.theme === 'night' ? 'day' : 'night');
  },
  clock: () => {
    state.clock = !state.clock;
    clockEl.hidden = !state.clock || deck.state.id === 's17';
  },
  presenter: () => {
    if (presenterWindow && !presenterWindow.closed) {
      presenterWindow.focus();
      return;
    }
    presenterWindow = open(`presenter.html${location.search}`, 'wwt-presenter', 'width=1200,height=800');
  },
});

/* --- live values ------------------------------------------------------------
   Slide 2's counter: minutes since my last prompt, read from the hook trace.
   The UserPromptSubmit hook in .claude/settings.json appends {t, event} to
   trace.jsonl, and the server hands it to us as a plain file, so we re-read it
   every two seconds and count up from the last prompt. The word after the
   number is bound too, so one minute reads "1 minute". */

let lastPrompt = null;

async function readTrace() {
  const res = await fetch('trace.jsonl', { cache: 'no-store' });
  const lines = (await res.text()).trim().split('\n');
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    try {
      const e = JSON.parse(lines[i]);
      if (e.event === 'UserPromptSubmit') { lastPrompt = e.t; return; }
    } catch { /* a line still being written; skip it */ }
  }
}

readTrace().catch(() => {});
setInterval(() => readTrace().catch(() => {}), 2000);

const minutesSincePrompt = () =>
  lastPrompt === null ? null : Math.floor((Date.now() / 1000 - lastPrompt) / 60);

deck.bind('minutes-since-prompt', () => minutesSincePrompt() ?? '[N]');
deck.bind('minutes-word', () => (minutesSincePrompt() === 1 ? 'minute' : 'minutes'));

/* --- catch up ---------------------------------------------------------------
   The engine emitted its first 'change' while it was being constructed, before
   any of the listeners above existed. Run that pass by hand once. This also
   covers a reload onto a deep hash such as #5.2. */

drawFiguresFor(deck.state.id);
hintEl.hidden = deck.state.index !== 0;
publish();
