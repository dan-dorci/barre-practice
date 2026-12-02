# Barre Practice

Offline PWA for barre-chord practice: a metronome that calls the next chord
(shown + spoken) on a chosen beat of every bar; you change to it on the next
downbeat. Modes: random majors, random majors + minors, or a key with a common
progression (I–V–vi–IV, 12-bar blues, …). Installed on iPhone via Safari → Add to Home Screen; hosted on
GitHub Pages. Same architecture as dan-dorci/lifting-notes.

## Rules
- **No build step.** Preact + htm come from `vendor/standalone.mjs`; files ship as written.
- **Bump `CACHE` in `sw.js` with every change**, and add any new file to `ASSETS`.
  Otherwise installed phones keep the old version.
- Relative URLs only (`./`) — the site lives under `/barre-practice/`.
- Run `npm test` before committing.

## Layout
- `js/plan.js` — pure timing: bar math, what happens on each beat.
- `js/theory.js` — chords, key spelling, progressions, chord source per mode, speech text.
- `js/engine.js` — session: Web Audio lookahead scheduler (clicks on the audio clock) + event queue for UI/speech. Deps injected for tests.
- `js/clips.js` + `js/voicepacks.js` + `voices/*.mp3` — recorded voice packs (one MP3 sprite per voice,
  offsets in voicepacks.js), scheduled on the audio clock. Falls back to the phone's speech if a clip is missing.
- `js/platform.js` — iOS plumbing: AudioContext unlock, silent-switch override, speech, wake lock.
- `js/settings.js` — the only persisted data (localStorage).
- `js/views/` — `Setup` and `Practice` screens; `js/app.js` switches between them.
- `tests/` — `test-plan.mjs` (logic + engine with a fake audio clock), `test-render.mjs` (jsdom UI walkthrough).

## Session timeline
Bar 0 is a count-in (rest). On `callBeat` of bar N the next chord is called; it
becomes "Now" on beat 1 of bar N+1. No call in the last bar; session ends on
the downbeat after it.

## Voice packs
Generated with Kokoro TTS (Apache-2.0, `onnx-community/Kokoro-82M-v1.0-ONNX`), one clip per chord name
(whole phrase, e.g. "F sharp minor" — never spliced). Every clip is checked with Whisper (`small.en`) by
transcribing it after a carrier phrase in the same voice; failures retry alternative spellings/phonemes.
`theory.allChordIds()` is the list of clips each pack must contain. New pack files go in `sw.js` ASSETS.

## Dev
`python3 -m http.server 8000` then open http://localhost:8000.
