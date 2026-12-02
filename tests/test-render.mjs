// UI walkthrough in jsdom: boots the real app with fake audio/speech, changes
// settings, starts a session and steps the audio clock through it.
// Run: node tests/test-render.mjs
import { JSDOM } from 'jsdom';
import { FakeAudioContext } from './fake-audio.mjs';

const dom = new JSDOM('<!DOCTYPE html><html><body><div id="app"></div></body></html>', { url: 'http://localhost/' });
global.window = dom.window;
global.document = dom.window.document;
global.localStorage = dom.window.localStorage;
global.requestAnimationFrame = (cb) => setTimeout(cb, 0);
global.cancelAnimationFrame = clearTimeout;

let ctx;
window.AudioContext = class extends FakeAudioContext { constructor() { super(); ctx = this; } };
const spoken = [];
global.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
window.speechSynthesis = { speak: (u) => { if (u.text.trim()) spoken.push(u.text); }, cancel() {} };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const assert = (cond, msg) => { if (cond) pass++; else { fail++; console.error('FAIL:', msg); } };
const text = () => document.getElementById('app').textContent;
const button = (label) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === label);
const tap = async (label) => { const b = button(label); if (!b) throw new Error(`no button "${label}"`); b.click(); await sleep(20); };
// Advance the fake audio clock; the engine's real 25ms interval does the rest.
const advance = async (seconds) => { ctx.currentTime += seconds; await sleep(40); };

await import('../js/app.js');
await sleep(50);

// Setup screen with defaults
assert(text().includes('Barre Practice'), 'setup screen renders');
assert(text().includes('60 BPM'), 'default tempo 60');
assert(text().includes('3.0s of warning'), 'default: call on 2 in 4/4 at 60bpm = 3s warning');

// Changing settings
await tap('+5');
assert(text().includes('65 BPM'), '+5 bumps tempo');
await tap('-5');
await tap('1');                       // call on beat 1
assert(text().includes('4.0s of warning'), 'call on beat 1 → 4s warning');
await tap('3/4');
assert(!button('4'), 'call-beat options shrink to the bar length');
await tap('4/4');
await tap('2');
const less = document.querySelector('[aria-label="Session length -1"]');
for (let i = 0; i < 4; i++) { less.click(); await sleep(20); } // 5 → 1 minute
assert(text().includes('1 min'), 'session length stepper');
assert(JSON.parse(localStorage.getItem('barre-practice-settings')).minutes === 1, 'settings persisted');
await tap('A–G + ♯/♭');
assert(text().includes('F♯'), 'accidental pool shown');
await tap('A–G');

// Run a session
await tap('Start');
assert(text().includes('Get ready'), 'count-in bar');
await advance(1.2);                   // reach beat 2 of the count-in
const firstCall = document.querySelector('.next-note')?.textContent;
assert(/^[A-G]$/.test(firstCall), `next chord shown on beat 2 (got "${firstCall}")`);
assert(spoken.length === 1, 'and spoken aloud');
await advance(3);                     // into bar 1
assert(text().includes('Bar 1 of 15'), 'progress shown');
assert(document.querySelector('.now').textContent === firstCall, 'called chord is now current');

// Stop returns to setup
await tap('Stop');
assert(text().includes('Barre Practice'), 'stop returns to setup');

// Full session to the end screen
await tap('Start');
for (let i = 0; i < 70; i++) await advance(1);
assert(text().includes('Done'), 'reaches the done screen');
assert(text().includes('15 chords at 60 BPM'), 'summary');
await tap('Settings');
assert(text().includes('Barre Practice'), 'back to setup from done');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
