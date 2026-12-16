# 《满杯海风》（Brim & Breeze）项目交接规范与工程宪法（AGENTS.md）

> 本文件放在 `patisserie-pack` 独立工作区根目录，供所有新开会话在第一轮自动加载，保证 3D 建模、UI 制作、动效手感、QA 验收与双端发布标准无缝延续。

---

## 1. 项目概况与线上信息

- **产品定位**：3D 海滩吧台特调与点心托盘收纳解谜（《动物森友会》治愈黏土手办质感 × 阳光海风度假物语）
- **运行平台**：Web 单文件 HTML（`dist/index.html`，`vite-plugin-singlefile`） + 微信小游戏（`dist-wx/`，主包硬红线 **< 4096 KB**，当前约 **3421 KB**）
- **远程仓库与线上地址**：
  - GitHub：`https://github.com/rare1fy/brim-breeze.git`（分支 `main`）
  - GitHub Pages：`https://rare1fy.github.io/brim-breeze/`（推送 `main` 后自动触发 `Deploy Brim & Breeze to GitHub Pages` + `pages build and deployment`）
- **开发运行环境**：Windows + PowerShell 5.1（**禁止使用 `&&` / `||` 连接命令**，请用 `;` 并检查 `$LASTEXITCODE`；复杂 Python 脚本不要用行内 `python -c`，写成临时 `.py` 文件执行）。

---

## 2. 核心目录与代码地图

| 模块 | 关键路径 | 职责说明 |
|---|---|---|
| 主控与编排 | `src/main.ts` | 15 屏状态机、触控/鼠标拖拽映射、结算演出编排（`pendingOutcome`）、`window.__dh` QA 总线 |
| 核心玩法引擎 | `src/core/{engine,levels,skus,tuning,types,rng,upgrade}.ts` | 100 关锯齿难度曲线、公平发牌器、6 个零随机演示关、道具逻辑 |
| **3D 动森雕刻与贴图库** | `src/present/models/acnhSculpt.ts` | **所有新建 3D 资产的共享底座**：参数化封闭雕刻 `BufferGeometry` + 12 套手绘 Albedo/NormalMap + 软黏土材质工厂 |
| **3D 海滩大厅** | `src/present/models/beachLobbyScene.ts` | U01 开场 / U02 大厅实景 3D：天空昼夜天体着色器、3D 透视焦散海面、漂流木杯垫、长颈啤酒瓶、扇贝、海星、动森分层海岛、鼓风帆船、四角棕榈 |
| **3D 局内滨海视野** | `src/present/look/seasideVista.ts` | U04+ 上半屏 3D 海岛、椰树、蜜桃树、3D 帆船、海鸥、拴树灯串、4 态天气粒子 |
| **3D 吧台与甜品饮品** | `src/present/models/boardProps.ts`, `src/present/models/skus3d.ts` | 木质棋盘、圆盘、冰桶与斜编麻绳、黑胶唱机、8 款 Q 弹甜品与折射晃动鸡尾酒 |
| **3D 光影与后处理** | `src/present/look/{materials,studio,postfx,weather}.ts` | Valve 软黏土漫反射（`installSoftClayDiffuse`）、PMREM 柔光棚、ACES 电影后处理、4 态天气平滑过渡与真实日月轨道 |
| **2D UI 与 NB3 精灵层** | `src/present/ui/{hud,metaScreens,spriteKit,vfxOverlay,uiMotion,tuningPanel}.ts` | Canvas2D 叠 WebGL HUD、106 张 NB3 RGBA 精灵切片渲染、同心胶囊进度条、飞入目标弧线特效、二阶弹簧动效 |
| **NB3 资产与字体** | `src/assets/{brimBreezeSprites.ts,fonts.css}`, `public/fonts/*.woff2` | `@2x` 内联 WebP 精灵模块、子集化开源圆体字 `BrimBreezeRounded`（源泉圆体） |
| **工具与自动化验收** | `tools/{build-wx.mjs,verify-14-screens.mjs,cap.mjs,pack-brim-breeze-sprites.py,slice_ui_kit.py,audit-levels.ts}` | 微信小游戏打包与 4MB 校验、4 视口 14 屏＋真触控/鼠标拖拽 E2E、NB3 精灵打包、100 关数值审计 |

