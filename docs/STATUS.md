# DeckCraft Studio 实测状态

更新时间：2026-12-06（Asia/Shanghai）

## 身份与基线

| 项 | 证据 |
| --- | --- |
| 包名 | `deck-craft-studio`，`package.json` v0.1.0 |
| Fork 基线 | dsh-ppt-maker 2.1.0，提交 `d2472187919bb3e3e51410cd9f6456be6390b5e6` |
| 本地交付提交 | `9f485f7`（本地 main，未 push、未公开发布） |
| 独立工作区 | `D:\Projects\deck-craft-studio`；未修改已安装的 PPT Maker 目录 |
| 运行依赖 | 未声明/未导入 `dsh-ppt-maker`；自带 office-kit、libreoffice-kit、PPTD、工具与工作台 |
| 许可 | MIT；上游 OMSociety 与 DeckCraft 原作者版权均保留 |

## 已执行命令

| 检查 | 结果 |
| --- | --- |
| `npm ci --no-audit --no-fund` | 通过，123 packages |
| `npm run typecheck` | 通过（host + client 两份 tsconfig） |
| `npm run build` | 通过；`lib/index.js` 989.69 KB、`lib/client.js` 254.3 KB |
| `tests/deck-motion-audit.test.ts` | 3/3 通过 |
| `npm run check:mounts` | 全绿 |
| 全量 Vitest 首轮 | 430 passed / 5 failed / 7 skipped；3 条为 fork 后旧断言（已修），2 条为本机 TEMP 的 LibreOffice Access 问题 |
| 上述失败面串行重跑 | 断言已转为 13 工具并全绿；LibreOffice 两条在可写 TEMP 下 8/8 通过 |
| **全量 Vitest 最终** | **62 files passed / 1 skipped；442 tests passed / 7 skipped；exit 0，耗时 442.01s**（TEMP 指向工作区可写目录；含 UX 修复与唯一技能名） |
| `npm run check:pack` | 通过，225 个包文件，入口/图标/挂载/白名单齐全 |

## 最小 PPT 独立实测

命令：

```powershell
$env:TEMP='D:\Projects\deck-craft-studio\.artifacts\tmp'
$env:TMP=$env:TEMP
node scripts/smoke-isolated.mjs
```

结果：通过。`result.json` 位于 `.artifacts/isolated-smoke-20261206-031546/`。

| 验收项 | 证据 |
| --- | --- |
| 注册面 | 13 个工具（12 个 `ppt_*` + `deck_motion_audit`），1 个 `deck-craft-studio` 技能，路由 `/deck-craft-studio/api` |
| 创建 | 2 页 PPTD，revision 1 |
| 渲染 | 2 张 1280×720 真实 PNG，均已目视检查 |
| 质检 | `pass:true`；仅 1 条本机缺少 Noto Sans SC bold 字重的 warning |
| 导出 | PPTX + PDF 均落盘；postflight `ok:true`，2 slides，0 errors |
| SHA-256 | `c485f5cf722237861fd21024e4f7c31c56432b0e4ed37342c1c01ec51879bc84` |
| 源审计 | 1 个相邻对、1 个共享元素对、0 重复入场、0 blocker |
| 成品审计 | 1 个相邻对、1 个共享元素对、2 页 Morph byObject、0 重复入场、0 blocker |

## UX 审查修复（独立审查后）

| 问题 | 修复 | 验证 |
| --- | --- | --- |
| 导出前未 flush 防抖草稿，可能导出旧稿 | `exportDeck` 先 `applyDraft` | client-store 新增用例通过 |
| QA 阻断只进 5s 单行 toast | 新增面板「质检」按钮、`api.check`、常驻可滚动 issues 区；导出错误带全量 blockers 且 30s 可关闭 | client-store 用例通过 |
| 冲突/外部修改只有丢弃出口 | 增加「复制草稿」与丢弃前确认；区分外部关闭 | client-store 用例通过 |
| 空态无下一步 | ProjectList 空态给出对话提示词与一键复制 | 源码/组件守卫 |
| 历史预览丢 deck theme | PreviewState 保留 theme 并传给 PptdView | client-bundle 守卫通过 |
| 无桌面打开能力时 reveal 失败静默 | 失败时展开菜单显示错误 | 源码修复 |
| 面板阴影硬编码 rgba | 改 `--dsw-shadow-lv2` | bundle 守卫新增断言 |
| 同名技能被用户级旧副本遮蔽 | 插件技能注册名改为唯一 `deck-craft-studio`，懒展开同步 | 包边界测试 + 独立 smoke |

## 已知限制

1. **本机 TEMP 问题**：当前 DSH shell 的 `TEMP/TMP=D:\Personal\Temp` 下 LibreOffice native helper 报 `SfxBaseModel::impl_store ... Access Code:7`；普通文件写入正常。将 `TEMP/TMP` 指向工作区内可写目录后，同一图表测试、`tools-e2e` 与独立 smoke 全部通过。该问题不属于引擎或本插件逻辑，但不能把它静默掩盖；需要真机宿主环境复核。
2. **安装与 UI**：插件包已 applied、右侧栏 slot 已注册为 active；当前 agent 浏览器无法通过 DSH Web 鉴权，真实面板截图/点击和“全新会话 13 工具”仍待用户本机打开确认。
3. **Morph**：结构审计只证明 OOXML；实际运动必须 PowerPoint 导出 MP4 并抽帧。当前环境未提交 MP4。
4. **SVG 页**：`skills/ppt-maker/vendor/.venv-ready.json` 不存在，SVG/Python 用例 skip；不影响本次非 SVG 最小实测。
5. **共装冲突**：旧 PPT Maker 与本插件工具名兼容但不允许同时进入同一全局工具层；迁移时需要一次只启用一个。

## 安装状态

| 项 | 证据 |
| --- | --- |
| 安装方式 | `plugin_manager install_bundle(target="D:\Projects\deck-craft-studio")` |
| 结果 | `stage: enable`、`application: applied`、bundle `deck-craft-studio@0.1.0`、warnings `[]` |
| Host | `Config.listConfigs` 可见 row `deck-craft-studio`；无 Config 字段（插件没有 Config schema） |
| Client | Inspect 的 `sidebar.right.pane.tab` occupants 出现 `registrant: deck-craft-studio`, `key: deck-craft-studio`, `active: true` |
| 图标 | SVG 独立渲染为可解码的 36×36 图（青绿幻灯片 + 橙色动效轨迹）；插件行内的最终视觉仍待登录后的 GUI 复核 |
| 未验证 | 当前 agent 浏览器打开 DSH GUI 报 “dsh web authentication required”，不能截图或点击实际面板；工作台交互由源码/组件测试与独立 smoke 覆盖，真实浏览器视觉仍需用户打开确认 |

旧 `dsh-ppt-maker` 的 bundle 已被设为 disabled（未卸载、未删文件），但宿主返回 `restart-required`：当前内存仍可能跑旧 12 工具。**需要重启 DSH 后**，新会话调用 `deck-craft-studio` 技能，才应看到 13 工具。用户级旧 `~/.dsh/skills/deck-craft` 保留不动；插件技能已用唯一名避开遮蔽。两个插件同时启用时工具名兼容但全局注册会冲突，因此迁移实际启用时需一次只启用一个；本插件没有任何对旧插件的 import 或依赖。

