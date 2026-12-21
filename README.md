# Rack

Browser grooveboxes ("racks") for genre-specific live production — and the start of a modular, Reason-style DAW built from them.

## Layout

- `src/` — the modular rewrite (see CLAUDE.md for the architecture). `npm run build` → `dist/<rack>.html` for each rack and `dist/studio.html` with all of them and a rack picker. The **Body Rack** is the first rack rebuilt on it: same sound (sample-identical in the offline test), same look (pixel-identical page), old saves migrate.

- `legacy/<rack>/` — the original single-file racks, split into `head.html`, `style.css`, `body.html`, `core.js` (sound engine + data, runs in an AudioWorklet), `ui.js`. Build with `python3 tools/build_legacy.py [rack]` → `dist/legacy/<rack>.html`.
  - In repo: **body** (EBM), **folk** (neofolk), **dungeon** (dungeon synth / Keller / 8-bit), **witch** (witch house), **acid**, **jungle**, **dub**, **sigil**.
  - The last four were imported from the published artifacts by retyping them (no byte-diff was possible): they build and pass `node --check`, but have no `test-render.js` / `test-browser.py` yet, so treat them as unverified until compared with the live artifact.
  - Still only published as an artifact: Big Top Organ — link and slug in `docs/artifacts.md`.
- `legacy/<rack>/test-render.js` — offline engine render (levels, NaN, tuning). `test-browser.py` — Playwright run (song chain, edits, skins, phone width).

## Ported to the modular engine

| Rack | Status |
|---|---|
| Body (EBM) | ✅ sample-identical to the original |
| Witch (witch house) | ✅ sample-identical to the original |
| Dungeon | ✅ sample-identical to the original (the ✠ in two titles became ❦) |
| Folk | source in `legacy/`, next to port |
| Acid, Jungle, Dub, Sigil | imported into `legacy/` (unverified transcription), next to port |
| Big Top Organ | only published as an artifact; import, then port |

## Roadmap

1. ✅ **Module refactor** — one module interface (DSP + params + pattern type + UI); a dynamic host engine (mixer, FX bus, transport). Body Rack rebuilt on it.
2. ✅ **Rack builder** — add, duplicate, remove, reorder and rename modules; per-module looks; add, remove and reorder effects. (Patch cables exist inside the MS mono; cables *between* modules are still to come.)
3. ✅ **Playlist timeline** — a pattern per track per bar (paint with each track's current pattern), length, loop region, play-from-bar, automation lanes (per-bar values, optional ramps), fill from the song chain.
4. ✅ **Export** — faster-than-real-time render of one pass (patterns / song chain / playlist or its loop) to WAV, stems as a ZIP of WAVs, Standard MIDI File (drums on channel 10); project save / open as JSON.
5. ✅ **Audio tracks** — an Audio module: load a file or record from an input in time with the rack (latency-compensated, trimmed to whole bars, placed in the playlist). Recording needs the page opened outside a Claude artifact. *Audio is not yet saved inside projects.*
7. ✅ **Custom racks** — one studio page with a rack picker; each rack remembers its own project; *Save as my rack*, *New empty rack*, rename, delete; any module from any ported rack can go in any rack. Audio clips are kept in the browser (IndexedDB) and inside saved project files.
8. **Cables and inserts** — still to do, in this order:
   1. ✅ **Per-track insert effects (pedals)** — a pedal chain on each track, before its channel strip, using the same effect types as the FX bus (a per-track instance of each). Add, remove and reorder like the bus; the strip sits under each module. Several *Filter* pedals per track, plus a three-band *Filter bank*. Pedals are saved as `ins` on each track.
   2. ✅ **Modulation cables** — a *Modulation* panel with LFO, 16-step and follower (track loudness) sources; patch one to any knob (module, strip, pedal or effect) with a ±100% amount. The knob's own value stays underneath and the cable adds to it once per audio block; patched knobs are marked. Off by default, so existing projects and the offline tests stay at ratio 1.000. *Still to come: drawn cables between panels, an envelope source, tempo-synced LFO rates.*
   3. Later: audio cables (module output into another module's input).
6. 🟡 **Integrations** — Web MIDI: play the focused track from a keyboard, Learn (map knobs to CCs), send clock. Still to do: MIDI clock in, step-recording from MIDI, Web Audio Modules plugins.

Design rules carried from the racks: palette-level inspiration only, no logos or band names, original art; no fascist / runic / military iconography.
