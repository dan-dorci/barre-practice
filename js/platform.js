// Browser/iOS plumbing: audio unlock, speech, screen wake lock.
// Everything here must be kicked off from a user tap on iOS.

let ctx = null;

export function getAudioContext() {
  // Let audio play even with the ring/silent switch on (Safari 16.4+).
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* ignore */ }
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state !== 'running') ctx.resume();
  return ctx;
}

const synth = () => window.speechSynthesis;

// iOS only lets speech start from a gesture the first time; a silent
// utterance during the Start tap unlocks it for the rest of the session.
export function unlockSpeech() {
  if (!synth()) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  synth().speak(u);
}

export function speak(text) {
  if (!synth()) return;
  synth().cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = 1.1;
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
