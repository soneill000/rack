# Rack

Browser grooveboxes ("racks") for genre-specific live production — and the start of a modular, Reason-style DAW built from them.

## Layout

- `src/` — the modular rewrite (see CLAUDE.md for the architecture). `npm run build` → `dist/<rack>.html`. The **Body Rack** is the first rack rebuilt on it: same sound (sample-identical in the offline test), same look (pixel-identical page), old saves migrate.

- `legacy/<rack>/` — the original single-file racks, split into `head.html`, `style.css`, `body.html`, `core.js` (sound engine + data, runs in an AudioWorklet), `ui.js`. Build with `python3 tools/build_legacy.py [rack]` → `dist/legacy/<rack>.html`.
  - In repo: **body** (EBM), **folk** (neofolk), **dungeon** (dungeon synth / Keller / 8-bit), **witch** (witch house).
  - Still only published as artifacts, to import when each is ported: Acid, Big Top Organ, Jungle, Dub, Sigil.
- `legacy/<rack>/test-render.js` — offline engine render (levels, NaN, tuning). `test-browser.py` — Playwright run (song chain, edits, skins, phone width).

## Roadmap

1. ✅ **Module refactor** — one module interface (DSP + params + pattern type + UI); a dynamic host engine (mixer, FX bus, transport). Body Rack rebuilt on it.
2. ✅ **Rack builder** — add, duplicate, remove, reorder and rename modules; per-module looks; add, remove and reorder effects. (Patch cables exist inside the MS mono; cables *between* modules are still to come.)
3. **Playlist timeline** — FL-style clips per track, loop region, automation lanes.
4. **Export** — offline render to WAV, stems and MIDI; project save / load.
5. **Audio tracks** — import, then recording (needs self-hosting: mic access is blocked inside Claude artifacts).
6. **Integrations** — Web MIDI in/out and clock, controller mapping, Web Audio Modules plugins.

Design rules carried from the racks: palette-level inspiration only, no logos or band names, original art; no fascist / runic / military iconography.
