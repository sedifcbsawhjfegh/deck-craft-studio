# DeckCraft Studio 实测状态

更新时间：2026-12-06（Asia/Shanghai）

## 身份与基线

| 项 | 证据 |
| --- | --- |
| 包名 / 版本 | `deck-craft-studio`，`package.json` v0.2.0 |
| Fork 基线 | dsh-ppt-maker 2.1.0，提交 `d2472187919bb3e3e51410cd9f6456be6390b5e6` |
| 本地交付 | `9576cb6`（本地 `main`，未 push、未公开发布） |
| 独立工作区 | `D:\Projects\deck-craft-studio`；未修改已安装的 PPT Maker 目录 |
| 运行依赖 | 未声明/未导入 `dsh-ppt-maker`；自带 office-kit、libreoffice-kit、PPTD、工具与工作台；新增 `temml`、`mathml2omml` 两个运行期依赖 |
| 许可 | MIT；上游与 DeckCraft 原作者版权保留；Font Awesome Free 图标按 CC BY 4.0 署名（见 `THIRD_PARTY_NOTICES.md`） |

## 0.2 新增能力

| 能力 | 实现位置 | 证据 |
| --- | --- | --- |
| `deck_font_contract` | `src/core/fonts/contract.ts` + `src/tools/deck-font-contract.ts` | 6 条单测；smoke 报告 1 族 / 2 字面 / 可嵌 1 / 阻断 1 / 缺失 0 |
| LaTeX → 原生公式 | `src/core/engine/formula.ts`（temml → MathML → mathml2omml → `MathNodeSpec`） | 19 条单测；导出 PPTX 后用 PowerPoint COM 导页图，分式/根式排版正确；LibreOffice 预览显示线性兜底文本（预期） |
| 离线图标包 | `src/core/engine/icon-data.ts` + `icons.ts` + `scripts/build-icon-pack.mjs` | 151 个图标（fas 92 / far 29 / fab 30）；13 条单测；`--check` 一致 |
| 折线 / 曲线 line | `officekit.ts` 的 `lineGeometry` | 13 条引擎能力测试覆盖 sharp/round/smooth、单形状、默认边框 |
| 图片自定义轮廓 | `src/core/engine/pic-geometry-patch.ts` | 保存后 `p:pic` 的 `spPr` 为 `a:custGeom`，无 `a:prstGeom` |
| 径向渐变 | `officekit.ts` 的 `RADIAL_GRADIENT` | 形状与页面背景都写出 `<a:path path="circle">` + 中心 `fillToRect` |
| 段前距 `marginTop` | `applyParagraphMetrics` | 文字与表格单元格写 `a:spcBef`，不再告警忽略 |
| 右侧栏「动效」面板 | `client/components/Toolbar.tsx` + `plugin/host/routes.mjs`（`POST /motion-audit`） | 宿主路由测试通过；预览 HTML 已重出 |
| 渲染临时根回退 | `src/core/export-pipeline.ts` | 见下方 smoke：TEMP 失败后自动回退到工作区，并写进质检 warning |

## 已执行命令（最终）

| 检查 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过（host + client 两份 tsconfig） |
| `npm run build` | 通过；`lib/index.js` 1,150,029 B、`lib/client.js` 273,500 B |
| `npm run check:mounts` | 全绿 |
| `npm run check:pack` | 通过，228 个包文件（入口/图标/挂载/白名单齐全） |
| **全量 Vitest** | **66 files passed / 1 skipped；493 tests passed / 7 skipped；exit 0，264.66s**（串行 + 12GB 堆） |
| `npm run check:build` | 提交后按 HEAD 校验两个产物无漂移（见提交记录） |
| 独立 smoke | 通过，`.artifacts/isolated-smoke-20261206-071319/result.json` |

跳过的 7 条为 SVG/Python 环境用例（缺 `skills/ppt-maker/vendor/.venv-ready.json`）；7 条之外没有 skip。

## 最小 PPT 独立实测（0.2）

```powershell
node scripts/smoke-isolated.mjs
```

未设 `TEMP`；结果：通过。工程含公式、图标、平滑曲线、径向渐变与两页 Morph 共享对象。

