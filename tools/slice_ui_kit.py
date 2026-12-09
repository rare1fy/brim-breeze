"""Slice NB3 twilight_boutique_ui_spritesheet_v2 into crisp anti-aliased transparent PNG sprites + src/assets/uiSprites.ts.
Uses exterior connected-component flood-fill so internal cream/white highlights are 100% preserved while outer edges
have zero white halo even over deep twilight-violet backgrounds!
"""
import base64
from collections import deque
from io import BytesIO
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

SRC = Path(r"C:\Users\liufengyun\.gemini\antigravity\brain\bbb1abfb-35df-4af7-9644-d29918369755\acnh_ui_sprite_sheet_1796825249432.jpg")
ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "out" / "ui_slices"
OUT_TS = ROOT / "src" / "assets" / "uiSprites.ts"

# Normalized [x0, y0, x1, y1] cell regions for the 10 well-separated sprites + target max width/height
CELLS = [
    ("pill",        (0.03, 0.04, 0.63, 0.35), 400),
    ("tool_btn",    (0.64, 0.04, 0.96, 0.35), 240),
    ("btn_vinyl",   (0.03, 0.35, 0.27, 0.65), 144),
    ("btn_restart", (0.27, 0.35, 0.50, 0.65), 144),
    ("icon_undo",   (0.50, 0.35, 0.73, 0.65), 144),
    ("icon_hammer", (0.73, 0.35, 0.97, 0.65), 144),
    ("icon_reroll", (0.03, 0.66, 0.27, 0.97), 144),
    ("icon_wand",   (0.27, 0.66, 0.50, 0.97), 144),
    ("icon_star",   (0.50, 0.66, 0.73, 0.97), 144),
    ("icon_bow",    (0.73, 0.66, 0.97, 0.97), 160),
]


