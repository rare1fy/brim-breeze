"""Generate & package 《微醺甜品室》 ASMR Foley + Spinning Vinyl Turntable Lo-Fi Music using local Stable Audio 3.
Run with: C:/Users/liufengyun/Documents/GameProtos/voice/.venv/Scripts/python.exe tools/gen_patisserie_audio.py
Outputs:
  - sfx/out_patisserie_asmr/mp3/*.mp3 (9 ASMR foley cues, sliced & -16 LUFS normalized via gen_v2.py)
  - sfx/out_patisserie_asmr/mp3/turntable_lofi.mp3 (14s seamless crossfaded twilight vinyl lo-fi jazz loop, -20 LUFS)
  - patisserie-pack/src/assets/sfxData.ts (inline base64 MP3 map for both single-file Web HTML & WeChat dist-wx!)
"""
import base64
import json
import os
import subprocess
import sys
import time
from pathlib import Path

import lameenc
import numpy as np
import pyloudnorm as pyln
import soundfile as sf

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parents[1]
SFX_DIR = ROOT.parent / "sfx"
OUT_DIR = SFX_DIR / "out_patisserie_asmr"
SA3 = Path(r"C:/Users/liufengyun/ai-tools/stable-audio-3/optimized/tflite")
SA3PY = SA3 / ".venv/Scripts/python.exe"
VOICE_PY = Path(sys.executable)

ENV = {
    **os.environ,
    "PYTHONIOENCODING": "utf-8",
    "PYTHONUTF8": "1",
    "SFX_SPEC": "cues_patisserie_asmr.json",
    "SFX_OUT": "out_patisserie_asmr",
    "SA3_DIT": "sm-sfx",
}


def run_step(cmd, cwd, env, label):
    t0 = time.time()
    print(f"=== {label} ===", flush=True)
    r = subprocess.run(cmd, cwd=cwd, env=env, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        raise RuntimeError(f"{label} failed with code {r.returncode}")
    print(f"=== {label} done in {time.time() - t0:.1f}s ===", flush=True)


def make_turntable_loop():
    raw_music = OUT_DIR / "rawL" / "turntable_lofi_raw.wav"
    mp3_music = OUT_DIR / "mp3" / "turntable_lofi.mp3"
    raw_music.parent.mkdir(parents=True, exist_ok=True)
    mp3_music.parent.mkdir(parents=True, exist_ok=True)

    if not raw_music.exists():
        prompt = (
            "Cozy twilight sunset beach bar lo-fi chillhop bossa nova vinyl record loop: "
            "warm dusty Rhodes electric piano chords, mellow muted nylon acoustic guitar, "
            "soft brushed percussion, gentle nostalgic vinyl record crackle, dreamy romantic summer evening vibe, "
            "instrumental only, 84 BPM"
        )
        cmd = [
            str(SA3PY),
            str(SA3 / "scripts/sa3_tflite.py"),
            "--prompt", prompt,
            "--negative-prompt", "vocals, singing, speech, loud drums, harsh distortion, rock, edm, bass drop",
            "--dit", "sm-music",
            "--decoder", "same-l",
            "--seconds", "20",
            "--seed", "42",
            "--threads", "8",
            "--out", str(raw_music),
        ]
        run_step(cmd, SA3, ENV, "Stable Audio 3 sm-music (turntable vinyl loop)")

    y, sr = sf.read(raw_music, always_2d=True)
    m = y.mean(1).astype(np.float32)

    # Seamless 14s equal-power crossfaded loop (skip first 1.5s intro transient)
    start_s = 1.5
    cross_s = 2.0
    loop_s = min(14.0, len(m) / sr - start_s - cross_s - 0.2)
    a = int(start_s * sr)
    Ln = int(loop_s * sr)
    Cn = int(cross_s * sr)
    body = m[a : a + Ln].copy()
    after = m[a + Ln : a + Ln + Cn]
    t = np.linspace(0.0, 1.0, Cn, dtype=np.float32)
    body[:Cn] = body[:Cn] * np.sqrt(t) + after * np.sqrt(1.0 - t)

    # Normalize gently to -20 LUFS so ASMR foley stays crystal clear on top of the vinyl BGM
    meter = pyln.Meter(sr)
    cur_lufs = meter.integrated_loudness(body.astype(np.float64))
    if np.isfinite(cur_lufs):
        body = body * (10.0 ** ((-20.0 - cur_lufs) / 20.0))
    pk = float(np.abs(body).max())
    if pk > 0.89:
        body *= 0.89 / pk

    enc = lameenc.Encoder()
    enc.set_bit_rate(48)
    enc.set_in_sample_rate(sr)
    enc.set_channels(1)
    enc.set_quality(2)
    mp3_bytes = enc.encode((np.clip(body, -1, 1) * 32767).astype("<i2").tobytes()) + enc.flush()
    mp3_music.write_bytes(mp3_bytes)
    print(f"turntable_lofi.mp3: {loop_s:.1f}s seamless loop, {len(mp3_bytes)/1024:.1f} KB", flush=True)


def emit_ts_bundle():
    mp3_dir = OUT_DIR / "mp3"
    dst = ROOT / "src" / "assets" / "sfxData.ts"
    dst.parent.mkdir(parents=True, exist_ok=True)

    entries = {}
    total_bytes = 0
    for p in sorted(mp3_dir.glob("*.mp3")):
        raw = p.read_bytes()
        total_bytes += len(raw)
        entries[p.stem] = base64.b64encode(raw).decode("ascii")

    lines = [
        "// Auto-generated Stable Audio 3 ASMR Foley & Vinyl Turntable Lo-Fi Loop (Base64 MP3).",
        "// Zero external fetches -> works under strict CSP (connect-src 'none') and WeChat Mini-Game!",
        "",
        "export const SFX_BASE64: Record<string, string> = {",
    ]
    for k, b64 in entries.items():
        lines.append(f'  "{k}": "{b64}",')
    lines.append("};")
    lines.append("")
    dst.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {dst} ({len(entries)} MP3 clips, raw MP3 total {total_bytes/1024:.1f} KB)", flush=True)


def main():
    run_step([str(VOICE_PY), str(SFX_DIR / "gen_v2.py"), "gen", "--threads", "8"], SFX_DIR, ENV, "Stable Audio 3 sm-sfx gen")
    run_step([str(VOICE_PY), str(SFX_DIR / "gen_v2.py"), "post"], SFX_DIR, ENV, "ASMR slice, tonality QA & MP3 encode")
    make_turntable_loop()
    emit_ts_bundle()


if __name__ == "__main__":
    main()
