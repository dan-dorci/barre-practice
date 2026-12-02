# Make effect variants of a verified voice and re-verify every clip.
import sys, os, re, subprocess, numpy as np, soundfile as sf
SP = sys.argv[1]
from kokoro_onnx import Kokoro
from faster_whisper import WhisperModel
k = Kokoro(f"{SP}/models/onnx/model.onnx", f"{SP}/models/voices.npz")
w = WhisperModel("small.en", device="cpu", compute_type="int8")
NEEDED = "A Ab Abm Am Asm B Bb Bbm Bm C Cm Cs Csm D Db Dm Dsm E Eb Ebm Em F Fm Fs Fsm G Gb Gm Gsm".split()
EFFECTS = {
    # pitch up ~5 semitones and faster: chipmunk
    "chipmunk": "asetrate=24000*1.25,aresample=24000",
    # robot: flatten phase in the FFT, then a little metallic ring
    "robot": "asplit[a][b];[b]afftfilt=real='hypot(re,im)':imag='0':win_size=512:overlap=0.75[r];[a][r]amix=inputs=2:weights='0.45 1',volume=2",
}
SOUND = {"flatminer": "flat minor", "liner": "minor", "miner": "minor", "see": "c", "sea": "c", "si": "c", "dee": "d", "ee": "e", "ef": "f", "eff": "f", "gee": "g", "ay": "a",
         "hey": "a", "bee": "b", "be": "b"}
ABBR = {"bb": "b flat", "db": "d flat", "eb": "e flat", "gb": "g flat"}
def norm(t):
    return " ".join(ABBR.get(x) or SOUND.get(x, x) for x in re.sub(r"[^a-z ]", " ", t.lower()).split())
def expect(cid):
    m = cid.endswith("m"); r = cid[:-1] if m else cid
    root = r[0].lower() + (" sharp" if r[1:] == "s" else " flat" if r[1:] == "b" else "")
    return root + (" minor" if m else "")
def fx(src, dst, chain):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", src, "-af", chain, "-ar", "24000", dst], check=True)
def to16k(s, sr):
    n = int(len(s) * 16000 / sr); return np.interp(np.linspace(0, len(s) - 1, n), np.arange(len(s)), s).astype(np.float32)
z = lambda t: np.zeros(int(16000 * t), np.float32)
base = sys.argv[2]
c, sr = k.create("The chord is", voice=base, speed=1.0, lang="en-us")
idx = np.where(np.abs(c) > 0.02)[0]; c = c[idx[0]: idx[-1] + 2400]
sf.write(f"{SP}/gen/carrier.wav", c, sr)
for name, chain in EFFECTS.items():
    out = f"{SP}/cliplib/{base}_{name}"; os.makedirs(out, exist_ok=True)
    fx(f"{SP}/gen/carrier.wav", f"{SP}/gen/carrier_{name}.wav", chain)
    cw, csr = sf.read(f"{SP}/gen/carrier_{name}.wav", dtype="float32")
    fails = []
    for cid in NEEDED:
        fx(f"{SP}/cliplib/{base}/{cid}.wav", f"{out}/{cid}.wav", chain)
        d, dsr = sf.read(f"{out}/{cid}.wav", dtype="float32")
        audio = np.concatenate([z(.3), to16k(cw, csr), z(.25), to16k(d, dsr), z(.6)])
        segs, _ = w.transcribe(audio, language="en", beam_size=5, condition_on_previous_text=False)
        raw = " ".join(x.text for x in segs).strip()
        heard = norm(re.sub(r"(?i)^\W*the (?:c+h?ords?|court|core|cord),? is\W*", "", raw))
        heard = re.sub(r"^a (?=[b-g]\b)", "", heard)
        if heard != expect(cid): fails.append(f"{cid}({raw})")
    print(f"{base}_{name}".ljust(18), "all ok" if not fails else "FAILED: " + " ".join(fails), flush=True)
