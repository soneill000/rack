# Rack — notes for Claude

Browser grooveboxes being turned into a modular, Reason-style DAW. Owner: Sarah. See README.md for the roadmap.

## Commands
- `npm run build` — bundle every rack in `src/racks/*` into `dist/<rack>.html` (single self-contained file). `npm run dev` watches.
- `npm test` — offline engine checks (`tests/render.mjs`): new engine vs the original Body Rack engine, per starter and per track, plus extremes. Must stay at ratio 1.000.
- `python3 tests/browser.py [dist/body.html] [--shots]` — Playwright checks: song chain, LEDs, edits, presets, patch bay, kit relabel, save/reload, old-save migration, skins, phone width. Screenshots → `tests/out/`.
- `npm run legacy` — rebuild the original single-file racks from `legacy/`.

## Architecture (src/)
- `engine/` runs in the AudioWorklet. `host.js` owns the transport, a dynamic list of tracks (each with a channel strip: level, pan, LP·HP, FX send, mute, solo) and an ordered FX bus, all addressed by string id. Message protocol is documented at the top of host.js. `dsp.js` = shared SVF, polyBLEP, noise. `registry.js` lists every module/effect type.
- `modules/<type>/` — one folder per instrument: `engine.js` ({ type, create(D, P, io) } → { sync, step(pat, st, sd), tick() → sample, msg, stop, clear }), `meta.js` (defaults, empty pattern, ext state), `ui.js` (panel(ctx) → { main, headExtras?, draw }), optional `data.js`.
- `fx/` — bus effects: `<type>.js` ({ create } → { sync, process(s) } mutating s.l / s.r) and `meta.js` (defaults + control list; the FX panel is generated from it).
- `core/conductor.js` — follows the step clock and decides each track's next pattern in pattern / song / playlist mode, plus automation; shared by live playback and `core/render.js` (offline export). `core/encode.js` — WAV, ZIP, MIDI writers.
- `core/project.js` — the v3 project format (tracks/fx by id, chain sections keyed by track id). `core/messages.js` — engine messages that rebuild a project.
- `ui/` — `controls.js` (knob/toggle/picker bound to {id, params, defaults}), `editors.js` (note, drum-lane and slot grids), `app.js` (storage, audio boot, transport, song chain, panels, rail — rack-agnostic), `arrange.js` (playlist + automation), `files.js` (projects, exports), `midi.js`, `download.js` (artifact downloads capability or a plain link).
- `racks/<rack>/` — a template: `rack.js` (tracks, panel views, skins, starters, make/migrate, hint), `style.css`, `head.html`, `main.js`. The Body Rack keeps its original data in `legacy.js` and converts it in `convert.js`, so starters and old saves (localStorage `bodyrack.v1`) load exactly.

## Rules
- Sound must not change by accident: when touching a module engine, run `npm test`; when touching UI, run the browser test.
- Keep DOM class names stable — skins in each rack's style.css depend on them (`.panel.mod.mseq`, `.knob .cap`, `.hit.loud`, …).
- Artifacts run sandboxed: no mic, no localStorage guarantees, downloads only via the page capability. Self-hosting lifts this.
- Design: palette-level inspiration only — no logos or band names, original art; no fascist, runic or military iconography.
- Commit messages end with the attribution lines the session provides.
