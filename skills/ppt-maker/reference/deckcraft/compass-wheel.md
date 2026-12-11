# 章节罗盘轮盘（ppt_compass_wheel_recipe）

> 一句话：**轮盘不是装饰，是全册的进度指示器**。扇叶 = 章节，指针永远指着「你现在在哪一章」，翻到新章时轮盘刚好转过一个扇叶角。

## 为什么需要它

轮盘动效最常见的四个毛病，都来自「把轮盘当贴纸」而不是「当指示器」：

| 毛病 | 用户看到的现象 | 根因 | 这个配方怎么堵 |
|---|---|---|---|
| 指针不明所以 | 指针一动不动，轮盘却在转，不知道它指着什么 | 转角与扇叶角无关，指针下没有稳定的扇叶 | 转角只取扇叶角的整数倍，当前章扇叶每次都停在指针下 |
| 转了等于没转 | 每页长得一模一样，轮盘只是空转 | 三扇叶同色 + 转角是对称周期 → 静止画面完全相同 | 当前章 / 已读 / 未读三态明暗，转角 = 换了几章 |
| 字没居中 | 轮毂里的字贴在一角 | `content.align` 缺省是左上对齐 | hub 字显式写 `align: [center, middle]`，文本框以轮心为中心 |
| 正文压轮盘 | 文字叠在扇叶上 | 正文区没有给轮盘让位 | 自动算 `textZone`（轮盘右缘外 44pt），贴轮盘的正文进 `textWarnings` |

`deck_motion_audit` 会把这四条当作 `motion-design` 警告报出来（只警告、不阻断），所以「做没做到」可以机器核对，不靠口头保证。

## 适用与不适用

- **适用**：按章节推进的答辩、汇报、课程课件；封面 + 目录 + 多个章节 + 结尾，页数 ≥ 章数 + 2。
- **不适用**：没有章节结构的单页/三页短稿；照片底要做「亮窗扫过」的折射轮盘（用 `ppt_arc_window_recipe`）；需要每个数据点都有独立扇叶的图表（用图表，不用轮盘）。

## 用法

### 单页

```json
{ "chapters": ["问题", "证据", "对策", "结论"], "mode": "chapter", "activeIndex": 1 }
```

返回 `elements[]`（`wheel-halo` / `wheel-sector-N` / `wheel-hub` / `wheel-hub-ring` / `wheel-pointer` / `wheel-hub-mark` / `wheel-hub-sub`），直接交给 `ppt_edit` 的 `add_element`。

### 整册（推荐）

```json
{
  "chapters": ["问题", "证据", "对策", "结论"],
  "plan": [
    { "page": "pages/01.page", "chapter": "cover", "placement": "hero" },
    { "page": "pages/04.page", "chapter": 0 },
    { "page": "pages/06.page", "chapter": 1 },
    { "page": "pages/09.page", "chapter": 2 },
    { "page": "pages/12.page", "chapter": 3 },
    { "page": "pages/13.page", "chapter": "end", "placement": "backdrop" }
  ],
  "apply": "patch"
}
```

`plan` 给出每页属于哪一章，配方自己推导每页的角度与脉冲，并直接产出逐页 `ops`。只要列「换章的那一页」即可，章内的页不用列（它们沿用上一页的角度）。

## 参数

