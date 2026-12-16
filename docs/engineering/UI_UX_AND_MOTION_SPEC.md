# 《满杯海风》UI 美术管线、字体、布局适配、动效与交互编排规范

> 沉淀自 15 屏全量 1:1 还原、方案 A+/B+/C 局内目标评审、进度条 6× 像素级对齐、WebGL2 Resize 排雷与通关编排改造实验。

---

## 1. UI 总体架构：3D 实景 + Canvas2D 高清叠层

- **渲染分层**：
  1. 底层：实时 Three.js 3D 场景（U01/U02 为 `BeachLobbyScene`，U04+ 为 `MiamiPostPipeline` 双通道 `MiamiSeasideVista` + `SalonBoardView`）；
  2. 顶层：`SalonHud`（`src/present/ui/hud.ts`）将整套 2D UI 渲染到 DPR 缩放的离屏 `<canvas>`，经 `THREE.CanvasTexture` 贴在正交全屏 Quad 上，在后处理（Bloom/ACES）**之后**绘制，确保所有中文圆体字、图标与描边 **100% 锐利无泛光污染**。
- **15 屏清单（必须全部支持 `window.__dh.screen(id)` 直达）**：
  - `U01` 开场加载、`U02` 海滩大厅、`U03A` 新手引导、`U04` 局内常规、`U05` 多道美食与冰桶同列、`U06` 道具激活与连击特效、`U07` 百关海岛地图、`U08` 图鉴、`U09` 每日特调打卡、`U10` 排行榜、`U11` 氛围点唱机、`U13` NookPhone 暂停/设置、`U14` 胜利印章结算卡、`U15` 复活救助弹窗。

---

## 2. 我们的 UI 是怎么做的（NB3 分层精灵管线 + 真字体）

### 2.1 Nano Banana 3（NB3）可复用 RGBA 精灵生产管线
（完整通用 SOP 见工作区内置 Skill：`.agents/skills/nb3-2d-game-art-pipeline/SKILL.md`）

1. **生成原则（严禁整屏贴图）**：
   - 将 UI 拆解为 **Blank 底板 / 按钮胶囊 / 图标 / 头像 / 贴纸特效 / 遮阳棚** 等 7 张组件图集（S1~S7，共 106 个独立可复用精灵），在纯品红（`#FF00FF`）或纯绿幕上由 Google AI Studio Nano Banana 3 生成；
   - **严禁生成 2D 场景背景图**：U01/U02/U04 背景必须是实景 3D；
   - **严禁在空白底板上烘焙任何动态数字、文字或重复进度条凹槽**！
2. **绿/品红抠图与透明废边裁剪**：
   - 经 `tools/slice_ui_kit.py` 抠图去色溢并**紧贴非透明像素裁剪边界框**（重要教训：如果精灵底部留有透明废边，比如早期 `bar_loading_fill_stripe` 底部残留 `9px` 透明区，绘制进胶囊裁切框时会直接露底切平！）；
   - 经 `tools/pack-brim-breeze-sprites.py` 按分类上限缩放至 `@2x` 手机高清尺寸并压成 WebP，生成内联模块 `src/assets/brimBreezeSprites.ts`，同时兼容 Web 单文件 HTML 与微信小游戏主包。
3. **重打包命令**（更新任意 `docs/ui-design-brim-breeze-final/reusable_kit/` 切图后执行）：
   ```powershell
   python tools/pack-brim-breeze-sprites.py
   ```

### 2.2 真字体硬规则（严禁 AI 美术字）
- **核心要求**：除主标题漂流木 Logo（`logo_brim_breeze_driftwood`）外，**全游戏所有文字、数字、按钮文案、关卡号、弹窗标题必须使用真圆体字实时渲染**，严禁用图片写死文字。
- **字体选型**：免费商用开源圆体 **ResourceHanRoundedCN（源泉圆体，SIL OFL 1.1）**，子集化为 3 个字重 WOFF2（`Medium / Bold / Heavy`）存放在 `public/fonts/BrimBreezeRounded-*.woff2`。
- **双端加载**：
  - Web 端：通过 `src/assets/fonts.css` `@font-face` 加载，并在 `src/main.ts` 用 `document.fonts.load(...)` 预热，完成后调用 `hud.markDirty()` 立刻重绘；
  - 微信小游戏端：`tools/build-wx.mjs` 自动复制 `BrimBreezeRounded-Bold.woff2` 到 `dist-wx/fonts/`，在 `game.js` 调用 `wx.loadFont()` 写入 `GameGlobal.__BRIM_FONT__`，由 `spriteKit.ts` 的 `getBrimFontFamily()` / `setRoundedFont()` 统一读取。

