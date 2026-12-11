# NB3 High-Consistency 2D Sprite-Sheet Animation SOP

Quantitative benchmarks from controlled A/B/C experiments on `npc_kala_38.png` (512x512 cel-shaded Japanese sushi apprentice holding a 3-nigiri tray) using **Nano Banana 3 (2K, Thinking: High)** via Google Flow web subscription.

---

## 1. Benchmark Summary: Why Pure Text Fails 8-Frame Runs & Dual-Image Pose Guides Win

| Round / Strategy | Input | 8-Frame L/R Leg & Arm Alternation | F4/F8 Flight Logic | Head Width CV | Color RGB Std (`/255`) | Row 1 vs Row 2 Height Symmetry (`head_y0`) | 256px Sheet Size (PNG / WebP) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Baseline Text `4x2`** | Character PNG only | Fail — Row 2 copies Row 1 (`IoU 85.2%–99.0%`) | Broken foot/knee transitions | `2.71%` | `[1.67, 1.20, 0.84]` | 6–8 px drift | `332 KB` / `84.2 KB` |
| **Biomechanical Reinforced Text `4x2`** | Character PNG only | Partial — Fixes `F1->F3` + `F7` arm flip, but `F5/F6/F8` still copy Row 1 (`IoU 90.3%–97.3%`) | Height fixed (`+45px`), but F4 leg pose snaps back to F1 | `~2.5%` | `~1.2` | 4–15 px drift | `~330 KB` / `~85 KB` |
| **Scheme 1: Pose-Guided `4x2`** | Character PNG + Color-Coded `4x2` Pose Guide | **Pass (8/8 exact)** — Both near/far leg depth shading and contra-motion arm swing flip strictly (`IoU 81.5%–88.2%`) | **Pass** — Both feet lift `~68 px` cleanly off ground | **`1.49%`** | **`[0.66, 0.72, 0.65]`** | **Row 1: `165/185/161/96`<br>Row 2: `163/185/161/97`** (**0–2 px!**) | **`336.2 KB` / `88.1 KB`** (`1024x512`) |
| **Scheme 2: Non-Mirror `2x2`** | Character PNG only (`1:1` 2K) | **Pass (4/4 exact)** — Rest -> Anticipation Squash -> Hop Apex & Wide Wave -> Landing Recovery | **Pass** — Natural sleeve folds, zero skeletal tearing | Ultra-stable | Ultra-stable | Single frame `1024px` crisp | **`150.1 KB` / `38.9 KB`** (`1024x256`) |

---

## 2. Scheme 1 SOP: Dual-Image Pose-Guided Locomotion (`4x2` 8-Frame Run / Walk)

Use this whenever an action requires **strict left/right limb alternation** (run, walk, climb, march).

### Step 1: Prepare or Reuse a Chibi-Matched Color-Coded Pose Guide
- Reuse `../resources/chibi_run_8f_pose_guide.png` directly for any 2.5-head chibi character, OR customize proportions/angles via `../scripts/make_chibi_run_pose_guide.py`.
- **Mandatory visual conventions in the pose guide**:
  - Match the target character's **head-to-body ratio** (never use realistic 7-head stick figures for chibi characters!).
  - Use **4 unambiguous high-contrast semantic colors**:
    - **Bright Blue (`#1294FF`)**: Near Leg (always drawn ON TOP of red far leg).
    - **Crimson Red (`#D72A3A`)**: Far Leg (always drawn BEHIND blue near leg).
    - **Bright Green (`#16BA4E`)**: Near Free Arm (strict contra-motion opposite to Blue Near Leg).
    - **Amber/Orange (`#F28A18`)**: Far Arm / Held Prop (keeps props stable across all 8 frames).
  - Include a subtle horizontal ground line per cell so grounded frames (`F1, F2, F3, F5, F6, F7`) kiss the exact baseline while flight frames (`F4, F8`) clearly float above it.
  - **Zero text labels or frame numbers inside cells** (prevents NB3 from baking text onto the sprite sheet).

