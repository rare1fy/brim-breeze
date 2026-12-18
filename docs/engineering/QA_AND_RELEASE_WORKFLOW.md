# 《满盘啦！》构建预算、自动化 QA 与发布运维手册

> 供新开会话快速拉起开发、跑全量验证与部署线上 GitHub Pages / 微信小游戏包。

---

## 1. 双端构建与体积红线

| 产物 | 构建命令 | 目标路径 | 硬预算与当前基线 |
|---|---|---|---|
| Web 单文件包 | `npm run build` | `dist/index.html` | 单 HTML 内联 JS、CSS、字体、精灵与 5 首 MP3，约 `14.5 MB` |
| 微信小游戏包 | `npm run wx` | `dist-wx/` | **主包 < `4096 KiB`**，约 `3850 KiB`。剔除根目录的两个开发者工具工程配置文件及已声明的分包。主包和每个音乐分包分别校验上限 |

- **预算守护原则**：
  - 严禁往 `src/assets/` 塞未经压缩的大尺寸 PNG 或大体积 `.glb`；
  - 新增 3D 资产优先走 `src/present/models/acnhSculpt.ts` 参数化雕刻＋程序化 Canvas 贴图（极小 JS 体积）；
  - 新增 2D UI 精灵必须走 `tools/pack-brim-breeze-sprites.py` 按 `@2x` 上限压为 WebP。

---

### 1.1 开发版和正式版

- `npm run build` 和 `npm run wx` 输出正式包，忽略调试 URL 和历史调参值。Web 正式版不挂载 `window.__dh`。
- `npm run dev` 用于本地开发。GitHub Pages 运行 `npm run build:gm`，测试包位于 `dist-gm/index.html`。打开大厅设置或局内暂停，点左上角「GM 调试」。开发版独立存档，使用 `brim_breeze_dev`。
- 腾讯云独立站使用正式模式的 `npm run build:cloud`（Node 20.1+，Python 3 + fonttools、brotli，可用 `PYTHON` 指定解释器）。它从项目文字生成三个字重的字体子集，再用 Vite 在 `dist-cloud/` 生成入口和带内容指纹的资源。保留普通 `npm run build` 的单文件交付能力。Telegram 仍用 `npm run build:tg` 和平台注入流程。
- 腾讯云先发布 `dist-cloud/assets/` 和其中 JS、CSS 的 gzip 副本，再替换 `index.html` 与 `index.html.gz`。入口用 no-cache，资源用 immutable，保留旧资源供已打开的页面使用。不要覆盖同目录的字体许可或存档服务。检查三个入口、每个资源的 HTTP 状态和解压内容，验收冷启动、二次加载以及点唱机播放。未播放的曲目不应在首屏下载。
- `npm run wx -- --dev` 输出 `dist-wx-dev/`，只有微信返回 `envVersion === 'develop'` 时显示调试入口。请勿将开发包部署到正式站点。

### 1.2 激励广告与奖励

无外部广告配置时播放 6 秒「每日特调」动画。切换后台暂停播放，退出不给奖励。已配置的 SDK 发生无填充、超时或中途取消时不切换为内置动画，也不发奖。

- 微信在打包时读取 `BRIM_WX_REWARDED_AD_UNIT_ID`，广告位应与实际小游戏 AppID 匹配。只接受完整观看的 `onClose` 回执。默认工程的 `touristappid` 仅供本地调试。
- Web 的宿主函数 `window.__BRIM_REWARDED_AD__(signal)` 应在玩家确认播放时调用广告 SDK，返回 `Promise<'completed' | 'cancelled' | 'unavailable' | 'failed'>`。只有广告 SDK 确认已赚取奖励才返回 `completed`。超时或结束时监听 `signal` 清理广告资源。
- `src/core/roundRewards.ts` 管理每局撤回、补给、续关和内置片时长。第 4 关起，普通关与每日挑战各有 2 次免费撤回、至多 2 次广告补给（同道具限 1 次）、1 次满盘续关。主线首次过关可选择看广告获得下局道具。已领补给留到下个主线普通关，每日挑战、定式谜题、练习和常客订单不消耗。
- 广告格在布局里记作 `AD_LOCK`（-5），每次完整观看只开一个选中格，解锁持续到本局结束。用 `npm run audit` 核对保持锁定时的通关结果。手测可用第 8、14、23、65 关覆盖三款模型和双广告位。
- 满盘失败选择续关，消耗体力或看完短片后回退最后一步，保留至少 4 个空位，首盘 6 份可直接打包，另两盘各 3 份可相邻配对，并补一把碎盘锤。续关后的撤回不能越过这次救援。
- 总分按主线单关历史最高分差额与每日首次通关分累计。每月第 7、15、30 个打卡日分别自动发放 1、2、3 套道具。2 月最后一档改为当月最后一天。

