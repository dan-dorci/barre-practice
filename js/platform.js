// Browser/iOS plumbing: audio unlock, speech, screen wake lock.
// Everything here must be kicked off from a user tap on iOS.

let ctx = null;

// A brand-new AudioContext for every session. Reusing one across Stop/Start
// left iOS with a context whose clock never advanced on the second run (the
// audio session gets torn down when speech is cancelled), so nothing played.
export function freshAudioContext() {
  // Let audio play even with the ring/silent switch on (Safari 16.4+).
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* ignore */ }
  closeAudio();
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume?.();
  // Phone calls, Siri etc. interrupt the context; pick back up afterwards.
  ctx.onstatechange = () => { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume?.(); };
  return ctx;
}

// Separate context for the setup screen's Test button, so it doesn't
// disturb the session's context. Must be first created inside a tap.
let preview = null;
export function previewContext() {
  if (!preview) preview = new (window.AudioContext || window.webkitAudioContext)();
  preview.resume?.();
  return preview;
}

export function closeAudio() {
  if (!ctx) return;
  const old = ctx;
  ctx = null;
  old.onstatechange = null;
  try { old.close?.()?.catch?.(() => {}); } catch { /* ignore */ }
}

const synth = () => window.speechSynthesis;

// English voices the device offers, default first. iOS often lists novelty
// voices (Bubbles, Jester, Zarvox…) and any voices downloaded in Settings.
export function listVoices() {
  if (!synth()) return [];
  return synth().getVoices()
    .filter((v) => /^en([-_]|$)/i.test(v.lang))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function onVoicesChanged(fn) {
  if (!synth()) return () => {};
  synth().addEventListener?.('voiceschanged', fn);
  return () => synth().removeEventListener?.('voiceschanged', fn);
}

// iOS only lets speech start from a gesture the first time; a silent
// utterance during the Start tap unlocks it for the rest of the session.
export function unlockSpeech() {
  if (!synth()) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  synth().speak(u);
}

export function speak(text, voiceURI = '') {
  if (!synth()) return;
  synth().cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voice = voiceURI && synth().getVoices().find((v) => v.voiceURI === voiceURI);
  if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'en-US';
  u.rate = 1.0;
  synth().speak(u);
}

let lock = null;
let wanted = false;

async function acquire() {
  try { lock = await navigator.wakeLock?.request('screen'); } catch { lock = null; }
}

export function keepAwake(on) {
  wanted = on;
  if (on) acquire();
  else { lock?.release?.(); lock = null; }
}

// Wake locks drop when the app is backgrounded; take it back on return.
document.addEventListener('visibilitychange', () => {
  if (wanted && document.visibilityState === 'visible') acquire();
});
