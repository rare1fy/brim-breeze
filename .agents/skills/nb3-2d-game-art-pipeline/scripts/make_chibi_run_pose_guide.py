#!/usr/bin/env python3
"""
Generate a universal 4x2 (8-frame, 16:9 2048x1152) color-coded chibi biomechanical
run-cycle pose guide for dual-image Nano Banana 3 sprite-sheet generation.

Color legend (unambiguous semantic limb channels):
  - BRIGHT BLUE (#1294FF) : Near Leg (always drawn IN FRONT)
  - CRIMSON RED (#D72A3A) : Far Leg (always drawn BEHIND)
  - BRIGHT GREEN (#16BA4E): Near Free Arm (strict contra-motion opposite to Blue Near Leg)
  - ORANGE (#F28A18)      : Far Arm (either holding a prop or opposite swinging arm)

Usage:
  python make_chibi_run_pose_guide.py --out chibi_run_8f_pose_guide.png --prop tray
  python make_chibi_run_pose_guide.py --out chibi_run_8f_free_arms.png --prop free
"""
import argparse
import math
import os
from PIL import Image, ImageDraw

FRAMES_SPEC = [
    # Row 1 — Step 1 (BLUE NEAR LEG lands/supports/pushes off; GREEN arm starts BACK -> swings FORWARD)
    dict(dy=10,  lean=12, blue_th=38,  blue_sh=26,   blue_ft=78,  red_th=-42,  red_sh=-102, red_ft=-25, arm_u=-52, arm_f=-10, far_u=40,  far_f=95,  tail=-28, tray_dy=0),
    dict(dy=24,  lean=15, blue_th=22,  blue_sh=-18,  blue_ft=90,  red_th=-10,  red_sh=-98,  red_ft=-20, arm_u=-12, arm_f=42,  far_u=8,   far_f=48,  tail=-12, tray_dy=6),
    dict(dy=8,   lean=14, blue_th=-32, blue_sh=-46,  blue_ft=38,  red_th=56,   red_sh=-18,  red_ft=65,  arm_u=28,  arm_f=88,  far_u=-34, far_f=8,   tail=-35, tray_dy=-4),
    dict(dy=-38, lean=10, blue_th=-48, blue_sh=-74,  blue_ft=-5,  red_th=46,   red_sh=14,   red_ft=78,  arm_u=42,  arm_f=98,  far_u=-56, far_f=-12, tail=-45, tray_dy=-8),
    # Row 2 — Step 2 (EXACT MIRROR! RED FAR LEG lands/supports/pushes off; GREEN arm starts FORWARD -> swings BACK)
    dict(dy=10,  lean=12, red_th=38,   red_sh=26,    red_ft=78,   blue_th=-42, blue_sh=-102, blue_ft=-25, arm_u=40,  arm_f=95,  far_u=-52, far_f=-10, tail=-28, tray_dy=0),
    dict(dy=24,  lean=15, red_th=22,   red_sh=-18,   red_ft=90,   blue_th=-10, blue_sh=-98,  blue_ft=-20, arm_u=8,   arm_f=48,  far_u=-12, far_f=42,  tail=-12, tray_dy=6),
    dict(dy=8,   lean=14, red_th=-32,  red_sh=-46,   red_ft=38,   blue_th=56,  blue_sh=-18,  blue_ft=65,  arm_u=-34, arm_f=8,   far_u=28,  far_f=88,  tail=-35, tray_dy=-4),
    dict(dy=-38, lean=10, red_th=-48,  red_sh=-74,   red_ft=-5,   blue_th=46,  blue_sh=14,   blue_ft=78,  arm_u=-56, arm_f=-12, far_u=42,  far_f=98,  tail=-45, tray_dy=-8),
]


def pt(x0, y0, L, deg):
    r = math.radians(deg)
    return (x0 + L * math.sin(r), y0 + L * math.cos(r))


def capsule(draw, p0, p1, radius, fill):
    x0, y0 = p0
    x1, y1 = p1
    dx, dy = x1 - x0, y1 - y0
    dist = math.hypot(dx, dy)
    if dist < 1e-3:
        draw.ellipse([x0 - radius, y0 - radius, x0 + radius, y0 + radius], fill=fill)
        return
    nx, ny = -dy / dist * radius, dx / dist * radius
    draw.polygon([(x0 + nx, y0 + ny), (x1 + nx, y1 + ny), (x1 - nx, y1 - ny), (x0 - nx, y0 - ny)], fill=fill)
    draw.ellipse([x0 - radius, y0 - radius, x0 + radius, y0 + radius], fill=fill)
    draw.ellipse([x1 - radius, y1 - radius, x1 + radius, y1 + radius], fill=fill)
    jr = max(4, radius * 0.32)
    draw.ellipse([x0 - jr, y0 - jr, x0 + jr, y0 + jr], fill=(255, 255, 255))


def draw_leg(draw, hip, th_deg, sh_deg, ft_deg, col):
    knee = pt(hip[0], hip[1], 66, th_deg)
    ankle = pt(knee[0], knee[1], 66, sh_deg)
    toe = pt(ankle[0], ankle[1], 36, ft_deg)
    capsule(draw, hip, knee, 18, col)
    capsule(draw, knee, ankle, 15, col)
    capsule(draw, ankle, toe, 12, col)


