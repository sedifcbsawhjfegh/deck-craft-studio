# 媒体播放配方（media 元素）

管的是**播放器本身**：点一下开始播、翻到这页自动播、掐头去尾、循环、播完淡出/隐藏/回卷、跨页背景音乐。不是画面特效（Morph / build 那一类），也不受 `export.animations: off` 影响——那个开关只关画面动画，媒体的 `p:timing` 播放控制始终写出。

契约全文见 `docs/pptd-spec.md` §6.9；本文是「怎么用」的配方速查。

## 最小可用

```yaml
- elementId: demo
  elementType: media
  mediaType: video          # video | audio
  src: media/demo.mp4       # 工程内相对路径；缺文件导出直接报错，不会静默丢
  bounds: [40, 100, 480, 270]
```

默认 `trigger: click`：放映时点海报帧开始播。音频没有可见画面时也占一个 bounds（小图标即可）。

## 常用意图 → 字段

| 我想要… | 写法 |
|---|---|
| 翻到这页自动播 | `trigger: auto` |
| 进页后等 2 秒再播 | `trigger: auto` + `delayMs: 2000`（delayMs 只对 auto 有效，写在 click 上是 blocker） |
| 只播第 3–8 秒 | `trimStart: 3` + `trimEnd: <总时长-8>`。**trimEnd 是从尾部删去的秒数**（对齐 OOXML `p14:trim@end`），不是播放终点位置 |
| 循环到翻页为止 | `loop: true` |
| 播完淡出 | `fadeOutMs: 800`（进场淡入用 `fadeInMs`） |
| 播完就藏起来 | `onEnd: hide` |
| 播完回到开头待命 | `onEnd: rewind` |
| 静音（当背景画面用） | `muted: true` |
| 音量六成 | `volume: 0.6`（0–1，默认 0.8） |
| 视频全屏播 | `fullScreen: true`（仅 video；audio 上写它是 blocker） |
| 自定义封面 | `poster: media/cover.png`（不给则库生成中性播放按钮海报） |

## 跨页背景音乐

```yaml
- elementId: bgm
  elementType: media
  mediaType: audio
  src: media/bgm.mp3
  bounds: [560, 330, 48, 48]   # 小图标放角落
  trigger: auto
  loop: true
  playAcrossSlides: 5          # 从本页起连续 5 页内持续播放（OOXML numSld）
  volume: 0.6
```

- 只在**起始页**放这一个元素；后续页不要重复放，媒体部件全包只嵌一份。
- `playAcrossSlides` 是正整数；越界/小数是 blocker。
- 想全程铺底就把值设成「起始页到末页的页数」。

## 校验与失败行为（都是硬闸，不静默）

- 缺 `src` / `mediaType`、素材文件不存在、poster 缺失 → 构建抛错终止导出（与 image 元素同一 `MediaLoadError` 契约）。
- `trigger`/`onEnd` 越域、负数时长、`volume` 越 [0,1]、`playAcrossSlides` 非正整数、布尔字段写成字符串、`delayMs` 配 click、`fullScreen` 配 audio → parse 层 blocker，文案带取值域与改法。
- 逆向方言（`profile: reverse`）不产出 media 元素：导入的音视频仍走 dropped + placeholder（§10.1），原件由源存档逐页沿用/占位直通保真（§10.4）。

## 导出落点（供审计对照）

- 媒体容器 → `ppt/media/mediaN.<ext>`（同字节复用）；页面 rels 同时有 `…/relationships/media`（p14）与 `…/video` 或 `…/audio` 两条关系。
- 形状是 `p:pic`，blip 上海报图，`a:videoFile` / `a:audioFile` 挂媒体关系。
- 播放控制在 `p:timing` 的 `p:video`/`p:audio` → `p:cMediaNode`：`vol`（×100000）、`mute`、`showWhenStopped`、`numSld`；循环在 `p:cTn@repeatCount="indefinite"`；rewind 在 `p:cTn@fill="remove"`；fullScreen 在 `p:video@fullScrn`；click 触发是 `p:cond delay="indefinite"`，auto 是具体毫秒。
- 裁剪/淡入淡出在 `p14:media` 扩展的 `p14:trim st/end` 与 `p14:fade in/out`（毫秒）。

## 已验证 / 未验证（如实）

- 已验证：vitest 解包断言上述全部结构（`tests/media-element.test.ts`）；PowerPoint COM 打开真 mp4/mp3 工程，`MediaFormat.Length/StartPoint/EndPoint/FadeInDuration/FadeOutDuration/Volume` 与 `PlaySettings.StopAfterSlides` 读回值与写入一致，页面导图正常。
- 未验证：真机放映的听感/观感（自动播时机、跨页不断音、循环衔接）没有人工放映核对；COM 的 `TimeLine.MainSequence` 对媒体节点计数为 0（媒体节点不在主动画序列里，属 PowerPoint 对象模型口径，不代表 timing 丢失——XML 与 MediaFormat 读回都在）。
- 中途暂停点（「播到第 8 秒暂停」）本阶段未建模：库的 MediaPlayback 无 pause bookmark 通道，spec §6.9 已写明。