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
const contexts = [];
window.AudioContext = class extends FakeAudioContext { constructor() { super(); ctx = this; contexts.push(this); } };
const spoken = [];
const VOICES = [
  { name: 'Samantha', lang: 'en-US', voiceURI: 'samantha' },
  { name: 'Jester', lang: 'en-US', voiceURI: 'jester' },
  { name: 'Amélie', lang: 'fr-CA', voiceURI: 'amelie' },
];
global.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
window.speechSynthesis = {
  speak: (u) => { if (u.text.trim()) spoken.push({ text: u.text, voice: u.voice?.name }); },
  cancel() {}, getVoices: () => VOICES, addEventListener() {}, removeEventListener() {},
};

// Voice packs: serve any file as dummy bytes; "decode" to a stub buffer.
global.fetch = async () => new Response(new ArrayBuffer(16));
window.OfflineAudioContext = class { decodeAudioData(b, ok) { const buf = { duration: 30 }; ok?.(buf); return Promise.resolve(buf); } };
const { PACKS } = await import('../js/voicepacks.js');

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
assert(text().includes('2:00'), 'default session length 2:00');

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
const less = document.querySelector('[aria-label="Session length -10"]');
for (let i = 0; i < 6; i++) { less.click(); await sleep(20); } // 2:00 → 1:00
assert(text().includes('1:00'), 'session length steps by 10s');
assert(JSON.parse(localStorage.getItem('barre-practice-settings')).seconds === 60, 'settings persisted');

// Voice picker: English voices only, choice saved, Test speaks with it
const select = document.querySelector('.voice-select');
const names = [...select.options].map((o) => o.textContent);
assert(names.slice(0, PACKS.length).join() === PACKS.map((p) => p.name).join(), 'recorded voices listed first');
assert(select.value === `pack:${PACKS[0]?.id}`, 'a recorded voice is the default');
assert(names.slice(PACKS.length).join() === 'iPhone default,Jester,Samantha', `English iPhone voices listed (got ${names})`);
select.value = 'jester';
select.dispatchEvent(new window.Event('change', { bubbles: true }));
await sleep(20);
await tap('Test');
assert(spoken.at(-1).voice === 'Jester' && spoken.at(-1).text.includes('gee'), 'Test speaks in the chosen voice');
spoken.length = 0;
await tap('A–G + ♯/♭');
assert(JSON.parse(localStorage.getItem('barre-practice-settings')).accidentals === true, 'sharps/flats toggle saved');
await tap('A–G');

// Run a session
await tap('Start');
assert(text().includes('Get ready'), 'count-in bar');
await advance(1.2);                   // reach beat 2 of the count-in
const firstCall = document.querySelector('.next-note')?.textContent;
assert(/^[A-G]$/.test(firstCall), `next chord shown on beat 2 (got "${firstCall}")`);
assert(spoken.length === 1 && spoken[0].voice === 'Jester', 'and spoken aloud in the chosen voice');
await advance(3);                     // into bar 1
assert(text().includes('Bar 1 of 15'), 'progress shown');
assert(document.querySelector('.now').textContent === firstCall, 'called chord is now current');

// Stop returns to setup
await tap('Stop');
assert(text().includes('Barre Practice'), 'stop returns to setup');
assert(contexts[0].state === 'closed', 'stop closes the audio context');

// Second run after Stop (this was broken on iPhone): fresh context, plays again
spoken.length = 0;
await tap('Start');
assert(contexts.length === 2 && ctx === contexts[1], 'start makes a fresh audio context');
const clicksBefore = ctx.clicks.length;
await advance(1.2);
assert(ctx.clicks.length > clicksBefore, 'second run clicks');
assert(/^[A-G]$/.test(document.querySelector('.next-note')?.textContent), 'second run shows the next chord');
assert(spoken.length === 1, 'second run speaks');
await tap('Stop');

// Recorded voice: clip scheduled exactly on the call beat, no phone speech
select.value = `pack:${PACKS[0].id}`;
select.dispatchEvent(new window.Event('change', { bubbles: true }));
await sleep(30);
spoken.length = 0;
await tap('Start');
await advance(1.2);
const beat2 = ctx.clicks[1].t;
assert(ctx.clips?.length === 1 && ctx.clips[0].t === beat2, 'clip starts exactly on beat 2');
const shown = document.querySelector('.next-note').textContent;
const seg = PACKS[0].clips[shown];
assert(seg && ctx.clips[0].offset === seg[0], 'clip for the shown chord is the one played');
assert(spoken.length === 0, 'no phone speech when a recorded clip plays');
await tap('Stop');

// Key mode: progression in order, with numerals
await tap('Key');
const keySel = document.querySelector('[aria-label="Key"]');
keySel.value = 'E'; keySel.dispatchEvent(new window.Event('change', { bubbles: true }));
const progSel = document.querySelector('[aria-label="Progression"]');
progSel.value = 'pop'; progSel.dispatchEvent(new window.Event('change', { bubbles: true }));
await sleep(30);
await tap('Start');
const nowSeq = [];
for (let i = 0; i < 5; i++) { await advance(i ? 4 : 4.3); nowSeq.push(document.querySelector('.now').textContent); }
assert(nowSeq.join(' ') === 'EI BV C♯mvi AIV EI', `I–V–vi–IV in E with numerals (got ${nowSeq.join(' ')})`);
await tap('Stop');
await tap('Random');

// Full session to the end screen
await tap('Start');
for (let i = 0; i < 70; i++) await advance(1);
assert(text().includes('Done'), 'reaches the done screen');
assert(text().includes('15 chords at 60 BPM'), 'summary');
await tap('Settings');
assert(text().includes('Barre Practice'), 'back to setup from done');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
