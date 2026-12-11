# 《满杯海风》构建预算、自动化 QA 与发布运维手册

> 供新开会话快速拉起开发、跑全量验证与部署线上 GitHub Pages / 微信小游戏包。

---

## 1. 双端构建与体积红线

| 产物 | 构建命令 | 目标路径 | 硬预算与当前基线 |
|---|---|---|---|
| Web 单文件包 | `npm run build` | `dist/index.html` | 单 HTML 内联 JS/CSS/字体/NB3 WebP 精灵（约 `5.39 MB`，Pages 直出零外链依赖） |
| 微信小游戏包 | `npm run wx` | `dist-wx/` | **`game.bundle.js` + `fonts/BrimBreezeRounded-Bold.woff2` < `4096 KB`**（当前 **`3420.8 KB`**，剩余余量 **`675 KB`**；超限 `build-wx.mjs` 会直接抛错阻断） |

- **预算守护原则**：
  - 严禁往 `src/assets/` 塞未经压缩的大尺寸 PNG 或大体积 `.glb`；
  - 新增 3D 资产优先走 `src/present/models/acnhSculpt.ts` 参数化雕刻＋程序化 Canvas 贴图（极小 JS 体积）；
  - 新增 2D UI 精灵必须走 `tools/pack-brim-breeze-sprites.py` 按 `@2x` 上限压为 WebP。

---

## 2. 自动化测试与多视口视觉 QA 体系

### 2.1 一键回归命令（Windows PowerShell 5.1）
```powershell
cd c:\Users\liufengyun\Documents\GameProtos\patisserie-pack

# 基础编译 + 100 关核心引擎与节奏单测 + 双端构建
npm run typecheck
if ($LASTEXITCODE -eq 0) { npm test }
if ($LASTEXITCODE -eq 0) { npm run build }
if ($LASTEXITCODE -eq 0) { npm run wx }

# 100 关商业锯齿难度与零死局审计（改关卡/核心机制时必跑）
npm run audit

# 全 4 视口 14 屏截图 + 真触控/鼠标拖拽 E2E（输出到 out/qa-brim-breeze/）
node tools/verify-14-screens.mjs
```

### 2.2 `verify-14-screens.mjs` 覆盖矩阵
1. **iPhone 15 (`390×844 @2x`)**：全部 14 屏截图 + `PREVIEW_SUSHI_DRAG` 拖拽上抬态预览 + **真实 CDP `touchStart/touchMove/touchEnd` 拖拽落盘 E2E**（断言 `moves >= 1 && totalPacks >= 1`）；
2. **iPhone SE (`375×667 @2x`)**：13 屏短竖屏无遮挡适配校验；
3. **Android (`412×915 @2x`)**：7 屏长竖屏校验；
4. **Desktop (`1280×720 @1x`)**：宽屏手机居中框 `U02_desktop` / `U04_desktop` + **真实鼠标拖拽落盘 E2E**。

### 2.3 内置 QA 调试总线：`window.__dh`（定义于 `src/main.ts`）
无头浏览器脚本（`tools/cap.mjs`）可直接调用以下钩子做确定性截图与帧级编排验证：
- `window.__dh.ready()`：核心、字体、NB3 精灵全部就绪；
- `window.__dh.screen('U01' | 'U02' | 'U03A' | 'U04' | ... | 'U15')`：瞬切到任意界面并同步动画状态；
- `window.__dh.weather('sunny' | 'sakura_sunset' | 'rainy_mint' | 'starry_breeze', true)`：瞬切四态天气；
- `window.__dh.dayPhase(0..1)`：定格昼夜日月轨道任意相位；
- `window.__dh.previewTouchDrag(handIdx, r, c)` / `endPreviewDrag()`：定格移动端上抬拖拽态用于视觉检查；
- `window.__dh.touchFingerTarget(handIdx, r, c)`：反算含 `+79px` 上抬偏移的真实手指落点；
- `window.__dh.pendingOutcome()` / `motionInfo()` / `stats()`：检查通关编排阶段、弹簧进度条实时值、Draw Calls 与三角面数。
- URL 参数调试：`?play=1`、`?lobby=1`、`?level=5`、`?tutorial=1`、`?gm=1`（仅 `?gm=1` 时显示调参面板，正式界面严禁暴露）。

### 2.4 视觉修改的强制 3× 特写验收流程
每当修改 **3D 模型**、**进度条对齐** 或 **关键 UI 布局** 时，**严禁只看小缩略图或直接盲推**：
1. 用 `tools/cap.mjs` 在 `390x844 @3x`（`1170×2532`）下截取高分图；
2. 用 Python PIL 裁出改动目标的局部特写（必要时做 4×~6× 像素放大或与参考图 `docs/engineering/ref_3d_beach_lobby_v2.jpg` 并排拼图）；
3. 亲自调用看图工具检查像素细节，确认零瑕疵后再提交推送。

---

## 3. Git 提交与 GitHub Pages 线上发布流程

1. 确认所有验证通过后提交并推送 `main`：
   ```powershell
   git status -s
   git add <修改文件>
   git commit -m "feat/fix/polish(<scope>): <concise summary>"
   git push origin main
   ```
2. 推送后 GitHub Actions 会依次执行两个工作流：
   - `Deploy Brim & Breeze to GitHub Pages`（构建并发布产物）
   - `pages build and deployment`（推至 Pages 边缘节点）
3. 线上验收（注意本机 `gh` 未登录，直接用公开 GitHub API + `HEAD` 请求核验）：
   ```powershell
   $r = Invoke-RestMethod -Uri "https://api.github.com/repos/rare1fy/brim-breeze/actions/runs?per_page=2" -Headers @{ "User-Agent" = "BrimBreezeQA" }
   foreach ($w in $r.workflow_runs) { Write-Host $w.name "|" $w.head_sha.Substring(0,7) "|" $w.status "|" $w.conclusion }
   $resp = Invoke-WebRequest -Uri "https://rare1fy.github.io/brim-breeze/" -Method Head -UseBasicParsing
   Write-Host "Live Pages HTTP:" $resp.StatusCode "Last-Modified:" $resp.Headers["Last-Modified"]
   ```
   确认两条工作流均 `completed | success` 且 `https://rare1fy.github.io/brim-breeze/` 返回 `HTTP 200` 与最新 `Last-Modified` 时间戳，即完成线上闭环。

---

## 4. 环境与工具注意事项

- **Shell 差异**：Windows PowerShell 5.1 不支持 `&&`、`||`、`head`、`tail`、`rm -rf`、`grep`；统一用 `;`＋`$LASTEXITCODE` 与 PowerShell cmdlets（`Get-ChildItem`, `Select-String`, `Copy-Item` 等）。
- **Python 临时脚本**：涉及引号/括号/中文的多行处理不要塞进 `python -c`，直接写临时 `.py` 文件执行（运行完放 scratch 目录或清理，不要把临时脚本误提交进仓库）。
- **切勿提交大体积临时产物**：`.gitignore` 已屏蔽 `out/`、`dist/`、`dist-wx/`、`art-ref/`、`art-src/` 与原始 2K PNG，仅提交源码、压缩后的生产资源、轻量文档与工具脚本。
