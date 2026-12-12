#!/usr/bin/env python3
"""
Packs the reusable UI kit and the later weather and vista cards from the
art directory into a crisp @2x inline WebP TypeScript module:
  src/assets/brimBreezeSprites.ts
Compatible with BOTH Vite single-file HTML (`dist/index.html`) AND
WeChat/Douyin Mini-Game (`dist-wx/game.bundle.js`, < 4 MB budget).
"""
import base64
import io
import json
from pathlib import Path
from PIL import Image

ROOT = Path(r"c:\Users\liufengyun\Documents\GameProtos\patisserie-pack")
KIT_DIR = ROOT / "docs" / "ui-design-brim-breeze-final" / "reusable_kit"
MANIFEST = KIT_DIR / "reusable_manifest.json"
OUT_TS = ROOT / "src" / "assets" / "brimBreezeSprites.ts"

# Per-category / per-ID crisp @2x mobile caps (for 412px phone @2x = 824px width)
LARGE_IDS = {
    "awning_top_strip": (824, 240, 84),
    "panel_cloud_wave_cream": (660, 1020, 82),
    "panel_nookphone_pebble": (600, 1040, 82),
    "panel_nook_miles_card": (640, 760, 82),
    "panel_cloud_rescue_blank": (640, 540, 82),
    "podium_beach_3tier_blank": (680, 220, 84),
    "banner_daily_sunset_blank": (640, 220, 82),
    "stamp_wells_arch_3x": (600, 240, 84),
    "order_dual_cards_blank": (660, 190, 84),
    "intro_card_pebble_cream": (260, 360, 86),
    "intro_card_pebble_yellow": (280, 360, 86),
    "shiba_narrator_guide": (220, 220, 85),
    "shiba_narrator_cheer": (220, 220, 85),
    "shiba_narrator_wink": (220, 220, 85),
    "shiba_narrator_alert": (220, 220, 85),
}

def target_limits(sid: str, category: str) -> tuple[int, int, int]:
    if sid in LARGE_IDS:
        return LARGE_IDS[sid]
    if sid.startswith("vista_card_"):
        return (280, 158, 82)
    if category == "weather":
        return (360, 240, 82)
    if category == "vfx":
        if sid.startswith("vfx_sticker_") or sid.startswith("vfx_stamp_"):
            return (320, 220, 86)
        return (128, 128, 84)
    if category == "avatars":
        return (200, 200, 84)
    if category == "skus":
        return (192, 220, 85)
    if sid == "art_daily_peach_cocktail":
        return (260, 310, 85)
    if category in ("panels", "meta", "common"):
        return (560, 320, 83)
    if category == "cards":
        return (200, 210, 83)
    if category == "hud":
        return (440, 240, 84)
    return (160, 160, 84)


def main() -> None:
    data = json.loads(MANIFEST.read_text(encoding="utf-8"))
    sprites = data["sprites"]

    # New jukebox cards live alongside the originals, outside the first kit manifest.
    existing = {sp["id"] for sp in sprites}
    for sid in ("weather_card_morning_dew", "weather_card_lavender_dusk",
                "vista_card_palm_cove", "vista_card_lighthouse", "vista_card_bamboo", "vista_card_windmill"):
        if sid not in existing:
            sprites.append({"id": sid, "category": "weather", "slice": "sprite",
                            "file_png": f"weather/{sid}.png", "file_webp": f"weather/{sid}.webp"})

    entries: list[tuple[str, str, int, int, str]] = []
    total_raw_bytes = 0
    total_b64_bytes = 0

    for sp in sprites:
        sid = sp["id"]
        # The original U01 art is archived. The new title atlas is already WebP.
        if sid in ("logo_brim_breeze_driftwood", "panel_loading_cloud", "icon_crab_slider"):
            continue
        cat = sp["category"]
        slc = sp["slice"]
        png_path = KIT_DIR / sp["file_png"]
        if not png_path.exists():
            png_path = KIT_DIR / sp["file_webp"]
        im = Image.open(png_path).convert("RGBA")
        ow, oh = im.size
        max_w, max_h, q = target_limits(sid, cat)
        scale = min(1.0, max_w / max(1, ow), max_h / max(1, oh))
        nw = max(2, int(round(ow * scale)))
        nh = max(2, int(round(oh * scale)))
        if scale < 0.999:
            im = im.resize((nw, nh), Image.Resampling.LANCZOS)

        buf = io.BytesIO()
        im.save(buf, format="WEBP", quality=q, method=6, exact=False)
        raw = buf.getvalue()
        b64 = base64.b64encode(raw).decode("ascii")
        uri = f"data:image/webp;base64,{b64}"
        total_raw_bytes += len(raw)
        total_b64_bytes += len(uri)
        entries.append((sid, uri, nw, nh, slc))

    lines = [
        "// Auto-generated from verified UI sprites and original vista artwork.",
        "// Crisp @2x mobile WebP data URIs for 100% single-file Web & WeChat Mini-Game compatibility.",
        "// Zero 2D scene backgrounds (all scenes are Live 3D). All dynamic text uses live BrimBreezeRounded font.",
        "",
        "import manpanTitle from './manpan-title.webp';",
        "",
        "export type BrimSliceMode = 'sprite' | '3-slice' | '9-slice' | 'tile-x';",
        "",
        "export interface BrimSpriteSpec {",
        "  readonly w: number;",
        "  readonly h: number;",
        "  readonly slice: BrimSliceMode;",
        "}",
        "",
        "export const BRIM_SPRITE_URIS = {",
        "  logo_manpan: manpanTitle,",
    ]
    for sid, uri, _w, _h, _slc in entries:
        lines.append(f"  {sid}: '{uri}',")
    lines.append("} as const;")
    lines.append("")
    lines.append("export type BrimSpriteId = keyof typeof BRIM_SPRITE_URIS;")
    lines.append("")
    lines.append("export const BRIM_SPRITE_META: Record<BrimSpriteId, BrimSpriteSpec> = {")
    with Image.open(OUT_TS.parent / "manpan-title.webp") as title:
        lines.append(f"  logo_manpan: {{ w: {title.width}, h: {title.height}, slice: 'sprite' }},")
    for sid, _uri, w, h, slc in entries:
        lines.append(f"  {sid}: {{ w: {w}, h: {h}, slice: '{slc}' }},")
    lines.append("};")
    lines.append("")

    OUT_TS.write_text("\n".join(lines), encoding="utf-8")
    print(f"Packed {len(entries)} sprites -> {OUT_TS}")
    print(f"Raw WebP total: {total_raw_bytes / 1024:.1f} KB")
    print(f"Base64 URI total: {total_b64_bytes / 1024:.1f} KB")
    print(f"Output TS file: {OUT_TS.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