### 1.3 本机存档与奖励回归

- 正式版沿用 `brim_breeze_v1`。每天 3 点体力，开局、重开和失败后复活先扣 1 点，通关时仅返还本次的 1 点。失败或主动退出不返还。普通撤回免费。体力耗尽后完整看广告可开局或复活，通关后同样获得 1 点继续挑战。跨午夜不重复返还，打卡归入开局日期。
- 主动回大厅或冷启动按未完成订单失败处理。主线、试做、常客及当日挑战留下订单编号供重开，不恢复盘面、手牌或撤回历史。切后台后原进程仍存活时可以继续。检查已通关星级和已购装修保持不变。
- 战绩页的菜单、试做、常客和总分成就共 15 档。每档只发一次补给。回归时同时核对领奖前后、刷新后、进入练习和进入主线普通关后的库存。
- `npm run audit` 验证 100 关默认发牌均有可通关的提示路线和无需广告、道具的三星解法。额外种子用于观察难度与收尾步数，模拟结果不能当作玩家胜率。

### 1.4 点唱机与装扮进度

解锁条件在 `src/core/collection.ts`。使用主线已完成关卡，旧档直接继承。手动选择、自动切换、每日挑战和支线都要排除锁定项。默认进入椰林帆影湾和蜂蜜原木台。第 4、15、35 关解锁棋盘，第 5、10、25 关解锁风景。

音乐只播放朵拉原有成曲。《庭院午后》沿用原曲的 16 小节选段，其他四首保留全曲。微信通过 `wx.loadSubpackage` 按需加载两个音乐分包，初始曲目也走分包。发布时核对下表与 `src/assets/music.ts` 顺序，旧脚本中的程序配乐不参与构建。

| 首通关卡 | 唱片 | 朵拉来源 | 微信文件 |
|---|---|---|---|
| 初始 | 庭院午后 | LevelSounds/BGM_B1.ogg | music2/courtyard.mp3 |
| 2 | 阳光雪糕 | LevelSounds/BGM_C1_S2.ogg | music/scoop.mp3 |
| 8 | 巴黎甜品店 | LevelSounds/BGM_C1_S1.ogg | music/patisserie.mp3 |
| 20 | 早茶时光 | LevelSounds/BGM_C2_S3.ogg | music2/dimsum.mp3 |
| 50 | 森林集市 | Common/BGM_C1.ogg | music2/market.mp3 |

### 1.5 海风小店与新号剧情

- 新号看完开场或跳过后直接接阿橘的第一单。旧档进入大厅，按历史主线首通及三星补发一次贝壳，可从大厅设置重播。开发版可用 `?shop=intro` 检查开场，`?shop=1` 至 `?shop=5` 查看各阶段，`?shop=build`、`?shop=menu`、`?shop=guest` 检查装修、招牌与回礼。预览不写存档。
- 主线首通、主线首次三星与每日首胜获得贝壳。回归时检查重复通关、取消装修、换色、调换招牌位置、第五次来访后重启再领取回礼。装修前置关系和熟练度见 `src/core/shop.ts`，各阶段与大厅预览见 `src/seasideBusiness.ts`。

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

