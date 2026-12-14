# DeckCraft Studio NOTICE

DeckCraft Studio（精演工坊）是一个独立维护的 DeepSeek Harness 插件，**基于 dsh-ppt-maker 2.1.0 修改**，不是 OMSociety 的官方版本，也不代表上游对 DeckCraft 的设计选择提供背书。

## 上游与版权

- 上游项目：`dsh-ppt-maker` 2.1.0
- 上游仓库：https://github.com/OMSociety/dsh-ppt-maker
- Fork 基线提交：`d2472187919bb3e3e51410cd9f6456be6390b5e6`
- 上游许可：MIT，`Copyright (c) 2026 OMSociety`
- DeckCraft skill 来源：https://github.com/sedifcbsawhjfegh/deck-craft ，标签 `v0.1.0`，MIT，`Copyright (c) 2026 sedifcbsawhjfegh and DeckCraft contributors`

完整 MIT 文本与版权行见 [LICENSE](LICENSE)。内联依赖、vendored ppt-master 与其他第三方组件的声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 独立性与修改

- 包名：`deck-craft-studio`；Host/Client id、右侧栏 tab、HTTP 前缀和状态目录均与上游隔离。
- 自带 `@office-kit/pptx`、PPTD、15 个 `ppt_*` 工具、预览/导出、字体嵌入、规则质检和右侧栏工作台；没有 `dsh-ppt-maker` 运行时依赖。
- 另增 4 个 `deck_*` 只读工具：`deck_motion_audit`（共享对象、Morph byObject、目标页重复入场和 timing）、`deck_font_contract`（字体用量、来源、fsType 许可、CFF 与缺字重、替代建议）、`deck_visual_balance`（字号阶梯、色系聚类、文字占位与版式节奏）、`deck_storyboard`（相邻页 elementId 复用/断开/改名建议）；另有三个轮盘配方工具（`ppt_wheel_recipe` / `ppt_arc_window_recipe` / `ppt_compass_wheel_recipe`）。
- 加入 DeckCraft 的字体契约、连续性分镜与三重验收文档；0.2 起支持 LaTeX → 原生可编辑公式、离线 Font Awesome 图标包、折线/贝塞尔/样条、图片自定义轮廓与径向渐变。

## 不包含的内容与字体许可

本插件源码包不包含字体二进制，也不上传或收录用户原始 PPT、个人数据或既有设计验证稿。字体名称只是排版引用；系统安装不等于允许再分发或嵌入。公开分发前必须核对每款字体的许可证与嵌入权限，导出时以 fsType 实测和插件警告为准。