---

## 3. UI 排版、比例安全与核心踩坑规范

### 3.1 零压扁、零错位绘制规则（`src/present/ui/spriteKit.ts`）
- **图标/徽章/头像**：必须走 `kit.drawContain()` 或 `kit.drawFitWidth()` 锁死原始纵横比，禁止直接把不同比例目标框塞进 `ctx.drawImage(img, x, y, w, h)` 压扁。
- **横向胶囊按钮与标签**：必须走 `kit.drawPill()`（纵横比差 <16% 时原图绘制，否则自动走 `drawThreeSlice()` 保持左右半圆帽绝不变形）。
- **条纹进度填充**：必须走 `kit.drawStripedFill()`——**绝对禁止暴力横向拉伸进度条贴图！** `drawStripedFill()` 仅采样素材内部 100% 不透明区（`x = 16%..83.5%`, `y = 8%..84%`），按 1:1 原始像素纵横比水平无缝平铺，并裁切在圆角胶囊内，在任何百分比（`5%`~`100%`）下 45° 斜条纹角度完全不变形。

### 3.2 数学同心胶囊进度条规范（U01 / U04 / U09 / U13 统一）
- **历史踩坑（3 轮 6× 像素放大排雷）**：
  1. `panel_loading_cloud` 底板图本身画了一条轨道，代码又在上面叠画 `bar_loading_track`，出现双底叠影；
  2. `bar_loading_fill_stripe` 底部残留 `9px` 透明死区，导致填充条底部被切平、圆角对不齐；
  3. 手绘 AI 轨道图上下边框明显比左右端头粗，导致无论怎么缩内边距都出现“左边像细描边、上下像粗描边”的错位感。
- **最终硬标准（`spriteKit.ts`）**：
  - 统一用 **`kit.drawProgressTrack(ctx, x, y, w, h)`** 绘制柔和动森黏土凹槽，配 **`kit.getProgressInnerRect(x, y, w, h)`** 计算内槽矩形：
    - 四周留边严格相等：`top === bottom === left === right === pad`（`pad = Math.max(2, Math.round(h * 0.175 * 2) / 2)`）；
    - 内外圆角严格同心：`r_inner = r_outer - pad`；
    - 填充条直接画在 `{ ix, iy, fillW, ih }` 内，确保在 6× 放大下顶、底、左弧三向边缘像素厚度 100% 相等！
  - U01 开场云朵卡严禁再叠 AI 双轨道，所有进度条与音量滑杆全部统一走这套同心胶囊。

### 3.3 局内目标区布局（方案 B+ 轻盈悬浮岛）与风景保护
- **用户核心审美要求**：在 9:16 正常手机竖屏下，局内目标区**不能占比过大或压迫/遮挡 3D 海景**，也不能靠暴力缩小字号糊弄，同时要保持动森的灵动感（贴纸小图标溢出云边、微翘角、星标节点）。
- **订单展示**由 `orderGoals.ts`、`levelIntro.ts` 与 `hud.ts` 共用。每种美食对应一张卡，按订单顺序从左到右排列，数字为已交付盒数和需求盒数。只在过关条件要求时追加冰桶、清盘卡。全部卡片完成后打勾，不额外展示合计盒数。奖励星级显示已走步数，沙漏只用于真正限步的关卡。
- **布局与视野**沿用顶部悬浮布局。
  - `0..14%` 放暂停、关卡信息与一行订单，避让微信右上角胶囊 `x=68%..98%, y=0..11.5%`。
  - `14..29.6%`：完整通透的 **3D 热带海滩明信片视野窗口**（椰树、动森海岛、鼓风帆船、天气粒子一览无余）；
  - `29.6..83.4%`：3D 吧台棋盘与底部 3 托盘手牌架；
  - `86..98%`：底部 4 枚 Q 弹工具鹅卵石按钮（经 `studio.ts` `fitSalonCamera()` 迭代投影约束，保证在 iPhone SE 375×667、iPhone 15 390×844、Android 412×915、Desktop 1280×720 下手牌前缘**绝不与底部工具栏重叠**）。
