// Chords, keys and progressions. A chord is { root: 'F♯', minor: bool,
// numeral?: 'vi' }. Roots are spelled properly for their key (G♯ in E major,
// A♭ in E♭ major), so the name you see and hear matches standard notation.

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
const DEGREE_MINOR = [false, true, true, false, false, true]; // I ii iii IV V vi
const NUMERALS = ['I', 'ii', 'iii', 'IV', 'V', 'vi'];

// Keys in circle-of-fifths order, using the common guitar spelling for each.
export const KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'D♭', 'A♭', 'E♭', 'B♭', 'F'];

export const NATURALS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const ACCIDENTALS = ['C♯', 'E♭', 'F♯', 'A♭', 'B♭'];

export const PROGRESSIONS = [
  { id: 'pop', name: 'I–V–vi–IV', degrees: [1, 5, 6, 4] },
  { id: 'one-four-five', name: 'I–IV–V', degrees: [1, 4, 5] },
  { id: 'fifties', name: 'I–vi–IV–V', degrees: [1, 6, 4, 5] },
  { id: 'sad', name: 'vi–IV–I–V', degrees: [6, 4, 1, 5] },
  { id: 'two-five-one', name: 'ii–V–I', degrees: [2, 5, 1] },
  { id: 'blues', name: '12-bar blues', degrees: [1, 1, 1, 1, 4, 4, 1, 1, 5, 4, 1, 5] },
  { id: 'random', name: 'Random from key', degrees: null },
];

const pcOf = (root) => {
  const acc = root.slice(1);
  return (LETTER_PC[root[0]] + (acc === '♯' ? 1 : acc === '♭' ? -1 : 0) + 12) % 12;
};

// Major scale of a key, spelled with one of each letter.
export function scale(key) {
  const start = LETTERS.indexOf(key[0]);
  const tonic = pcOf(key);
  return MAJOR_STEPS.map((step, i) => {
    const letter = LETTERS[(start + i) % 7];
    let diff = ((tonic + step - LETTER_PC[letter]) % 12 + 12) % 12;
    if (diff > 6) diff -= 12;
    return letter + (diff > 0 ? '♯'.repeat(diff) : '♭'.repeat(-diff));
  });
}

// Diatonic triad on a scale degree (1–6; vii° is left out — not a barre chord).
export function diatonic(key, degree) {
  return { root: scale(key)[degree - 1], minor: DEGREE_MINOR[degree - 1], numeral: NUMERALS[degree - 1] };
}

export const chordLabel = (c) => c.root + (c.minor ? 'm' : '');
const sameChord = (a, b) => !!a && !!b && a.root === b.root && a.minor === b.minor;

// Clip file id: 'F♯' minor → 'Fsm', 'B♭' → 'Bb'.
export const chordId = (c) => c.root.replace('♯', 's').replace('♭', 'b') + (c.minor ? 'm' : '');

const LETTER_SOUND = { A: 'ay', B: 'bee', C: 'see', D: 'dee', E: 'ee', F: 'eff', G: 'gee' };

// Text for the phone's own speech engine (fallback voice). Spelled
// phonetically: a bare "A" is read as the article, "jee" came out as C.
export function spoken(c) {
  const acc = c.root.slice(1);
  return LETTER_SOUND[c.root[0]] + (acc === '♯' ? ' sharp' : acc === '♭' ? ' flat' : '') + (c.minor ? ' minor' : '');
}

// Random pick that never repeats the previous chord.
function pickDifferent(options, prev, rand) {
  const pool = options.length > 1 ? options.filter((c) => !sameChord(c, prev)) : options;
  return pool[Math.floor(rand() * pool.length)];
}

// The chords a session can draw from, given the settings (for random modes).
export function randomPool({ mode, accidentals, key }) {
  if (mode === 'key') return [1, 2, 3, 4, 5, 6].map((d) => diatonic(key, d));
  const roots = accidentals ? [...NATURALS, ...ACCIDENTALS] : NATURALS;
  const majors = roots.map((root) => ({ root, minor: false }));
  return mode === 'minors' ? [...majors, ...roots.map((root) => ({ root, minor: true }))] : majors;
}

// Returns next(): the chord to call each bar, per the chosen mode.
export function chordSource(settings, rand = Math.random) {
  const prog = PROGRESSIONS.find((p) => p.id === settings.progression) || PROGRESSIONS[0];
  if (settings.mode === 'key' && prog.degrees) {
    let i = 0;
    return () => diatonic(settings.key, prog.degrees[i++ % prog.degrees.length]);
  }
  const pool = randomPool(settings);
  let prev = null;
  return () => (prev = pickDifferent(pool, prev, rand));
}

// Every chord name any mode can produce — the set of clips a voice pack needs.
export function allChordIds() {
  const ids = new Set();
  for (const m of [false, true]) for (const r of [...NATURALS, ...ACCIDENTALS]) ids.add(chordId({ root: r, minor: m }));
  for (const k of KEYS) for (let d = 1; d <= 6; d++) ids.add(chordId(diatonic(k, d)));
  return [...ids].sort();
}
