// Recorded voice packs: one audio file per voice holding every chord name
// back to back (a "sprite"), with offsets in voicepacks.js. Clips are
// scheduled on the audio clock, so they land exactly on the call beat.

import { PACKS } from './voicepacks.js';
import { chordId } from './theory.js';

export { PACKS };

const PACK_PREFIX = 'pack:';
export const packValue = (pack) => PACK_PREFIX + pack.id;
export const packFor = (voice) =>
  (voice || '').startsWith(PACK_PREFIX) ? PACKS.find((p) => packValue(p) === voice) || null : null;

const loading = new Map(); // pack id → Promise<AudioBuffer|null>
const loaded = new Map();  // pack id → AudioBuffer

function decode(bytes) {
  // Decoding needs a context but not a running one; an offline context avoids
  // needing a user tap just to preload.
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new Offline(1, 1, 44100);
  return new Promise((resolve, reject) => {
    const p = ctx.decodeAudioData(bytes, resolve, reject); // callback form for older Safari
    p?.then?.(resolve, reject);
  });
}

export function loadPack(pack) {
  if (!pack) return Promise.resolve(null);
  if (!loading.has(pack.id)) {
    const p = fetch(pack.file)
      .then((r) => { if (!r.ok) throw new Error(`${pack.file}: ${r.status}`); return r.arrayBuffer(); })
      .then(decode)
      .then((buf) => { loaded.set(pack.id, buf); return buf; })
      .catch((e) => { console.warn('voice pack failed to load', e); loading.delete(pack.id); return null; });
    loading.set(pack.id, p);
  }
  return loading.get(pack.id);
}

export const isLoaded = (pack) => !!pack && loaded.has(pack.id);

// For the engine: (chord, time, destination) → true if a clip was scheduled.
export function clipPlayer(ctx, pack) {
  return (chord, time, dest) => {
    const buf = pack && loaded.get(pack.id);
    const seg = pack?.clips[chordId(chord)];
    if (!buf || !seg) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(dest);
    src.start(time, seg[0], seg[1]);
    return true;
  };
}

// Test button: play a few chord names in a row.
export async function previewPack(ctx, pack, chords) {
  await loadPack(pack);
  const play = clipPlayer(ctx, pack);
  let t = ctx.currentTime + 0.1;
  for (const c of chords) { play(c, t, ctx.destination); t += 0.8; }
}
