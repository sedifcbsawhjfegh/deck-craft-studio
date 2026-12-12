# 动效参考渲染器（scripts/motion）

这十一个脚本是「五线动效样板」的**参考实现**，从已验证样板里抽出来的最终版本。它们不是通用 CLI——每个文件头的常量就是旋钮，按目标画面改常量即可复用。配方、参数、验收判据与失败表现见
[reference/deckcraft/motion-effects-playbook.md](../../reference/deckcraft/motion-effects-playbook.md)。

> 为什么要预渲染 PNG：引擎的 Morph 只插值 xfrm（位置/尺寸/旋转），**不插值路径顶点**；透视形变、体积光、逐层视差这些「形状本身在变」的效果，只能先把每帧画出来，再靠页内定格接力或跨页 Morph 驱动。

依赖：`numpy` + `Pillow`（插件运行期 Python 已具备）。抠图脚本额外需要 `onnxruntime` 与 `work/u2netp.onnx`。

**路径约定**：脚本不写死任何机器路径。样板根目录取环境变量 `DECK_MOTION_SAMPLES`，缺省为当前工作目录；脚本在其下按样板名取子目录（`door-v2` / `cone-v2` / `curve-v2` / `parallax-v2` / `build-v2`）。例如：

```powershell
$env:DECK_MOTION_SAMPLES = Join-Path $PWD 'my-samples'
python skills\ppt-maker\scripts\motion\render_door_frames.py   # 输出 my-samples\door-v2\frames
```

`render_door_frames.py` 也接受第一个位置参数直接指定输出目录。样板工程本身**不随包分发**，下表只作索引。

## 1. 脚本索引

| 动效 | 脚本 | 输入 | 输出 | 关键常量 |
|---|---|---|---|---|
| ① 开门透视 | `render_door_frames.py` | 无（纯渲染） | `door-NN.png` 序列（默认 16 帧 / 960×540） | `FX/FY/FW/FH` 门框、`NFRAMES`、`SS` 超采样、`CREAM` 线稿色 |
| ② 体积光锥 | `render_light_cone.py` | 无 | `bg.png` / `beam.png` / `dust.png` | `APEX` 光源、`ANGLE_DEG` 锥轴、`CORE_SIGMA` 核角宽 |
| ② 落点光斑 | `render_light_glow.py` | `beam.png` | `glow.png`（供 pulse 光呼吸） | `POOL` 落点坐标 |
| ② 微尘动画 | `gen_dust_gif.py` | `bg.png` + `beam.png` | `dust.gif`（透明底 48 帧闭环） | `FRAMES`、`DURATION_MS`、`DOTS` 表 |
| ③ 曲线跨层·抠图 | `curve_seg.py` | 照片 + `u2netp.onnx` | `seg_hikers.png`（人物 alpha） | 模型路径 |
| ③ 曲线跨层·光带几何 | `road.py` | 控制点 | 光带路径/描边（被下一脚本 import） | `CTRL` 控制点、`HW` 带宽 |
| ③ 曲线跨层·分层总装 | `build_curve_layers.py` | `seg_hikers.png` | `subject_front/back.png`、`road_*.png`、`contact_shadow.png`、`sheen.png` | `CTRL`、`WARM/MID/COOL`、`HW`、`TAPER` |
| ③ 曲线跨层·光线穿插(v3) | `render_occlusion_weave.py` | `subject_front_v/back_v.png` | `subject_composite.png`、`light_back.png`、`light_front.png`、`bg_occlusion.png` | `PX/PY` 主体放置、前后光线 `off/sigma/strength/color` 表 |
| ④ 视差分层 | `build_parallax_layers.py` | `base.jpg`（16:9 基准帧） | 6 层 RGBA（sky/far/mass/mid/near/fore） | `PTS` 各层分界折线、`W/H` |
| ④ 视差锚点(v3) | `parallax_anchors.py` | 无（纯计算） | 各页各层 bounds JSON | `anchor` 表 (fx,fy)、缩放 `c`、限幅余量 12 |
| ⑤ 页内 build 光轴 | `render_light_axis.py` | 无 | `axis-NN.png` 序列（默认 24 帧） | `X0/X1` 轴起止、`Y`、`N`、`BG/CORE/WARM` |

## 2. 典型流水线

- **③ 曲线跨层**：`curve_seg.py`（抠人物 alpha）→ `build_curve_layers.py`（分出主体前/后层 + 光带 + 接触投影）→ 按层序「后景 → 主体后层 → 光带 → 光斑 → 主体前层 → 接触投影 → 文字」摆进 PPTD，跨页共用 `elementId` + Morph。
- **④ 视差**：`build_parallax_layers.py`（拆 6 层）→ 每层一个 `elementId`，各页给不同 bounds（缩放/位移递增）→ Morph 插值 xfrm，前景反向位移 6%–10% + ≤2° 微旋。
- **② 光锥**：`render_light_cone.py` → `render_light_glow.py` → `gen_dust_gif.py`，再把 beam/glow/dust 作为三个跨页共用元素叠加。
- **① 开门 / ⑤ 光轴**：直接渲染帧序列 → 每帧一个元素叠在同一页 → `appear` 定格接力（`withEffect`，`delayMs` 逐帧递增 40–80ms）。

## 3. 已验证样板与证据

| 动效 | 样板工程 | 证据 |
|---|---|---|
| ① 开门 | `door-v2` | 门缝 3→27px 单调；XML delays 80→1200ms |
| ② 光锥 | `cone-v2` | 连续衰减无台阶；`deck_motion_audit` 通过（共享对 2 / byObject 3） |
| ③ 曲线跨层 | `curve-v2` | v3：光带前遮后透真正穿身（`render_occlusion_weave.py`）；躯干放大实锤；审计通过 |
| ④ 视差 | `parallax-v2` | v3：逐层锚点+位移加强（`parallax_anchors.py`），前景末两页掠出画外；审计通过 |
| ⑤ 页内 build | `build-v2` | 三拍 0/900/1900ms；XML delays 与设计逐值一致 |

## 4. 通用铁律（踩过的坑）

1. **目标页的共用元素不能带入场动画**——否则 `deck_motion_audit` 报 `duplicate-entrance` blocker，Morph 被抹成「先隐藏再淡入」。子代理交付前必须自己跑一遍审计，不能只做视觉自检。
2. **solid 填充不吃 HEX8 透明度**（如 `#FFFFFF99`）——元素静默丢弃，只有 `buildWarnings` 有记录；用 6 位色 + 元素级 `opacity`。
3. **MP4 时长会被 PowerPoint 导出器拉伸**——编排真值看 `p:timing` XML，MP4 只证明「动画确实发生且顺序对」。
4. **定格帧是位图**——放大超过 100% 会看到像素边缘，960×540 画布内播放无碍。
5. **局部 mask 不能直接乘全幅光场**——尺寸不同报 broadcast 错；先 paste 进全幅零阵再乘（`render_occlusion_weave.py` 的 `mask_full`）。
6. **裁切光场必须用全局放置坐标**——误用主体局部 bbox 会裁到全透明区，产物 alpha=0 且质检照过、COM 上身上无光；用 `field[PY+bbox1:PY+bbox3, PX+bbox0:PX+bbox2]`。
