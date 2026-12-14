/* ===========================================================================
   The talk's length.

   One index.html, two talks. The full talk is about 20 minutes. Opening the
   deck with ?minutes=10 gives the 10-minute talk, which leaves out every
   slide marked data-cut="10":

     <section class="slide" id="s6" data-cut="10">   in the 20, not in the 10

   Leaving a slide out is done by setting `hidden` on it before the engine
   counts the slides, so it works exactly like a slide hidden in the markup.
   Both windows call this on their own copy of index.html, before they collect
   the slides, so their slide numbers agree.
   =========================================================================== */

export function minutes() {
  return new URLSearchParams(location.search).get('minutes');
}

export function applyLength(root) {
  const m = minutes();
  if (!m) return;
  root.querySelectorAll(`.slide[data-cut~="${m}"]`).forEach((s) => { s.hidden = true; });
}