---

## 3. 不可妥协的红线（接手前必读）

### 3.1 3D 场景与建模红线（详规见 `docs/engineering/3D_MODELING_AND_LOOK_SPEC.md`）
1. **严禁静态 2D 背景假装 3D**：U01 / U02 / U04 所有场景背景均为实时 Three.js + GLSL 渲染。
2. **严禁“裸拼接基础几何体”**：禁止直接用未倒角 `BoxGeometry` 当木板、用 `ConeGeometry` 当扇贝/海星/棕榈叶、用无纹理 `CylinderGeometry` / `SphereGeometry` 堆海岛。必须走 `acnhSculpt.ts` 的**连续封闭参数化曲面 + 手绘 Albedo & NormalMap + 顶点 AO + `makeAcnhMat`**。
3. **小岛与植被必须保持动森圆润手感**：岛屿草皮帽采用 `96` 细分 C² 连续圆枕曲面（草缘自然卷收进崖壁，绝不做尖折角或悬空薄片）；崖壁用宽缓柔和黏土起伏（法线强度 `≤ 0.46`），绝不做窄硬栅栏竖条。
4. **物理接地与真实天体**：灯串等装饰必须物理锚定在真实模型上（绝不悬空）；太阳/月亮/星星必须使用等比屏幕坐标（`pIso`）保证任何视口都是正圆，并随天气/时间做真实升落运转。
5. **自定义 `ShaderMaterial` 必须做色彩空间编码**：消费线性 `THREE.Color` uniform 的片段着色器末尾必须加 `#include <colorspace_fragment>`。
6. **复杂卡通生物建模教训（螃蟹复盘）**：高度依赖卡通轮廓比例的生物/角色（如曾反复调 5 轮最终删除的小螃蟹），禁止靠脑补写代码硬猜；若未来新增角色，必须**先放大 6× 对照参考图轮廓**或直接采用 Blender/Sculta 雕刻的 `.glb` 并在 4MB 预算内评估。
7. **视觉验收硬门槛**：改完任何 3D 模型，必须渲染 **3× Retina 特写裁剪图** 与参考图（`docs/engineering/ref_3d_beach_lobby_v2.jpg`）逐一核对，禁止没看渲染图就口头汇报完成。

### 3.2 UI、字体、适配与动效红线（详规见 `docs/engineering/UI_UX_AND_MOTION_SPEC.md`）
1. **所有界面文字必须用真字体，禁止美术字贴图**：统一使用开源圆体 **`BrimBreezeRounded`**（`ResourceHanRoundedCN` 子集化 WOFF2，Web 走 `fonts.css`，微信小游戏走 `wx.loadFont()`），只有游戏主 Logo 允许使用 NB3 雕刻木牌图。
2. **UI 零压扁、零错位、零遮挡风景**：
   - 禁止直接非等比拉伸精灵图，必须用 `spriteKit.ts` 的 `drawContain` / `drawFitWidth` / `drawPill`（`drawThreeSlice`）/ `drawStripedFill`（等比水平平铺）。
   - 局内目标区采用 **方案 B+ 轻盈悬浮岛**（顶部占屏 `0..14%`），必须给中间 `14..29.6%` 的 3D 海景明信片留出呼吸空间；飘字/飞入动效必须贴合不遮挡棋盘与海景。
   - **微信胶囊区避让**：右上角 `x=68%..98%, y=0..11.5%` 严禁放交互控件；局内左上角仅保留 `[⏸ 暂停]` + 静态 `[第 N 关]`。GitHub Pages 和开发版从大厅设置或暂停页进入 GM，正式包忽略调试参数。
