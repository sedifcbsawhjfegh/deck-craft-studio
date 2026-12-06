# 精美 PPT 验收门禁

## A. 静态检查（每页）

- [ ] 标题和视觉主角一眼可见；页面只有一个核心意思。
- [ ] 无文字溢出、出界、遮挡、乱码、缺图。
- [ ] 字体、字号、颜色、页脚、页码一致；无无意断词/孤字。
- [ ] 对齐、留白、间距有节奏；没有为了填空而堆卡片。
- [ ] 图表数值与标签一致；无图片拉伸。
- [ ] 全部页面 `ppt_check`：blocker=0；warning 逐条判断是否有意。
- [ ] 全部页面 `ppt_render` 后实际 `read_image`，不能只看返回路径。

## B. 动画结构检查

对最终 PPTX 运行：

```powershell
& "$env:USERPROFILE\.dsh\skills\deck-craft\scripts\Verify-DeckMotion.ps1" -PptxPath "最终文件.pptx"
```

检查：
- 需要页内动画的页有 `<p:timing>`；
- 需要跨页连续的页有 `<p159:morph option="byObject"/>`；
- 同名锚点确实出现在相邻页；
- 连续对象在目标页没有入场动画；
- 动画效果在 95 词表内，时长与延迟合理。

结构检查通过不等于播放成功。

## C. 放映检查

环境有 PowerPoint 时：

```powershell
& "$env:USERPROFILE\.dsh\skills\deck-craft\scripts\Export-DeckVideo.ps1" `
  -PptxPath "最终文件.pptx" -OutPath "最终文件-放映.mp4" -DefaultSlideDuration 5
```

随后用 `ffprobe` 核对时长/分辨率/帧率，用 `ffmpeg` 抽帧检查：
- 页内内容是否按预期顺序出现；
- morph 是否真的位移/缩放，而非纯淡入淡出；
- 是否出现“对象先消失再淡入”的断裂；
- 是否有等待过长、跳帧或动画遮挡。

若 PowerPoint/录屏不可用，必须写“未完成放映验证”，不能声称已验证动画。

## D. 交付记录

至少记录：页数、比例、PPTX/PDF/MP4/工程路径、静态检查、结构检查、播放验证、字体嵌入、兼容性限制。

PDF 只用于静态阅读；动画验收以 MP4 或 PowerPoint 实际放映为准。
