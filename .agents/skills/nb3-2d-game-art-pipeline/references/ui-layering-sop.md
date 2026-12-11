# NB3 2D UI Redesign, Layering & Engine Reconstruction SOP

Proven across `WormShot` (HTML5 Canvas / WeChat Mini Game via Gemini API) and `SushiBlock` (`UIJourney.prefab` in Unity `2022.3.62f3c1` via Google Flow web subscription at $0 extra API cost).

---

## 1. Access Path Trade-Off: Google Flow Web Subscription vs. Gemini Paid API

| Criterion | Google Flow Web (`flow.google.com`, NB3 2K / Thinking: High) | Gemini Paid Interactions API (`/v1beta/interactions`) |
| :--- | :--- | :--- |
| **Incremental Cost** | **\$0 extra** (included in existing Google AI subscription) | Pay-per-image token billing |
| **Native 4-Channel RGBA** | Not exposed cleanly at registered canvas coordinates (`提取 NB3` re-centers and rescales elements; `Image Extract` runs in a sandboxed iframe) | Native transparent PNG layers supported directly |
| **Pixel-Registered Workaround** | Lock `:base` composite + prompt explicit flat `#00FF00` or `#FF00FF` chroma background -> local spill-free Alpha-Unmixing script | Not needed |
| **Best Use Case** | Indie/small-team UI revamps, prototyping, low-frequency screens (1–5 screens) | High-volume automated batch pipelines (20+ screens/characters) |

---

## 2. The 6-Layer UI Decomposition Blueprint

Never split UI by arbitrary visual objects. Split strictly along **runtime interactivity & state change boundaries**:

1. **Master Composite (`:base`, 9:16 2K)**: Establish cohesive palette, lighting, typography weight, materials, and visual hierarchy first.
2. **Layer 0 — Dimmed / Blurred Backdrop**: Fullscreen atmospheric plate behind modal.
3. **Layer 1 — Static Outer Frame / Board (`#00FF00` or `#FF00FF`)**: Wood/paper/metal container, permanent floral/wave corner ornaments, static title plaque.
4. **Layer 2 — Navigation / Tab / Station State Rings**: All interactive state variants in one registered pass (e.g., `Selected Glow Ring + Pin`, `Arrived Brass Seal Ring`, `Locked Slate Padlock Ring`).
5. **Layer 3 — Hero Content Frame & Dynamic Status Widgets**: Hollow cutout window (for runtime `RawImage` scenery/avatar), ribbon header, transparent-ink rubber stamp (`已到站`), 9-slice progress track + fill + sliding cursor icon.
6. **Layer 4 — Reward / Item Multi-State Cards & Badges**: All distinct states (`Claimable Gold`, `Locked/Normal`, `Claimed Vintage Stamp`) + corner seals (`!` red dot, `✓` circular stamp).
7. **Layer 5 — Primary CTA Button**: Clean button plate ready for live dynamic label text.
8. **Clean Blank Plates Pass (Mandatory)**: Prompt NB3 referencing `:base` to **strip every single dynamic text string, level number, reward amount, scenery photo, and item icon**, leaving pristine empty containers so runtime UI text/icons never collide with baked AI text.

---

## 3. Chroma-Key Color Selection & Edge Hygiene

- **Pick `#FF00FF` (Magenta)** when the UI contains green elements (emerald stamps, leaves, jade progress fills, green map pins).
- **Pick `#00FF00` (Green)** when the UI contains pink/red/warm-gold elements (sakura petals, coral highlights, red exclamation badges).
- **Transparent Ink Stamps (`已到站`)**: Rubber stamps generated on off-white paper cannot be cleanly keyed by chroma alone—compute alpha from ink color distance vs. paper luminance (`green_dom = g - 0.5*(r+b)`) and unmix paper cream RGB so the stamp overlays transparently on real UI paper.
- **Circular Seals & Rings**: Apply a clean radial mask around circular rings/badges to strip 1–2px adjacent connector dashes or square bounding bleed.
- **Always Verify on Dark Checkerboard**: Inspect a contact sheet of all sliced RGBA sprites on a dark gray checkerboard before importing into Unity or Canvas.

---

## 4. Unity Engine Reconstruction & WeChat Mini Game Traps

1. **Guard Against Project `AssetPostprocessor` Overrides**:
   - Commercial Unity projects (e.g., `SushiBlock`'s `CustomImporter.cs`) frequently force `sRGBTexture = false`, cap `maxTextureSize = 1024`, or reset any path lacking `"Atlas"` to `TextureImporterType.Default`.
   - Always ship a scoped `AssetPostprocessor` with `public override int GetPostprocessOrder() => 1000;` that enforces `TextureImporterType.Sprite`, `sRGBTexture = true`, `alphaIsTransparency = true`, `npotScale = None`, exact `spriteBorder` 9-slices, and platform-specific `maxTextureSize` (`2048` for full board panels, `512` for rings/cards/buttons).
2. **Non-Destructive Folder Isolation**:
   - Place new NB3 sprites in a sibling folder (e.g., `Journey/Atlas_NB3/` instead of overwriting `Journey/Atlas/`) to preserve legacy assets and avoid legacy hardcoded crop-rect postprocessors.
   - Verify the folder sits under an existing YooAsset / Addressables collector root (e.g., `Assets/Bundles/UI_System`).
3. **Multi-State Editor Visual Verification**:
   - Write an Editor capture method that instantiates the rebuilt Prefab onto an offscreen `ScreenSpaceCamera` Canvas, injects **real project textures & item icons** (since async runtime loaders are null in EditMode), renders **all major interactive states** (e.g., `Arrived+Claimable`, `InProgress+Locked`, `Arrived+Claimed`), and visually diffs them side-by-side against `:base`.
4. **WeChat/Douyin Mini Game Bundle Compression**:
   - Source RGBA PNGs for a rich 18-sprite screen total `~2.5–3.0 MB` uncompressed; pack into a Unity `SpriteAtlas` with Tight Packing + `ASTC 4x4` / `ETC2_RGBA8` before release to compress down to `< 600–700 KB`.
