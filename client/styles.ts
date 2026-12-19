/**
 * 面板样式：全部走 DSH 主题 token（浅色 / 深色自动跟随），不写死颜色、圆角、字号。
 *
 * 设计语言基准 = 桌面端 0.3.0 的 `@deepseek-ai/dsh-client-ui-theme` + `ui-primitives`：
 *   - 圆角只用 4 / 8 / 12 / 16（`--dsw-radius-xs/sm/md/lg`），控件高度 28（紧凑）/ 32；
 *   - 字号只用 11 / 12 / 13 / 14 四档，行高 14 / 18 / 20 / 22，面板基字号跟随
 *     `--dsh-content-font-size-secondary`（13px）；
 *   - 分隔线一律 0.5px 发丝线（`--dsh-hairline-width`）+ `--dsw-alias-border-l3`；
 *   - 焦点环走宿主 `--dsw-focus-ring-*`，hover 一律 `@media (hover: hover)` 门控，
 *     禁用态 opacity .4 + not-allowed，按下态用 `--dsw-alias-interactive-bg-active`；
 *   - 浮层用 MenuSurface 同款（毛玻璃 `--dsw-menu-surface-fill` + `--dsw-elevation-prominent`）；
 *   - 画布底色用文档预览同款 `--dsw-alias-bg-document-preview`，页片阴影用 `--dsw-elevation-prominent`。
 *
 * 别用旧名 token（`--dsw-text-secondary` 之类）——当前 DSH 里一个都不存在，
 * 写 var(--x, #666) 会在深色主题下退化成硬编码浅色，出现白块。
 *
 * 注释里**别出现反引号字符**——它会把模板字符串提前闭合，`tsc` 报 TS1005。
 */

export const STYLE_TAG_ID = 'deck-craft-studio/panel.css'

