---
name: nb3-2d-game-art-pipeline
description: >-
  Production-verified 2D game UI layering, sprite-sheet animation, and 2D character
  motion decision pipeline using Nano Banana 3 (Google Flow web subscription or Gemini API),
  targeted at Unity, HTML5 Canvas, and WeChat/Douyin Mini Games. Use whenever designing or
  redesigning 2D game UI with NB3 layered assets, generating consistent looping character
  sprite sheets (walk/run/wave/idle/cheer), choosing between sprite sheets / shader mask
  deformation / 2D skeletal rigging (Spine, Bone-2D, Unity 2D Animation), or running
  chroma-key unmixing and sprite-sheet alignment scripts.
---

# NB3 2D Game Art & Animation Pipeline

Battle-tested engineering workflow distilled from real production experiments (HTML5 Canvas mini-game `WormShot` + commercial Unity WeChat/Douyin Mini Game `SushiBlock`). Covers **2D UI redesign & reconstruction**, **high-consistency 2D character sprite-sheet animation**, and **2D rigging / licensing decision rules**.

## 1. Decision Matrix: Pick the Right 2D Pipeline First

Before generating assets, route the task using this verified ROI matrix:

| Task Type | Recommended Pipeline | Why (Verified Outcome) | Load Reference |
| :--- | :--- | :--- | :--- |
| **2D Game UI Redesign & Multi-State Rebuild** (Canvas / Unity UGUI) | **NB3 Master Composite (`:base`) -> Logical Layer Split + Clean Blank Plates -> Unmix Key & Slice -> Engine Rebuild** | Keeps unified hand-painted art style while keeping all dynamic text, progress bars, badges, red dots, and states live in code/UGUI. | [UI Layering SOP](./references/ui-layering-sop.md) |
| **Symmetric Locomotion Cycles** (Run / Walk / Climb — 8 frames) | **NB3 Dual-Image Pose-Guided (`4x2` Color-Coded Pose Guide + Character Sheet)** | Pure text prompts fail left/right leg mirroring (Row 2 copies Row 1 at 90%–99% IoU). Dual-image color-coded pose guides achieve **8/8 exact alternation**, **1.49% head CV**, **<1/255 color std**, and **~88 KB WebP** (`1024x512`). | [Sprite Sheet SOP](./references/sprite-sheet-animation-sop.md) |
| **Non-Mirror Character Actions** (Wave / Cheer / Idle Bounce / Work — 4 frames) | **NB3 Single-Image `2x2` (1:1 2K) Direct Sprite Sheet** | Zero pose guide needed; first-try Disney anticipation -> apex -> recovery with natural cloth/sleeve folds and zero skeletal tearing. **~39 KB WebP** (`1024x256`). | [Sprite Sheet SOP](./references/sprite-sheet-animation-sop.md) |
| **50+ Background NPCs Subtle Idle** (Breathing / Sway / Blink) | **Single Sprite + `128x128` RGBA Weight-Mask UI Shader + `64x64` Eye/Mouth Patch** | 100% original art fidelity, near-zero bundle growth (<20 KB), works directly in UGUI Canvas, zero joint seam bugs, zero runtime license fee. | [Rigging & Alternatives](./references/2d-rigging-and-alternatives.md) |
| **Complex Dress-Up / Multi-Skin Hero Rig** | **NB3 Mutually-Exclusive Part Split -> Bone-2D (free prototyping) or Spine Pro (commercial `spine-unity` UGUI `SkeletonGraphic`)** | Only pay skeletal rigging overhead when dress-up skins, IK, or physics hair/cloth justify the cost. Beware `spine-runtimes` commercial license rules. | [Rigging & Alternatives](./references/2d-rigging-and-alternatives.md) |

---

## 2. Core Workflow A: 2D UI Redesign & Layered Reconstruction

1. **Lock Master Composition (`:base`)**: Generate 1 full high-res composite (`9:16` 2K) containing all visual polish, lighting, typography hierarchy, and interactive state accents.
2. **Decompose by Interactive Responsibility (Not Random Objects)**:
   - Split strictly along **runtime mutation boundaries** (e.g., Layer 0 Backdrop, Layer 1 Static Board Frame, Layer 2 Route/Tab State Rings, Layer 3 Status Stamp + Hollow Frame + Progress Track/Cursor, Layer 4 Multi-State Reward Cards + Badges, Layer 5 Primary CTA).
   - **Always generate a Clean Blank Plate pass** with all dynamic numbers, names, scenery photos, and item icons stripped out cleanly.
3. **Google Flow Web Subscription (Zero Extra API Cost) vs. Paid API**:
   - **Paid Gemini Interactions API**: Returns native 4-channel RGBA PNGs directly; best for high-volume batch production.
   - **Google Flow Web (`flow.google.com`, NB3 2K, Thinking: High)**: Do **NOT** use Flow's one-click object extractor (it re-centers and scales widgets, destroying canvas registration). Instead, reference `:base` and request flat `#00FF00` or `#FF00FF` chroma-key backgrounds (pick magenta `#FF00FF` whenever art contains green stamps/leaves; pick green `#00FF00` whenever art contains pink sakura/warm gold).
4. **Local Spill-Free Keying & Engine Import**:
   - Run `./scripts/chroma_key_slice.py` (flood-fill + Alpha Unmixing + edge despill) to convert JPEG/PNG chroma plates into halo-free RGBA PNGs and check every cutout on a dark checkerboard before touching the engine.
   - In **Unity**, add a high-priority `AssetPostprocessor` (`GetPostprocessOrder() => 1000`) whenever the project has a global `CustomImporter` that forces `sRGB = false` or resets non-`Atlas` textures to `Default`.

