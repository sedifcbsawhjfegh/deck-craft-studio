# DeckCraft Studio 功能说明

DeckCraft Studio（精演工坊）是基于 **dsh-ppt-maker 2.1.0** 修改的独立插件，不是上游官方版。包内自带完整 PPTD 引擎与工作台；卸载 PPT Maker 后，本包仍可独立工作。

## 使用方式

在 DSH 中安装本目录后，新开会话说“用 DeckCraft 做一份演示”，或显式调用 `deck-craft-studio` 技能。技能成功加载后，20 个工具才会进入工具表：12 个继承的 `ppt_*` + 3 个轮盘配方（`ppt_wheel_recipe`、`ppt_compass_wheel_recipe`、`ppt_arc_window_recipe`）+ 4 个只读审计/规划（`deck_motion_audit`、`deck_storyboard`、`deck_font_contract`、`deck_visual_balance`）+ 配图工具 `deck_image_generate`（支持 generate / doctor / setup / run，auto 末位降级为离线 `local-texture`）。

## 核心能力

- PPTD 工程：创建、批量原子编辑、撤销/重做、SVG 页、历史快照。
- PPTX：本地构建可编辑成品；全量逆向导入或外科手术式轻改。
- 预览与发布：真实 PPTX 光栅化、规则质检、字体许可判定与嵌入、PPTX/PDF 导出。
- DeckCraft：字体用途契约、去模板化版式、Morph 连续场景、静态/结构/放映三重验收。
- 表达手段：LaTeX 转原生可编辑公式、离线 Font Awesome 图标、折线/贝塞尔/样条、图片自定义轮廓、径向渐变。
- 轮盘三式：章节导航环（图片扇段 + hub + 指针）、章节罗盘（`mechanical` / `compass` / `dial` 三风格，扇叶=章节、指针恒指当前章）、弧形亮窗（`useBgFill` 4 扇叶折射窗，整册共用 1–3 张照片）。
- 视觉平衡：字号阶梯、色系聚类、文字占位、三卡同构（AI 味）、版式节奏、背景对比度、图片拉伸与图表选型。
- 右侧栏：页面缩略图、画布、属性编辑、媒体替换、历史、动效审计与导出。

## 字体契约

```text
deck_font_contract { dir: "<PPTD工程目录>" }
```

只读：逐字面（family × slot）返回使用页码、解析来源（工程 `assets/fonts/` / 系统 / 缺失）、fsType 许可、CFF 与缺字重闸、缺失替代建议。与 `ppt_check` 的字体预检并存，不写工程、不改导出配置。

## 连续动效审计

```text
deck_motion_audit { dir: "<PPTD工程目录>" }
deck_motion_audit { pptx: "<导出的成品.pptx>" }
```

两种输入必须二选一。PPTD 检查设计意图；PPTX 按 presentation 关系还原页序，读取对象名、`p159:morph option="byObject"`、`p:timing` 与入场目标。

`pass:true` 只代表结构验收通过，不代表 Morph 已在 PowerPoint 中正确播放；实际运动仍需导出 MP4 并抽帧复核。审计同时给出 motion-design 设计规则（指针指向、转角是否表达进度、正文是否压轮盘、轮毂文字是否居中），折射窗与洞内正文按几何豁免。

## 视觉平衡

```text
deck_visual_balance { dir: "<PPTD工程目录>" }
```

只读：字号阶梯、HSL 色系聚类、文字占位（网格并集）、三卡同构、版式节奏、背景对比度、渐变方向、图片拉伸、图表选型。留白只判可确定事实（文字压叠 / 单页行数 / 全篇信息量落差），不按面积占比判优劣；真实留白仍需渲染后目视。

## 配图渠道稳态

- **豆包 CLI 版本**：已知兼容范围 2.0.0–2.38.4（实测最高 2.38.4）。更高/更低/无法读取版本时只在 doctor、setup 和生图结果中给 warning，不阻断使用。
- **诊断日志**：默认关闭；显式设置 `DECK_CRAFT_IMAGE_DEBUG=1`（或 `true/yes/on`）才把阶段、渠道、耗时、状态/错误类型与平台追加到 `$DSH_HOME/deck-craft-studio/image-debug.log`，不记录完整 key、带签名 URL、完整提示词或子进程输出。
- **配置版本**：`config.json` 顶层带 `schemaVersion: 1`；旧版无版本配置按版本 0 读取并补齐默认值，下次写入时升级。损坏、非法或更高版本不炸工具。
- **未新增渠道**：当前真实反馈未支持接入 Openverse/Wikimedia 或匿名免 key 服务；保持 `local-texture` 为最终兜底，新渠道须先补齐许可、限额、失败分类与测试。

## 限制

- 不把 SVG 页伪装成支持页内 build；需要元素级动画时使用 PPTD 元素。
- 不上传字体二进制。公开分发或嵌入前必须核对字体授权；CFF/OTTO 轮廓无法嵌入 EOT，需换 TTF 或关闭嵌入。
- 动作路径 `animMotion` 不支持、三维 `scene3d` 只读不写；chartex 五类与三维图表无写入接口，落占位并建议 SVG 页。
- **WPS**：使用者本机复核可用（2026-12-13 反馈），但仓库无 WPS 自动化测试、逐特性覆盖未记录，别把它当成「WPS 全特性已验证」；MP4 由 PowerPoint `CreateVideo` 导出，无音轨且时长会被拉长，编排真值看 `p:timing`。
- 同时启用旧 PPT Maker 时，两个插件的 `ppt_*` 全局工具名相同；推荐迁移期只启用一个，避免技能触发后发生注册冲突。

详细测试、安装和未完成项见 [STATUS.md](STATUS.md)。
