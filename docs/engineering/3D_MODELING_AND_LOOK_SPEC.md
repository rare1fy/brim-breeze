# 《满杯海风》3D 场景与道具建模、材质及渲染工程规范

> 沉淀自多轮真机/Retina 实测与动森美术对标实验。所有新增或修改的 3D 场景、植被、道具、饮品甜品与着色器均须遵循本规范。

---

## 1. 整体美术风格与渲染定调

- **视觉基准**：任天堂《集合啦！动物森友会》（ACNH）微缩黏土手办质感 × 明亮通透的阳光热带海滨（参考图见 `docs/engineering/ref_3d_beach_lobby_v2.jpg` 与本地 `art-ref/acnh/`）。
- **核心渲染基建**：
  1. **Valve 风格化软黏土漫反射**（`src/present/look/materials.ts` → `installSoftClayDiffuse()`）：全局注入 Three.js `lights_physical_pars_fragment`，将明暗交界线向亮面柔和包裹并在交界处轻度暖化，彻底消除传统 PBR 的发灰发硬塑料感。
  2. **保彩度环境遮蔽**（`materials.ts` → `occludeColor()` / `bakeAndMerge()`）：暗部与接触 AO **严禁混黑变脏**，而是降明度同时适度提饱和。
  3. **零油腻柔光棚**（`src/present/look/studio.ts`）：PMREM 采用蓝天白云＋海面薄荷反光＋暖沙地反弹，无廉价夜店霓虹高光；局内 `postfx.ts` 走 HalfFloat HDR + 轻度 Vista 远景微柔焦（`vistaBlur = 0.32`）+ 大气透视抬亮（`hazeAmount = 0.12`）+ ACES Filmic 色调映射。
  4. **四态动态天气与真实天体**（`src/present/look/weather.ts`）：`sunny` / `sakura_sunset` / `rainy_mint` / `starry_breeze` 丝滑插值，太阳与弯月沿真实弧线升落，方向光阴影角随天色移动。

---

## 2. 我们的 3D 模型是怎么做的（生产方法论）

由于项目必须兼容 **Web 单文件 HTML** 与 **微信小游戏 4MB 主包红线**（当前 `3420.8 KB / 4096 KB`），我们在架构上采用 **“纯参数化高精封闭雕刻 `BufferGeometry` + 运行时手绘 PBR `CanvasTexture`（Albedo + 切线空间 NormalMap）+ 顶点烘焙 AO + 实例/合批绘制”**，整套雕刻引擎仅占约 **31 KB** JS 体积，全平台稳定 60fps 且支持骨骼/关节/流体/微风实时动画。

### 2.1 共享雕刻底座：`src/present/models/acnhSculpt.ts`

所有新 3D 场景与道具应优先复用或扩展 `acnhSculpt.ts` 的通用原语：

1. **自动法线朝向校验**：`ensureOutwardWinding(geo, cx, cy, cz)` 用有符号体积检查封闭网格三角绕序，保证 100% 朝外法线、绝无黑面穿帮。
2. **手绘 PBR 贴图＋法线生成**：统一用 `makeCanvas()` 绘制无缝 Albedo 与高度图，经 `heightCanvasToNormalTexture(heightCanvas, strength)` 转切线空间 `NormalMap`，并通过 `cachedPair(key, build)` 单例缓存（避免重复创建显存纹理）。
3. **统一动森软黏土材质工厂**：`makeAcnhMat(params, rim, skyShadow)` 包装 `MeshStandardMaterial`（`metalness: 0`）并挂载 `enhanceSoftFoodPbr()` 天光阴影微冷移＋丝绒边缘光。
4. **保 UV 几何合并**：`mergeSculptedGeos(geos)` 在合并多部件为单次 Draw Call 时完整保留 `position / normal / uv / color`（注意 `materials.ts` 里的 `mergePlainParts` 会剥离 `uv`，带贴图的部件如绳索/叶片必须用 `mergeSculptedGeos`）。

---

## 3. 各类 3D 资产的制作标准与踩坑经验

### 3.1 动森分层海岛与海岸悬崖（`buildSculptedAcnhTerracePair`）
- **历史踩坑（重要教训）**：
  - 第一代用裸 `CylinderGeometry`＋`SphereGeometry` 扁饼，毫无立体材质；
  - 第二代虽加了悬崖纹理，但在草皮帽 `t = 0.72` 处写了分段折角＋悬空薄纸片草檐，且用了 `14` 条窄竖棱配 `normalScale = 0.9`，导致岛屿边缘像硬折角蛋糕盒、崖壁像波纹瓦楞栅栏，观感反而不如旧版圆润舒服。
