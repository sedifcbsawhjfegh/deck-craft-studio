# 工作台意图直达方案书（deck-intent）

状态：方案已定稿（2026-12-14 用户拍板），待执行。执行步骤见 [EXEC-workbench-intent.md](EXEC-workbench-intent.md)。

## 一句话目标

让用户在右侧栏工作台里「点选元素、拖个位置、画条路线」，一键把这些意图送进对话，由 AI 精确执行——取代现在「用文字描述改哪里、怎么改」的低效沟通。

## 背景与痛点

1. 改 PPT 的某个具体部分时，用户没有直观办法告诉 AI「改哪个元素」：只能靠文字描述位置和内容，容易指错。
2. 想要的动画效果（移动路线、位移变化）无法表达：语言描述路径几乎不可能准确。
3. 工作台目前只能改文字和看质检，不能把「用户的意图」结构化地交给模型。

## 用户已拍板的三个决定（2026-12-14）

1. **元素引用必须一键直发**进对话，不接受复制粘贴起步。
2. **拖拽只记录意图，不直接写工程**：工作台是「更直观地表达要做什么」的途径，执行交给 AI。
3. **动画先做 Morph 近似实验**；效果不行再试真正的路径动画（animMotion）。

## 宿主能力取证（契约层已核实）

取证来源：本机安装版宿主随包的客户端契约源码（包内路径，非开发机路径）：
`@deepseek-ai/dsh-client-ui-conversation/src/client/contract/input.ts`、`contract/draft-editor.ts`、`src/client/index.ts`。

- 客户端 cordis Context 上有公开服务 `ctx.conversation`（IConversation），含按会话解析的输入门面：`conversation.input.for(会话ctx)` → `SessionInput`。
- `SessionInput` 公开动作：`insertQuote(text, summary?)`（插入引用块：发送时原文以 Markdown 引用进消息，输入框显示可读摘要芯片）、`addReferences(ReferenceInsert[])`（插入结构化引用芯片）、`insertText` / `setDraft`、`submit(mode?, source?)`（直发）、`notify(level, text)`、`focus()`、`canInsertReferences()`。
- 契约明确：`InputActions` 这套动作「提供给每一个会话级槽位组件」。本工作台正是会话级槽位（`sidebar.right.pane.tab`），有权使用。
- `ReferenceInsert` 形状：`{source, ref, label, appearance?, clipboardText}`；`clipboardText` 即芯片展开后进入消息的文本。
- 忙时语义：提交进行中 `canInsertReferences()` 为 false；会话运行中发送的消息进入 next-turn 队列，不会丢。

**结论：一键直发有公开契约依据，不需要宿主改任何东西。** 取服务走 `ctx`（不新增 import），类型用本地结构化声明（沿用仓库现有 `*Like` 惯例），不碰客户端种子白名单。
**未核实部分（执行书阶段 0 实测）**：本工作台座位实际拿到动作的挂载方式（槽位 props 或 `ctx.conversation`）、自定义 source 芯片的序列化行为、忙时按钮体验。契约存在不等于挂载已验证，实测前不写「已支持」。

## 总体设计

### 意图条（工作台新增 UI）

选中元素后，舞台下方出现意图条：一行「想怎么改」输入框 + 「发给 AI」按钮 + 已攒意图列表（可逐条删除、「全部发送」）。

### 统一意图格式 deck-intent/v1

一条消息可携带多个意图，原文为 fenced JSON 块，模型侧按 SKILL.md 新增章节解析：

```json
{
  "v": "deck-intent/v1",
  "project": "<工程 key>",
  "size": [960, 540],
  "intents": [
    { "kind": "reference", "page": 3, "elementId": "title", "snapshot": { "bounds": [100, 200, 760, 80], "fontSize": 28 }, "note": "改竖排" },
    { "kind": "move", "page": 3, "elementId": "logo", "from": [800, 400, 100, 60], "to": [40, 40, 100, 60] },
    { "kind": "motion-path", "page": 4, "elementId": "dot", "points": [[100, 270], [480, 108], [860, 270]] }
  ]
}
```

