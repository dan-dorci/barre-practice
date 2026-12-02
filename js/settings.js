// Settings are the only thing this app stores; a small localStorage JSON blob.

import { KEYS, PROGRESSIONS } from './theory.js';

const KEY = 'barre-practice-settings';

export const DEFAULTS = {
  bpm: 60,
  beats: 4,       // beats per bar (time signature numerator, quarter-note pulse)
  callBeat: 2,    // beat on which the next chord is called
  seconds: 120,   // session length
  mode: 'random', // 'random' | 'minors' | 'key'
  accidentals: false,
  key: 'C',
  progression: 'pop',
  // 'pack:<id>' = recorded voice pack; 'system' = iPhone default voice;
  // anything else = a speechSynthesis voiceURI.
  voice: 'pack:am_fenrir',
};

export const LIMITS = { bpm: [30, 240], seconds: [10, 3600] }
export const SECONDS_STEP = 10;;
export const TIME_SIGS = [2, 3, 4];
export const MODES = ['random', 'minors', 'key'];

const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));

export function normalize(s) {
  const out = { ...DEFAULTS, ...s };
  out.bpm = clamp(Math.round(Number(out.bpm) || DEFAULTS.bpm), LIMITS.bpm);
  const secs = Math.round((Number(out.seconds) || DEFAULTS.seconds) / SECONDS_STEP) * SECONDS_STEP;
  out.seconds = clamp(secs, LIMITS.seconds);
  delete out.minutes; // pre-v2 setting
  if (!TIME_SIGS.includes(out.beats)) out.beats = DEFAULTS.beats;
  out.callBeat = clamp(Math.round(Number(out.callBeat) || 1), [1, out.beats]);
  out.accidentals = !!out.accidentals;
  if (!MODES.includes(out.mode)) out.mode = DEFAULTS.mode;
  if (!KEYS.includes(out.key)) out.key = DEFAULTS.key;
  if (!PROGRESSIONS.some((p) => p.id === out.progression)) out.progression = DEFAULTS.progression;
  out.voice = typeof out.voice === 'string' && out.voice ? out.voice : DEFAULTS.voice;
  return out;
}

export function loadSettings() {
  try {
    return normalize(JSON.parse(localStorage.getItem(KEY) || '{}'));
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode etc. */ }
}
