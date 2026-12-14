# CFF / OTF 字体嵌入：真机结论与实现边界

最后验证：2026-12-13，本机 Microsoft PowerPoint 16.0（`C:\Program Files\Microsoft Office\Root\Office16\POWERPNT.EXE`）。

## 结论

**可行路径是「CFF → TrueType `glyf` → 现有 EOT 封装」，不是把 OTF/CFF 原字节直接放进 PPTX。**

- `ppt/fonts/font1.fntdata` 直接放裸 OTF（`OTTO`）：PowerPoint 能打开 PPTX，但忽略嵌入字体，使用回退字体。
- 把同样的 OTF/CFF 字节包进 EOT：结果相同，仍是回退字体。
- `<p:embeddedFont><p:font typeface="…"><p:regular r:id="…"/></p:embeddedFont>` 只建立族名、槽位和关系；它不会把 CFF 轮廓转换成 PowerPoint 可加载的嵌入字体。
- 将 CFF 三次曲线近似转换为 TrueType 二次曲线，重建 `glyf` / `loca` / `maxp`，再调用原有 `wrapEot()`：PowerPoint 页图与无嵌入对照明显不同，并呈现目标 MiSans 字形。

因此 OOXML 的关系和 content type 保持不变；真正受限的是 PowerPoint 的嵌入字体加载器。不能仅凭「ZIP 四件套存在」或「PowerPoint 没报错」判定字体生效。

## 真机实验

为避免系统已装 MiSans 造成假阳性，实验用 fontTools 将子集字体改成多个未安装的唯一族名；每个候选都有同族名的无嵌入对照。PPTX 使用相同文字 `CFF EMBED 2026 精演工坊字体嵌入测试`，PowerPoint COM 导出 1440×810 PNG。`p:embeddedFontLst` 必须位于 `p:notesSz` 后、`p:defaultTextStyle` 前；实验初期附在根节点末尾会被忽略。

证据目录：开发机工作区内的 `.tmp/cff-probe/`（相对仓库根，不随包分发）；下表文件名均相对该目录。

| 候选 | 页图 | 与同族名无嵌入对照的像素差异 | 判读 |
|---|---|---|---|
| 无嵌入 | `none-raw.png` | — | 回退字体基线 |
| 裸 OTF | `raw-otf.png` | `None`（完全相同） | CFF 未生效 |
| EOT 包 CFF | `eot-cff.png` / `none-eot.png` | `None`（完全相同） | CFF 未生效 |
| TypeScript 转换后的子集 TTF + EOT | `ts-converted.png` | 差异框 `(89,158,1421,226)` | 嵌入生效 |
| TypeScript 转换后的完整 TTF + EOT | `full-converted.png` / `none-full.png` | 差异框 `(89,158,1421,226)` | 嵌入生效 |
| 临时加载原 CFF 的参考 | `installed-reference.png` | 与回退基线不同 | 目标字形参照 |

关键 PNG 的 SHA-256（前缀）：

- 无嵌入、裸 OTF、EOT-CFF：`4054709078143c65…`（三者一致）
- TypeScript 转换子集：`4e1b20f7fddf21eb…`
- 原 CFF 参考：`d86e0b95ab1418bd…`

判读：裸 OTF 与 EOT-CFF 不是“稍微不像”，而是与回退基线逐像素相同；转换路径则改变了字形和排版，视觉上呈现 MiSans 的 Latin 与中文结构。转换后的轮廓是近似值，不与原 CFF 参考逐像素一致，不能宣称无损。

完整 MiSans 实验：原 OTF 6,500,012 字节，转换并封装 EOT 后 25,007,868 字节。默认仍应使用 `subset`，`full` 的体积和转换时间明显更高。

## 实现

`src/core/fonts/cff-to-ttf.ts`：

1. 用 fontkit 读取每个 CFF glyph 的路径；CFF 没有 TrueType composite glyph，展开后统一写 simple glyph。
2. 每条三次贝塞尔曲线确定性地拆成四段，每段近似为一条二次曲线；轮廓坐标取整并反转绕向。
3. 保留原 `cmap`、度量、`name`、`OS/2`、GSUB/GPOS 等表，重建 `head`、`maxp`、`glyf`、`loca`，移除 `CFF `/`CFF2`/`VORG`，重算 SFNT checksum 与 `checkSumAdjustment`。
4. 输出继续使用原有 `readFontMeta()`、`wrapEot()`、OOXML 四件套注入与自检；TTF 输入原样返回，不改原路径。

fsType 许可闸先于转换执行：Restricted / Bitmap Only 仍拒嵌，No Subset 仍强制整字体。转换失败只跳过当前 face 并给出可操作警告，不中断整次导出。

## 边界与替代方案

- 转换是**轮廓近似**，会丢弃原生 TrueType instructions/hinting；小字号、极复杂字形、依赖特定光栅化效果的字体仍需人工复核。
- 可变 CFF 字体暂不自动实例化；检测到 `fvar` 会跳过并建议先固定字重实例，避免把默认实例冒充所有字重。
- 若转换失败：换同字体的 TTF 版；或设 `deck.export.fontEmbed=off`，把原 OTF 随交付物一起提供并要求目标机安装。
- 预览与 QA 仍渲染未嵌字体的裸 PPTX；不得用 LibreOffice 的嵌入字体渲染结果代替 PowerPoint 验证。

单元测试：`npx vitest run tests/fonts-cff.test.ts`。真机验证是独立人工/COM 步骤，不由单元测试冒充。
