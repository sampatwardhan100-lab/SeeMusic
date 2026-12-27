# SeeMusic prototype (Phase 1)

Tab-to-visual player: imports Guitar Pro and MusicXML, draws a 2D fretboard and a scrolling tab strip from one time value, and plays through alphaTab's SoundFont.

## Run
- `npm install`
- `npm run dev` (dev server; audio worklet not yet tested in dev)
- `npm run build` (type check + production build into `dist/`)
- `npm test` (tests on the reference tab, tempo mapping, frame function and clock)

## Layout
- `src/model/` normalized score types, tempo mapping
- `src/import/` alphaTab importer, Guitar Pro and MusicXML
- `src/engine/` pure `renderFrame(score, view, tMs)` and playback clock
- `src/render/` fretboard and tab strip drawing (canvas 2D)
- `src/audio/` alphaTab SoundFont bridge (audio is the master clock when playing)
- `src/ui/` controls and canvases

## Known limits
- MIDI is not supported yet (Phase 2).
- Only the tempo at the start of each bar is used; mid-bar tempo changes are ignored.
- Bend amount conversion (`semitones = raw / 2`) is an assumption, to confirm with a bend fixture.
- MusicXML, GP3–5 and multi-track files are not yet tested.
- Sound is alphaTab's built-in SoundFont (`public/soundfont/sonivox.sf2`).

## Publishing
Pushes to `main` build the site and publish it with GitHub Pages (see `.github/workflows/pages.yml`).
In the repo's Settings → Pages, set Source to "GitHub Actions".

The reference Guitar Pro file used by the import tests is not in the repo. Add your own as `fixtures/reference.gp` to run them.