**坐标口径（实施时纠正）**：初稿写「归一化页面坐标」，与规格 §1.2 不符——PPTD bounds 单位是 pt（1pt = 1px 逻辑）。意图坐标一律**与 PPTD 同系的 pt**，载荷带 `size`（deck 尺寸）供模型理解量级；模型拿到 bounds 可直接写 `ppt_edit`，零换算、零舍入误差。`snapshot` 只带与意图相关的现状字段（几何/字号/颜色/动画），不整页 dump。

### 第一层：元素引用 + 一键直发

1. 复用现有点击选中（`Stage` 已有 `setSelection([elementId])`）。
2. 「发给 AI」= `insertQuote(意图JSON原文, 摘要芯片)` → `insertText(用户填的意图句)` → `submit()`。一次点击，引用与意图同一条消息进场，AI 直接执行。
3. 意图句留空 = 发纯引用（模型回执确认收到，等下一条指令）。
4. 降级链（如实告警，不静默）：门面缺席 → 剪贴板 + toast 明示「本宿主版本不支持直发，已复制」；忙时 → `notify` 提示稍候重试或入队说明。降级是兜底不是默认，阶段 0 实测通过才上线直发。

### 第二层：拖拽记意图（AI 执行）

1. 选中元素出现拖拽手柄；拖动只画 ghost 预览，**不写工程**。
2. 松手生成 `move` 意图（from/to bounds）进意图列表；可攒多条、「全部发送」合成一条消息。
3. 持久化：扩展 `plugin/host/state-store.mjs`（插件自有状态文件）按会话+工程存意图，刷新页面不丢；**不碰工程固定结构**（deck.pptd/manifest/pages/media/.history 不变）。
4. 模型用现有 `ppt_edit` 执行，**不新增工具**（保持 19 个，维护契约名单不动）。

### 第三层：画路线 → Morph 近似实验

1. 选中元素后进入「画路线」模式：指针采样折线 → RDP 简化 → 归一化途经点，生成 `motion-path` 意图。
2. SKILL.md 教模型铺 Morph 链：相邻页共用 elementId、目标页禁入场动画（否则 `deck_motion_audit` 报 duplicate-entrance）、morph 转场；曲线用少量中间页逼近。
3. 实验验收：真实工程铺 3 页链，`ppt_render` 逐页出图与所画路线目视比对，结论写 STATUS.md。
4. **闸门**：实验结论交用户拍板。不行才进 3b（真 animMotion：只在导出后处理注入 OOXML，独立 spike，不改引擎）；3b 失败回退 Morph，不影响普通交付。

## 模型侧契约

`skills/ppt-maker/SKILL.md` 新增「deck-intent/v1」章节：识别 fenced 块 → 校验 project/page/elementId 存在 → 用 `ppt_edit` 执行 → 动效类跑 `deck_motion_audit` → `ppt_render` 回读核对 → 回执逐条报告 applied/skipped 及原因。质检通过不等于写入，回读是硬步骤。

## 不做的事

- 不新增/删除工具（19 个不变）；不改宿主；不把 llm/attachments 加进 inject。
- 拖拽不直接写工程（用户决定）。
- 一期不做真路径动画、不做粒子/3D。
- 不做跨会话意图共享（意图按会话隔离，沿用 per-session store）。

## 风险与已知限制

- 宿主门面随版本变化：特征检测 + 降级告警；阶段 0 与每次宿主升级后复核。
- Morph 近似是「看着是那个意思」，不是真路径动画；曲率大的路线逼近误差明显，实验量化后再承诺。
- 忙时直发进 next-turn 队列：用户需知道消息排在当前回合之后。
- 意图持久化在插件状态文件：卸载插件即清，属预期。

## 验收口径

六步验收全过 + `build:preview` 重出预览 + 视觉双链（工作台 DOM 与 PPTX→PDF→PDFium 渲染图）一致；细节与分期闸门见执行书。