export const CSS = `
/* ── 0. token 层：宿主的 --dsw-* 映射成面板内好用的短名（都带兜底，老宿主也不白块）── */
.ppt-root{
  --ppt-bg:var(--dsw-alias-bg-base);
  --ppt-bg-raised:var(--dsw-alias-bg-layer-1);
  --ppt-bg-float:var(--dsw-alias-bg-layer-2);
  --ppt-bg-stage:var(--dsw-alias-bg-document-preview);
  --ppt-bg-skeleton:var(--dsw-alias-bg-skeleton);
  --ppt-ink:var(--dsw-alias-label-primary);
  --ppt-ink-2:var(--dsw-alias-label-secondary);
  --ppt-ink-3:var(--dsw-alias-label-tertiary);
  --ppt-ink-4:var(--dsw-alias-label-caption);
  --ppt-ink-on-solid:var(--dsw-alias-label-primary-foreground);
  --ppt-line-1:var(--dsw-alias-border-l1);
  --ppt-line-2:var(--dsw-alias-border-l2);
  --ppt-line-3:var(--dsw-alias-border-l3);
  --ppt-line-4:var(--dsw-alias-border-l4);
  --ppt-hover:var(--dsw-alias-interactive-bg-hover);
  --ppt-active:var(--dsw-alias-interactive-bg-active);
  --ppt-hover-accent:var(--dsw-alias-interactive-bg-hover-accent);
  --ppt-accent:var(--dsw-alias-state-business-primary);
  --ppt-ok:var(--dsw-alias-state-success-primary);
  --ppt-warn:var(--dsw-alias-state-warn-primary);
  --ppt-err:var(--dsw-alias-state-error-primary);
  --ppt-solid:var(--dsw-alias-button-primary-fill);
  --ppt-solid-hover:var(--dsw-alias-button-primary-hover);
  --ppt-menu-fill:var(--dsw-menu-surface-fill,var(--dsw-alias-bg-layer-2));
  --ppt-menu-blur:var(--dsw-menu-backdrop-filter,none);
  --ppt-r-xs:var(--dsw-radius-xs,4px);
  --ppt-r-sm:var(--dsw-radius-sm,8px);
  --ppt-r-md:var(--dsw-radius-md,12px);
  --ppt-r-lg:var(--dsw-radius-lg,16px);
  --ppt-shadow-1:var(--dsw-shadow-lv1);
  --ppt-elev:var(--dsw-elevation-prominent);
  --ppt-elev-soft:var(--dsw-elevation-soft);
  --ppt-ease:var(--ds-ease-in-out,cubic-bezier(.4,0,.2,1));
  --ppt-dur:var(--ds-transition-duration,.2s);
  --ppt-dur-fast:var(--ds-transition-duration-fast,.1s);
  --ppt-hairline:var(--dsh-hairline-width,.5px);
  --ppt-h:28px;
  --ppt-fs-11:11px;--ppt-lh-11:14px;
  --ppt-fs-12:12px;--ppt-lh-12:18px;
  --ppt-fs-13:13px;--ppt-lh-13:20px;
  --ppt-fs-14:14px;--ppt-lh-14:22px;
  --ppt-mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;

  display:flex;flex-direction:column;height:100%;min-height:0;
  color:var(--ppt-ink);background:var(--ppt-bg);
  font-size:var(--dsh-content-font-size-secondary,13px);line-height:1.5;
  -webkit-font-smoothing:antialiased;
}
.ppt-root *{box-sizing:border-box}
.ppt-root p{margin:0}
/* 焦点环直接吃宿主的两个变量（不在这层再起别名）：宿主在 pointer 模态下会把
   --dsw-focus-ring-color 置成 transparent 来抑制非输入控件的环，别名会把它挡掉。 */
.ppt-root :focus-visible{
  outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));
  outline-offset:2px;
}
.ppt-spacer{flex:1 1 auto;min-width:0}

/* ── 1. 按钮（对齐 DSH Button 紧凑档：28px / 圆角 8 / 12px 字 / gap 4）── */
.ppt-btn{
  display:inline-flex;align-items:center;justify-content:center;gap:4px;flex:none;
  height:var(--ppt-h);padding:0 10px;
  font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);
  color:var(--ppt-ink);background:transparent;border:0;border-radius:var(--ppt-r-sm);
  cursor:pointer;white-space:nowrap;
  transition:background-color var(--ppt-dur-fast) var(--ppt-ease),color var(--ppt-dur-fast) var(--ppt-ease);
}
.ppt-btn svg{flex:none;width:15px;height:15px}
@media (hover:hover){ .ppt-btn:hover:not(:disabled){background:var(--ppt-hover)} }
.ppt-btn:active:not(:disabled){background:var(--ppt-active)}
.ppt-btn:disabled{opacity:.4;cursor:not-allowed}
.ppt-btn-on,.ppt-btn-on:hover:not(:disabled){background:var(--ppt-hover);color:var(--ppt-ink)}
.ppt-btn-primary{background:var(--ppt-solid);color:var(--ppt-ink-on-solid)}
@media (hover:hover){ .ppt-btn-primary:hover:not(:disabled){background:var(--ppt-solid-hover)} }
.ppt-btn-primary:active:not(:disabled){background:var(--ppt-solid-hover)}
.ppt-btn-outline{box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-3)}

/* ── 2. 图标钮（对齐右侧栏工具钮：28×28 / 15px 字形 / 圆角 8 / 次级墨色）── */
.ppt-iconbtn{
  display:inline-flex;align-items:center;justify-content:center;flex:none;
  width:var(--ppt-h);height:var(--ppt-h);padding:0;
  color:var(--ppt-ink-2);background:transparent;border:0;border-radius:var(--ppt-r-sm);
  cursor:pointer;
  transition:background-color var(--ppt-dur-fast) var(--ppt-ease),color var(--ppt-dur-fast) var(--ppt-ease);
}
.ppt-iconbtn svg{width:15px;height:15px}
@media (hover:hover){ .ppt-iconbtn:hover:not(:disabled){color:var(--ppt-ink);background:var(--ppt-hover)} }
.ppt-iconbtn:active:not(:disabled){background:var(--ppt-active)}
.ppt-iconbtn:disabled{opacity:.4;cursor:not-allowed}
.ppt-iconbtn[data-on="true"]{color:var(--ppt-ink);background:var(--ppt-hover)}
.ppt-iconbtn-sm{width:22px;height:22px;border-radius:var(--ppt-r-xs)}
.ppt-iconbtn-sm svg{width:13px;height:13px}

/* ── 3. 徽标与状态点（对齐 DSH Tag：胶囊 / 1px 8px / 11px / 500）── */
.ppt-tag{
  display:inline-flex;align-items:center;gap:4px;flex:none;
  height:18px;padding:0 8px;border-radius:999px;
  font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);font-weight:500;white-space:nowrap;
  color:var(--ppt-ink-2);background:var(--ppt-hover);
}
.ppt-tag[data-tone="solid"]{color:var(--ppt-ink-on-solid);background:var(--ppt-solid)}
.ppt-tag[data-tone="ok"]{color:var(--ppt-ok);background:color-mix(in srgb,var(--ppt-ok) 12%,transparent)}
.ppt-tag[data-tone="warn"]{color:var(--ppt-warn);background:color-mix(in srgb,var(--ppt-warn) 14%,transparent)}
.ppt-tag[data-tone="err"]{color:var(--ppt-err);background:color-mix(in srgb,var(--ppt-err) 12%,transparent)}
.ppt-tag[data-tone="accent"]{color:var(--ppt-accent);background:var(--ppt-hover-accent)}
.ppt-dot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--ppt-ink-4)}
.ppt-dot[data-kind="ok"]{background:var(--ppt-ok)}
.ppt-dot[data-kind="warn"]{background:var(--ppt-warn)}
.ppt-dot[data-kind="err"]{background:var(--ppt-err)}
.ppt-dot[data-kind="accent"]{background:var(--ppt-accent)}

/* ── 4. 表单字段（对齐 DSH Input：0.5px l4 边 / 聚焦品牌蓝边 + 柔环）── */
.ppt-field,
.ppt-intentbar-input,
.ppt-inspector input[type='text'],
.ppt-inspector input[type='number'],
.ppt-inspector select,
.ppt-inspector textarea{
  width:100%;min-width:0;height:var(--ppt-h);padding:0 8px;
  font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);
  color:var(--ppt-ink);background:var(--ppt-bg-raised);
  border:var(--ppt-hairline) solid var(--ppt-line-4);border-radius:var(--ppt-r-sm);
  outline:none;
  transition:border-color var(--ppt-dur-fast) var(--ppt-ease),box-shadow var(--ppt-dur-fast) var(--ppt-ease);
}
.ppt-inspector textarea{height:auto;min-height:64px;padding:6px 8px;line-height:var(--ppt-lh-13);resize:vertical}
.ppt-field::placeholder,.ppt-intentbar-input::placeholder{color:var(--ppt-ink-4)}
.ppt-field:focus,.ppt-intentbar-input:focus,
.ppt-inspector input[type='text']:focus,
.ppt-inspector input[type='number']:focus,
.ppt-inspector select:focus,
.ppt-inspector textarea:focus{
  outline:none;border-color:var(--ppt-accent);box-shadow:0 0 0 3px var(--ppt-hover-accent);
}

/* ── 5. 浮层菜单（对齐 MenuSurface：毛玻璃 + 16 圆角 + prominent 阴影）── */
.ppt-menu{
  background:var(--ppt-menu-fill);
  -webkit-backdrop-filter:var(--ppt-menu-blur);
  backdrop-filter:var(--ppt-menu-blur);
  border-radius:var(--ppt-r-lg);
  box-shadow:var(--ppt-elev);
  padding:4px;
}
.ppt-menu-item{
  display:flex;align-items:center;gap:8px;width:100%;
  height:var(--ppt-h);padding:0 8px;
  font-size:var(--ppt-fs-13);line-height:var(--ppt-lh-13);color:var(--ppt-ink);
  background:transparent;border:0;border-radius:var(--ppt-r-sm);cursor:pointer;text-align:left;
}
@media (hover:hover){ .ppt-menu-item:hover:not(:disabled){background:var(--ppt-hover)} }
.ppt-menu-item:active:not(:disabled){background:var(--ppt-active)}
.ppt-menu-item:disabled{opacity:.4;cursor:not-allowed}
.ppt-menu-sep{height:var(--ppt-hairline);margin:4px 6px;background:var(--ppt-line-2)}
.ppt-menu-note{padding:6px 8px;font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-2)}

/* ── 6. 结果面板（质检 / 动效 / 诊断共用）── */
.ppt-sheet{
  flex:none;display:flex;flex-direction:column;min-height:0;max-height:220px;
  background:var(--ppt-bg-raised);
  border-bottom:var(--ppt-hairline) solid var(--ppt-line-3);
}
.ppt-sheet-head{
  display:flex;align-items:center;gap:8px;flex:none;
  height:36px;padding:0 6px 0 12px;
  border-bottom:var(--ppt-hairline) solid var(--ppt-line-3);
}
.ppt-sheet-title{font-size:var(--ppt-fs-13);line-height:var(--ppt-lh-13);font-weight:500;color:var(--ppt-ink);white-space:nowrap}
.ppt-sheet-meta{
  min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-3);
}
.ppt-sheet-list{margin:0;padding:4px;list-style:none;overflow-y:auto;display:flex;flex-direction:column;gap:2px}
.ppt-sheet-item{display:flex;gap:8px;padding:6px 8px;border-radius:var(--ppt-r-sm)}
.ppt-sheet-item>.ppt-dot{margin-top:6px}
.ppt-sheet-item-body{display:flex;flex-direction:column;gap:2px;min-width:0}
.ppt-sheet-item-title{font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);font-weight:500;color:var(--ppt-ink)}
.ppt-sheet-item-desc{font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-2);overflow-wrap:anywhere}
.ppt-sheet-item-sug{font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3);overflow-wrap:anywhere}
.ppt-sheet-note{margin:0;padding:6px 12px 8px;font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3)}

/* ── 7. 横幅（冲突 / 外部修改 / 错误）── */
/* 窄栏下按钮整块换到第二行（右对齐），正文永远拿得到整行宽度——不靠视口媒体查询，
   面板宽度由宿主侧栏拖拽决定，视口宽度在这里没有参考价值。 */
.ppt-banner{
  display:flex;align-items:center;gap:8px;flex:none;flex-wrap:wrap;
  padding:8px 12px;
  font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink);
  background:var(--ppt-bg-raised);
  border-bottom:var(--ppt-hairline) solid var(--ppt-line-3);
}
.ppt-banner-text{flex:1 1 320px;min-width:0}
.ppt-banner-actions{display:flex;align-items:center;gap:4px;flex:none;margin-left:auto}

/* ── 8. 顶栏（对齐原生面板头：38px / 0.5px 分隔 / 图标钮 + 一个主按钮）── */
.ppt-head{
  display:flex;align-items:center;gap:4px;flex:none;
  height:38px;padding:0 6px 0 12px;
  border-bottom:var(--ppt-hairline) solid var(--ppt-line-3);
}
.ppt-head-title{display:flex;align-items:center;gap:6px;min-width:0;flex:0 1 auto}
.ppt-head-name{
  min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  font-size:var(--ppt-fs-13);line-height:var(--ppt-lh-13);font-weight:500;color:var(--ppt-ink);
}
.ppt-head-meta{display:flex;align-items:center;gap:6px;flex:none}
.ppt-head-tools{display:flex;align-items:center;gap:2px;flex:none}

/* ── 9. 三栏骨架 ── */
.ppt-workbench{display:flex;flex:1 1 auto;min-height:0;position:relative}
.ppt-center{display:flex;flex-direction:column;flex:1 1 auto;min-width:0;min-height:0}
.ppt-rail{display:flex;flex:none;min-height:0;position:relative}
.ppt-rail-left{border-right:var(--ppt-hairline) solid var(--ppt-line-3)}
.ppt-rail-right{border-left:var(--ppt-hairline) solid var(--ppt-line-3)}
.ppt-rail-handle{
  flex:none;width:16px;padding:0;border:0;cursor:pointer;
  background:transparent;color:var(--ppt-ink-3);
  display:flex;align-items:center;justify-content:center;
  border-right:var(--ppt-hairline) solid var(--ppt-line-3);
}
.ppt-rail-handle-glyph{
  display:flex;align-items:center;justify-content:center;
  width:14px;height:40px;border-radius:var(--ppt-r-sm);
  transition:background-color var(--ppt-dur-fast) var(--ppt-ease),color var(--ppt-dur-fast) var(--ppt-ease);
}
@media (hover:hover){
  .ppt-rail-handle:hover{color:var(--ppt-ink)}
  .ppt-rail-handle:hover .ppt-rail-handle-glyph{background:var(--ppt-hover)}
}

/* ── 10. 缩略图栏 ── */
.ppt-thumbs{
  width:112px;flex:none;display:flex;flex-direction:column;gap:6px;
  padding:8px 6px;overflow-y:auto;scrollbar-gutter:stable;
}
.ppt-thumbs-head{display:flex;align-items:center;gap:4px;flex:none}
.ppt-thumbs-head>.ppt-btn{flex:1 1 auto;min-width:0}
.ppt-thumbs-empty{padding:4px 2px;font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3)}
.ppt-thumblist{display:flex;flex-direction:column;gap:2px}
.ppt-thumbrow{position:relative;display:flex;flex-direction:column;padding:2px;border-radius:var(--ppt-r-sm)}
.ppt-thumbrow-dragging{opacity:.4}
@media (hover:hover){ .ppt-thumbrow:hover{background:var(--ppt-hover)} }
.ppt-thumbrow-on{background:var(--ppt-active)}
.ppt-thumb{
  display:block;position:relative;width:100%;padding:0;
  aspect-ratio:16/9;overflow:hidden;cursor:pointer;
  background:var(--ppt-bg-raised);
  border:var(--ppt-hairline) solid var(--ppt-line-2);border-radius:var(--ppt-r-xs);
  transition:border-color var(--ppt-dur-fast) var(--ppt-ease),box-shadow var(--ppt-dur-fast) var(--ppt-ease);
}
.ppt-thumbrow-on .ppt-thumb{border-color:var(--ppt-accent);box-shadow:0 0 0 1.5px var(--ppt-accent)}
.ppt-thumb-num{
  position:absolute;left:4px;bottom:4px;z-index:2;
  min-width:16px;height:16px;padding:0 4px;border-radius:var(--ppt-r-xs);
  display:inline-flex;align-items:center;justify-content:center;
  font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);
  color:var(--ppt-ink-2);background:var(--ppt-bg-float);
  box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-2);
}
.ppt-thumb-actions{
  position:absolute;top:4px;right:4px;z-index:2;display:flex;gap:2px;
  opacity:0;transition:opacity var(--ppt-dur-fast) var(--ppt-ease);
}
/* 复制 / 删除只在 hover 或键盘聚焦时浮出；触屏没有 hover，直接常驻（否则是不可见的可点区域） */
@media (hover:hover){ .ppt-thumbrow:hover .ppt-thumb-actions{opacity:1} }
.ppt-thumbrow:focus-within .ppt-thumb-actions{opacity:1}
@media (hover:none){ .ppt-thumb-actions{opacity:1} }
.ppt-thumb-action{
  width:22px;height:22px;padding:0;border:0;border-radius:var(--ppt-r-xs);
  display:inline-flex;align-items:center;justify-content:center;
  color:var(--ppt-ink-2);background:var(--ppt-bg-float);cursor:pointer;
  box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-2),var(--ppt-shadow-1);
  transition:color var(--ppt-dur-fast) var(--ppt-ease),background-color var(--ppt-dur-fast) var(--ppt-ease);
}
.ppt-thumb-action svg{width:13px;height:13px}
@media (hover:hover){ .ppt-thumb-action:hover:not(:disabled){color:var(--ppt-ink);background:var(--ppt-bg-raised)} }
.ppt-thumb-action:disabled{opacity:.4;cursor:not-allowed}
.ppt-thumb-gap{height:4px;margin:0 2px;border-radius:var(--ppt-r-xs);transition:background-color var(--ppt-dur-fast) var(--ppt-ease)}
.ppt-thumb-gap-over{background:var(--ppt-accent)}
.ppt-thumb-preview-placeholder{
  position:relative;width:100%;height:100%;
  display:flex;align-items:center;justify-content:center;
  color:var(--ppt-ink-3);font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);
}
.ppt-thumb-skeleton{position:absolute;inset:0;background:var(--ppt-bg-skeleton);animation:ppt-pulse 1.4s var(--ppt-ease) infinite}
.ppt-thumb-label{position:relative;z-index:1}

/* ── 11. 画布（对齐原生文档预览：stage 底色 + prominent 阴影）── */
.ppt-stage{
  flex:1 1 auto;min-width:0;min-height:0;
  display:flex;align-items:center;justify-content:center;
  padding:16px;background:var(--ppt-bg-stage);
}
.ppt-stage-empty{width:100%;height:100%}
.ppt-stage-pptd{width:100%;height:100%}
.ppt-stage .pptd-canvas{box-shadow:var(--ppt-elev)}

/* ── 12. PptdView（DOM 直渲画布）── */
.pptd-viewport{position:relative;width:100%;height:100%;overflow:hidden}
/* 逻辑画布：固定 pt 尺寸，以左上角为原点 translate + scale。
   排版基线 reset：规格默认 18pt/MiSans/单倍行距；不 reset 会继承面板 UI 的字号与字体族。 */
.pptd-canvas{
  position:absolute;left:0;top:0;transform-origin:0 0;box-sizing:border-box;
  font-size:18px;line-height:1.2;font-family:MiSans,sans-serif;color:#1A1A1A;
  text-align:left;font-weight:normal;font-style:normal;letter-spacing:normal;
  text-transform:none;text-indent:0;white-space:normal;word-spacing:normal;
}
.ppt-thumb-pptd{width:100%;height:100%;pointer-events:none}
.pptd-text{overflow:hidden;box-sizing:border-box}
.pptd-text p{margin:0}
.pptd-text a{color:#0563C1;text-decoration:underline}
.pptd-text-gradient *{color:transparent !important}
.pptd-shape,.pptd-image,.pptd-line{box-sizing:border-box}

/* ── 13. 选择层（画布内 pt 坐标，随 canvas scale）── */
.ppt-overlay{position:absolute;inset:0;pointer-events:none}
.ppt-overlay-active{pointer-events:auto;cursor:default}
.ppt-element{
  position:absolute;pointer-events:auto;cursor:pointer;box-sizing:border-box;
  border:1px solid transparent;border-radius:2px;
  transition:border-color var(--ppt-dur-fast) var(--ppt-ease),background-color var(--ppt-dur-fast) var(--ppt-ease);
}
@media (hover:hover){
  .ppt-element:hover{border-color:var(--ppt-accent);background:var(--ppt-hover-accent)}
}
.ppt-element-on,.ppt-element-on:hover{border:1.5px solid var(--ppt-accent);background:transparent}
.ppt-element-on:focus-visible{outline:none}
.ppt-element-text{cursor:text}
.ppt-element-draggable{cursor:move;touch-action:none}
.ppt-element-intent{
  position:absolute;top:-24px;right:0;
  height:20px;padding:0 8px;
  display:inline-flex;align-items:center;
  font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);white-space:nowrap;cursor:pointer;
  color:var(--ppt-ink);background:var(--ppt-bg-float);
  border:0;border-radius:999px;
  box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-2),var(--ppt-shadow-1);
}
@media (hover:hover){ .ppt-element-intent:hover{background:var(--ppt-bg-raised)} }
.ppt-element-path{right:auto;left:0;cursor:crosshair}

/* 画路线层：透明 SVG 盖在画布上，仅激活时收指针事件 */
.ppt-pathdraw{position:absolute;inset:0;pointer-events:none;overflow:visible}
.ppt-pathdraw-active{pointer-events:auto;cursor:crosshair;touch-action:none}
.ppt-pathdraw-live{fill:none;stroke:var(--ppt-accent);stroke-width:2;stroke-dasharray:6 4;pointer-events:none}
.ppt-pathdraw-recorded{fill:none;stroke:var(--ppt-accent);stroke-width:2;pointer-events:none;opacity:.75}
.ppt-pathdraw-dot{fill:var(--ppt-accent);pointer-events:none}
.ppt-pathdraw-hint{
  position:absolute;left:50%;top:8px;transform:translateX(-50%);
  padding:4px 10px;border-radius:999px;white-space:nowrap;pointer-events:none;
  font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);
  color:var(--ppt-ink);background:var(--ppt-bg-float);
  box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-2),var(--ppt-shadow-1);
}

/* 就地编辑器（盖在 Stage 上，bounds 与元素对齐） */
.ppt-textedit{
  position:absolute;z-index:10;display:flex;
  padding:2px;margin:0;
  border:1.5px solid var(--ppt-accent);border-radius:var(--ppt-r-xs);
  background:var(--ppt-bg-raised);color:var(--ppt-ink);font:inherit;outline:none;
  box-shadow:var(--ppt-elev);white-space:pre-wrap;overflow:hidden;
}

/* ── 14. 意图条 ── */
.ppt-intentbar{
  flex:none;display:flex;flex-direction:column;gap:6px;
  padding:8px 12px;background:var(--ppt-bg);
  border-top:var(--ppt-hairline) solid var(--ppt-line-3);
}
.ppt-intentbar-row{display:flex;align-items:center;gap:6px;min-width:0}
.ppt-intentbar-target{
  flex:none;max-width:132px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-3);
}
.ppt-intentbar-input{flex:1 1 0;width:auto}
.ppt-intentbar-list{flex-wrap:wrap;gap:4px}
.ppt-intent-chip{
  display:inline-flex;align-items:center;gap:2px;max-width:240px;
  height:22px;padding:0 2px 0 8px;border-radius:999px;
  font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);
  color:var(--ppt-ink);background:var(--ppt-bg-raised);
  box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-2);
}
.ppt-intent-chip-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ppt-intent-chip-x{
  flex:none;width:18px;height:18px;padding:0;border:0;border-radius:50%;
  display:inline-flex;align-items:center;justify-content:center;
  background:transparent;color:var(--ppt-ink-3);cursor:pointer;
  transition:color var(--ppt-dur-fast) var(--ppt-ease),background-color var(--ppt-dur-fast) var(--ppt-ease);
}
.ppt-intent-chip-x svg{width:11px;height:11px}
@media (hover:hover){ .ppt-intent-chip-x:hover{color:var(--ppt-err);background:var(--ppt-hover)} }

/* ── 15. 属性面板 ── */
.ppt-inspector{
  width:196px;flex:none;display:flex;flex-direction:column;gap:10px;
  padding:10px;overflow-y:auto;scrollbar-gutter:stable;
}
.ppt-inspector-head{display:flex;align-items:center;gap:6px;min-width:0}
.ppt-inspector-id{
  flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  font-family:var(--ppt-mono);font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink);
}
.ppt-inspector-empty{margin:0;font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-3)}
.ppt-inspector-row{display:flex;flex-direction:column;gap:4px;min-width:0}
.ppt-inspector-label,
.ppt-inspector-row>span:first-child{
  font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-2);
}
.ppt-inspector-labelrow{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
.ppt-inspector-modes{display:inline-flex;gap:2px;padding:2px;border-radius:var(--ppt-r-sm);background:var(--ppt-hover)}
.ppt-btn-mode{height:22px;padding:0 8px;border-radius:var(--ppt-r-xs);font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-2)}
.ppt-btn-mode.ppt-btn-on{background:var(--ppt-bg);color:var(--ppt-ink);box-shadow:var(--ppt-shadow-1)}
.ppt-inspector-actions{display:inline-flex;gap:2px}
.ppt-inspector-actions .ppt-btn{
  height:22px;padding:0 6px;font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);
  box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-3);
}
.ppt-inspector-swatches{display:flex;flex-wrap:wrap;gap:4px}
.ppt-inspector-swatch{
  width:20px;height:20px;padding:0;border:0;border-radius:var(--ppt-r-xs);cursor:pointer;
  box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-3);
  transition:box-shadow var(--ppt-dur-fast) var(--ppt-ease);
}
@media (hover:hover){
  .ppt-inspector-swatch:hover{box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-4),0 0 0 2px var(--ppt-hover)}
}
.ppt-inspector-swatch-on,.ppt-inspector-swatch-on:hover{box-shadow:0 0 0 1.5px var(--ppt-accent)}
.ppt-inspector-color{
  width:28px;height:28px;padding:0;border:0;border-radius:var(--ppt-r-xs);cursor:pointer;background:transparent;
  box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-3);
}
.ppt-inspector-ref{font-family:var(--ppt-mono);font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3)}
.ppt-inspector-hint{
  display:flex;align-items:flex-start;gap:4px;
  font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3);
}
.ppt-inspector-hint svg{flex:none;margin-top:2px}
.ppt-inspector-pair{display:flex;gap:4px}
.ppt-inspector-pair>*{flex:1 1 0;min-width:0;width:auto}
.ppt-inspector-bounds{display:grid;grid-template-columns:1fr 1fr;gap:4px}
.ppt-inspector-bounds label{display:flex;align-items:center;gap:4px;min-width:0}
.ppt-inspector-bounds label>span{flex:none;width:10px;font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3)}
.ppt-inspector-bounds input{flex:1 1 auto;min-width:0}
.ppt-inspector-table{display:grid;gap:3px}
.ppt-inspector-table input{
  width:100%;min-width:0;height:26px;padding:0 6px;
  font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink);
  background:var(--ppt-bg-raised);border:var(--ppt-hairline) solid var(--ppt-line-4);border-radius:var(--ppt-r-xs);
  outline:none;
}
.ppt-inspector-table input:focus{border-color:var(--ppt-accent);box-shadow:0 0 0 3px var(--ppt-hover-accent)}
.ppt-inspector input[type='file']{font-size:var(--ppt-fs-11);color:var(--ppt-ink-3)}
.ppt-inspector input[type='file']::file-selector-button{
  height:24px;margin-right:6px;padding:0 8px;
  font:inherit;font-size:var(--ppt-fs-11);color:var(--ppt-ink);
  background:transparent;border:0;border-radius:var(--ppt-r-xs);cursor:pointer;
  box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-3);
}

/* ── 16. 页脚状态条 ── */
.ppt-statusbar{
  display:flex;align-items:center;gap:6px;flex:none;
  height:24px;padding:0 6px 0 12px;
  font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-3);
  background:var(--ppt-bg);
  border-top:var(--ppt-hairline) solid var(--ppt-line-3);
}
.ppt-statusbar-text{flex:1 1 auto;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.ppt-statusbar[data-kind="error"]{color:var(--ppt-err)}
/* 错误提示的关闭钮：18px，比顶栏图标钮小一档，跟着状态条的 24px 行高走 */
.ppt-statusbar-close{flex:none;width:18px;height:18px;color:var(--ppt-ink-3)}
.ppt-openwith{position:relative;flex:none;display:inline-flex}
.ppt-openwith-btn{height:20px;padding:0 6px;font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-2)}
.ppt-openwith-menu{
  position:absolute;right:0;bottom:calc(100% + 6px);z-index:40;
  min-width:220px;max-height:320px;overflow-y:auto;display:flex;flex-direction:column;
}
.ppt-openwith-icon{
  width:16px;height:16px;flex:none;object-fit:contain;
  display:inline-flex;align-items:center;justify-content:center;color:var(--ppt-ink-2);
}
.ppt-openwith-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ppt-openwith-default{font-style:normal;color:var(--ppt-ink-3)}

/* ── 17. 版本历史抽屉 ── */
.ppt-history{
  position:absolute;top:0;right:0;bottom:0;width:320px;z-index:20;
  display:flex;flex-direction:column;min-height:0;
  background:var(--ppt-bg);
  border-left:var(--ppt-hairline) solid var(--ppt-line-3);
  box-shadow:var(--ppt-elev);
}
.ppt-history:focus{outline:none}
.ppt-history-head{
  display:flex;align-items:center;gap:8px;flex:none;
  height:38px;padding:0 6px 0 12px;
  border-bottom:var(--ppt-hairline) solid var(--ppt-line-3);
}
.ppt-history-title{font-size:var(--ppt-fs-13);line-height:var(--ppt-lh-13);font-weight:500;color:var(--ppt-ink)}
.ppt-history-head-meta{font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-3)}
.ppt-history-error{
  flex:none;display:flex;align-items:flex-start;gap:8px;
  padding:8px 12px;font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-err);
  border-bottom:var(--ppt-hairline) solid var(--ppt-line-3);
}
.ppt-history-hint{flex:none;padding:10px 12px;font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-3)}
.ppt-history-preview{
  flex:none;display:flex;flex-direction:column;gap:6px;padding:10px 12px;
  border-bottom:var(--ppt-hairline) solid var(--ppt-line-3);
}
.ppt-history-preview-label{font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-2)}
.ppt-history-pptd{
  width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:var(--ppt-r-xs);
  background:var(--ppt-bg-stage);box-shadow:var(--ppt-elev-soft);
}
.ppt-history-pager{
  display:flex;align-items:center;justify-content:center;gap:6px;
  font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-2);
}
.ppt-history-warn,.ppt-history-loading{font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3)}
.ppt-history-actions{display:flex}
.ppt-history-actions .ppt-btn{flex:1 1 auto}
.ppt-history-list{flex:1 1 auto;overflow-y:auto;padding:6px;display:flex;flex-direction:column;gap:2px}
.ppt-history-row{
  display:flex;flex-direction:column;gap:2px;text-align:left;
  padding:6px 8px;border:0;border-radius:var(--ppt-r-sm);cursor:pointer;
  background:transparent;color:var(--ppt-ink);
  transition:background-color var(--ppt-dur-fast) var(--ppt-ease);
}
@media (hover:hover){ .ppt-history-row:hover{background:var(--ppt-hover)} }
.ppt-history-row-on,.ppt-history-row-on:hover{background:var(--ppt-active)}
.ppt-history-rev{display:flex;align-items:center;gap:6px;font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);font-weight:500}
/* 时间与版本号同一行（右对齐成列），一行只放两行信息：版本号 + 操作摘要 */
.ppt-history-time{flex:none;font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);font-weight:400;color:var(--ppt-ink-3)}
.ppt-history-ops{
  font-family:var(--ppt-mono);font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-2);
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
}

/* ── 18. 空态 / 载入 / 错误 ── */
.ppt-blank{
  flex:1 1 auto;display:flex;align-items:center;justify-content:center;
  min-height:0;padding:24px;background:var(--ppt-bg-stage);
}
.ppt-blank-card{
  display:flex;flex-direction:column;align-items:center;gap:8px;
  width:100%;max-width:320px;padding:24px 20px;text-align:center;
  background:var(--ppt-bg);border-radius:var(--ppt-r-lg);
  box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-2),var(--ppt-shadow-1);
}
.ppt-brand{display:flex;align-items:center;gap:8px;font-size:var(--ppt-fs-14);line-height:var(--ppt-lh-14);font-weight:600;color:var(--ppt-ink)}
.ppt-blank-title{font-size:var(--ppt-fs-14);line-height:var(--ppt-lh-14);font-weight:500;color:var(--ppt-ink)}
.ppt-blank-desc{font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-2)}
.ppt-blank-desc strong{font-weight:500;color:var(--ppt-ink)}
.ppt-actions-row{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-top:4px}
.ppt-projlist{display:flex;flex-direction:column;width:100%;gap:4px;margin-top:6px}
.ppt-projrow{
  display:flex;flex-direction:column;gap:2px;align-items:stretch;text-align:left;
  padding:8px 10px;border:0;border-radius:var(--ppt-r-sm);cursor:pointer;
  background:transparent;color:var(--ppt-ink);
  box-shadow:inset 0 0 0 var(--ppt-hairline) var(--ppt-line-2);
  transition:background-color var(--ppt-dur-fast) var(--ppt-ease);
}
@media (hover:hover){ .ppt-projrow:hover{background:var(--ppt-hover)} }
.ppt-projrow[data-active="true"]{background:var(--ppt-active)}
.ppt-projrow-title{
  display:flex;align-items:center;gap:6px;min-width:0;
  font-size:var(--ppt-fs-13);line-height:var(--ppt-lh-13);font-weight:500;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
}
.ppt-projrow-meta{display:flex;align-items:center;gap:6px;font-size:var(--ppt-fs-11);line-height:var(--ppt-lh-11);color:var(--ppt-ink-3)}
.ppt-sweep{width:120px;height:2px;border-radius:999px;overflow:hidden;background:var(--ppt-bg-skeleton)}
.ppt-sweep::before{content:'';display:block;height:100%;width:40%;background:var(--ppt-accent);animation:ppt-sweep 1.2s var(--ppt-ease) infinite}
@keyframes ppt-sweep{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}
@keyframes ppt-pulse{0%,100%{opacity:1}50%{opacity:.45}}

/* ── 19. 诊断（宿主自检，默认收起）── */
.ppt-selfcheck{flex:none;background:var(--ppt-bg-raised);border-bottom:var(--ppt-hairline) solid var(--ppt-line-3)}
.ppt-selfcheck-bar{display:flex;align-items:center;flex-wrap:wrap;gap:4px;padding:8px 12px 4px}
.ppt-selfcheck-hint{
  flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  font-size:var(--ppt-fs-12);line-height:var(--ppt-lh-12);color:var(--ppt-ink-3);
}
.ppt-selfcheck .ppt-sheet{border-bottom:0;max-height:240px}

/* ── 20. 标签页 chip 的品牌标 ── */
.ppt-title-label{display:inline-flex;align-items:center;gap:5px}
.ppt-title-glyph{flex:none}

/* ── 21. 减弱动效（宿主全局关动画时同步）── */
@media (prefers-reduced-motion:reduce){
  .ppt-root *,.ppt-root *::before,.ppt-root *::after{
    animation-duration:.01ms !important;animation-iteration-count:1 !important;
    transition-duration:.01ms !important;
  }
}
`

/** 幂等注入样式表（重复挂载只插一次；HMR 卸载由调用方决定是否移除）。 */
export function ensureStyles(doc: Document = document): () => void {
  const selector = `style[data-plugin-css=${JSON.stringify(STYLE_TAG_ID)}]`
  if (doc.querySelector(selector)) return () => {}
  const tag = doc.createElement('style')
  tag.dataset.plugin = 'deck-craft-studio'
  tag.dataset.pluginCss = STYLE_TAG_ID
  tag.textContent = CSS
  doc.head.appendChild(tag)
  return () => tag.remove()
}