- **非遮挡飘字与特效**（`vfxOverlay.ts`）：取消挡住棋盘中央的大黑横幅，改为轻盈贴合的 Q 弹贴纸与飞向顶部目标岛的弧线小胶囊。

### 3.4 WebGL2 窗口动态 Resize 防重影铁律（Commit `84a6265`）
- **根因**：浏览器窗口大小变化或横竖屏切换时，若只改 `this.canvas.width/height` 并对同一个 `THREE.CanvasTexture` 设 `needsUpdate = true`，WebGL2 底层会触发 `texSubImage2D` 尺寸不匹配，造成 UI 画面分裂、重影、错位变形。
- **硬规则**：
  1. `SalonHud.resize()` 只要检测到 backing pixel 尺寸变化，**必须 `this.tex.dispose()` 并重新 `new THREE.CanvasTexture(this.canvas)`** 绑定到 `quadMat.map`；
  2. WebGL 主画布像素尺寸统一以 `renderer.setSize(w, h, false)` 为唯一真源，`platform/index.ts` 不得私自覆盖 `canvas.width/height`。

---

## 4. 手感、Q 弹动效与通关编排规范

### 4.1 移动端“寿司消方块”式拖拽偏移（`src/main.ts`）
- **问题**：手机端手指直接盖在托盘中心时，完全看不见托盘内容和目标空格，且难以单手够到棋盘顶行。
- **已验证方案**：`computeDragScreenPos(px, py, isTouch, elapsed)` 在触控拖拽时平滑施加：
  - **垂直上抬净空**：`liftPx = clamp(curH * 0.094, 66, 82)`（iPhone 15 上约 **`+79px`**，由 `0 → liftPx` 在约 120ms 内缓动抬起，绝不瞬移跳帧）；
  - **人体工学操控增益**：水平 `1.05×`、垂直 `1.14×`，单手大拇指即可轻松舒适拖满整个 4×3 棋盘；
  - 桌面鼠标拖拽不强加上抬偏移，保持所指即所得。

### 4.2 Q 弹解压 UI 动效系统（`src/present/ui/uiMotion.ts`）
- **禁止瞬间跳变数值/条宽**：
  - 进度条、签到条、音量滑杆统一驱动于 **`SpringScalar`**（二阶阻尼弹簧，默认 `stiffness=155~175, damping=16.5~18`），动态丝滑变长变短，并带一层暖奶油追赶拖尾（`goalTrailFrac`）；
  - 当飞入目标胶囊 `onArcArrive` 撞击目标岛瞬间，才释放 `pendingHold` 计数并触发目标卡棉花糖压扁回弹（`goalCardBounceT`）＋数字弹跳＋星标达成爆星与 HUD 微火花；
- **全按钮棉花糖按压反馈**：按下微压扁（Volume-preserving `squashScale`），松手触发阻尼果冻回弹（`jellyWave`）；
- **全弹窗弹性进场**：所有二级页与弹窗统一走 `easeOutBack` 弹性缩放进场，胜利界面分数数字使用 `easeOutQuart` 滚动累加、三颗星依次延时弹跳爆闪。

### 4.3 严禁“秒进结算”：关卡结束演出编排状态机（`src/main.ts`）
- **历史 Bug**：最后一手放下触发打包后，场上 3D 甜品合并、礼盒飞出与顶部进度条还没播完，游戏就直接秒切 `screen = 'victory'` 弹窗，爽感全无。
- **现行强制状态机（`pendingOutcome`）**：
  1. `board_anim`：锁定新输入，等待 `boardView.isAnimating()` 全部 3D 转移、打包、冰桶解绳动画演完；
  2. `goal_settle`：等待 2D 延时同步的飞入目标胶囊（`hud.vfx.hasActiveArcs()`）全部飞抵目标岛，且 `hud.motion.goalFrac` 弹簧到达 `100%`（或失败时棋盘满格脉冲结束）；
  3. `finale`：播放约 `0.85s` 全场通关礼花 / 欢呼贴纸高潮（或失败前满盘警示心跳）；
  4. `modal`：最后才正式切入 `screen = 'victory'` / `'rescue'`，触发弹性弹窗、滚分与依次亮星。
- **同步规则**：`vfxOverlay.ts` 支持 `delay` 队列，让每条飞入弧线精确在对应 3D 打包爆发的毫秒点起飞，与 3D 节奏严丝合缝。