3. **进度条同心胶囊规范**：
   - **禁止在已带底槽的底板图上叠加第二条轨道**；
   - 所有进度条统一使用 `spriteKit.drawProgressTrack()` + `getProgressInnerRect()` + `drawStripedFill()`，保证上下左右外框厚度与圆角 **100% 数学同心**，且条纹等比平铺不拉伸、裁剪掉透明废边。
4. **WebGL2 Resize 规范**：Canvas2D HUD 尺寸或 DPR 变化时，**必须 `dispose()` 并重建 `new THREE.CanvasTexture(this.canvas)`**（禁止复用旧尺寸纹理导致画面重影/裁切），且统一以 `renderer.setSize` 为唯一画布分辨率真源。
5. **手感、Q 弹动效与过关编排**：
   - 移动端触控拖拽采用**寿司消方块式上抬偏移**（向上抬升 `66~82px`，约屏高 `9.4%`，配合 `1.05x / 1.14x` 操控增益），避免手指挡住托盘与落点；
   - 所有进度条/滑杆/开关用 `uiMotion.ts` 的**二阶阻尼弹簧**动态伸长缩短；按钮配棉花糖按压回弹；弹窗配 `easeOutBack` 弹性弹出；
   - **严禁最后一手刚放下就秒弹结算**：必须严格走 `main.ts` 的 `pendingOutcome` 编排状态机（`board_anim → goal_settle → finale → modal`），等 3D 打包与 2D 飞入目标全部落袋后再弹胜利/复活卡。

---

## 4. 深入文档导航（按任务加载）

- **3D 建模、材质、着色器、光照与翻车复盘**：[docs/engineering/3D_MODELING_AND_LOOK_SPEC.md](docs/engineering/3D_MODELING_AND_LOOK_SPEC.md)
- **UI 资产管线（NB3）、字体、进度条、动效手感与结算编排**：[docs/engineering/UI_UX_AND_MOTION_SPEC.md](docs/engineering/UI_UX_AND_MOTION_SPEC.md)
- **构建、4MB 预算、多视口自动化 QA 与发布手册**：[docs/engineering/QA_AND_RELEASE_WORKFLOW.md](docs/engineering/QA_AND_RELEASE_WORKFLOW.md)
- **NB3 2D 美术与精灵切片 Skill**：`.agents/skills/nb3-2d-game-art-pipeline/SKILL.md`
- **3D 大厅目标参考图**：`docs/engineering/ref_3d_beach_lobby_v2.jpg`

---

## 5. 标准验收命令（每次改动提交前必跑）

```powershell
# 1. 类型检查 + 核心 100 关单测 + Web 单文件打包 + 微信小游戏 4MB 包校验
npm run typecheck; if ($LASTEXITCODE -eq 0) { npm test }; if ($LASTEXITCODE -eq 0) { npm run build }; if ($LASTEXITCODE -eq 0) { npm run wx }

# 2. 4 视口（iPhone 15 / iPhone SE / Android / Desktop 1280x720）+ 真触控/鼠标拖拽 E2E
node tools/verify-14-screens.mjs

# 3. 关卡难度曲线审计（修改关卡或核心机制时必跑）
npm run audit
```

## 6. 默认发布流程

- 除非用户另有说明，本项目改动完成并通过验收后，默认提交本次变更并推送到 GitHub 的 `origin/main`，GitHub Pages 使用 `npm run build:gm` 发布 `dist-gm/index.html`，供用户测试。自有服务器仅部署 `npm run build` 产出的 `dist/index.html`，保留正式存档。已确认的发布目标沿用，无需每次询问。
- 服务器部署使用用户确认的目标和本机配置。连接信息和凭据保留在仓库外。若缺少目标，先完成 GitHub 发布，再向用户补齐缺失信息。
- 分别核验 GitHub 提交、GitHub Pages 和自有服务器上的实际版本，给出可直接访问的游戏链接。微信小游戏包按原流程构建和校验。
