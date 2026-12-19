# 安装 DeckCraft Studio

## 前置

- DeepSeek Harness Desktop `0.2.2-rc.5` 或兼容版本。
- Node.js ≥22.19.0、npm。
- Windows/macOS 的 `@deepseek-ai/libreoffice-kit` 原生包随依赖安装；首次安装约需下载 183 MB。
- 可选：Python **3.11+**，仅 SVG 整页轨（`ppt_svg`）需要。装好后在包根目录跑 `node scripts/prepare-vendor-env.mjs` 建环境（约 50 MB，默认源 `https://pypi.org/simple`，可用 `PIP_INDEX` 换镜像、`PYTHON` 指定解释器）。不装 Python 时其余 17 个工具照常可用，SVG 页会明确报 `SvgCompilerMissing`。
- 可选：Windows + PowerPoint，用于高保真实渲与放映视频导出；缺席时自动降级 LibreOffice 并如实告警。

## 安装

### npm（推荐，无需克隆仓库）

本插件已发布到 npm：[deck-craft-studio](https://www.npmjs.com/package/deck-craft-studio)。

- 对 DSH 说：「把 npm 包 deck-craft-studio 安装到 DSH 上并启用。」
- CLI 可管理的 profile：`dsh plugin add deck-craft-studio`。

`dsh plugin add` 只安装不构建；npm 包自带 `lib/index.js` 与 `lib/client.js` 产物。国内镜像（如 npmmirror）同步有延迟，刚发版后查不到时可等待几分钟，或安装时显式指定官方源 `https://registry.npmjs.org/`。

### DSH Desktop（当前实际方式）

DSH Desktop 的 `desktop` profile 由 Electron 应用独占，外部 `dsh plugin` CLI 会拒绝写入。请：

1. 打开 DSH → **Plugins → Add plugin**。
2. 选择本包目录（即含 `package.json` 的 `deck-craft-studio` 根目录）。
3. 重开页面或刷新 Client bundle，在新会话确认技能与工作台。

本次开发已用宿主 `plugin_manager install_bundle` 安装成功（`application: applied`）。`scripts/Install-DeckCraftStudio.ps1` 在遇到 `desktop` 时会打印上述入口并退出 2，不会伪造 CLI 安装成功。

### 非 Desktop profile / CLI 可管理环境

```powershell
npm ci
npm run build
pwsh -File .\scripts\Install-DeckCraftStudio.ps1 -Profile <profile>
```

也可在 DSH **Plugins → Add plugin** 中选本目录。安装只改目标 profile；不会改动或删除旧的 PPT Maker。

## 从 Git 获取

```powershell
git clone https://github.com/sedifcbsawhjfegh/deck-craft-studio.git
Set-Location deck-craft-studio
npm ci
npm run build
```

仓库公开于 GitHub，`main` 与 npm 发布版本同步；从源码安装适合想改代码的人，普通使用直接走上面的 npm 方式。

## 验证

1. 重开 DSH 页面（Client bundle 在页面加载时读取）。
2. 新会话确认技能目录有 **deck-craft-studio**；调用一次技能后应有 20 个工具：15 个 `ppt_*` + `deck_motion_audit` + `deck_storyboard` + `deck_font_contract` + `deck_visual_balance` + `deck_image_generate`。配图不需要预先配置：没有 AI 渠道时会用离线本地纹理；要配置豆包 CLI 或 API Key，可让 AI 先调 `deck_image_generate` 的 `action: "doctor"` / `"setup"`，安装或启动服务会在你确认后才执行，`doubao login` 由你本人完成。
   - 配置文件为 `$DSH_HOME/deck-craft-studio/config.json`，带 `schemaVersion: 1`；旧版无该字段的配置可直接读取并自动补齐默认值，无需手改。
   - 遇到配图异常时，可临时设置环境变量 `DECK_CRAFT_IMAGE_DEBUG=1` 后重开会话再调用；诊断日志追加到 `$DSH_HOME/deck-craft-studio/image-debug.log`，只记录阶段、耗时、状态码/错误类型和平台，不记录完整 API Key、带签名 URL 或完整提示词。排查完取消该变量即可停止写入。
3. 右侧栏出现 **DeckCraft 工作台**。
4. 运行独立实测：

```powershell
$env:TEMP = Join-Path $PWD '.artifacts\tmp'
$env:TMP=$env:TEMP
node .\scripts\smoke-isolated.mjs
```

## 迁移与共存

- 本包没有 `dsh-ppt-maker` 运行时依赖。卸载旧 PPT Maker 不影响本包的引擎、工作台和导出。
- 两个插件的 `ppt_*` 工具名兼容，但同一全局工具层不允许重复注册。实际迁移时一次只启用一个；推荐先禁用或卸载旧插件，再重启 DSH。
- 本次开发已把旧 `dsh-ppt-maker` bundle 设为 disabled，但宿主返回 `restart-required`；重启前内存里仍可能是旧工具。重启后新会话调用 **deck-craft-studio** 技能验证 20 工具。
- 插件技能注册名为 `deck-craft-studio`，与用户级旧 `deck-craft` 技能不同名，不会互相遮蔽；旧用户技能目录未被删除。但两者的触发描述都覆盖「PPT / 幻灯片 / 答辩 / 美化」，模型可能挑中旧的那个而拿到过期指引。**建议把旧的独立 `deck-craft` 技能停用或删除**（它在用户级技能目录 `~/.dsh/skills/deck-craft/`，不属于本包，卸载本插件不会动它）。
- 旧 PPTD 工程（schema 2）可由本插件打开；已有 PPTX 可先用 `ppt_import` 或 `ppt_patch`。

## 本机 LibreOffice TEMP 注意

若渲染/导出报 `SfxBaseModel::impl_store ... Access Code:7`，先把 `TEMP` 与 `TMP` 指向工作区内可写目录再启动 DSH：

```powershell
$env:TEMP = Join-Path $PWD '.artifacts\tmp'
$env:TMP=$env:TEMP
```

这是当前 Windows 宿主的环境限制，不是 PPTX 引擎逻辑错误；普通文件写入测试可通过，但 LibreOffice 子进程仍可能拒绝该目录。报告要求保留错误原文，禁止把此类失败伪装成成功。

## 卸载

在 DSH **Plugins** 中禁用或卸载 `deck-craft-studio`。本插件不删除用户工程文件和导出的 PPTX。
