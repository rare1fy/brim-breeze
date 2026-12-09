"""Extract curated, studio-polished BGM & SFX directly from E:/DuolaWorld into Patisserie Pack's inline MP3 bank.
Uses soundfile (reads OGG Vorbis natively) + numpy DSP + lameenc MP3 encoding (zero external ffmpeg required!).
- BGM: BGM_B1 ("Garden Courtyard Afternoon", 92 BPM cozy sunlit nylon guitar + warm Rhodes + soft celesta,
  16-bar seamless equal-power crossfaded stereo loop!)
- SFX: Curated DuolaWorld studio Foley & UI sounds (wood tray pick, ceramic/dessert plate drop, ice clink,
  cake pat pop, clean bubble/popup ribbon unwrap, joyful SFX_GIFT_OPEN box open, submit-order + combo chimes,
  unlock fanfare, popup-close undo, and joyful level clearance victory fanfare!)
"""
import base64
from pathlib import Path
import lameenc
import numpy as np
import soundfile as sf

DORA_SOUNDS = Path(r"E:\DuolaWorld\TruckJourneyClient\Assets\GameAssets\Sounds")
OUT_MP3_DIR = Path(r"c:\Users\liufengyun\Documents\GameProtos\patisserie-pack\out\dora_audio_mp3")
OUT_TS = Path(r"c:\Users\liufengyun\Documents\GameProtos\patisserie-pack\src\assets\sfxData.ts")

# Mapping: Patisserie Pack sample key -> (relative path inside DORA_SOUNDS, max_dur_s, target_rms)
SFX_MAP: list[tuple[str, str, float, float]] = [
    # Pick up tray (warm wooden tray tap + cute soft bubble pop)
    ("asmr_pick_01",     "LevelSounds/SFX_PLATE_WoodTray_1.ogg",     0.45, 0.14),
    ("asmr_pick_02",     "LevelSounds/SFX_PLATE_WoodTray_2.ogg",     0.45, 0.14),
    ("asmr_pick_03",     "UISounds/SFX_UI_BubblePop_1.ogg",          0.42, 0.13),
    # Drop tray onto birch board (crisp warm ceramic/dessert set-down)
    ("asmr_drop_01",     "LevelSounds/SFX_PLATE_Ceramic_1.ogg",      0.55, 0.16),
    ("asmr_drop_02",     "LevelSounds/SFX_PLATE_Ceramic_2.ogg",      0.55, 0.16),
    ("asmr_drop_03",     "LevelSounds/SFX_PLATE_Dessert_1.ogg",      0.55, 0.16),
    # Cocktail transfer clink (refreshing crystal ice clink)
    ("asmr_clink_01",    "LevelSounds/SFX_ING_IceClink_1.ogg",       0.55, 0.13),
    ("asmr_clink_02",    "LevelSounds/SFX_ING_IceClink_2.ogg",       0.55, 0.13),
    ("asmr_clink_03",    "LevelSounds/SFX_ING_IceClink_3.ogg",       0.55, 0.13),
    # Dessert transfer soft pop (cute soft cake pat / plop)
    ("asmr_cake_pop_01", "LevelSounds/SFX_ING_CakePat_1.ogg",        0.48, 0.15),
    ("asmr_cake_pop_02", "LevelSounds/SFX_ING_CakePat_2.ogg",        0.48, 0.15),
    ("asmr_cake_pop_03", "LevelSounds/SFX_ING_SoftDrop_1.ogg",       0.48, 0.15),
    # Ribbon unwrap 1 layer (light airy bubble/popup-open pop — ZERO harsh scraping!)
    ("asmr_ribbon_01",   "UISounds/SFX_UI_PopupOpen_1.ogg",          0.55, 0.14),
    ("asmr_ribbon_02",   "UISounds/SFX_UI_PopupOpen_2.ogg",          0.55, 0.14),
    # Gift box opens completely (Dora's joyful studio SFX_GIFT_OPEN & reward chime!)
    ("asmr_box_open_01", "UISounds/SFX_GIFT_OPEN.ogg",               1.45, 0.16),
    ("asmr_box_open_02", "UISounds/SFX_UI_RewardClaim.ogg",          1.45, 0.15),
    # Pack 6-of-a-kind + escalating joyful combos!
    ("asmr_pack_01",     "UISounds/SFX_UI_SubmitOrder_1.ogg",        1.15, 0.16),
    ("asmr_pack_02",     "UISounds/SFX_UI_SubmitOrder_2.ogg",        1.15, 0.16),
    ("asmr_combo_01",    "UISounds/SFX_UI_Combo3.ogg",               1.40, 0.16),
    ("asmr_combo_02",    "UISounds/SFX_UI_Combo4.ogg",               1.50, 0.16),
    # Glass cloche unlock chime
    ("asmr_cloche_01",   "UISounds/SFX_UI_UnlockFanfare.ogg",        1.65, 0.15),
    ("asmr_cloche_02",   "UISounds/SFX_UI_DiamondFly_1.ogg",         1.10, 0.15),
    # Undo soft step-back pop
    ("asmr_undo_01",     "UISounds/SFX_UI_PopupClose_1.ogg",         0.60, 0.13),
    # Victory fanfare
    ("asmr_win_01",      "UISounds/SFX_UI_LevelClearance.ogg",       2.80, 0.17),
]


def encode_mp3(audio: np.ndarray, sr: int, bitrate: int) -> bytes:
    """Encode float32 mono (N,) or stereo (N,2) array into clean MP3 bytes."""
    ch = 1 if audio.ndim == 1 else audio.shape[1]
    pcm = (np.clip(audio, -0.98, 0.98) * 32767.0).astype("<i2")
    enc = lameenc.Encoder()
    enc.set_bit_rate(bitrate)
    enc.set_in_sample_rate(sr)
    enc.set_channels(ch)
    enc.set_quality(2)
    return bytes(enc.encode(pcm.tobytes()) + enc.flush())