- **当前验证通过的标准方案**：
  - **高细分圆润轮廓**：环形细分 **`aSegs = 96`**、径向 `rSegs = 20`、崖壁高度细分 `hSegs = 16`。
  - **C² 连续圆枕草帽**：用单一连续极角 `phi ∈ [0, 0.72π]` 生成饱满圆鼓的“玛芬蛋糕顶”草皮坐垫——`phi = π/2` 处最饱满圆润，`phi > π/2` 后平滑**向内卷收嵌进崖壁里**，彻底消灭薄边与硬折角；草缘起伏只留低频柔和波浪。
  - **柔润黏土崖壁**：`6~8` 组宽缓圆润黏土起伏（正弦包络在顶底归零）+ S 形底部圆角自然过渡到 `48` 细分沙滩裙边；手绘崖壁贴图采用低对比柔和水彩地层，`normalScale` 控制在 **`0.40 ~ 0.46`**。
  - **适用范围**：大厅远景三层梯田岛（`beachLobbyScene.ts`）与局内左右海湾岛（`seasideVista.ts`）共用同一套构建器。

### 3.2 热带椰树、羽状棕榈叶与动森阔叶树
- **严禁做法**：
  - ❌ 用 `ConeGeometry` 当棕榈小叶（画面右上角会像锯齿鲨鱼牙/仙人掌刺）；
  - ❌ 用压扁 `SphereGeometry` 串成棕榈叶（局内旧版显廉价塑料感）；
  - ❌ 用交替双色 `CylinderGeometry` 叠成“乐高积木”树干；
  - ❌ 用无纹理纯绿球体堆树冠。
- **标准做法**：
  - **连续环纹树干**（`buildSculptedPalmTrunkGeo`）：沿 `CatmullRomCurve3` 平行传输帧扫掠，直接在顶点上雕刻锯齿圆润的棕榈生长环脊与根部微扩，贴 `getPalmBarkTextures()` 纤维树皮 Albedo + NormalMap。
  - **宽幅 V 形中脉折叠羽状叶**（`buildSculptedPalmFrond` + `buildSculptedLeafletGeo`）：每片小叶由 `10×5` 网格组成真实倒 V 形屋脊中脉、宽润中腹与自然垂坠弧尖，贴 `getPalmLeafletTextures()`（基部翠绿→尖端暖黄绿＋叶脉法线）并加轻微暖黄绿 `emissive` 模拟热带阳光逆光透射。
  - **动森阔叶/蜜桃树冠**（`buildSculptedAcnhTreeCrownGeo`）：多团块顶点有机凹凸扰动 + `getAcnhFoliageTextures()` 手绘重叠加亮叶簇贴图与匹配 NormalMap + 底深绿到顶苹果嫩绿顶点渐变。

### 3.3 桌面与沙滩英雄道具（漂流木、啤酒瓶、扇贝、海星、帆船）
- **漂流木杯垫**（`buildSculptedDriftwoodPlankGeo`）：禁止直角 `BoxGeometry`！用超椭圆圆角截面（指数 `0.58`）沿 `26` 段扫掠，带有机活边宽度抖动、斜切风化端头、木节绕流纹与裂隙法线（`getDriftwoodTextures`），底部烘焙暖暗 AO，边角配微隆细沙堆使其真正“陷在沙里”，再叠柔和径向金光表现酒瓶折射焦散。
- **冰镇长颈啤酒瓶**（`beachLobbyScene.ts` → `buildBeerBottle`）：
  - 比例走经典修长长颈拉格（腹径 `0.244` : 总高 `1.95` ≈ `1:4`，忌做成矮胖奶瓶）；
  - **厚底玻璃墩**（`LatheGeometry`）+ **背光琥珀拉格液体着色器**（Beer-Lambert 边缘深焦糖、中心透亮蜜金）+ **90 颗 `InstancedMesh` 上升闪亮微气泡**；
  - **有机微泡沫冠**（`getBeerFoamTextures()` 泡沫 Albedo + NormalMap + 顶部起伏扰动，严禁实心白圆柱塞子）；
  - **清透瓶身着色器**：**关键踩坑**——纯白高光透明玻璃在白云前会“隐身”导致青柠看起来像浮空！必须给空瓶颈与卷唇加冷青蓝折射边缘轮廓（`darkGlass` 掠射边缘 + 亮白双高光丝带 + 瓶口玻璃圈 `rimRing`）；
  - **3D 曲面青柠角**（`buildSculptedLimeWedge`）：双面微凸果肉切面（`getLimePulpTextures()` 放射状晶莹果粒囊＋白络）＋橘皮油孔果皮（`getLimePeelTextures()`），下半截真实斜插进瓶口玻璃内；
  - **160 颗扁平冷凝水珠**（半球压扁紧贴瓶身曲面，避开棉纸酒标正面）。