| 参数 | 默认 | 说明 |
|---|---|---|
| `chapters` | 必填 | 2–8 个章节名；数量 = 扇叶数 |
| `mode` | `chapter` | `cover`（全浅）/ `chapter`（按 `activeIndex`）/ `end`（全已读） |
| `activeIndex` | 0 | 当前章下标（0 起） |
| `placement` | `sidebar` | `sidebar`（D280，左栏）/ `compact`（D200）/ `hero`（D400，封面）/ `backdrop`（D560，右下出血）/ `custom`（给正方形 `bounds`） |
| `pulse` | false | 进入新章那一页：轮缘放大 12%、描边加粗 |
| `pointer` | true | 正上方指针；没有章节语义的场合才关掉 |
| `accent` | `#C9A24A` | 当前章扇叶与轮缘的颜色（6 位 HEX） |
| `theme` | `light` | `light`（浅底深扇叶）/ `dark`（深底白扇叶） |
| `hubMark` | 章号 `01`… | 轮毂主字；封面默认取第一章前 4 字，结尾为「结」 |
| `showName` | true | 轮毂副行显示章名 |
| `texts` | 无 | 本页正文文本框 `[{id, bounds}]`，用来检查是否贴轮盘 |
| `gapDeg` | 3 | 扇叶之间的缝隙 |
| `plan` / `apply` / `page` | 无 | 整册排程与 ops 输出；`apply: "add"` 全量加入，`apply: "patch"` 只提交随页变化的字段 |

## 返回里要看的三项

- `textZone`：正文安全区 `[x, y, w, h]`，正文从这里开始排。
- `textWarnings`：贴轮盘（< 12pt）或已重叠的正文，逐条给出距离与建议位置。
- `schedule[]` + `warnings`：每页的 `rotation` / `delta` / `pulse`；跳章（0 → 2）和回卷（2 → 1）会在这里提醒——正向播放的演示不应回卷。

## 做完后的验收

1. `ppt_check` 通过（轮盘出血元素已声明 `allowOverflow`，越界只是 warning）。
2. `deck_motion_audit`：相邻页 `Morph byObject`、共享元素对 = 页数 − 1、**`motion-design` 警告 0**。
3. PowerPoint 渲染逐页看：指针下是不是当前章扇叶、轮毂字是否居中、正文有没有压扇叶；再导 MP4 确认换章那一下轮盘确实在转。

## 风格：mechanical（工具默认）

- style: 'mechanical'：四色扇面（palette 循环）、实心表圈 wheel-bezel、内嵌三角指针、扇面更厚（内径 0.22d、轮毂 0.225d）。
- style: 'compass'：单色扇面 + 空心轮缘，轻量版。
- 两种风格元素 id 与语义一致，Morph 仍按对象插值；指针永远指向当前章。
- 单页默认参数（只给 chapters + activeIndex）即可直接落到深色稿，不需要再手写表圈与指针。


## 风格：dial（细刻度仪表）

来源：一次零上下文实测里自发长出来的刻度盘形态，已固化成第三个 style，参数逐值取自那份产物。

- 形态：36 根细刻度（`wheel-tick-00..35`）按章分成 n 段弧；当前章那一弧用 accent 且刻度更长（0.078d），下一弧中等（0.058d），其余短而暗（0.042d）。没有扇面、没有实心表圈。
- 结构件：`wheel-halo-0/1`（两层深色底）、`wheel-rim`（1pt 描边圆）、`wheel-hub` + `wheel-hub-ring`（描边圆，非实心）、`wheel-cursor`（当前弧末端的白点）、`wheel-pointer`（顶部小三角，可用 pointer:false 关掉）。
- 转动语义：**章界整体退一格**，基准角 = 305 − (360/n)×activeIndex（n=3 → 305/185/65）；章内各页基准角不变，所以章内是静的、换章才「咔」一下。封面/结尾固定 185。
- 刻度几何：中心半径 0.433d，宽 max(1.2, 0.0055d)，位置角 = 自身 rotation − 90°。
- 适用：学术、严肃、克制题材；内容页用 `placement:'compact'` 缩成小盘，章页/封面用 sidebar 或 custom 大盘。
- 与 mechanical 的取舍：要「一直转、色彩推进」用 mechanical；要「刻度、章界步进、安静」用 dial。
- 已验证样板：`D:\Projects\dial-sample`（6 页，ppt_check 通过、Morph byObject 6、共享元素对 5、警告 0，PowerPoint 实渲 6 页 + MP4）。
