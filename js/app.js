import { html, render, useState, useRef, useEffect } from './ui.js';
import { loadSettings, saveSettings, normalize } from './settings.js';
import { createSession } from './engine.js';
import { freshAudioContext, closeAudio, unlockSpeech, speak, keepAwake } from './platform.js';
import { packFor, loadPack, clipPlayer } from './clips.js';
import { Setup } from './views/Setup.js';
import { Practice } from './views/Practice.js';

function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [view, setView] = useState(null); // null = setup screen
  const session = useRef(null);

  // Functional update: two quick changes must both stick (a stale closure
  // made the second change overwrite the first).
  const update = (patch) => setSettings((prev) => {
    const next = normalize({ ...prev, ...patch });
    saveSettings(next);
    return next;
  });

  // Must run inside the Start tap: unlocks audio + speech on iOS.
  const start = () => {
    session.current?.stop();
    const ctx = freshAudioContext();
    unlockSpeech();
    keepAwake(true);
    session.current = createSession({
      ctx, settings, speak,
      playClip: clipPlayer(ctx, packFor(settings.voice)),
      onChange: (v) => { setView(v); if (v.done) keepAwake(false); },
    });
    setView(session.current.view());
    session.current.start();
  };

  const stop = () => {
    session.current?.stop();
    session.current = null;
    window.speechSynthesis?.cancel();
    closeAudio();
    keepAwake(false);
    setView(null);
  };

  useEffect(() => () => session.current?.stop(), []);
  // Preload the chosen voice pack so it's decoded before Start is tapped.
  useEffect(() => { loadPack(packFor(settings.voice)); }, [settings.voice]);

  return view
    ? html`<${Practice} view=${view} settings=${settings} onStop=${stop} onAgain=${start} />`
    : html`<${Setup} settings=${settings} update=${update} onStart=${start} />`;
}

render(html`<${App} />`, document.getElementById('app'));

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW registration failed', e));
}