def process_sfx(src: Path, max_dur: float, target_rms: float) -> tuple[bytes, float]:
    data, sr = sf.read(str(src), dtype="float32", always_2d=True)
    mono = data.mean(axis=1)

    # Trim tiny leading silence (< -44 dB) while preserving 4ms natural attack lead-in
    env = np.abs(mono)
    above = np.flatnonzero(env > 0.006)
    if len(above) > 0:
        lead = max(0, int(above[0]) - int(sr * 0.004))
        tail = min(len(mono), int(above[-1]) + int(sr * 0.045))
        mono = mono[lead:tail]

    max_n = int(sr * max_dur)
    if len(mono) > max_n:
        mono = mono[:max_n]

    # Smooth 4ms head & 28ms tail fade (zero click!)
    n_in = min(int(sr * 0.004), len(mono) // 4)
    n_out = min(int(sr * 0.028), len(mono) // 3)
    if n_in > 1:
        mono[:n_in] *= np.linspace(0.0, 1.0, n_in, dtype=np.float32)
    if n_out > 1:
        mono[-n_out:] *= np.linspace(1.0, 0.0, n_out, dtype=np.float32)

    # Normalize gently to target RMS with safe peak ceiling (-2 dB = 0.79)
    rms = float(np.sqrt(np.mean(mono * mono)) + 1e-8)
    gain = target_rms / rms
    peak = float(np.max(np.abs(mono)) + 1e-8)
    gain = min(gain, 0.79 / peak)
    mono = mono * gain

    mp3 = encode_mp3(mono, sr, bitrate=96)
    return mp3, len(mono) / sr


def build_seamless_bgm(src: Path) -> tuple[bytes, float]:
    """Build a silky seamless 16-bar (~41.74s at 92 BPM) stereo loop from Dora's Suno BGM_B1
    ('Garden Courtyard Afternoon' — gentle acoustic guitar, warm Rhodes & soft celesta!)."""
    data, sr = sf.read(str(src), dtype="float32", always_2d=True)
    if data.shape[1] == 1:
        data = np.repeat(data, 2, axis=1)

    # At 92 BPM: 1 bar (4 beats) = 2.6087s. Start at bar 4 (10.435s), loop 16 bars (41.739s) + 1-bar equal-power seam!
    n_start = int(round(10.435 * sr))
    n_loop = int(round(41.739 * sr))
    n_xfade = int(round(2.609 * sr))
    if n_start + n_loop + n_xfade > len(data):
        n_start = 0
        n_loop = min(n_loop, len(data) - n_xfade - 1)

    body = data[n_start : n_start + n_loop].copy()
    tail = data[n_start + n_loop : n_start + n_loop + n_xfade].copy()

    # Equal-power cosine crossfade tail onto head -> 100% invisible seamless musical loop!
    t = np.linspace(0.0, np.pi * 0.5, n_xfade, dtype=np.float32)[:, None]
    fade_in = np.sin(t)
    fade_out = np.cos(t)
    body[:n_xfade] = body[:n_xfade] * fade_in + tail * fade_out

    # Normalize gently to cozy -18 dBFS RMS (safe peak 0.78)
    rms = float(np.sqrt(np.mean(body * body)) + 1e-8)
    gain = min(0.125 / rms, 0.78 / (float(np.max(np.abs(body))) + 1e-8))
    body *= gain

    mp3 = encode_mp3(body, sr, bitrate=72)
    return mp3, len(body) / sr


def main() -> None:
    OUT_MP3_DIR.mkdir(parents=True, exist_ok=True)
    clips: dict[str, str] = {}
    total_bytes = 0

    for key, rel, max_dur, target_rms in SFX_MAP:
        src = DORA_SOUNDS / rel
        if not src.exists():
            raise FileNotFoundError(f"Missing Dora SFX: {src}")
        mp3, dur = process_sfx(src, max_dur, target_rms)
        (OUT_MP3_DIR / f"{key}.mp3").write_bytes(mp3)
        total_bytes += len(mp3)
        clips[key] = base64.b64encode(mp3).decode("ascii")
        print(f"  {key:<18} {dur:5.2f}s  {len(mp3)/1024:6.1f} KB  <- {rel}")

    bgm_src = DORA_SOUNDS / "LevelSounds/BGM_B1.ogg"
    bgm_mp3, bgm_dur = build_seamless_bgm(bgm_src)
    (OUT_MP3_DIR / "turntable_lofi.mp3").write_bytes(bgm_mp3)
    total_bytes += len(bgm_mp3)
    clips["turntable_lofi"] = base64.b64encode(bgm_mp3).decode("ascii")
    print(f"  {'turntable_lofi':<18} {bgm_dur:5.2f}s  {len(bgm_mp3)/1024:6.1f} KB  <- LevelSounds/BGM_B1.ogg (Garden Courtyard Afternoon)")

    lines = [
        "// Auto-generated inline Base64 MP3 audio bank extracted from DuolaWorld (朵拉) studio assets.",
        "// 100% offline & zero-fetch compatible with strict CSP Web HTML and WeChat Mini-Game!",
        "",
        "export const SFX_BASE64: Record<string, string> = {",
    ]
    for k, b64 in clips.items():
        lines.append(f"  {k}: '{b64}',")
    lines.append("};")
    lines.append("")
    OUT_TS.write_text("\n".join(lines), encoding="utf-8")
    print(f"\nWrote {OUT_TS} ({len(clips)} clips, total MP3 {total_bytes/1024:.1f} KB)")


if __name__ == "__main__":
    main()
