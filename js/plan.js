// Pure session timing: how long a bar is and what happens on each beat.
// (Which chords come up lives in theory.js.) No browser APIs here, so it's trivially testable.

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