# 全 4 视口 14 屏截图 + 真触控/鼠标拖拽 E2E（默认临时目录，指定 BRIM_QA_DIR 可保留截图）
node tools/verify-14-screens.mjs
```

### 2.2 `verify-14-screens.mjs` 覆盖矩阵
1. **iPhone 15 (`390×844 @2x`)** 覆盖 14 屏和真实 CDP 触控落盘，断言第一手完成打包。继续验证装修窗外点按、刷新后原关清盘、每日体力重置、重看引导确认、撤回、点选取消、试做通关与成就领奖，以及中途退出和完整观看广告的不同结果。
2. **iPhone SE (`375×667 @2x`)**：13 屏短竖屏无遮挡适配校验；
3. **Android (`412×915 @2x`)**：7 屏长竖屏校验；
4. **Desktop (`1280×720 @1x`)**：宽屏手机居中框 `U02_desktop` / `U04_desktop` + **真实鼠标拖拽落盘 E2E**。

### 2.3 开发版专用 QA 调试总线：`window.__dh`（定义于 `src/main.ts`）
无头浏览器脚本（`tools/cap.mjs`）可直接调用以下钩子做确定性截图与帧级编排验证：
- `window.__dh.ready()`：核心、字体、NB3 精灵全部就绪；
- `window.__dh.screen('U01' | 'U02' | 'U03A' | 'U04' | ... | 'U15')`：瞬切到任意界面并同步动画状态；
- `window.__dh.weather('sunny' | 'sakura_sunset' | 'rainy_mint' | 'starry_breeze', true)`：瞬切四态天气；
- `window.__dh.dayPhase(0..1)`：定格昼夜日月轨道任意相位；
- `window.__dh.previewTouchDrag(handIdx, r, c)` / `endPreviewDrag()`：定格移动端上抬拖拽态用于视觉检查；
- `window.__dh.touchFingerTarget(handIdx, r, c)`：反算含 `+79px` 上抬偏移的真实手指落点；
- `window.__dh.pendingOutcome()` / `motionInfo()` / `stats()`：检查通关编排阶段、弹簧进度条实时值、Draw Calls 与三角面数。
- URL 参数调试：`?play=1`、`?lobby=1`、`?level=5`、`?tutorial=1`。仅开发版生效，GM 面板从设置进入。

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
   - `Deploy Brim & Breeze to GitHub Pages`（构建并发布 `dist-gm/index.html`）
   - `pages build and deployment`（推至 Pages 边缘节点）
3. 线上验收（注意本机 `gh` 未登录，直接用公开 GitHub API + `HEAD` 请求核验）：
   ```powershell
   $r = Invoke-RestMethod -Uri "https://api.github.com/repos/rare1fy/brim-breeze/actions/runs?per_page=2" -Headers @{ "User-Agent" = "BrimBreezeQA" }
   foreach ($w in $r.workflow_runs) { Write-Host $w.name "|" $w.head_sha.Substring(0,7) "|" $w.status "|" $w.conclusion }
   $resp = Invoke-WebRequest -Uri "https://rare1fy.github.io/brim-breeze/" -Method Head -UseBasicParsing
   Write-Host "Live Pages HTTP:" $resp.StatusCode "Last-Modified:" $resp.Headers["Last-Modified"]
   ```
   确认两条工作流均 `completed | success` 且 `https://rare1fy.github.io/brim-breeze/` 返回 `HTTP 200` 与最新 `Last-Modified` 时间戳。下载页面，核对 GitHub Pages 包含 `open_gm` 和 `__dh`，腾讯云游戏入口与 `dist-cloud/index.html` 一致，入口和脚本均不含这两个标记。

---

## 4. 环境与工具注意事项

- **Shell 差异**：Windows PowerShell 5.1 不支持 `&&`、`||`、`head`、`tail`、`rm -rf`、`grep`；统一用 `;`＋`$LASTEXITCODE` 与 PowerShell cmdlets（`Get-ChildItem`, `Select-String`, `Copy-Item` 等）。
- **Python 临时脚本**：涉及引号/括号/中文的多行处理不要塞进 `python -c`，直接写临时 `.py` 文件执行（运行完放 scratch 目录或清理，不要把临时脚本误提交进仓库）。
- **切勿提交大体积临时产物**：`.gitignore` 已屏蔽 `out/`、`dist/`、`dist-wx/`、`art-ref/`、`art-src/` 与原始 2K PNG，仅提交源码、压缩后的生产资源、轻量文档与工具脚本。
