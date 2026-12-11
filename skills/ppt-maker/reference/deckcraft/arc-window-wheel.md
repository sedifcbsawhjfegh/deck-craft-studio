# 弧形亮窗（arc-window-wheel）

同一张图在页间被"转动"着看：轮盘扇叶用 `useBgFill` 透出**页面背景层**，内洞保留压暗的**顶层图**，两层取景不同 → 扇叶读成一块折射镜而不是贴片。相邻页共用 `elementId` + `morph` 过渡 → 页间是几何插值，不是淡入淡出。

机器可读资产：[`arc-window-wheel.json`](arc-window-wheel.json)（路径、预设、层栈、参数、失败模式、能力边界）。代码级配方：`ppt_arc_window_recipe` 工具（`src/core/deckcraft/arc-window-recipe.ts`）——给图、预设、旋转，直接产出 `background` / `elements` / `ops` 与文本环带安全校验。与 [`radial-chapter-wheel.md`](radial-chapter-wheel.md)（章节导航环，`ppt_wheel_recipe`）是两回事：那个是图片扇段 + 中心 hub 的导航件，这个是纯形状折射窗。

## 1. 解决的问题

| 问题 | 弧形亮窗怎么解 |
| --- | --- |
| 整册每页一张大图 + 文字，画面读成"换壁纸" | 轮盘把画面切成"亮窗 / 暗底"两区，页间同一扇叶换姿态，视线被牵着走 |
| 页间过渡只有淡入淡出，没有空间感 | 同 `elementId` + `morph` → 扇叶几何逐帧插值（实测抽帧可见旋转 + 源/目标重影） |
| 封面到目录没有强过渡 | 巨轮预设：内洞覆盖画布中部、四角露出亮弧，一次推到位 |
| 文字压在大图上需要整幅压暗，图片被压死 | 亮窗区保持原图亮度，只有暗区压暗；文字只落在暗区 |

## 2. 适用场景

- 整册共用 1–3 张图：品牌 / 产品 / 城市 / 风光 / 工程现场 / 成果巡礼。
- 需要页间连续感，且相邻页能共用同一批 `elementId`。
- 章节页要强识别，或封面→目录需要一次强过渡。
- 正文文字能落在暗区（轮盘内洞 `r < innerR`，或轮盘外 `r > outerR`）。

**不要用**：数据密集页（表格/图表要整幅可读）；单页独立作品；页面背景是纯色（`useBgFill` 只取到纯色，扇叶读成色块）；需要真 3D 透视或镜头推拉；正文必须铺满环带所在区域。

## 3. 使用时机

1. 先定**层栈**（背景 → 顶层图 → 压暗 → 轮盘 → 文字），再定轮盘预设，最后定旋转序列。
2. 轮盘尺寸决定文字安全区：**先算 `innerR` / `outerR`，再排文字**。反过来做一定会返工。
3. 旋转序列决定页间读法：`rot mod 90` 相同 → 持续旋转；差 15–30° → 姿态变化。
4. 全册至少 3 页共用同一 `elementId`，否则 Morph 无从发生。

## 4. 关键参数

### 4.1 层栈（自下而上，顺序不能乱）

```yaml
# 1) 页面背景——被折射的那一层
background:
  type: image
  src: media/A-dusk-peak.jpg
  fillRect: [0, -0.09, 0, -0.09]     # 小数比例，负值 = 向外出血，每项绝对值 < 1

elements:
  # 2) 顶层满幅图
  - { elementId: page-pic, elementType: image, bounds: [-4.2, 0, 968.3, 540],
      fit: { mode: cover }, src: media/A-dusk-peak.jpg,
      crop: { top: 0.06731, bottom: 0.06731 }, allowOverflow: true }
  # 3) 压暗层（必须在轮盘下层）
  - { elementId: page-veil, elementType: shape, shapeName: rect, bounds: [-4.17, 0, 964.2, 540],
      fill: { type: gradient, angle: 180,
              stops: [{ position: 0, color: '#00000024' }, { position: 1, color: '#000000F0' }] },
      allowOverflow: true }
  # 4) 轮盘
  - { elementId: wheel-1, elementType: shape, shapeName: custom,
      viewBox: [1000, 998.9333], path: <arc-window-wheel.json → geometry.path>,
      bounds: [498.4, -331, 1161.2, 1160], rotation: 135,
      fill: { type: slideBackground },
      shadow: { color: '#000000AB', blur: 43, offset: [0, 0] },
      allowOverflow: true }
  # 5) 文字（bounds 必须在洞内或轮盘外）
```

