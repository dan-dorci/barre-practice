import { html, useState, useEffect } from '../ui.js';
import { LIMITS, TIME_SIGS, SECONDS_STEP } from '../settings.js';
import { leadSeconds, formatDuration } from '../plan.js';
import { KEYS, PROGRESSIONS, spoken } from '../theory.js';
import { listVoices, onVoicesChanged, speak, previewContext } from '../platform.js';
import { PACKS, packFor, packValue, previewPack } from '../clips.js';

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
      ${label && html`<div class="field-label">${label}</div>`}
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
  const sample = [{ root: 'C', minor: false }, { root: 'G', minor: false }, { root: 'F♯', minor: true }];
  const test = () => {
    const pack = packFor(value);
    if (pack) previewPack(previewContext(), pack, sample);
    else speak(sample.map(spoken).join(', '), value);
  };
  return html`
    <div class="field">
      <div class="field-label">Voice</div>
      <div class="voice-row">
        <select class="voice-select" aria-label="Voice" value=${value}
          onChange=${(e) => onChange(e.target.value)}>
          <optgroup label="Recorded voices">
            ${PACKS.map((p) => html`<option value=${packValue(p)}>${p.name}</option>`)}
          </optgroup>
          <optgroup label="iPhone voices">
            <option value="system">iPhone default</option>
            ${voices.map((v) => html`<option value=${v.voiceURI}>${v.name}</option>`)}
          </optgroup>
        </select>
        <button class="step" onClick=${test}>Test</button>
      </div>
    </div>`;
}

function KeyPicker({ settings, update }) {
  return html`
    <div class="field">
      <div class="voice-row">
        <select class="voice-select key-select" aria-label="Key" value=${settings.key}
          onChange=${(e) => update({ key: e.target.value })}>
          ${KEYS.map((k) => html`<option value=${k}>${k} major</option>`)}
        </select>
        <select class="voice-select" aria-label="Progression" value=${settings.progression}
          onChange=${(e) => update({ progression: e.target.value })}>
          ${PROGRESSIONS.map((p) => html`<option value=${p.id}>${p.name}</option>`)}
        </select>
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

      <${Segmented} label="Chords" value=${s.mode}
        options=${[['random', 'Random'], ['minors', '+ Minors'], ['key', 'Key']]}
        onChange=${(mode) => update({ mode })} />

      ${s.mode === 'key'
        ? html`<${KeyPicker} settings=${s} update=${update} />`
        : html`<${Segmented} value=${s.accidentals}
            options=${[[false, 'A–G'], [true, 'A–G + ♯/♭']]}
            onChange=${(accidentals) => update({ accidentals })} />`}

      <${VoicePicker} value=${s.voice} onChange=${(voice) => update({ voice })} />

      <button class="start" onClick=${onStart}>Start</button>
    </div>`;
}
