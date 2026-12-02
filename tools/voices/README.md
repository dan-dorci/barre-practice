# Voice pack build (not served by the app)

Offline scripts that made `voices/*.mp3` and `js/voicepacks.js`.

1. `python -m venv tts && tts/bin/pip install kokoro-onnx faster-whisper soundfile huggingface_hub`
2. Download `onnx/model.onnx` and `voices/<id>.bin` from Hugging Face
   `onnx-community/Kokoro-82M-v1.0-ONNX` into `$SCRATCH/models/`, and pack the
   voice arrays into `models/voices.npz` (`np.fromfile(..., float32).reshape(-1, 1, 256)`).
3. `build.py $SCRATCH am_fenrir,af_heart` — one clip per chord name, each verified by Whisper
   (`small.en`) after a carrier phrase; failed names retry other spellings, phonemes, and a slower speed.
   Already-verified clips are skipped on rerun.
4. `effects.py $SCRATCH am_fenrir` — robot/chipmunk variants, re-verified.
5. `sprite.py $SCRATCH <repo> am_fenrir:Fenrir,af_heart:Heart,...` — MP3 sprites + `js/voicepacks.js`.
   Then add the MP3s to `sw.js` ASSETS and bump `CACHE`.

Whisper is unreliable on isolated single letters (E↔A, C↔Z), so a disputed clip is worth checking by ear.
Shipped: Fenrir (all names verified), Heart (E disputed), Robot = Fenrir + robot effect (C♯ disputed).