### Step 2: Dual-Image Prompt Template (NB3 `16:9` 2K, Thinking: High)
Attach **Reference 1 (`character.png`)** + **Reference 2 (`pose_guide_4x2.png`)**:
```text
Render a finished 2D game animation sprite sheet (4 columns x 2 rows = 8 frames) by dressing
the exact character from [character.png] strictly onto the EXACT 8 poses, positions, limb
angles, and ground/airborne heights shown in the color-coded pose reference sheet [pose_guide].

STRICT POSE-TO-CHARACTER COLOR MAPPING (OBEY IN ALL 8 CELLS — DO NOT COPY ROW 1 INTO ROW 2):
- BRIGHT BLUE leg = character's NEAR leg (normal pants color, always overlapping IN FRONT of far leg).
- CRIMSON RED leg = character's FAR leg (noticeably darker shadow-shaded pants, always BEHIND near leg).
- BRIGHT GREEN arm = character's NEAR swinging arm (exact angle per cell: Row 1 Back->Down->Forward->Forward;
  Row 2 OPPOSITE: Forward->Down->Back->Back).
- ORANGE arm/prop = character's FAR arm holding [exact prop description & color order].
- CHARCOAL head/torso/hair = exact character head, hair, face, outfit details from [character.png].

OUTPUT RULES:
- Replace ALL blue/red/green/orange guide colors, white joint dots, and gray ground lines with
  finished 2D cel-shaded character art matching [character.png].
- Pure flat solid #FF00FF bright magenta background.
- NO grid lines, NO borders, NO ground lines, NO text, NO numbers, NO shadows, NO motion blur.
```

---

## 3. Scheme 2 SOP: Single-Image `2x2` Non-Mirror Action Sheet (1:1 2K)

Use this for **greetings, waves, happy hops, talking, cheering, cooking, attacking, hurt, or idle flourishes** where left/right leg mirroring is not required.

### Prompt Template (NB3 `1:1` 2K, Thinking: High, Character PNG Only)
```text
Create a clean 2D game animation sprite sheet of the exact character from [character.png]
performing a seamless 4-frame looping [ACTION NAME] facing the camera (same angle as reference).

STRICT GRID & BACKGROUND:
- Exactly 2 columns x 2 rows = 4 evenly spaced large frames across the 1:1 canvas.
- Pure flat solid #FF00FF bright magenta chroma-key background.
- NO grid lines, NO borders, NO text, NO numbers, NO ground line, NO shadows, NO motion blur.
- Preserve exact character design, line weight, proportions, outfit badges, and held props in all 4 frames.

4-FRAME DISNEY BEAT SEQUENCE (NO DUPLICATE FRAMES):
- Frame 1 (Top-Left — Rest): Standing neutral pose matching reference, feet flat on ground.
- Frame 2 (Top-Right — Anticipation Squash, LOWEST height): Knees slightly bent downward,
  feet still flat on ground, preparatory arm tuck, joyful/focused transition expression.
- Frame 3 (Bottom-Left — Action Apex, HIGHEST height): Peak motion / small energetic hop
  (feet lifted off ground), wide expressive gesture & peak expression, hair/cloth lifted.
- Frame 4 (Bottom-Right — Landing Recovery): Feet landed back in soft knee-bend recovery
  between Frame 1 and Frame 2, arm returning halfway toward neutral, seamlessly looping into Frame 1.
```

---

## 4. Post-Processing, Alignment & Mini-Game Packaging

Use `../scripts/chroma_key_slice.py` to:
1. Flood-fill chroma key from outer edges + unambiguous interior pure-chroma pockets (`m_exc > 155, g < 65`) so warm pink/red props (like salmon/tuna nigiri or blush) are never eaten.
2. Perform 2px Alpha Unmixing & dark-outline magenta despill.
3. Stabilize horizontal X on head/torso center while **preserving real vertical bounce** (`foot_y - median_ground_y` for locomotion; explicit grounded baseline + lifted apex for `2x2` hops).
4. Export:
   - Single RGBA frames (`256x256`)
   - Packed `1024x256` (4-frame) or `1024x512` (8-frame) PNG + WebP sprite sheets
   - Animated looping GIF preview (`preview_loop.gif`)
   - JSON quantitative QA metrics (`head_width_cv_pct`, `color_std_rgb`, `row1_vs_row2_ious`).

**Why this beats AI Video -> Sprite Sheet for 2D Casual Mini Games:**
- Zero line boiling or face/prop drift across frames (same-canvas self-attention locks every line).
- `4`–`8` hand-picked key beats compress to **39–88 KB WebP** (`128–256 KB` ASTC 4x4 in Unity WeChat Mini Games) instead of multi-megabyte 24fps video dumps.
- Works identically on UGUI `Image` and world `SpriteRenderer` with zero CPU skinning overhead and zero runtime licensing fees.
