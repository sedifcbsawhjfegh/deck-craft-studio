# PUA-CHECKPOINT · DeckCraft Studio

> 生成时间：2026-12-08 16:40（Asia/Shanghai）
> 用途：上下文压缩/会话交接后恢复用。恢复时先核对本文件的「事实」与「验收」，不继承未验证结论。

## 1. 目标

把 DeckCraft Studio 从「能用」推进到「动效与字体有可验证的高级感」：
- 轮盘=章节导航（不是抽奖/数据图/装饰）
- 字体在每一页都有层级，不靠单页样张
- 进度条标签/百分比/宽度单一数据源
- 全部结论要有 OOXML / MP4 / PDF 证据，不靠口头

## 2. 已完成（有证据）

### 2.1 范式与文档
- `docs/PLAN-motion-font-upgrade.md`：现状诊断 / 动效方案 / 字体方案 / 落地方式 / 验收标准；含「2026-12-08 最终覆盖」章节
- `skills/ppt-maker/reference/deckcraft/radial-chapter-wheel.md`：章节导航环范式（用途四分、几何、N 公式、image+cropShape、检查、降级、反模式、§1.1 动效三层）
- `skills/ppt-maker/reference/deckcraft/radial-chapter-wheel.json`：机器可读参数 + layers
- `skills/ppt-maker/reference/deckcraft/continuity-playbook.md`：顶部加了「轮盘不是连续性本身」交叉说明
- `skills/ppt-maker/SKILL.md`：章节轮盘定位 + 动效层级硬规则；工具表 15 个

### 2.2 动效三层模型（已固化）
| 层 | 负责 | 轮盘角色 |
| --- | --- | --- |
| 0 叙事合同 | 哪个对象跨页延续 | 章节结构 |
| 1 转场机制 | 同 elementId + Morph + 目标页无入场 | 章节导航环在此层 |
| 2 页内动效 | build / spin | 决策轮盘在此层，不能冒充层 1 |

### 2.3 代码
- `src/core/deckcraft/wheel-nav-recipe.ts`：`buildWheelNavRecipe` / `wheelNavRotation` / `annularSectorPath`（N=2–8、cover/section、image+cropShape、遮罩/hub/指针/渐变/标签）
- `src/tools/wheel-recipe.ts`：第 15 个工具 `ppt_wheel_recipe`（只读，返回 elements[]/ops[]/rotation/warnings）
- `tests/wheel-nav-recipe.test.ts`：9/9
- 工具计数已同步 15：`tests/tools-e2e.test.ts`、`tests/host-contract.test.ts`、`tests/host-bundle.test.ts`、README、SKILL、AGENTS

### 2.4 样张
- `D:\Projects\deckcraft-wheel-nav-final`：5 页主样板（图片扇段 + 共享遮罩 + hub + 竖线指针 + 渐变）
  - 导出 `export/轮盘章节导航-最终样板.pptx` 1,756,166B，SHA `809e0ed2…4fd96a`；PDF 470,999B；MP4 82s/3,267,454B
- `D:\Projects\deckcraft-wheel-nav-variants`：8 页 N=2/3/5/6 变体；`verify-variants.cjs` 8/8；PPTX 2,593,017B，SHA `debfabda…efde0ad`

### 2.5 实战（挑战杯答辩）
- `D:\Projects\deckcraft-challenge-cup-beautify`
  - `export/跨越转化鸿沟_挑战杯答辩_轮盘定稿版.pptx`：22 页 / 10,023,386B / SHA `216061B3…67FD5`
  - 同名 `.pdf` 3,751,883B；同名 `.mp4` 82.76s / 18,936,704B / 1280×720 / 2508 帧
  - `export/跨越转化鸿沟_挑战杯答辩_美化版.pptx`：17 页旧版（保留对照）
  - `轮盘定稿版说明.md`、`新旧对比说明.md`、`compare/`、`radial/`（可编辑工程）
  - 原稿未动：3,721,813B / `E0DDE3452C7E9FF1…` / LastWrite 2026-12-5 23:56:58

## 3. 已验证（可复现）

