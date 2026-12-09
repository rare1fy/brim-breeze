"""Generate breezy Animal Crossing style seaside island cafe acoustic guitar + marimba vinyl BGM loop."""
import base64
import os
import subprocess
from pathlib import Path

import lameenc
import numpy as np
import pyloudnorm as pyln
import soundfile as sf

SA3 = Path(r"C:/Users/liufengyun/ai-tools/stable-audio-3/optimized/tflite")
SA3PY = SA3 / ".venv/Scripts/python.exe"
OUT_DIR = Path(r"C:/Users/liufengyun/Documents/GameProtos/sfx/out_patisserie_asmr")
RAW = OUT_DIR / "rawL" / "turntable_acnh_raw.wav"
MP3 = OUT_DIR / "mp3" / "turntable_lofi.mp3"
ENV = {**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUTF8": "1"}

prompt = (
    "Cheerful cozy tropical island seaside cafe acoustic background music loop like Animal Crossing: "
    "breezy gentle nylon acoustic guitar strumming, cute warm wooden marimba melody, light ukulele plucks, "
    "subtle cozy vinyl record warmth, sunny relaxing afternoon vibe, instrumental only, 98 BPM"
)
cmd = [
    str(SA3PY),
    str(SA3 / "scripts/sa3_tflite.py"),
    "--prompt", prompt,
    "--dit", "sm-music",
    "--decoder", "same-l",
    "--seconds", "20",
    "--seed", "77",
    "--threads", "8",
    "--out", str(RAW),
]
r = subprocess.run(cmd, cwd=SA3, env=ENV)
if r.returncode != 0 or not RAW.exists():
    raise RuntimeError(f"SA3 music failed: {r.returncode}")

y, sr = sf.read(RAW, always_2d=True)
m = y.mean(1).astype(np.float32)
a, Ln, Cn = int(1.5 * sr), int(14.0 * sr), int(2.0 * sr)
body = m[a : a + Ln].copy()
after = m[a + Ln : a + Ln + Cn]
t = np.linspace(0, 1, Cn, dtype=np.float32)
body[:Cn] = body[:Cn] * np.sqrt(t) + after * np.sqrt(1 - t)

cur = pyln.Meter(sr).integrated_loudness(body.astype(np.float64))
if np.isfinite(cur):
    body *= 10.0 ** ((-20.0 - cur) / 20.0)
pk = float(np.abs(body).max())
if pk > 0.89:
    body *= 0.89 / pk

enc = lameenc.Encoder()
enc.set_bit_rate(48)
enc.set_in_sample_rate(sr)
enc.set_channels(1)
enc.set_quality(2)
MP3.write_bytes(enc.encode((np.clip(body, -1, 1) * 32767).astype("<i2").tobytes()) + enc.flush())

entries = {}
tot = 0
for p in sorted((OUT_DIR / "mp3").glob("*.mp3")):
    b = p.read_bytes()
    tot += len(b)
    entries[p.stem] = base64.b64encode(b).decode("ascii")

dst = Path(r"C:/Users/liufengyun/Documents/GameProtos/patisserie-pack/src/assets/sfxData.ts")
lines = [
    "// Stable Audio 3 ASMR Foley + Breezy Animal Crossing Island Cafe Vinyl Loop (Base64 MP3).",
    "",
    "export const SFX_BASE64: Record<string, string> = {",
]
for k, v in entries.items():
    lines.append(f'  "{k}": "{v}",')
lines += ["};", ""]
dst.write_text("\n".join(lines), encoding="utf-8")
print(f"Updated sfxData.ts ({len(entries)} clips, {tot / 1024:.1f} KB)", flush=True)
