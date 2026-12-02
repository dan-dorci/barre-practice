# Generate every chord name for each voice, verify each clip with Whisper,
# retry failures with alternative wordings, write passing clips as WAV.
import sys, os, re, json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
from faster_whisper import WhisperModel
SP = sys.argv[1]; voices = sys.argv[2].split(",")
OUT = f"{SP}/cliplib"
k = Kokoro(f"{SP}/models/onnx/model.onnx", f"{SP}/models/voices.npz")
w = WhisperModel("small.en", device="cpu", compute_type="int8")

ROOTS = {"C": "C", "D": "D", "E": "E", "F": "F", "G": "G", "A": "A", "B": "B",
         "Cs": "C sharp", "Ds": "D sharp", "Fs": "F sharp", "Gs": "G sharp", "As": "A sharp",
         "Db": "D flat", "Eb": "E flat", "Gb": "G flat", "Ab": "A flat", "Bb": "B flat"}
# Alternative spellings to try if the plain letter isn't heard right.
ALT = {"A": ["Ay"], "B": ["Bee"], "C": ["See", "Sea", "Cee"], "D": ["Dee"], "E": ["Ee", "Eee", "E!", "Eeee"], "F": ["Eff"], "G": ["Gee"]}


IPA = {"A": "ˈeɪ", "B": "bˈiː", "C": "sˈiː", "D": "dˈiː", "E": "ˈiː", "F": "ˈɛf", "G": "dʒˈiː"}
IPA_REST = {"": "", " sharp": " ʃˈɑːɹp", " flat": " flˈæt"}


def variants(root_text, minor):
    letter, rest = root_text[0], root_text[1:]
    m = " minor" if minor else ""
    out = [(root_text + m + ".", False)] + [(a + rest + m + ".", False) for a in ALT[letter]]
    # last resort: exact phonemes, bypassing the text-to-phoneme step
    out.append((IPA[letter] + IPA_REST[rest] + (" mˈaɪnɚ" if minor else "") + ".", True))
    return out


SOUND = {"see": "c", "sea": "c", "si": "c", "dee": "d", "de": "d", "ee": "e", "eee": "e", "ef": "f", "eff": "f",
         "gee": "g", "ji": "g", "jee": "g", "ay": "a", "hey": "a", "bee": "b", "be": "b", "miner": "minor"}


ABBR = {"bb": "b flat", "db": "d flat", "eb": "e flat", "gb": "g flat"}


def norm(t):
    words = re.sub(r"[^a-z ]", " ", t.lower()).split()
    return " ".join(ABBR.get(x) or SOUND.get(x, x) for x in words)


def to16k(samples, sr):
    n = int(len(samples) * 16000 / sr)
    return np.interp(np.linspace(0, len(samples) - 1, n), np.arange(len(samples)), samples).astype(np.float32)


CARRIER = {}


def heard(samples, sr, v, lang):
    # Whisper hallucinates on half-second clips, so judge the clip after a
    # carrier phrase in the same voice; the shipped clip is only the name.
    if v not in CARRIER:
        c, csr = k.create("The chord is", voice=v, speed=1.0, lang=lang)
        CARRIER[v] = to16k(trim(c), csr)
    z = lambda sec: np.zeros(int(16000 * sec), np.float32)
    d = np.concatenate([z(0.3), CARRIER[v], z(0.25), to16k(samples, sr), z(0.6)])
    segs, _ = w.transcribe(d, language="en", beam_size=5, condition_on_previous_text=False)
    raw = " ".join(s.text for s in segs).strip()
    return re.sub(r"(?i)^\W*the (?:c+h?ords?|court|core|cord),? is\W*", "", raw)


def trim(s):
    idx = np.where(np.abs(s) > 0.02)[0]
    return s[max(0, idx[0] - 240): idx[-1] + 2400] if len(idx) else s


report = {}
for v in voices:
    lang = "en-gb" if v[0] == "b" else "en-us"
    os.makedirs(f"{OUT}/{v}", exist_ok=True)
    fails, used = [], {}
    for key, rt in ROOTS.items():
        for minor in (False, True):
            name = key + ("m" if minor else "")
            expect = norm(rt) + (" minor" if minor else "")
            if os.path.exists(f"{OUT}/{v}/{name}.wav"):
                continue  # already verified
            got, raw = None, ""
            for full, ph, speed in [(f, p, sp) for sp in (1.0, 0.85) for f, p in variants(rt, minor)]:
                s, sr = k.create(full, voice=v, speed=speed, lang=lang, is_phonemes=ph)
                s = trim(s)
                raw = heard(s, sr, v, lang)
                if norm(raw) == expect:
                    got = (s, sr, f"{full} @{speed}")
                    break
            if got:
                sf.write(f"{OUT}/{v}/{name}.wav", got[0], got[1])
                used[name] = got[2]
            else:
                fails.append(f"{name}({raw})")
    report[v] = {"fails": fails, "text": used}
    print(v.ljust(11), "all ok" if not fails else "FAILED: " + " ".join(fails), flush=True)
    json.dump(report, open(f"{SP}/gen/report-{'-'.join(voices)}.json", "w"), indent=1)
