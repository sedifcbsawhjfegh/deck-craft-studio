# 连续场景动效手册

## 1. 术语与目标

- **Morph（平滑切换）**：PowerPoint 的跨页对象插值功能。
- **Shared Element Transition（共享元素转场）**：UI/动效中的通用叫法。
- **Visual / Spatial Continuity（视觉/空间连续性）**：让观众觉得是在同一个场景里推进，而不是翻到一张新海报。

目标不是“动效越多越好”，而是让对象的移动、缩放和出现顺序与讲述一致。

> **轮盘不是连续性本身**：环只是被共享/插值的载体；连续性来自同一 `elementId`、Morph、目标页无入场。章节导航环属于跨页转场；决策轮盘的页内 `spin` 属于单页动效，不能冒充连续动效。层级、判据与反模式见 [radial-chapter-wheel.md](radial-chapter-wheel.md#11-与连续动效--强衔接的关系)。

## 2. 连续性设计合同

在写页面前先填这张表：

| 页码 | 上页延续对象 | 本页 morph 动作 | 新增内容 build 顺序 | 预计时长 |
|---|---|---|---|---|
| P1→P2 | `timeline-rail` | 右侧竖线 → 底部横轴 | 三条判断 | ≤2.5s |
| P4→P5 | `bubble-knowledge` | 大气泡 → 流程起点 | 五步目标流程 | ≤2.5s |
| P2→P3 | `title` | 标题缩小/位移 | 大判断 + 四条阻力 | ≤2.8s |

规则：

1. 同名对象跨页只改 `bounds`、颜色或内容，不换 elementId。
2. **目标页的连续对象禁止入场动画**。
3. 新内容才用入场；已经通过 morph 到达的对象不再 fadeIn。
4. 每页只安排少量 build 组，优先 `fadeIn / riseUpIn / wipeIn / zoomIn`。
5. 单页 build 约 ≤3s；morph 1200–1800ms；错峰 60–150ms。
6. 不写“先出现再消失”的自抵消序列。
7. SVG 页不支持页内 animations；需要页内 build 时用 PPTD 元素。

## 3. 实际示例

### 时间轴：P1 → P2

P1：

```yaml
- elementId: timeline-rail
  elementType: shape
  bounds: [790, 100, 2, 330]
```

P2：

```yaml
- elementId: timeline-rail
  elementType: shape
  bounds: [56, 430, 848, 2]
```

deck：

```yaml
export:
  transition: morph
  animations: auto
```

导出的页面应含 `<p159:morph option="byObject"/>`。如果 P2 的 `timeline-rail` 又写了 `fadeIn`，播放器可能先隐藏它再淡入，破坏连续运动；这就是本技能特别禁止的编排错误。

### 场景气泡：P4 → P5

- P4 的 `bubble-knowledge` 是大圆点；
- P5 仍叫 `bubble-knowledge`，但 bounds 缩成小圆点并移到流程起点；
- P5 的流程节点依次 `wipeIn(direction: right)`。

这样观众看到的不是“矩阵页消失”，而是“选中的灯塔场景被带入下一页”。

## 4. 既有 PPT 改版

1. 先复制/另存，不覆盖原件。
2. 小改使用 `ppt_patch`；大改 `ppt_import`。
3. 逆向后先读 dropped/degraded，再设计连续关系。
4. 对相邻页统一锚点命名，清理目标页重复入场。
5. 必须录屏验证；静态 PNG 无法证明 morph 播放成功。

## 5. 后续扩展位置

本技能后续可继续加入：
- 数据图表与信息图规范；
- 品牌 VI / 母版与字体系统；
- 演讲备注、旁白与时长控制；
- 视频嵌入与导出；
- 评审打分与可访问性。

新增内容不应覆盖“精美、可编辑、连续、可验证”这四个底线。
