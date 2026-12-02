import { html, useState, useEffect } from '../ui.js';
import { LIMITS, TIME_SIGS, SECONDS_STEP } from '../settings.js';
import { leadSeconds, formatDuration, spoken } from '../plan.js';
import { listVoices, onVoicesChanged, speak } from '../platform.js';

function Stepper({ label, value, display, unit, onChange, steps, children }) {
  return html`
    <div class="field">
      <div class="field-label">${label}</div>
      <div class="stepper">
        ${steps.map((d) => d < 0 && html`<button class="step" aria-label=${`${label} ${d}`} onClick=${() => onChange(value + d)}>${d}</button>`)}
        <div class="stepper-value"><span class="big">${display ?? value}</span>${unit && html` <span class="unit">${unit}</span>`}</div>
        ${steps.map((d) => d > 0 && html`<button class="step" aria-label=${`${label} +${d}`} onClick=${() => onChange(value + d)}>+${d}</button>`)}
      </div>
      ${children}
    </div>`;
}

function Segmented({ label, hint, options, value, onChange }) {
  return html`
    <div class="field">
      <div class="field-label">${label}</div>
      <div class="segmented">
        ${options.map(([v, text]) => html`
          <button class=${v === value ? 'seg on' : 'seg'} onClick=${() => onChange(v)}>${text}</button>`)}
      </div>
      ${hint && html`<div class="hint">${hint}</div>`}
    </div>`;
}

function useVoices() {
  const [voices, setVoices] = useState(listVoices);
  useEffect(() => onVoicesChanged(() => setVoices(listVoices())), []);
  return voices;
}

function VoicePicker({ value, onChange }) {
  const voices = useVoices();
  const test = () => speak(['C', 'G', 'E'].map(spoken).join(', '), value);
  return html`
    <div class="field">
      <div class="field-label">Voice</div>
      <div class="voice-row">
        <select class="voice-select" aria-label="Voice" value=${value}
          onChange=${(e) => onChange(e.target.value)}>
          <option value="">Default</option>
          ${voices.map((v) => html`<option value=${v.voiceURI}>${v.name}</option>`)}
        </select>
        <button class="step" onClick=${test}>Test</button>
      </div>
    </div>`;
}

export function Setup({ settings, update, onStart }) {
  const s = settings;
  const lead = leadSeconds(s.bpm, s.beats, s.callBeat);
  const beatOpts = Array.from({ length: s.beats }, (_, i) => [i + 1, String(i + 1)]);
  return html`
    <div class="screen setup">
      <h1 class="title">Barre Practice</h1>

      <${Stepper} label="Tempo" value=${s.bpm} unit="BPM" steps=${[-5, -1, 1, 5]}
        onChange=${(bpm) => update({ bpm })}>
        <input type="range" class="bpm-slider" aria-label="Tempo"
          min=${LIMITS.bpm[0]} max=${LIMITS.bpm[1]} value=${s.bpm}
          onInput=${(e) => update({ bpm: Number(e.target.value) })} />
      <//>

      <${Segmented} label="Time signature" value=${s.beats}
        options=${TIME_SIGS.map((b) => [b, `${b}/4`])}
        onChange=${(beats) => update({ beats })} />

      <${Segmented} label="Call the next chord on beat" value=${s.callBeat}
        options=${beatOpts}
        hint=${`${lead.toFixed(1)}s of warning before the change`}
        onChange=${(callBeat) => update({ callBeat })} />

      <${Stepper} label="Session length" value=${s.seconds} display=${formatDuration(s.seconds)}
        steps=${[-SECONDS_STEP, SECONDS_STEP]}
        onChange=${(seconds) => update({ seconds })} />

      <${Segmented} label="Chords (major)" value=${s.accidentals}
        options=${[[false, 'A–G'], [true, 'A–G + ♯/♭']]}
        onChange=${(accidentals) => update({ accidentals })} />

      <${VoicePicker} value=${s.voice} onChange=${(voice) => update({ voice })} />

      <button class="start" onClick=${onStart}>Start</button>
    </div>`;
}
