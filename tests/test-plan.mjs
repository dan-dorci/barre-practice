// Logic tests: pure plan functions + the engine driven by a fake audio clock.
// Run: node tests/test-plan.mjs
import * as plan from '../js/plan.js';
import * as T from '../js/theory.js';
import { normalize } from '../js/settings.js';
import { createSession } from '../js/engine.js';
import { FakeAudioContext, manualTimers } from './fake-audio.mjs';

let pass = 0, fail = 0;
const assert = (cond, msg) => { if (cond) pass++; else { fail++; console.error('FAIL:', msg); } };

// ---------- plan ----------
const maj = (root) => ({ root, minor: false });
assert(T.spoken(maj('A')) === 'ay', 'A spoken phonetically');
assert(T.spoken(maj('G')) === 'gee' && T.spoken(maj('C')) === 'see', 'G and C spelled distinctly');
assert(T.spoken(maj('F♯')) === 'eff sharp', 'sharp spoken');
assert(T.spoken({ root: 'B♭', minor: true }) === 'bee flat minor', 'flat minor spoken');
assert(T.chordLabel({ root: 'F♯', minor: true }) === 'F♯m' && T.chordId({ root: 'F♯', minor: true }) === 'Fsm', 'label + clip id');

// Random modes
assert(T.randomPool({ mode: 'random', accidentals: false }).length === 7, 'naturals only');
assert(T.randomPool({ mode: 'random', accidentals: true }).length === 12, 'all 12 with accidentals');
assert(T.randomPool({ mode: 'random' }).every((c) => !c.minor), 'random mode is major only');
const withMinors = T.randomPool({ mode: 'minors', accidentals: false });
assert(withMinors.length === 14 && withMinors.filter((c) => c.minor).length === 7, '+ minors doubles the pool');

for (const mode of ['random', 'minors']) {
  const next = T.chordSource({ mode, accidentals: true });
  let prev = null, repeats = 0; const seen = new Set();
  for (let i = 0; i < 3000; i++) {
    const c = next();
    if (prev && T.chordLabel(c) === T.chordLabel(prev)) repeats++;
    seen.add(T.chordLabel(c)); prev = c;
  }
  assert(repeats === 0, `${mode}: never repeats the previous chord`);
  assert(seen.size === (mode === 'random' ? 12 : 24), `${mode}: every chord comes up (got ${seen.size})`);
}

// Keys: spelled correctly, right qualities
const inKey = (k) => [1, 2, 3, 4, 5, 6].map((d) => T.chordLabel(T.diatonic(k, d))).join(' ');
assert(inKey('C') === 'C Dm Em F G Am', 'C major chords');
assert(inKey('E') === 'E F♯m G♯m A B C♯m', 'E major spelled with sharps');
assert(inKey('E♭') === 'E♭ Fm Gm A♭ B♭ Cm', 'E♭ major spelled with flats');
assert(inKey('F♯') === 'F♯ G♯m A♯m B C♯ D♯m', 'F♯ major');
assert(T.diatonic('G', 6).numeral === 'vi', 'numerals');

// Progressions cycle in order
const seq = (key, progression, n) => { const next = T.chordSource({ mode: 'key', key, progression }); return Array.from({ length: n }, () => T.chordLabel(next())).join(' '); };
assert(seq('C', 'pop', 6) === 'C G Am F C G', 'I–V–vi–IV in C cycles');
assert(seq('G', 'two-five-one', 4) === 'Am D G Am', 'ii–V–I in G');
assert(seq('A', 'blues', 12) === 'A A A A D D A A E D A E', '12-bar blues in A');
const kr = T.chordSource({ mode: 'key', key: 'D', progression: 'random' });
const krSeen = new Set(Array.from({ length: 500 }, () => T.chordLabel(kr())));
assert([...krSeen].sort().join(' ') === 'A Bm D Em F♯m G', 'random-from-key stays in the key');

// Every chord any mode can produce has a clip name
assert(T.allChordIds().length === 29, 'needs 29 clip names');

assert(plan.barSeconds(60, 4) === 4, '60bpm 4/4 bar = 4s');
assert(plan.playBarCount(60, 60, 4) === 15, '1 min at 60bpm 4/4 = 15 bars');
assert(plan.playBarCount(1, 60, 4) === 1, 'at least one bar');
assert(plan.formatDuration(120) === '2:00' && plan.formatDuration(70) === '1:10', 'duration format');
assert(plan.leadSeconds(60, 4, 1) === 4, 'call on 1 → full bar of warning');
assert(plan.leadSeconds(60, 4, 4) === 1, 'call on 4 → one beat of warning');

const b = (bar, beat) => plan.beatInfo(bar, beat, 3, 2);
assert(b(0, 2).call && !b(0, 1).start, 'count-in: call on beat 2, no chord start');
assert(b(1, 1).start && b(1, 1).accent, 'bar 1 downbeat starts the chord');
assert(b(2, 2).call, 'calls in middle bars');
assert(!b(3, 2).call, 'no call in the last bar');

// ---------- settings ----------
assert(normalize({ beats: 3, callBeat: 4 }).callBeat === 3, 'callBeat clamped to bar length');
assert(normalize({ bpm: 999 }).bpm === 240, 'bpm clamped');
assert(normalize({ beats: 7 }).beats === 4, 'bad time signature falls back');
assert(normalize({}).seconds === 120, 'default session is 2 minutes');
assert(normalize({ mode: 'x', key: 'H', progression: 'nope' }).mode === 'random', 'bad mode falls back');
assert(normalize({ key: 'H' }).key === 'C' && normalize({ progression: 'nope' }).progression === 'pop', 'bad key/progression fall back');
assert(normalize({ seconds: 5 }).seconds === 10, 'minimum 10s');
assert(normalize({ seconds: 73 }).seconds === 70, 'snaps to 10s steps');
assert(!('minutes' in normalize({ minutes: 5 })), 'old minutes setting dropped');

