import { html } from '../ui.js';

function BeatDots({ beats, beat, callBeat }) {
  return html`
    <div class="dots">
      ${Array.from({ length: beats }, (_, i) => {
        const n = i + 1;
        const cls = ['dot', n === beat && 'on', n === callBeat && 'call'].filter(Boolean).join(' ');
        return html`<div class=${cls}></div>`;
      })}
    </div>`;
}

export function Practice({ view, settings, onStop, onAgain }) {
  if (view.done) {
    return html`
      <div class="screen practice done">
        <div class="done-title">Done</div>
        <div class="done-sub">${view.playBars} chords at ${settings.bpm} BPM</div>
        <button class="start" onClick=${onAgain}>Again</button>
        <button class="quiet" onClick=${onStop}>Settings</button>
      </div>`;
  }
  const countIn = view.bar === 0;
  const lastBar = view.bar === view.playBars;
  return html`
    <div class="screen practice">
      <div class="progress">
        ${countIn ? 'Get ready' : `Bar ${view.bar} of ${view.playBars}`}
      </div>
      <div class="now-label">${view.now ? 'Now' : ' '}</div>
      <div class="now">${view.now || (countIn ? '–' : '')}</div>
      <div class=${view.next ? 'next show' : 'next'}>
        <span class="next-label">Next</span>
        <span class="next-note" key=${view.next + ':' + view.bar}>${view.next || ''}</span>
      </div>
      ${lastBar && html`<div class="last">Last bar</div>`}
      <${BeatDots} beats=${settings.beats} beat=${view.beat} callBeat=${settings.callBeat} />
      <button class="stop" onClick=${onStop}>Stop</button>
    </div>`;
}