def main():
    ap = argparse.ArgumentParser(description="Generate universal 4x2 color-coded chibi run pose guide.")
    ap.add_argument("--out", required=True, help="Output PNG path")
    ap.add_argument("--prop", choices=["tray", "free"], default="tray", help="Far arm style: holding tray or free swinging")
    ap.add_argument("--gif", default="", help="Optional animated GIF preview path")
    args = ap.parse_args()

    W, H = 2048, 1152
    CW, CH = W // 4, H // 2
    sheet = Image.new("RGB", (W, H), (244, 244, 246))
    draw = ImageDraw.Draw(sheet)

    COL_RED_FAR = (215, 42, 58)
    COL_BLUE_NEAR = (18, 148, 255)
    COL_GREEN_ARM = (22, 186, 78)
    COL_FAR_ARM = (242, 138, 24)
    COL_BODY = (58, 66, 82)

    gif_frames = []
    for idx, f in enumerate(FRAMES_SPEC):
        row, col = idx // 4, idx % 4
        ox, oy = col * CW, row * CH
        ground_y = oy + 518
        draw.line([(ox + 64, ground_y), (ox + CW - 64, ground_y)], fill=(195, 198, 206), width=3)

        hip_x = ox + 224
        hip_y = oy + 372 + f["dy"]
        lean_rad = math.radians(f["lean"])
        sh_x = hip_x + 98 * math.sin(lean_rad)
        sh_y = hip_y - 98 * math.cos(lean_rad)
        head_x = sh_x + 76 * math.sin(lean_rad * 0.65)
        head_y = sh_y - 76 * math.cos(lean_rad * 0.65)

        # 1) FAR ARM (ORANGE)
        far_sh = (sh_x + 16, sh_y + 10)
        if args.prop == "tray":
            elbow_far = (sh_x + 48, sh_y + 28 + f["tray_dy"])
            hand_far = (sh_x + 110, sh_y + 2 + f["tray_dy"])
            capsule(draw, far_sh, elbow_far, 13, COL_FAR_ARM)
            capsule(draw, elbow_far, hand_far, 12, COL_FAR_ARM)
            tx, ty = hand_far[0] + 10, hand_far[1] - 12
            draw.rounded_rectangle([tx - 58, ty - 8, tx + 58, ty + 12], radius=5, fill=(196, 98, 16), outline=(120, 56, 10), width=2)
        else:
            elbow_far = pt(far_sh[0], far_sh[1], 54, f["far_u"])
            hand_far = pt(elbow_far[0], elbow_far[1], 48, f["far_f"])
            capsule(draw, far_sh, elbow_far, 13, COL_FAR_ARM)
            capsule(draw, elbow_far, hand_far, 12, COL_FAR_ARM)

        # 2) PONYTAIL / BACK HAIR MOTION CUE
        tail_root = (head_x - 66, head_y + 20)
        tail_tip = pt(tail_root[0], tail_root[1], 56, f["tail"] - 62)
        capsule(draw, tail_root, tail_tip, 19, (84, 72, 68))

        # 3) FAR LEG (RED — BEHIND)
        draw_leg(draw, (hip_x + 8, hip_y), f["red_th"], f["red_sh"], f["red_ft"], COL_RED_FAR)
        # 4) TORSO
        capsule(draw, (hip_x, hip_y), (sh_x, sh_y), 38, COL_BODY)
        # 5) NEAR LEG (BLUE — IN FRONT)
        draw_leg(draw, (hip_x - 6, hip_y), f["blue_th"], f["blue_sh"], f["blue_ft"], COL_BLUE_NEAR)

        # 6) HEAD
        rx, ry = 82, 74
        draw.ellipse([head_x - rx, head_y - ry, head_x + rx, head_y + ry], fill=(232, 224, 212), outline=COL_BODY, width=5)
        draw.pieslice([head_x - rx, head_y - ry - 6, head_x + rx, head_y + ry - 12], start=195, end=355, fill=COL_BODY)
        draw.ellipse([head_x + 14, head_y - 14, head_x + 28, head_y + 4], fill=(25, 28, 34))
        draw.ellipse([head_x + 48, head_y - 14, head_x + 62, head_y + 4], fill=(25, 28, 34))
        draw.pieslice([head_x + 26, head_y + 12, head_x + 52, head_y + 36], start=0, end=180, fill=(205, 86, 86))

        # 7) NEAR ARM (GREEN — ON TOP)
        arm_sh = (sh_x - 10, sh_y + 10)
        elbow_n = pt(arm_sh[0], arm_sh[1], 54, f["arm_u"])
        hand_n = pt(elbow_n[0], elbow_n[1], 48, f["arm_f"])
        capsule(draw, arm_sh, elbow_n, 14, COL_GREEN_ARM)
        capsule(draw, elbow_n, hand_n, 12, COL_GREEN_ARM)

        if args.gif:
            gif_frames.append(sheet.crop((ox, oy, ox + CW, oy + CH)).resize((256, 288), Image.Resampling.LANCZOS))

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    sheet.save(args.out)
    if args.gif and gif_frames:
        gif_frames[0].save(args.gif, save_all=True, append_images=gif_frames[1:], duration=105, loop=0)
    print(f"Saved pose guide: {args.out} ({W}x{H}, prop={args.prop})")


if __name__ == "__main__":
    main()
