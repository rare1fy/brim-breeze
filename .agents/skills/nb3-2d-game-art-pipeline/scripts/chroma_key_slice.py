#!/usr/bin/env python3
"""
Spill-free chroma-key unmixing, grid slicing, centroid/ground alignment,
PNG/WebP sprite-sheet packing, GIF preview & quantitative consistency QA
for Nano Banana 3 (NB3) 2D sprite sheets and layered UI plates.

Usage examples:
  # 8-frame pose-guided run cycle (4x2 on #FF00FF magenta)
  python chroma_key_slice.py --input run_sheet.jpg --cols 4 --rows 2 --chroma magenta --frame-size 256 --align-mode run --out-dir ./out_run

  # 4-frame non-mirror wave/hop cycle (2x2 on #FF00FF magenta)
  python chroma_key_slice.py --input wave_sheet.jpg --cols 2 --rows 2 --chroma magenta --frame-size 256 --align-mode hop --hop-frames 3 --out-dir ./out_wave
"""
import argparse
import json
import os
from collections import deque
import numpy as np
from PIL import Image, ImageDraw


def key_chroma(pil_rgb: Image.Image, mode: str = "magenta") -> Image.Image:
    """Flood-fill chroma key with 2px alpha unmixing and edge despill."""
    arr = np.array(pil_rgb.convert("RGB"), dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    H, W = r.shape

    if mode == "magenta":
        exc = np.minimum(r, b) - g
        bg_cand = (exc > 42.0) & (r > 130.0) & (b > 130.0)
        pure = (exc > 155.0) & (r > 210.0) & (b > 210.0) & (g < 65.0)
        key_rgb = (255.0, 0.0, 255.0)
    elif mode == "green":
        exc = g - np.maximum(r, b)
        bg_cand = (exc > 42.0) & (g > 130.0)
        pure = (exc > 140.0) & (g > 200.0) & (r < 75.0) & (b < 75.0)
        key_rgb = (0.0, 255.0, 0.0)
    else:
        raise ValueError(f"Unsupported chroma mode: {mode}")

    visited = np.zeros((H, W), dtype=bool)
    q = deque()
    for x in range(W):
        if bg_cand[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if bg_cand[H - 1, x]:
            visited[H - 1, x] = True
            q.append((H - 1, x))
    for y in range(H):
        if bg_cand[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if bg_cand[y, W - 1]:
            visited[y, W - 1] = True
            q.append((y, W - 1))

    # Seed unambiguous interior chroma pockets (between bent legs/arms) while protecting interior colors
    py, px = np.where(pure)
    for y, x in zip(py[::8], px[::8]):
        if not visited[y, x]:
            visited[y, x] = True
            q.append((int(y), int(x)))

    while q:
        cy, cx = q.popleft()
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < H and 0 <= nx < W and not visited[ny, nx] and bg_cand[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.where(visited, 0.0, 255.0)
    fringe = visited.copy()
    for _ in range(2):
        f2 = fringe.copy()
        f2[1:, :] |= fringe[:-1, :]
        f2[:-1, :] |= fringe[1:, :]
        f2[:, 1:] |= fringe[:, :-1]
        f2[:, :-1] |= fringe[:, 1:]
        fringe = f2
    edge = fringe & (~visited)

    ef = np.clip((135.0 - exc) / 110.0, 0.0, 1.0)
    alpha = np.where(edge & (exc > 25.0), ef * 255.0, alpha)

    af = np.clip(alpha / 255.0, 0.0, 1.0)
    safe_af = np.maximum(af, 0.18)
    out = np.zeros((H, W, 4), dtype=np.float32)
    kr, kg, kb = key_rgb
    out[..., 0] = np.where(edge & (exc > 18.0), np.clip((r - (1.0 - af) * kr) / safe_af, 0, 255), r)
    out[..., 1] = np.where(edge & (exc > 18.0), np.clip((g - (1.0 - af) * kg) / safe_af, 0, 255), g)
    out[..., 2] = np.where(edge & (exc > 18.0), np.clip((b - (1.0 - af) * kb) / safe_af, 0, 255), b)

    if mode == "magenta":
        res = np.minimum(out[..., 0], out[..., 2]) - out[..., 1]
        sp = edge & (res > 12.0)
        out[..., 0] = np.where(sp, np.minimum(out[..., 0], out[..., 1] + 10.0), out[..., 0])
        out[..., 2] = np.where(sp, np.minimum(out[..., 2], out[..., 1] + 10.0), out[..., 2])
    else:
        res = out[..., 1] - np.maximum(out[..., 0], out[..., 2])
        sp = edge & (res > 10.0)
        out[..., 1] = np.where(sp, np.minimum(out[..., 1], np.maximum(out[..., 0], out[..., 2]) + 4.0), out[..., 1])

    out[..., 3] = np.where(alpha < 20.0, 0.0, alpha)
    return Image.fromarray(out.astype(np.uint8))


def make_checker(w: int, h: int, sq: int = 14) -> Image.Image:
    cb = Image.new("RGBA", (w, h), (38, 42, 52, 255))
    cd = ImageDraw.Draw(cb)
    for y in range(0, h, sq):
        for x in range(0, w, sq):
            if ((x // sq) + (y // sq)) % 2 == 0:
                cd.rectangle([x, y, x + sq - 1, y + sq - 1], fill=(52, 58, 70, 255))
    return cb


def main():
    ap = argparse.ArgumentParser(description="Chroma-key, slice, align & QA NB3 2D sprite sheets.")
    ap.add_argument("--input", required=True, help="Input NB3 sprite-sheet image path")
    ap.add_argument("--cols", type=int, default=4, help="Grid columns (default: 4)")
    ap.add_argument("--rows", type=int, default=2, help="Grid rows (default: 2)")
    ap.add_argument("--chroma", choices=["magenta", "green"], default="magenta", help="Chroma background color")
    ap.add_argument("--frame-size", type=int, default=256, help="Output square frame size in px (default: 256)")
    ap.add_argument("--align-mode", choices=["run", "hop", "center"], default="run", help="Vertical alignment mode")
    ap.add_argument("--hop-frames", default="3", help="1-based comma-separated airborne frame indices for hop mode")
    ap.add_argument("--fps", type=float, default=10.0, help="Preview GIF FPS (default: 10)")
    ap.add_argument("--out-dir", required=True, help="Output directory")
    args = ap.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    im = Image.open(args.input).convert("RGB")
    rgba = key_chroma(im, args.chroma)
    W, H = rgba.size
    cw, ch = W // args.cols, H // args.rows

    cells, metas = [], []
    for row in range(args.rows):
        for col in range(args.cols):
            crop = rgba.crop((col * cw, row * ch, (col + 1) * cw, (row + 1) * ch))
            arr = np.array(crop)
            mask = arr[..., 3] > 80
            ys, xs = np.where(mask)
            if len(xs) == 0:
                raise RuntimeError(f"Empty frame detected at row={row+1}, col={col+1}")
            x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
            bw, bh = x1 - x0 + 1, y1 - y0 + 1
            head_band = mask[y0:y0 + max(1, int(bh * 0.34)), x0:x0 + max(1, int(bw * 0.75))]
            _, hxs = np.where(head_band)
            head_w = int(hxs.max() - hxs.min() + 1) if len(hxs) else bw
            head_cx = x0 + 0.5 * (hxs.min() + hxs.max()) if len(hxs) else float(xs.mean())
            tb = mask[y0 + int(bh * 0.40):y0 + int(bh * 0.72), :]
            _, txs = np.where(tb)
            torso_cx = float(txs.mean()) if len(txs) else float(xs.mean())
            fg_rgb = arr[mask][:, :3].astype(np.float32)
            cells.append(crop)
            metas.append({
                "bbox": [x0, y0, bw, bh],
                "head_w": head_w,
                "head_cx": round(head_cx, 1),
                "torso_cx": round(torso_cx, 1),
                "head_y0": y0,
                "foot_y": y1,
                "mean_rgb": [round(float(v), 2) for v in fg_rgb.mean(axis=0)],
            })

    fsz = args.frame_size
    max_dim = max(max(m["bbox"][2], m["bbox"][3]) for m in metas)
    scale = (fsz * 0.89) / max_dim
    hop_set = {int(s.strip()) - 1 for s in args.hop_frames.split(",") if s.strip().isdigit()}
    ground_y_ref = float(np.median([m["foot_y"] for i, m in enumerate(metas) if i not in hop_set] or [m["foot_y"] for m in metas]))

    aligned = []
    for i, (crop, m) in enumerate(zip(cells, metas)):
        x0, y0, bw, bh = m["bbox"]
        sub = crop.crop((x0, y0, x0 + bw, y0 + bh))
        nw, nh = max(1, int(round(bw * scale))), max(1, int(round(bh * scale)))
        sr = sub.resize((nw, nh), Image.Resampling.LANCZOS)
        anchor_x = m["head_cx"] if args.align_mode == "run" else m["torso_cx"]
        target_x = fsz * (0.44 if args.align_mode == "run" else 0.48)
        dst_x = int(round(target_x - (anchor_x - x0) * scale))

        if args.align_mode == "run":
            foot_off = (m["foot_y"] - ground_y_ref) * scale
            dst_y = int(round(fsz * 0.955 + foot_off)) - nh
        elif args.align_mode == "hop":
            bottom = int(round(fsz * (0.87 if i in hop_set else 0.96)))
            dst_y = bottom - nh
        else:
            dst_y = (fsz - nh) // 2

        fr = Image.new("RGBA", (fsz, fsz), (0, 0, 0, 0))
        fr.alpha_composite(sr, (max(0, min(fsz - nw, dst_x)), max(0, min(fsz - nh, dst_y))))
        aligned.append(fr)
        fr.save(os.path.join(args.out_dir, f"frame_{i + 1:02d}.png"))

    # Pack sprite sheet (PNG + WebP)
    pack_cols = min(len(aligned), 4)
    pack_rows = (len(aligned) + pack_cols - 1) // pack_cols
    sheet = Image.new("RGBA", (pack_cols * fsz, pack_rows * fsz), (0, 0, 0, 0))
    for i, fr in enumerate(aligned):
        sheet.paste(fr, ((i % pack_cols) * fsz, (i // pack_cols) * fsz))
    p_png = os.path.join(args.out_dir, f"spritesheet_{pack_cols * fsz}x{pack_rows * fsz}.png")
    p_webp = os.path.join(args.out_dir, f"spritesheet_{pack_cols * fsz}x{pack_rows * fsz}.webp")
    sheet.save(p_png, optimize=True)
    sheet.save(p_webp, quality=85)

    # Save dark checkerboard QA contact strip
    qa_strip = make_checker(len(aligned) * fsz, fsz)
    for i, fr in enumerate(aligned):
        qa_strip.alpha_composite(fr, (i * fsz, 0))
    qa_strip.convert("RGB").save(os.path.join(args.out_dir, "qa_checkerboard_strip.png"))

    # Save animated GIF preview
    dur_ms = max(40, int(round(1000.0 / args.fps)))
    gfs = []
    for fr in aligned:
        bg = Image.new("RGBA", (fsz, fsz), (244, 239, 224, 255))
        bg.alpha_composite(fr)
        gfs.append(bg.convert("RGB"))
    gfs[0].save(os.path.join(args.out_dir, "preview_loop.gif"), save_all=True, append_images=gfs[1:], duration=dur_ms, loop=0)

    # Quantitative QA report
    hws = [m["head_w"] for m in metas]
    rgbs = np.array([m["mean_rgb"] for m in metas])
    row_ious = []
    if args.rows == 2:
        for col in range(args.cols):
            a1, a2 = np.array(cells[col]), np.array(cells[col + args.cols])
            m1, m2 = a1[..., 3] > 80, a2[..., 3] > 80
            dy = int(round(metas[col]["head_y0"] - metas[col + args.cols]["head_y0"]))
            dx = int(round(metas[col]["head_cx"] - metas[col + args.cols]["head_cx"]))
            a2s = np.roll(np.roll(a2, dy, axis=0), dx, axis=1)
            m2s = a2s[..., 3] > 80
            row_ious.append(round(float((m1 & m2s).sum() / max(1, (m1 | m2s).sum())), 4))

    report = {
        "input": args.input,
        "grid": [args.cols, args.rows],
        "frame_size": fsz,
        "head_width_px": hws,
        "head_width_cv_pct": round(float(np.std(hws) / np.mean(hws) * 100.0), 2),
        "color_std_rgb": [round(float(v), 2) for v in rgbs.std(axis=0)],
        "head_y0_curve": [m["head_y0"] for m in metas],
        "foot_y_curve": [m["foot_y"] for m in metas],
        "row1_vs_row2_ious": row_ious,
        "sheet_png_kb": round(os.path.getsize(p_png) / 1024.0, 1),
        "sheet_webp_kb": round(os.path.getsize(p_webp) / 1024.0, 1),
    }
    with open(os.path.join(args.out_dir, "qa_metrics.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