Detailed prompts, 9-slice tips, and Unity verification checklist: [ui-layering-sop.md](./references/ui-layering-sop.md).

---

## 3. Core Workflow B: High-Consistency NB3 Sprite-Sheet Animation

### Rule 1: Never Rely on Pure Text for 8-Frame Symmetric Strides
Benchmark results on identical `npc_kala_38.png` input (NB3 2K, High Thinking):
- **Plain text `4x2`**: Row 2 copies Row 1 (`IoU 85%–99%`), broken foot-landing continuity.
- **Reinforced biomechanical text `4x2`**: Fixes single-step `F1 -> F2 -> F3` continuity and depth shading, but Row 2 still copies Row 1 (`IoU 85%–97%`) and `F4` collapses back into `F1`.
- **Dual-Image Color-Coded Pose Guide (`4x2`)**: **100% solves the problem** (`head CV = 1.49%`, `RGB std = [0.66, 0.72, 0.65]/255`, exact 2-stride height symmetry within `0–2 px`, exact contra-motion arm & near/far leg alternation across all 8 frames).

### Rule 2: Choose the Exact Layout Pattern
- **Run / Walk / Climb (8 frames, symmetric 2-step)**:
  1. Use or customize the universal pose guide `./resources/chibi_run_8f_pose_guide.png` (generated by `./scripts/make_chibi_run_pose_guide.py`).
  2. Color-code limbs unambiguously: **Bright Blue = Near Leg (front)**, **Crimson Red = Far Leg (behind, darker shaded)**, **Bright Green = Near Free Arm (strict contra-motion)**, **Orange = Far Arm / Held Prop**.
  3. Feed **both** the character sheet and the pose guide to NB3 (`16:9` 2K, Thinking: High), explicitly mapping each guide color to the character's clothes/shading and requesting pure `#FF00FF` background with zero grid lines, dots, ground lines, or text.
- **Wave / Cheer / Idle Bounce / Work (4 frames, non-mirror)**:
  1. Feed **only** the character sheet to NB3 (`1:1` 2K, `2x2` grid, `#FF00FF` background).
  2. Specify the 4 distinct Disney beats: `F1 Rest -> F2 Anticipation Squash (lowest) -> F3 Action Apex / Hop (highest) -> F4 Landing Recovery -> loop`.

### Rule 3: Post-Process & Quantitative QA Gate
Run `./scripts/chroma_key_slice.py` on the downloaded NB3 sheet:
```bash
python scripts/chroma_key_slice.py --input run_sheet.jpg --cols 4 --rows 2 --chroma magenta --frame-size 256 --align-mode run --out-dir ./out_run
```
Verify **all 4 gates** before importing into Unity/Canvas:
1. **Zero halo / zero interior holes** inspected on dark checkerboard (especially protect pink/salmon/red props when keying `#FF00FF`).
2. **Proportion stability**: Head width `CV < 3.5%` and foreground mean RGB std `< 2.5 / 255`.
3. **Animation logic**: Visually verify looping GIF (`out_run/preview_loop.gif`) for continuous ground contact vs. airborne lift and zero teleporting limbs.
4. **Mini-game bundle budget**: `256x256` per frame -> 4-frame `1024x256` WebP `< 60 KB` (ASTC 4x4 `~128 KB`), 8-frame `1024x512` WebP `< 110 KB` (ASTC 4x4 `~256 KB`).

Detailed prompt templates and benchmark data: [sprite-sheet-animation-sop.md](./references/sprite-sheet-animation-sop.md).

---

## 4. Non-Negotiable Anti-Patterns & Traps

1. **Duplicate Sleeve Overlap in 2D Cutout Rigging**: When splitting a character for 2D skeletal rigging, limb boundary ownership MUST be mutually exclusive (sleeves belong strictly to either arms OR torso, never both), and 3/4 view draw order must place **Far Arm behind Torso** and **Near Arm in front of Torso**.
2. **`spine-runtimes` Commercial Licensing Trap**: Official `EsotericSoftware/spine-runtimes` (`spine-unity`) is **Source-Available**, NOT MIT. Distributing a commercial game containing official `spine-runtimes` requires a valid paid Spine Editor license even if data was exported from an open-source editor like `Bone-2D` or `Stretchy Studio`.
3. **Stretchy Studio v0.2 Misconception**: Despite landing-page marketing, live `editor.stretchy.studio` v0.2 excels at layered PSD import and contour-hugging auto-mesh, but lacks true skeletal bones, IK, and bone weight painting; use **`Bone-2D`** (`https://iamgatz.github.io/Bone-2D/`, MIT) when prototyping standard Spine workflows for free.
4. **Unity `SpriteSkin` vs. UGUI Canvas**: Unity's built-in `com.unity.2d.animation` (`SpriteSkin`) only works on `SpriteRenderer` (world space), NOT inside UGUI `Image` popups. For UGUI dialogue/HUD characters, prefer **NB3 `2x2` sprite sheets**, **Weight-Mask UI Shader**, or **Spine `SkeletonGraphic`**.
5. **AI Video-to-Framesheet Boiling**: Avoid raw text/image-to-video frame extraction for crisp 2D cel-shaded characters when NB3 sprite sheets suffice; same-canvas self-attention in NB3 prevents line boiling and prop mutation while cutting bundle size dramatically.