def remove_white_bg_flood(crop: Image.Image) -> Image.Image:
    """Exterior flood-fill + smooth un-premultiplied alpha de-fringing -> zero white halo on dark twilight UI!"""
    arr = np.array(crop.convert("RGB"), dtype=np.float32)
    h, w, _ = arr.shape

    # Distance from pure white (255, 255, 255)
    diff = 255.0 - arr
    dist = np.sqrt((diff ** 2).sum(axis=2))  # 0 = pure white, ~441 = pure black

    # Exterior mask: flood-fill pixels very close to white from all 4 border edges
    is_bg_seed = dist < 34.0
    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if is_bg_seed[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg_seed[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg_seed[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg_seed[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg_seed[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    # Also catch clean interior white cutouts ONLY inside open ring-like icons (e.g. between the two reroll arrows)
    # Wait: reroll arrows are open on sides so border flood-fill already enters! Let's soften 2px boundary fringe:
    alpha = np.where(visited, 0.0, 255.0).astype(np.float32)

    # Dilate visited by 2 pixels to find anti-aliased fringe pixels bordering the white background
    fringe1 = np.zeros((h, w), dtype=bool)
    fringe1[1:, :] |= visited[:-1, :]
    fringe1[:-1, :] |= visited[1:, :]
    fringe1[:, 1:] |= visited[:, :-1]
    fringe1[:, :-1] |= visited[:, 1:]
    fringe1 &= ~visited

    fringe2 = np.zeros((h, w), dtype=bool)
    fringe2[1:, :] |= fringe1[:-1, :]
    fringe2[:-1, :] |= fringe1[1:, :]
    fringe2[:, 1:] |= fringe1[:, :-1]
    fringe2[:, :-1] |= fringe1[:, 1:]
    fringe2 &= ~(visited | fringe1)

    # Smooth alpha & de-whiten color on outer 2px anti-aliased boundary (removes white JPEG halo!)
    for mask, lo, hi in ((fringe1, 22.0, 120.0), (fringe2, 18.0, 75.0)):
        a_f = np.clip((dist - lo) / (hi - lo), 0.0, 1.0)
        alpha = np.where(mask, np.minimum(alpha, a_f * 255.0), alpha)
        # Un-premultiply white backdrop from semi-transparent edge pixels: C_true = (C_obs - (1-a)*255) / a
        af_safe = np.maximum(0.18, alpha / 255.0)[..., None]
        unwhite = np.clip((arr - (1.0 - (alpha / 255.0)[..., None]) * 255.0) / af_safe, 0.0, 255.0)
        arr = np.where(mask[..., None] & ((alpha < 245.0)[..., None]), unwhite, arr)

    rgba = np.dstack([arr, alpha]).astype(np.uint8)
    out = Image.fromarray(rgba, mode="RGBA")

    # Tightly crop to non-transparent bounding box (+2px safety pad)
    bbox = out.getbbox()
    if bbox:
        x0 = max(0, bbox[0] - 2)
        y0 = max(0, bbox[1] - 2)
        x1 = min(w, bbox[2] + 2)
        y1 = min(h, bbox[3] + 2)
        out = out.crop((x0, y0, x1, y1))
    return out


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    OUT_TS.parent.mkdir(parents=True, exist_ok=True)
    img = Image.open(SRC)
    W, H = img.size

    sprites = {}
    verify_imgs = []
    total_bytes = 0

    for name, (rx0, ry0, rx1, ry1), max_dim in CELLS:
        crop = img.crop((int(rx0 * W), int(ry0 * H), int(rx1 * W), int(ry1 * H)))
        clean = remove_white_bg_flood(crop)
        cw, ch = clean.size
        scale = min(1.0, max_dim / max(cw, ch))
        if scale < 1.0:
            clean = clean.resize((max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))), Image.Resampling.LANCZOS)

        png_path = OUT_DIR / f"{name}.png"
        clean.save(png_path, format="PNG", optimize=True)
        buf = BytesIO()
        clean.save(buf, format="PNG", optimize=True)
        raw = buf.getvalue()
        total_bytes += len(raw)
        sprites[name] = "data:image/png;base64," + base64.b64encode(raw).decode("ascii")
        verify_imgs.append((name, clean))
        print(f"  {name:<14} {clean.size[0]}x{clean.size[1]}  {len(raw)/1024:.1f} KB")

    # Build verification contact sheet over breezy ACNH mint-sky backdrop to verify ZERO white fringe!
    sheet = Image.new("RGBA", (960, 560), (132, 206, 200, 255))
    draw = ImageDraw.Draw(sheet)
    positions = [
        (30, 24), (470, 24),
        (30, 195), (230, 195), (430, 195), (630, 195),
        (30, 375), (230, 375), (430, 375), (630, 375),
    ]
    for (name, sp), (px, py) in zip(verify_imgs, positions):
        sheet.alpha_composite(sp, (px, py))
        draw.text((px, py + sp.size[1] + 4), name, fill=(255, 224, 196, 255))
    sheet.save(OUT_DIR / "_verify_sheet.png")

    lines = [
        "// Auto-generated NB3 Twilight Boutique UI Kit Sprites (clean alpha-keyed inline PNGs).",
        "// Compatible with single-file Vite build AND WeChat Mini-Game esbuild bundle!",
        "",
        "export type UiSpriteId =",
        "  | 'pill'",
        "  | 'tool_btn'",
        "  | 'btn_vinyl'",
        "  | 'btn_restart'",
        "  | 'icon_undo'",
        "  | 'icon_hammer'",
        "  | 'icon_reroll'",
        "  | 'icon_wand'",
        "  | 'icon_star'",
        "  | 'icon_bow';",
        "",
        "export const UI_SPRITE_URIS: Record<UiSpriteId, string> = {",
    ]
    for k, uri in sprites.items():
        lines.append(f"  {k}: '{uri}',")
    lines.append("};")
    lines.append("")
    OUT_TS.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {OUT_TS} (10 sprites, total PNG {total_bytes/1024:.1f} KB)")


if __name__ == "__main__":
    main()
