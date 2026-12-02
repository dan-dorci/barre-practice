// Minimal Web Audio stand-in with a hand-cranked clock, so tests can step a
// session through time without real audio or real waiting.
const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
const node = () => ({ connect(n) { return n; }, disconnect() {} });

export class FakeAudioContext {
  constructor() { this.currentTime = 0; this.state = 'running'; this.destination = node(); this.clicks = []; }
  resume() { return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
  createBufferSource() {
    const ctx = this;
    return { ...node(), buffer: null, start(t, offset, dur) { (ctx.clips ||= []).push({ t, offset, dur }); }, stop() {} };
  }
  createGain() { return { ...node(), gain: param() }; }
  createOscillator() {
    const ctx = this;
    const osc = { ...node(), frequency: param(), start(t) { ctx.clicks.push({ t, hz: osc.frequency.value }); }, stop() {} };
    return osc;
  }
}

// Timers that only fire when the test says so.
export function manualTimers() {
  const fns = new Map(); let id = 0;
  return {
    setInterval(fn) { fns.set(++id, fn); return id; },
    clearInterval(i) { fns.delete(i); },
    fire() { [...fns.values()].forEach((f) => f()); },
    get active() { return fns.size; },
  };
}
