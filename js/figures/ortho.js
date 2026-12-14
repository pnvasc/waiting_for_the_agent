/* ===========================================================================
   The orthogonal-timelines slide: a sentence that turns.

   It begins as ordinary lines of text, running left to right along the
   clock. "a short time read on the clock" sits on a short rule: the clock's
   time, short. "long time" is set wide, drawn out. Then, after "waiting",
   the sentence stops running along the clock: it turns down the page, then
   right, then up, each part on its own hairline, at right angles to the
   last, and the last hairline carries on past the words and off the top of
   the page. The activities sprout timelines, and the timelines stretch.

   The words live in index.html, one <li> per part:
     <li>…</li>                   a line of text, under the one before
     <li data-rule="short">…</li> …on its own short rule
     <span class="long">…</span>  set wide, inside a line
     <li data-turn="down">…</li>  turns: down, right or up from where the
     <li data-turn="right">…</li> part before it ended
     <li data-turn="up">…</li>
   =========================================================================== */

import { svg, el, line, text, awaiting } from './svg.js';

const W = 1300;           // the slide's width inside its padding
const H = 700;
const F = 40;             // the type size, as the statements' .long
const LEAD = F * 1.32;    // between two lines
const GAP = F * 0.35;     // between the end of one part and the turn
const ASC = F * 0.72;     // how far capitals rise above the baseline
const DESC = F * 0.25;    // how far descenders fall below it
const TRACK = 0.42;       // "long time": extra space between its letters, in em
const TAIL = 900;         // how far the last timeline runs on past its words

function words(root, x, y, li, attrs = {}) {
  const t = text(root, x, y, '', { class: 'prose', ...attrs });
  for (const node of li.childNodes) {
    const span = el('tspan', {}, t);
    span.textContent = node.textContent.replace(/\s+/g, ' ');
    if (node.nodeType === 1 && node.classList.contains('long')) {
      span.setAttribute('letter-spacing', `${TRACK}em`);
      span.setAttribute('dx', F * TRACK * 0.6);   // so the word before does not join it
    }
  }
  return t;
}

export async function render(container) {
  const source = container.querySelector('ol.ortho');
  if (!source) return awaiting(container, 'no sentence in the markup');
  await document.fonts.ready;           // the words are measured

  container.querySelector('svg')?.remove();
  const root = svg(`0 0 ${W} ${H}`);
  container.appendChild(root);

  let y = F;                            // baseline of the next line
  let end = null;                       // where the last part ended: {x, y, dir}
  for (const li of source.querySelectorAll('li')) {
    const turn = li.dataset.turn;

    if (!turn) {                        // a line along the clock
      const t = words(root, 0, y, li);
      const w = t.getComputedTextLength();
      if (li.dataset.rule === 'short') line(root, 0, y + DESC + 4, w, y + DESC + 4, 'rule');
      end = { x: w, y, dir: 'right' };
      y += LEAD;
      continue;
    }

    // A turn: the text is written along its own hairline, starting at the
    // corner past where the last part ended.
    if (turn === 'down') {
      // reads top to bottom, the tops of the letters to the right
      const bx = end.x + GAP + DESC;
      const by = end.y - ASC;
      const t = words(root, bx, by, li, { transform: `rotate(90 ${bx} ${by})` });
      const w = t.getComputedTextLength();
      line(root, bx - DESC - 4, by, bx - DESC - 4, by + w, 'rule');
      end = { x: bx - DESC - 4, y: by + w, dir: 'down' };
    } else if (turn === 'right') {
      // on a baseline just below the corner
      const bx = end.x;
      const by = end.y + GAP + ASC;
      const t = words(root, bx, by, li);
      const w = t.getComputedTextLength();
      line(root, bx, by + DESC + 4, bx + w, by + DESC + 4, 'rule');
      end = { x: bx + w, y: by + DESC + 4, dir: 'right' };
    } else if (turn === 'up') {
      // reads bottom to top, the tops of the letters to the left
      const bx = end.x + GAP + ASC;
      const by = end.y;
      const t = words(root, bx, by, li, { transform: `rotate(-90 ${bx} ${by})` });
      const w = t.getComputedTextLength();
      // the hairline under it carries on, up and off the page
      line(root, bx + DESC + 4, by, bx + DESC + 4, by - w - TAIL, 'rule');
      end = { x: bx + DESC + 4, y: by - w, dir: 'up' };
    }
  }
}
