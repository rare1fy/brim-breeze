# 2D Character Motion Alternatives, Open-Source Rigging & Licensing Guide

Honest engineering comparison distilled from live verification across **Unity `com.unity.2d.animation 9.2.2`**, **`Bone-2D`** (`https://iamgatz.github.io/Bone-2D/`), **`Stretchy Studio v0.2`** (`https://editor.stretchy.studio/`), and **Esoteric Software `spine-runtimes`**.

---

## 1. Full 2D Character Animation Tech Comparison (WeChat / Douyin Mini Games + Unity)

| Approach | Consistency | Mini-Game Bundle Size | UGUI Canvas Native? | Joint/Occlusion Risk | Commercial License Cost | Best Fit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **NB3 Sprite Sheet (Pose-Guided 8f / Non-Mirror 4f)** | **98%+** (`CV 1.49%`) | **39–88 KB WebP** / 128–256 KB ASTC | **Yes (`Image`)** | **Zero** (cloth & sleeves bend naturally) | **Free** | **Best default** for chibi NPCs, guides, 1–3 loop states per character |
| **Single Sprite + `128x128` Weight-Mask UI Shader + Eye/Mouth Patch** | **100%** (exact original art) | **< 20 KB** extra per NPC | **Yes (`Image` Material)** | **Zero** (continuous UV/vertex field) | **Free** | **Best default** for 50+ background customers needing subtle breathing, wave sway, hair wind, blink |
| **AI Image-to-3D + Auto-Rig (Mixamo/UniRig) -> Flat Toon Shader** | High (after toon tuning) | Tiny anim curves shared across 50 NPCs | Needs shared `RenderTexture` | **Zero** (true Z-Buffer!) | **Free** | Large casts performing many shared 3D locomotion/interaction actions + dress-up |
| **Unity `com.unity.2d.animation` + `2D PSD Importer` (`.psb`)** | High | Medium | **No** (`SpriteRenderer` only; no UGUI `Image`) | Medium (no FFD / no physics) | **Free** (Unity built-in) | World-space 2D characters with basic breathing/walk; avoid for UGUI popups |
| **Spine Pro + `spine-unity`** | High | Very compact (`.skel.bytes`) | **Yes (`SkeletonGraphic`)** | Low with skilled animator | **\$329 one-time** (Essential \$69) | Commercial flagship heroes needing dress-up skins, FFD, physics hair/cloth, multi-track blending |
| **Rive** | 100% (vector) | Ultra-tiny (`20–80 KB .riv`) | Engine plugin (verify WX WebGL first) | Low | Free editor tier + **MIT Runtime** | Flat/vector UI icons, mascots, interactive state-machine HUDs |
| **AI Image-to-Video -> Frame Extraction** | Low–Medium (line boiling) | Heavy unless heavily downsampled | Yes | Zero | Varies | Only for one-off cinematic/VFX clips; avoid for crisp cel-shaded game sprites |

---

## 2. Live Verification of Free Open-Source 2D Skeletal Editors

Tested head-to-head with identical `npc_kala_38` NB3 layered PSD (7 layers) and Spine 4.2 package (9 bones, 5 slots, 45-vert weighted torso mesh, 4 animations):

### A. `Bone-2D` (`iamgatz/Bone-2D`, MIT — `https://iamgatz.github.io/Bone-2D/`)
- **Verdict**: **Best free open-source Spine clone available for prototyping.**
- **Verified working live**:
  - Zero-login client-side web app with native **Chinese UI toggle (`EN / RU / 中文`)**.
  - Imported our Spine 4.2 `.json + .atlas + .png` with **zero errors**: all 9 bones, 5 slots, 45-vertex/64-triangle weighted torso mesh, Weight Paint brush (`W` with Pies & Overlay), Mesh Deform (`M`), IK (`I`), Path/Physics constraints, Dopesheet, and Curve Graph worked live.
  - Imported layered `.psd` directly and launched built-in **Auto-Rig wizard** (tips: Bone-2D skips hidden PSD layers, and naming a layer `torso_legs` triggers its `"legs"` keyword heuristic—name torso strictly `torso`).
  - Exports Spine 4.3 (`.json` / `.skel` + `.atlas` + `.png`), Web player, GIF, APNG, and Sprite Sheets.

### B. `Stretchy Studio v0.2` (`MangoLion/stretchystudio`, FOSS — `https://editor.stretchy.studio/`)
- **Verdict**: **NOT a full skeletal rig editor yet (v0.2 reality check).**
- **Verified working live**:
  - Excellent `.psd` parser (preserved all 7 layers including hidden expression layers at exact `1024x1024` offsets).
  - Strong one-click **contour-hugging Delaunay auto-mesh** + soft-brush deform keyframing + Live2D `.cmo3` / Spine 4.0+ ZIP export.
  - **Missing in live v0.2**: No bones, no IK, no bone weight painting, no DWPose auto-rig UI; layers default to canvas-center pivot `(512, 512)` causing joint detachment if rotated without manually relocating pivots.

### C. Avoid for New Pipelines
- **DragonBones**: Largely stagnant with outdated runtimes.
- **Spine Trial**: Completely disables saving and exporting; cannot test engine integration.
- **Inochi2D**: Great open-source Live2D alternative (portrait warp deformers), not a game skeletal IK/Unity mini-game runtime.

---

## 3. Critical Licensing Rule: Open-Source Editor != Free `spine-unity` Commercial Distribution

- **`EsotericSoftware/spine-runtimes` (`spine-unity`) is Source-Available, NOT MIT.**
- Under the *Spine Runtimes License Agreement*, **integrating and commercially distributing official Spine Runtime code requires holding a valid paid Spine Editor license**, regardless of whether the `.json`/`.atlas` data was created in Spine, `Bone-2D`, `Stretchy Studio`, or custom Python scripts.
- **3 Clean Commercial Paths**:
  1. **Zero license fee**: Do NOT include Esoteric's `spine-runtimes`. Use NB3 sprite sheets, Weight-Mask UI Shaders, Unity `com.unity.2d.animation`, `SkelForm` (MIT Unity runtime), or `Rive` (MIT runtime).
  2. **Prototype free, ship Spine**: Prototype your NB3-to-Spine pipeline at \$0 in `Bone-2D`; if the game enters commercial production needing `SkeletonGraphic`, buy a single Spine license (programmers not using the editor do not need separate seats).

---

## 4. Cutout Rigging Layering Rules (If You Still Do 2D Skeletal Part Splitting)

1. **Mutually Exclusive Sleeve Ownership**: Never let both `torso` and `arm` sprites include the same sleeve cap—this causes double-sleeve lumps under the armpit and harsh dark seams cutting across the chest during arm rotation.
2. **Anatomical 3/4 View Depth Order (Back -> Front)**:
   `Back Hair / Ponytail -> Far Arm (behind torso!) -> Far Leg -> Torso -> Near Leg -> Near Arm (in front of torso!) -> Head -> Front Hair`.
3. **Unified Expression Head Bounds**: Export all face/expression variants (`base`, `blink`, `happy`, `talk`) at the **exact same bounding box and neck pivot** so runtime sprite swaps produce 0 px jitter.
4. **Weight-Mask Shader Quick Recipe (Zero-Split Alternative)**:
   - Pack a `128x128` RGBA mask aligned to the single character PNG: `R = chest breathing`, `G = waving arm pivot bend`, `B = ponytail/hem wind sway`, `A = subtle head nod`.
   - Drive UV/vertex offsets smoothly in a 40-line Unity UI Shader (`CanvasRenderer`-compatible) and overlay a tiny `64x64` eye/mouth swap sprite for blinking and speaking.
