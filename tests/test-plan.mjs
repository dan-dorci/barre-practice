// Logic tests: pure plan functions + the engine driven by a fake audio clock.
// Run: node tests/test-plan.mjs
import * as plan from '../js/plan.js';
import { normalize } from '../js/settings.js';
import { createSession } from '../js/engine.js';
import { FakeAudioContext, manualTimers } from './fake-audio.mjs';

let pass = 0, fail = 0;
const assert = (cond, msg) => { if (cond) pass++; else { fail++; console.error('FAIL:', msg); } };

// ---------- plan ----------
assert(plan.spoken('A') === 'ay', 'A spoken phonetically');
assert(plan.spoken('G') === 'gee' && plan.spoken('C') === 'see', 'G and C spelled distinctly');
assert(plan.spoken('F♯') === 'eff sharp', 'sharp spoken');
assert(plan.spoken('B♭') === 'bee flat', 'flat spoken');
assert(plan.notePool({ accidentals: false }).length === 7, 'naturals only');
assert(plan.notePool({ accidentals: true }).length === 12, 'all 12 with accidentals');

let prev = null, repeats = 0;
const pool = plan.notePool({ accidentals: false });
const seen = new Set();
for (let i = 0; i < 2000; i++) {
  const n = plan.pickNext(pool, prev);
  if (n === prev) repeats++;
  seen.add(n); prev = n;
}
assert(repeats === 0, 'never repeats the previous note');
assert(seen.size === 7, 'every note eventually comes up');
assert(plan.pickNext(['E'], 'E') === 'E', 'single-note pool still works');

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
  assert(bar2.now && bar2.next && bar2.now !== bar2.next, 'beat-1 call: now and next both shown, never equal');
  assert(said.length === bar2.playBars, 'beat-1 call: one call per bar except the last');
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