- **扇贝与海星**：
  - 扇贝（`buildSculptedFlutedScallopGeo`）：单体双面封闭 `56×22` 参数化网格，11 条正弦放射棱＋波浪外缘＋铰链耳翼＋珠光清漆（`clearcoat: 0.48`）；**朝向镜头倾斜约 `40°`** 展示完整扇面。
  - 海星（`buildSculptedOrganicStarfishGeo`）：单体封闭 5 腕曲面，**关键数学**：5 腕中心角间距为 `2π/5`，腕间凹谷必须用 **`cos(d * 2.48)`** 才能在 `36°` 处归零形成清晰深凹谷，再配合 `rEdge = R * (0.24 + 0.76 * best)` 保证圆润可爱腕尖而非圆饼或尖刺。
- **3D 鼓风帆船**（`buildSculptedAcnhSailboat`）：流线双头船壳（柚木甲板＋漆线＋迷你船舱）＋细分受风鼓胀 3D 曲面帆（`z = sin(uπ)sin(vπ) * belly`）＋珊瑚桅顶小旗，大厅与局内共用。

### 3.4 局内棋盘、吧台与 8 款甜品鸡尾酒（`boardProps.ts`, `skus3d.ts`）
- **通用倒角原则**：所有木托盘、冰桶、唱机箱体、蛋糕块、冰块必须用 `RoundedBoxGeometry` 或带 `bevelSegments ≥ 2` 的 `ExtrudeGeometry`；所有奶油旋涡、蛋糕尖端保持 Q 弹圆头。
- **细节纹理升级**：冰桶麻绳使用 `getHempRopeTextures()` 斜编麻绳贴图＋法线（并走 `mergeSculptedGeos` 保留 UV）；吧台盆栽叶使用 `buildSculptedLeafletGeo()` 曲面中脉叶。
- **鸡尾酒动态流体**：`createSloshLiquidMaterial` 驱动拖拽倾斜晃动、表面涟漪与气泡闪烁。
- **性能控制**：局内主棋盘满盘状态保持 **≤ 95 Draw Calls**。

---

## 4. 关键技术坑与失败经验复盘

### 4.1 自定义 Shader 暗沉 / 偏色坑
- Three.js `ShaderMaterial` 消费 `THREE.Color` 时传入的是线性空间值；如果像 `BeachLobbyScene` 那样直接渲染到 sRGB 屏幕（不经过 `EffectComposer` 的色调映射 Pass），**片元着色器末尾必须写 `#include <colorspace_fragment>`**，否则天空、海水、玻璃会整体发暗死闷。

### 4.2 海天无缝地平线与正圆天体
- 3D 透视海面平面延伸至 `z = -45`，每帧通过 `horizonProbe.set(0, 0, -45).project(camera)` 动态反算屏幕归一化 `uHorizonY` 传给全屏天空 Shader，保证任何屏幕比例与镜头微晃下 **0.0px 地平线接缝**，远景海岛与帆船直接坐落在 `y = 0` 海面上。
- 太阳、弯月、星星坐标必须用像素等比坐标 `pIso = vec2((uv.x - 0.5) * uAspect, uv.y - hor)`，杜绝宽屏/窄屏下太阳压扁成椭圆。

### 4.3 物理锚定原则
- 局内黄昏/星夜点亮的咖啡馆灯串（`seasideVista.ts`）必须在 resize 重建时读取左右椰树干精确坐标，用麻绳结圆环套在两根树干上再拉悬链线，**严禁悬空飘在半空**。

### 4.4 复杂卡通角色/动物的程序化建模上限（小螃蟹下线复盘）
- **发生了什么**：我们尝试用纯 Three.js 参数化代码雕刻参考图里的卡通珊瑚小螃蟹，连续迭代了 5 轮（乒乓球钳→单侧偏小内指→过大圆掌→过细锹甲角→胖圆 V 口吃豆人钳），即便最终在 6× 特写下形态已接近，但前期反复偏离预期、消耗了大量来回沟通成本，用户最终决定移除螃蟹保持海滩简洁清爽。
- **沉淀出来的硬规则**：
  1. **做之前先放大 6× 看参考图**：严禁凭印象脑补复杂角色解剖结构（如把圆滚滚吃豆人钳脑补成双钩细钳）；
  2. **选对工具边界**：几何规律明确的自然物/静物（地形、树干叶片、木板、瓶罐、贝壳海星、甜品餐具、帆船、家具）最适合参数化雕刻＋手绘 PBR；**带强表演气质的卡通生物/角色**，优先用 **Blender / Sculta 导出轻量化 `.glb` 雕刻模型**（并在 4MB 微信包内算清预算）或 2D NB3 序列帧/骨骼，不要硬靠手工数学公式盲调 5 轮；
  3. **3× Retina 特写自检门禁**：任何 3D 模型修改后，必须截取 3× DPR 局部特写并用视觉检查工具亲自看像素，确认无畸变、无穿插、无基础几何体廉价感后再交付。
