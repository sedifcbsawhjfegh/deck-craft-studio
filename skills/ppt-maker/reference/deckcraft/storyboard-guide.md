# 连续性分镜助手（deck_storyboard）

`deck_motion_audit` 是阅卷：工程做完之后检查共享元素、`morph option="byObject"`、重复入场和 `p:timing`。`deck_storyboard` 是编剧：**还没写页的时候，就告诉你哪一页的哪个对象该和下一页共用同一个 `elementId`**。

它只读 PPTD 工程，不改 revision、不碰 QA 账本；每条建议都带理由、收益、风险和可直接落地的 patch 提示。

## 调用

```text
deck_storyboard { dir: "<PPTD 工程目录>" }
```

返回 `{ ok, input, pageCount, threadIds, pairs, summary, limitations }`。`pairs[i]` 是相邻页对，`decisions[]` 逐条给出判定。

## 四种判定

| verdict | 什么时候出现 | 建议动作 |
|---|---|---|
| `shared` | 两页已有同名元素，且主体一致 | 不动；若目标页给它加了入场动画，会升为 high 并提示移除 |
| `reuse` | 两页对象不同名，但判定为同一主体 | 把目标页 `elementId` 改成源页的名字 |
| `rename` | 两页同名，但主体已经变了 | 改成 `<原名>-p<目标页号>`，避免 Morph 把无关对象插值成残影 |
| `break` | 纯装饰，或上一页的轮盘在目标页消失 | 每页独立 id；轮盘消失会升为 high 提醒补回 |

## 判定依据（都可解释，不靠视觉猜）

1. **主体识别**
   - 文本：归一化后相等，或一方包含另一方且短/长长度比 ≥ 0.6。
   - 图片：直接 `src` 相同。
   - 轮盘：`elementId` / `shapeName` 命中 `wheel|dial|compass|gauge|rotor|ring`，或自定义路径的子路径数 ≥ 4。轮盘同名即视为同一零件的不同转角。
   - 其他形状与几何：`shapeName` 相同且 `bounds` 四项差都 < 1pt。
2. **角色划分**：`text`（文本元素或有文本）、`wheel`、`decor`（`elementId` 命中 `bg|background|veil|scrim|mask|dim|shade|gradient|glow|thread|rule|line|divider|foot|footer`，或 `elementType: line`）、`figure`。
3. **入场动画**：`fadeIn / flyIn / zoomIn / wipeIn / appear / scaleIn` 命中且目标页同名元素带入场 → 提示移除。这是 Morph 最常见的「有共享却看不见连续」成因。
4. **出血风险**：`allowOverflow: true` 的巨型对象复用时，要求两页几何和文本安全区一致，否则会压字；报告里明确写风险。
5. **贯穿线程**：`threadIds` 只列在至少 `max(2, 页数−1)` 个相邻对里持续复用的 id。它不等于「出现页数最多」——半途断开的对象不算贯穿。

## 落地顺序

1. 先看 `summary.highPriority`：这些是会造成实际事故的（同名不同物、目标页重复入场、轮盘断链）。
2. 再看 `threadIds`：这是全册该保持稳定名字的主角（轮盘、主图、贯穿标题）。
3. 按 `pairs[].decisions[].action` 用 `ppt_edit` 的 `update_element` 改 `elementId`，或删目标页的入场动画。
4. 导出后**必须**再跑 `deck_motion_audit pptx="<成品>"`。本助手只读设计源，不能证明成品的 Morph 成立。

## 已知边界

- 语义相近但字面完全不同的两段文字不会被认作同一主体。
- 装饰与正文的区分依赖 `elementId` 命名习惯；命名不规范时建议会偏。
- 不检查导出后的 OOXML。
- 不修改工程；`action.patch` 是提示，落地由调用方负责。

这四条也原样写在返回的 `limitations[]` 里，别把它们当成「以后会支持」。