| 验收项 | 证据 |
| --- | --- |
| 注册面 | 14 个工具（12 个 `ppt_*` + `deck_motion_audit` + `deck_font_contract`），1 个 `deck-craft-studio` 技能，路由 `/deck-craft-studio/api` |
| 创建 / 编辑 | 2 页 PPTD，revision 1 |
| 渲染 | 2 张 1280×720 真实 PNG（LibreOffice 链路），已目视检查：径向光晕、平滑曲线、图标均正确 |
| 质检 | `pass:true`；2 条 warning：本机缺 Noto Sans SC bold 字重；TEMP 渲染失败后自动回退到工作区 `.deck-craft-studio-tmp` |
| 导出 | PPTX + PDF 落盘；postflight `ok:true`，2 slides，0 errors；SHA-256 `1c10611c62a57c076e5fb62d6a4f5fb368133f68a046b6a6155528313723afcb` |
| 源审计 | 1 个相邻对、1 个共享元素对、0 重复入场、0 blocker |
| 成品审计 | 1 个相邻对、1 个共享元素对、2 页 Morph byObject、0 重复入场、0 blocker |
| 公式真机核对 | 对导出的 PPTX 用 PowerPoint COM 导出第 2 页 PNG：`(a+b)/2 ≥ √ab` 以分式与根式排版显示，证明公式是原生公式而非图片/文本 |

## 已知限制

1. **渲染临时根**：本机子进程只被放行工作区写入，LibreOffice 在 `D:\Personal\Temp` 写 PDF 报 `0x507 / Access`。0.2 起自动按「TEMP → 会话工作区 → 工程 → 用户状态目录」回退，并写 warning；`DECK_CRAFT_TEMP_DIR` 可固定。回退证据见本次 smoke。
2. **安装与 UI**：0.2.0 已安装并启用（profile bundle `deck-craft-studio@0.2.0`，source `link:D:\Projects\deck-craft-studio`）；旧 `dsh-ppt-maker@2.1.0` 已禁用。重启后的会话工具表已注册 14 个工具；右侧栏 `sidebar.right.pane.tab` 的 `deck-craft-studio` occupant 为 `active: true`。真实 GUI 点击/截图与 PowerPoint 放映仍由用户本机复核。
3. **Morph 放映**：结构审计只证明 OOXML；实际运动仍需 PowerPoint 导出 MP4 并抽帧。当前未提交 MP4。
4. **SVG 页**：`skills/ppt-maker/vendor/.venv-ready.json` 不存在，SVG/Python 用例 skip；不影响非 SVG 链路。
5. **公式限制**：`\left(…\right)` 的定界符不随分式拉伸（按普通字符）；`\sin` 等函数名是直立文本 run；含 `<br>` 的元素不做公式转换；不认 `a14` 扩展的阅读器（含 LibreOffice 预览）显示线性兜底文本。
6. **图表扩展**：chartex 五类（waterfall/heatmap/treemap/sunburst/sankey）与三维/曲面图库内没有写入接口，当前落占位并建议 SVG 页。
7. **字体嵌入**：CFF/OTTO 轮廓在 subset/full 下仍跳过并告警（EOT 只封装 glyf TTF）；需换 TTF 或 `fontEmbed=off`。
8. **共装冲突**：旧 PPT Maker 与本插件工具名兼容但不允许同时进入同一全局工具层；迁移时一次只启用一个。

## 安装状态

| 项 | 证据 |
| --- | --- |
| 已安装版本 | profile bundle `deck-craft-studio@0.2.0`（`source: link:D:\Projects\deck-craft-studio`，`enabled: true` / `installed: true`）；旧 `dsh-ppt-maker@2.1.0` 为 `enabled: false` |
| Host | `Tool.listTools` 实际注册 14 个：12 个 `ppt_*` + `deck_motion_audit` + `deck_font_contract`；`Config.listConfigs` 可见 row `deck-craft-studio`（无 Config schema） |
| Client | Inspect 的 `sidebar.right.pane.tab` occupants 出现 `registrant: deck-craft-studio`, `key: deck-craft-studio`, `active: true` |
| 图标 | SVG 独立渲染为可解码的 36×36 图；插件行内最终视觉待 GUI 复核 |
| 待办 | 用户本机 GUI：打开工程、翻页/点选/改字、点「动效」跑一次审计、导出产物在 PowerPoint 打开并按需放映 |