// ---------- engine ----------
function run(settings, { stopAfter } = {}) {
  const ctx = new FakeAudioContext();
  const timers = manualTimers();
  const said = [];
  const views = [];
  const s = createSession({
    ctx, settings: normalize(settings), speak: (t, voice) => said.push({ t, voice, at: ctx.currentTime }),
    onChange: (v) => views.push({ ...v, at: ctx.currentTime }), timers,
  });
  s.start();
  for (let t = 0; t < 600 && timers.active; t += 0.025) {
    if (stopAfter != null && t >= stopAfter) { s.stop(); break; }
    ctx.currentTime = t;
    timers.fire();
  }
  return { ctx, said, views, final: s.view(), timers };
}

// 60 bpm, 4/4, call on beat 2, 1 minute → 15 played bars + count-in.
{
  const { ctx, said, views, final, timers } = run({ bpm: 60, beats: 4, callBeat: 2, seconds: 60 });
  assert(final.done, 'session finishes on its own');
  assert(timers.active === 0, 'scheduler stopped at the end');
  assert(ctx.clicks.length === 16 * 4, `count-in + 15 bars of clicks (got ${ctx.clicks.length})`);
  assert(ctx.clicks.filter((c) => c.hz === 1500).length === 16, 'one accented click per bar');
  const gaps = ctx.clicks.slice(1).map((c, i) => c.t - ctx.clicks[i].t);
  assert(gaps.every((g) => Math.abs(g - 1) < 1e-9), 'clicks exactly 1s apart at 60bpm');
  assert(said.length === 15, `15 calls: count-in + 14 middle bars (got ${said.length})`);

  // First call lands on beat 2 of the count-in (clock started at 0.15s).
  const first = ctx.clicks[0].t;
  assert(Math.abs(said[0].at - (first + 1)) < 0.1, 'first call on count-in beat 2');
  assert(Math.abs(said[1].at - (first + 5)) < 0.1, 'second call on beat 2 of bar 1');

  // The chord called in bar N is what's shown as "now" in bar N+1.
  const calledFirst = views.find((v) => v.next)?.next;
  const bar1 = views.find((v) => v.bar === 1 && v.beat === 1);
  assert(bar1.now === calledFirst, 'called chord becomes current on the next downbeat');
  assert(bar1.next === null, 'next slot clears on the downbeat');
  const lastBar = views.filter((v) => v.bar === 15);
  assert(lastBar.every((v) => v.next === null), 'nothing called during the last bar');
}

// Call on beat 1: the call shares the downbeat with the chord change.
{
  const { said, views } = run({ bpm: 120, beats: 3, callBeat: 1, seconds: 60 });
  const bar2 = views.filter((v) => v.bar === 2 && v.beat === 1).at(-1);
  assert(bar2.now && bar2.next && T.chordLabel(bar2.now) !== T.chordLabel(bar2.next), 'beat-1 call: now and next both shown, never equal');
  assert(said.length === bar2.playBars, 'beat-1 call: one call per bar except the last');
}

// Key mode in the engine: calls follow the progression from the count-in on.
{
  const { views } = run({ bpm: 120, beats: 4, callBeat: 2, seconds: 20, mode: 'key', key: 'C', progression: 'fifties' });
  const nows = views.filter((v) => v.beat === 1 && v.now).map((v) => T.chordLabel(v.now));
  const order = nows.filter((c, i) => c !== nows[i - 1]);
  assert(order.slice(0, 5).join(' ') === 'C Am F G C', `engine plays I–vi–IV–V in order (got ${order.join(' ')})`);
}

// Clip player: when it accepts a chord, the phone voice isn't used for it.
{
  const ctx = new FakeAudioContext(); const timers = manualTimers();
  const clips = [], said = [];
  const s = createSession({ ctx, settings: normalize({ bpm: 120, seconds: 10 }), timers,
    speak: (t) => said.push(t), onChange() {},
    playClip: (chord, time) => { clips.push({ id: T.chordId(chord), time }); return chord.root !== 'E'; } });
  s.start();
  for (let t = 0; t < 30 && timers.active; t += 0.025) { ctx.currentTime = t; timers.fire(); }
  const beatTimes = new Set(ctx.clicks.map((c) => c.t));
  assert(clips.length > 0 && clips.every((c) => beatTimes.has(c.time)), 'clips scheduled exactly on click times');
  const fallbacks = clips.filter((c) => c.id === 'E').length;
  assert(said.length === fallbacks, 'phone voice only used where the clip player declined');
}

// The chosen voice is passed through to speech.
{
  const { said } = run({ bpm: 120, seconds: 10, voice: 'com.apple.voice.Jester' });
  assert(said.length > 0 && said.every((x) => x.voice === 'com.apple.voice.Jester'), 'voice setting used for every call');
}

// Stopping mid-session halts everything.
{
  const { timers, ctx } = run({ bpm: 60, seconds: 300 }, { stopAfter: 10 });
  const n = ctx.clicks.length;
  assert(timers.active === 0, 'stop clears the scheduler');
  assert(n > 5 && n < 15, 'only clicks up to the stop were scheduled');
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