- `viewBox` 必须逐字 `[1000, 998.9333]`——它决定 `<a:path w= h=>` 的取值，写错整个几何缩放错。
- `path` 只用 `M / L / C / Z`（引擎 `svgPathToCustomGeometry` 不含弧指令）；4 条子路径落进同一个 `<a:path>`。
- `shadow` 映射：`blur: 43` → `blurRad=546100` EMU，`#000000AB` → `alpha=67000`，与 SS40 模板逐值一致。
- **solid 填充不支持 HEX8 alpha**（会报 `unrecognized color`）：纯色压暗用 6 位色 + 元素级 `opacity`；渐变色标才支持 HEX8。
- `fillRect` **只对页面背景生效**；写在形状的图片填充上会告警并忽略。

### 4.2 轮盘尺寸预设（16:9 / 960×540，取自 SS40 模板逐页值）

| 预设 | bounds | 中心 | 内径 / 外径 | 画面效果 | 文字约束 |
| --- | --- | --- | --- | --- | --- |
| standard | `[498.4, -331, 1161.2, 1160]` | (1079, 249) | 290.3 / 580.6 | 扇叶压右半屏，洞在画布外 | 左栏 x 72..452 安全 |
| shrunk | `[263.5, 179.3, 455.3, 454.8]` | (491.1, 406.7) | 113.8 / 227.65 | 外径 < 画布半对角 550.7，四叶全见 | 左栏须收窄到 x < 263 |
| mid | `[528.4, -337, 1161.2, 1160]` | (1109, 243) | 290.3 / 580.6 | 比 standard 右移 30pt | 同 standard |
| giant | `[-438.3, -647.3, 1836.5, 1834.6]` | (480, 270) | 459.1 / 918.25 | 洞覆盖画布中部，四角露亮弧 | 文本栏须整体在洞内（y 60..480） |
| closing | `[-407, -616, 1773.9, 1772]` | (480, 270) | 443.5 / 886.95 | 比 giant 小一圈 | 文本栏须右移到 x ≥ 84 |

`innerR = 0.25 × 宽`，`outerR = 0.5 × 宽`；十字缺口约 3.4° 宽，缺口中心约在 0°/90°/180°/270°（整体偏约 1.3°）。

### 4.3 文字安全判据（硬约束）

文本栏任一点到轮盘中心的距离 `r` 必须满足 `r < innerR - 4` **或** `r > outerR + 4`。落在环带里就是白字压亮扇叶，导出后看不见。

生成器里的实现（网格采样，8×8）：

```js
const inRing = (x, y) => { const r = Math.hypot(x - cx, y - cy); return r > rIn + 4 && r < rOut - 4 }
const hits = (x, y, w, h) => { /* 8×8 采样任一点 inRing 即 true */ }
// 默认栏 x 72..452 / y 96..476：先整体右移到 x ≤ 140，仍冲突则收窄到 ≥ 150
```

### 4.4 旋转与页间读法

轮盘是 **4 重对称**：`rot mod 90` 相同 ⇒ 外观完全一致。SS40 的 10 个标准位页面 `rot` 分别是 135 / 225 / 308.9 / 310 / 41.2 / 45.9 / 131.8 / 225.1 / 43.8 / 136.6，`mod 90` 全都 ≈ 45°——所以整册读起来是**一个一直在转的轮盘**。

