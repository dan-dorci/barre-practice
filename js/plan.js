// Pure session logic: which notes can come up, how long a bar is, and what
// happens on each beat. No browser APIs here, so it's trivially testable.

export const NATURALS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
// Flats/sharps spelled the way guitarists usually name barre chords.
export const ACCIDENTALS = ['B♭', 'C♯', 'E♭', 'F♯', 'A♭'];

// 'gee' rather than 'jee': the latter came out sounding like C on iPhone.
const LETTER_SOUND = { A: 'ay', B: 'bee', C: 'see', D: 'dee', E: 'ee', F: 'eff', G: 'gee' };

// Text for the speech engine. Spelled phonetically because a bare "A" is
// often read as the article ("uh").
export function spoken(note) {
  const acc = note.slice(1);
  return LETTER_SOUND[note[0]] + (acc === '♯' ? ' sharp' : acc === '♭' ? ' flat' : '');
}

export function notePool({ accidentals }) {
  return accidentals ? [...NATURALS, ...ACCIDENTALS] : [...NATURALS];
}

// Random note from the pool, never the same as the previous one.
export function pickNext(pool, prev, rand = Math.random) {
  const options = pool.length > 1 ? pool.filter((n) => n !== prev) : pool;
  return options[Math.floor(rand() * options.length)];
}

export const formatDuration = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export const beatSeconds = (bpm) => 60 / bpm;
export const barSeconds = (bpm, beats) => beatSeconds(bpm) * beats;

// Number of bars you actually play (the count-in bar is extra).
export function playBarCount(seconds, bpm, beats) {
  return Math.max(1, Math.round(seconds / barSeconds(bpm, beats)));
}

// Seconds of warning between hearing the call and playing the chord.
export function leadSeconds(bpm, beats, callBeat) {
  return beatSeconds(bpm) * (beats - callBeat + 1);
}

// What happens on a given beat. Bar 0 is the count-in (rest); bars
// 1..playBars are played. The next chord is called on callBeat of every bar
// except the last one.
export function beatInfo(bar, beat, playBars, callBeat) {
  return {
    accent: beat === 1,
    start: beat === 1 && bar >= 1,
    call: beat === callBeat && bar < playBars,
  };
}