```text
主样板：ppt_check 通过（449 条，0 blocker）
         deck_font_contract 4 家族 / 7 字面，可嵌入 7，缺失 0
         deck_motion_audit PPTD+PPTX 均 pass，共享对 4，byObject 5
         verify-sample：1/4=25%=140/560px，2/4=50%=280/560px
         扇段 4 个 p:pic，center 240,270，rot 0/0/270，sameBox/sameRot true
         指针 off=334,246 ext=2×48 rot=0，p14:dur=1700
         verify-fonts：1104 字符，缺字 0，替换 0，PDF 四族精确
变体：verify-variants 8/8（rot 0/180、0/240、0/288、0/300）
定稿版：ppt_check 0 blocker；font contract 2 家族/4 面可嵌 0 缺；
         export postflight 22 页 0 error；motion audit pass（byObject 22、共享对 21）
         OOXML 逐页 rot：slide2–5=0°，6–9=300°，10–12=240°，13–15=180°，
         16–18=120°，19–21=60°，22=无（封面/结尾）
仓库：typecheck/build/check:mounts/check:pack/check:build 全过；
      全量 vitest 502 passed / 7 skipped
```

## 4. 已排除（不要重复尝试）

- **不能用 `shape + fill.type=image` 做可旋转扇段**：导出 `p:sp`，`a:xfrm rot` 丢失（导出名变 `rect N`）。必须 `elementType: image` + `cropShape: custom` → `p:pic` 保留 rot。
- **不能靠截屏抓 PowerPoint 放映窗口验证动画**：受 DPI/焦点/遮挡影响，会陷入反复试遮罩。改用 `CreateVideo` 出 MP4 + `ffmpeg -ss` 抽帧。
- **模板匹配测环旋转会混叠**：6 等分环转 60° 后与自身重合，匹配会报 0°。判旋转要么读 OOXML `a:xfrm rot`，要么用非等分/带标记的参照。
- **遮罩鬼影不能靠改第 N 版遮罩消除**：封面→A 约 0.6s 重影是 Morph 几何交叉淡化，当前引擎限制；已停止折腾，写入已知限制。
- **不要手改 `lib/index.js` / `lib/client.js`**：必须改 `src/`/`client/` 再 build。
- **不要给 `inject` 加 `llm`/`attachments`**：会让 apply 静默挂起。

## 5. 失败计数与等级

- 本任务内已确认的**子目标失败**：0（工具红/绿不计；终端失败观察不计）
- 当前压力等级：L0
- 说明：曾出现「截屏验证动画」绕行 40 分钟，属于方法错误，已由监督叫停并切换路径，不计入失败数

## 6. 锁定味道

- 风味：🟠 阿里味（用户未指定其它）
- 方法论：定目标→追过程→拿结果 + 复盘四步 + 揪头发
- 不写评分、不上传、不伪造执行

## 7. 已知限制（未解决，如实保留）

1. 封面→A 约 0.6s 遮罩重影
2. 相邻章照片色调相近时旋转观感偏弱（A→B、D→E）
3. WPS 未安装，不可验证
4. PDF/静态页是目标角度，不体现旋转
5. 定稿版 5172 条 warning：多为有意层叠 + 检查器对比度误判（只跟页面底色算，不识别上层色带）
6. 当前会话工具表仍是 14 个（宿主进程装的是旧 bundle）；`ppt_wheel_recipe` 需重启/安装新构建才进场

## 8. 下一阶段候选（按方案 P 级）

| 优先级 | 待办 | 状态 |
| --- | --- | --- |
| P0 | 字体 catalog + `fontRoles`（6 角色含规格） | 未做 |
| P0 | `deck_font_contract` 角色/逐字覆盖/替换检测 | 未做（当前只到家族级） |
| P0 | 进度条单一源 + 一致性校验（工具层） | 只在样张脚本层 |
| P0 | **`update_deck` op（改 `export.transitionMs`）** | 未做；目前只能手改 `deck.pptd` |
| P1 | 轮盘配方工具 `ppt_wheel_recipe` | **已完成** |
| P1 | Morph 旋转审计（轴心/角度） | 未做 |
| P1 | `motionProfile` / `motionBudgetMs` | 未做 |
| P2 | 章节级 `fontPlan`；`renderProbe`；WPS 样张；播片抽帧自动化 | 未做 |

## 9. 恢复时第一动作

1. 读 `docs/PLAN-motion-font-upgrade.md` 的「2026-12-08 最终覆盖」与 §4.4 优先级
2. `git -C D:\Projects\deck-craft-studio log --oneline -4`（应为 `19308c0` 起）
3. 核对第 3 节验收数字与仓库当前状态是否一致
4. 从 P0 第一项开工：**`update_deck` op**（最小、无外部依赖、解除「改转场必须手改文件」）
