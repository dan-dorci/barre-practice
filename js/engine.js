// The practice session: a Web Audio metronome with a lookahead scheduler
// (clicks are scheduled on the audio clock, so they never drift), plus a queue
// of UI/speech events that fire when the audio clock reaches them.
//
// Dependencies are injected so tests can drive it with a fake clock.

import { beatInfo, beatSeconds, pickNext, notePool, playBarCount, spoken } from './plan.js';

const LOOKAHEAD = 0.12;    // schedule audio this far ahead (s)
const TICK_MS = 25;        // scheduler wake-up interval
const SPEECH_LEAD = 0.06;  // start speaking a touch early to cover TTS latency
const START_DELAY = 0.15;  // gap between tapping Start and the first click

// Wrapped so they're called unbound: browsers throw "Illegal invocation" if
// setInterval runs with `this` set to some other object.
const defaultTimers = {
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (id) => clearInterval(id),
};

export function createSession({
  ctx, settings, speak, onChange,
  rand = Math.random,
  timers = defaultTimers,
}) {
  const { bpm, beats, callBeat } = settings;
  const pool = notePool(settings);
  const spb = beatSeconds(bpm);
  const playBars = playBarCount(settings.seconds, bpm, beats);

  // What the UI renders.
  const view = { bar: 0, beat: 0, playBars, now: null, next: null, done: false, chordsPlayed: 0 };

  const out = ctx.createGain();
  out.connect(ctx.destination);

  let bar = 0, beat = 1;
  let nextTime = ctx.currentTime + START_DELAY;
  let lastCalled = null;
  let scheduling = true;
  const queue = [];

  function click(time, accent) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.frequency.value = accent ? 1500 : 1000;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(accent ? 0.9 : 0.5, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    osc.connect(env).connect(out);
    osc.start(time);
    osc.stop(time + 0.06);
  }

  function scheduleAhead() {
    while (scheduling && nextTime < ctx.currentTime + LOOKAHEAD) {
      if (bar > playBars) {
        queue.push({ time: nextTime, type: 'end' });
        scheduling = false;
        break;
      }
      const info = beatInfo(bar, beat, playBars, callBeat);
      click(nextTime, info.accent);
      queue.push({ time: nextTime, type: 'beat', bar, beat, start: info.start });
      if (info.call) {
        lastCalled = pickNext(pool, lastCalled, rand);
        queue.push({ time: nextTime, type: 'call', note: lastCalled });
      }
      nextTime += spb;
      if (++beat > beats) { beat = 1; bar++; }
    }
  }

  function apply(ev) {
    if (ev.type === 'beat') {
      view.bar = ev.bar;
      view.beat = ev.beat;
      if (ev.start) {
        view.now = view.next;
        view.next = null;
        view.chordsPlayed = ev.bar;
      }
    } else if (ev.type === 'call') {
      view.next = ev.note;
      speak(spoken(ev.note), settings.voice);
    } else if (ev.type === 'end') {
      view.done = true;
      view.now = view.next = null;
      stop();
    }
  }

  function processDue() {
    let changed = false;
    const t = ctx.currentTime;
    // Queue is in time order; within one beat, 'beat' precedes 'call'.
    while (queue.length) {
      const ev = queue[0];
      const due = ev.type === 'call' ? ev.time - SPEECH_LEAD : ev.time;
      if (due > t) break;
      queue.shift();
      apply(ev);
      changed = true;
    }
    if (changed) onChange({ ...view });
  }

  function tick() {
    scheduleAhead();
    processDue();
  }

  let timer = null;
  function start() {
    tick();
    timer = timers.setInterval(tick, TICK_MS);
  }

  function stop() {
    if (timer != null) timers.clearInterval(timer);
    timer = null;
    scheduling = false;
    queue.length = 0;
    // Silence any clicks already scheduled in the lookahead window.
    try { out.disconnect(); } catch { /* already disconnected */ }
  }

  return { start, stop, tick, view: () => ({ ...view }) };
}
