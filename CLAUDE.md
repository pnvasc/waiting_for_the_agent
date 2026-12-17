# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

An HTML slide deck for a talk at Agentic Anonymous, KTH ("Waiting for the agent"), ending in a
45-second piece of music and light built from Claude Code hook logs. README.md is accurate and
detailed (keys, slide behaviours, file layout, design rules); read it before larger changes.

## Running

There is no build step, no package manager, no linter and no test suite. Vanilla HTML, CSS and
ES modules; the page makes no network request beyond this directory.

```sh
python3 -m http.server 8000      # then open http://localhost:8000/
```

- `index.html#7` opens the 7th *visible* slide; `#5.2` the 5th with two steps revealed. The hash
  counts positions; the source names slides by id (`s4`, `s16`), and hidden slides are skipped,
  so positions and ids drift apart.
- `?minutes=10` is the 10-minute talk: slides marked `data-cut="10"` are set `hidden` by
  `js/version.js` before the engine (and the presenter) count slides. The default is the
  20-minute talk. To move a slide between versions, add or remove `data-cut="10"`.
- `?theme=night` opens the dark variant. No cache headers: hard-reload after editing JS.
- `audition.html` and `lights.html` are workbench pages for tuning the piece and its light.

## Data pipeline (local only)

`trace.jsonl`, `focus.jsonl`, `tools/`, `piece.build.json` and the Python scripts at the root are
**gitignored** and never committed; `trace.jsonl` holds the prompts' text. `data/` **is
committed** (timestamps, session ids and app names only) so the deck on GitHub Pages runs
complete; check that no prompt text reaches it before committing a rebuild. Online, `s2`
shows "[N]" because there is no trace.

- `.claude/settings.json` hooks append every prompt, stop, notification and tool call to
  `trace.jsonl`. **Your own activity in this repo is recorded there and becomes data the deck
  reads** (`s2` counts minutes since the last prompt; the piece is built from these sessions).
- `focus-logger.sh` writes `focus.jsonl` (frontmost-app switches).
- `uv run tools/build_piece.py` rebuilds `data/pool.json`, `data/stretches/`, `data/piece.json`
  and `data/piece.mid`; `--last-minutes N` writes `data/piece-live.json`; `--no-midi` skips MIDI.
  Build settings in `piece.build.json` are merged over `piece.config.json`.
- `python3 trace2poly.py trace.jsonl > data/polyphony.json` produces `s4`'s two sessions.
  `plot_focus.py` and `trace2score.py` are older side tools.

## Architecture

- **`index.html` is the single source of truth** for all slide content and speaker notes
  (`<aside class="notes">`). `presenter.html` holds no copy: `js/presenter.js` fetches and parses
  `index.html`. Conventions are documented in the comment at the top of `index.html`:
  `data-motion="human|agent"`, `data-steps="N"` with `data-step` on elements, and `hidden` to drop
  a slide from the deck without deleting it.
- **`js/engine.js` (Deck) knows nothing about the rest.** `js/main.js` is the only wiring;
  everything attaches from outside via `deck.on('change'|'step', …)`, `deck.goto`, `deck.bind`.
  Intended extension points are marked `// hook:` in the source.
- **Figures**: one module per drawing in `js/figures/`, each exporting `render(container, data)`.
  To add one, register it in `js/figures/registry.js` (region id, slide id, data file name under
  `data/` or null). Both the deck and the presenter preview draw from that table, so a figure
  must work inside a cloned preview too: find elements within the given container, not by
  document-wide id. Figures draw lazily the first time their slide appears; animated ones use
  `js/figures/loop.js` so they run only while shown.
- **Sound and light**: `piece.config.json` holds every musical and lighting choice (timing,
  pitch, levels, bread-slide tempo). `js/instruments.js` synthesises the voices with Web Audio;
  `js/piece.js` schedules the piece; `js/finale.js` runs it on `s16`; `js/bread.js` reads `s3b`'s
  schedule from the list on the slide itself.
- **Light safety limits in `js/lights.js` are fixed on purpose** (at most 3 pulses per second,
  under 8% relative-luminance change against the page). Do not make them configurable or raise
  them.
- Each slide's paper texture is painted in code by `js/paper.js`, seeded by slide id.
- Respect `prefers-reduced-motion`: animations are drawn still and the piece plays without light.

## Design rules (from README; enforced throughout)

- **Colour**: paper, ink, and one red accent used only for instructions and time events
  (counters, clocks, durations, playheads, interruptions, the essay address on the last slide),
  never decoration.
- **Type**: EB Garamond for Paula's voice; IBM Plex Mono for anything a machine produced
  (timestamps, logs, axis labels, counters, kickers).
- **Motion**: `.human` fades over 900 ms; `.agent` has `transition: none`.
- Colour, type and motion tokens live in `css/deck.css`; per-slide layouts in `css/slides.css`.

## Content rules

- On-slide text is verbatim from the essay "Waiting time, waiting for time" or from Paula's
  notes. Do not invent or rephrase slide copy.
- `[PAULA: …]` marks text still to be written. Do not fill these in.
- When drafting prose that Paula will publish or speak as her own, use the
  `my-writing-style` skill.