- 想要"持续旋转"：相邻页 `rot` 差 90 的倍数。
- 想要"每页姿态不同"：相邻页 `rot mod 90` 差 15–30°。
- 想要"停住"：相邻页 `rot` 完全相同（只换 bounds 大小 → 读成推拉）。

### 4.5 Morph 接线

- 相邻页共用 `elementId`：`wheel-1`（轮盘）、`page-pic` / `page-veil` / `page-title`（层与标题）。
- `deck.pptd` 的 `export.transition: 'morph'`。
- **目标页的共用元素不能带入场动画**，否则 `deck_motion_audit` 报 `duplicate-entrance` blocker。
- 审计用 `deck_motion_audit pptx=`（`dir=` 模式看不到 OOXML 真相）。
- 折射窗的审计语义：`useBgFill` 扇叶是**四重对称的亮窗**，转 90° 的整数倍是设计意图（窗在照片上扫过），审计不报「轮盘不表达进度」；洞（`r < innerR`）里的左栏正文是合法安全区，审计按「洞内且字号 ≥ 轮径×3%」才认轮毂中心字，不会把正文误报成「中心字没居中」。

## 5. 失败表现

| 症状 | 原因 | 修法 |
| --- | --- | --- |
| 扇叶不透图，整块变黑/变白 | 页面背景不是 image（solid 时 `useBgFill` 只取纯色） | `background.type: image` |
| 扇叶透出的画面和顶层图完全一样，读成贴片 | 没写背景出血 | `background.fillRect: [0, -0.09, 0, -0.09]` |
| 白字看不见（导出后才发现） | 文本栏落在环带内 | 收窄或右移文本栏（判据见 §4.3） |
| 巨轮页左下角文字被亮弧切断 | 文本栏左下角出洞 | 整栏右移（giant/closing 需 x ≥ 84） |
| 构建报 `unrecognized color: #050912B8` | solid 填充写了 HEX8 alpha | 6 位色 + 元素级 `opacity` |
| `duplicate-entrance` blocker | 同名元素在目标页带入场动画 | 目标页 `animations: []` 或换 id |
| 页间切换像换壁纸，看不出旋转 | 相邻页 `rot` 差不是 90 的倍数 | `rot mod 90` 相同或差 15–30° |
| 轮盘被裁掉一半 | 巨轮出血画布但没允许溢出 | `allowOverflow: true` |
| 导出 PPTX > 100MB | 背景与顶层图用了 4K 原图 | 缩到 2400px 宽（JPEG q90） |
| `ppt_check` 通过但画面不对 | `buildWarnings` 里有被跳过的元素 | 查 `manifest.exportReport.buildWarnings`，不能只看 pass |

## 6. 能力边界

**支持**：`useBgFill`（`fill.type: slideBackground`）取页面背景层；页面背景出血 `fillRect`（写进 `<a:stretch><a:fillRect l t r b>`）；形状自定义几何（`shapeName: custom` + `viewBox` + `path`，M/L/C/Z）；2D 旋转（`a:xfrm rot`）+ 阴影（`outerShdw`）；跨页 Morph byObject。LibreOffice 预览与 PowerPoint 都能正确渲染 `useBgFill`（已实测）。

**不支持**：`useBgFill` 取"任意下层元素"（只能取页面背景，多层折射要把图放进 `background`）；形状图片填充的 `fillRect`（只告警不生效）；路径 `A` 弧指令；真 3D 透视 / 镜头推拉（`scene3d` 生成不支持）；WPS 对 `custGeom` + `useBgFill` 的渲染（未实测）。

## 7. 验证记录

样板 `wheel-ss40-1to1`（19 页）：`ppt_check` 通过（461 warning / 0 blocker）；`deck_motion_audit pptx=` 通过（共享元素对 18 / Morph byObject 19 / 警告 0）；PowerPoint COM 导出 19 张 1280×720 PNG 与 `CreateVideo` 98.37s 成片；`ppt_render` 的 `.previews/page-07.png` 同样正确渲染扇叶透背景。
