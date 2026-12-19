/**
 * README 预览入口：直接运行工作台的 SkeletonPanel / store / PptdView。
 * 只有宿主 HTTP API 由本地 fixture 应答；组件、样式和页面数据均与真实工作台一致。
 */
import * as React from 'react'
import { createRoot } from 'react-dom/client'
import { SkeletonPanel, Title } from '../../client/panel'
import { createPptStore } from '../../client/store'
import { CSS, STYLE_TAG_ID } from '../../client/styles'
import type { HostBridge } from '../../client/host-bridge'
import fixture from '../../docs/preview/fixture.json'

interface PreviewFixture {
  key: string
  state: Record<string, unknown>
  project: Record<string, unknown>
  pages: Record<string, { path: string; page: unknown; revision: number }>
  media: Record<string, string>
}

const data = fixture as PreviewFixture

function json(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

// 只替换传输层：store 仍通过正式 api.ts 的 URL 与回包契约取数。
window.fetch = async (input: RequestInfo | URL): Promise<Response> => {
  const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const url = new URL(raw, window.location.href)
  const route = url.pathname.replace(/^.*\/deck-craft-studio\/api/, '')
  if (route === '/state') {
    // #empty=1：假装本会话一个工程都没登记（看空态卡片用）。
    const empty = new URLSearchParams(window.location.hash.slice(1)).get('empty') === '1'
    return json({ ok: true, ...data.state, ...(empty ? { projects: [], activeKey: null, manifest: null } : {}) })
  }
  if (route === '/project') return json({ ok: true, ...data.project })
  if (route === '/page') {
    const page = data.pages[url.searchParams.get('page') || '']
    return page ? json({ ok: true, ...page }) : json({ ok: false, error: '预览页不存在' }, 404)
  }
  if (route === '/media') {
    const source = data.media[url.searchParams.get('src') || '']
    return source === undefined
      ? new Response('Not found', { status: 404 })
      : new Response(source, { headers: { 'content-type': 'image/svg+xml' } })
  }
  if (route === '/intents') {
    return json({ ok: true, intents: [] })
  }
  // 以下几条只给「版式截图」用：让质检 / 动效 / 历史 / 冲突这几块能单独入镜。
  if (route === '/check') {
    return json({
      ok: true,
      pass: false,
      issues: [
        {
          page: 2,
          severity: 'blocker',
          category: 'text-overflow',
          elementId: 'panel-label',
          description: '文本框超出安全边距 12pt，导出后会被裁切。',
          suggestion: '把 bounds 的 x 收回到 40pt 以内，或把字号降到 11pt。',
        },
        {
          page: 2,
          severity: 'warning',
          category: 'contrast',
          description: '正文与底色对比度 3.1:1，低于 4.5:1。',
          suggestion: '正文色换成 $ink，或加深一档。',
        },
        {
          page: 3,
          severity: 'info',
          category: 'spacing',
          description: '两处元素间距小于 8pt，栅格不统一。',
          suggestion: '统一到 12pt 栅格。',
        },
      ],
    })
  }
  if (route === '/motion-audit') {
    return json({
      ok: true,
      pass: false,
      pageCount: 3,
      input: { kind: 'pptd', path: 'deck' },
      pages: [],
      pairs: [],
      issues: [
        {
          severity: 'blocker',
          category: 'duplicate-entrance',
          page: 2,
          description: '第 2 页有 3 个元素同时进场，会盖住章节标题。',
          suggestion: '只留标题进场，其余改成 with_effect 淡入。',
        },
        {
          severity: 'warning',
          category: 'morph-missing',
          description: '第 2→3 页共享 2 个元素，但没有声明 Morph。',
          suggestion: '在页上声明 morphByObject，让宿主走 Morph 过渡。',
        },
      ],
      summary: { adjacentPairs: 2, sharedElementPairs: 1, morphByObjectPairs: 0, duplicateEntrances: 3, blockers: 1, warnings: 1 },
      limitations: ['只读审计：没有渲染成片，动效时长以 .page 里的声明为准。'],
    })
  }
  if (route === '/history') {
    return json({
      ok: true,
      revision: 22,
      entries: [
        {
          revision: 22,
          parentRevision: 21,
          createdAt: '2026-12-19T09:12:00.000Z',
          windowStartedAt: '2026-12-19T09:10:00.000Z',
          sessionId: 'preview',
          ops: ['update_element'],
          mergedCount: 0,
          anchor: false,
        },
        {
          revision: 21,
          parentRevision: 20,
          createdAt: '2026-12-19T09:05:00.000Z',
          windowStartedAt: '2026-12-19T09:00:00.000Z',
          sessionId: 'preview',
          ops: ['add_element', 'update_element'],
          mergedCount: 1,
          anchor: true,
        },
        {
          revision: 20,
          parentRevision: 19,
          createdAt: '2026-12-19T08:40:00.000Z',
          windowStartedAt: '2026-12-19T08:30:00.000Z',
          sessionId: 'preview',
          ops: ['update_page'],
          mergedCount: 0,
          anchor: false,
        },
      ],
    })
  }
  if (route === '/history/pages') {
    const revision = Number(url.searchParams.get('revision') ?? 22)
    const deck = (data.project.deck ?? {}) as { size?: [number, number]; title?: string }
    return json({
      ok: true,
      revision,
      deck: { size: deck.size ?? [960, 540], title: deck.title },
      pages: Object.values(data.pages).map((entry) => ({ path: entry.path, page: entry.page })),
      warnings: [],
    })
  }
  if (route === '/undo') {
    return json({ ok: false, error: 'revision 冲突：服务端是 23', conflict: { revision: 23 } }, 409)
  }
  return json({ ok: false, error: `预览为只读模式：${route}` }, 405)
}

const style = document.createElement('style')
style.id = STYLE_TAG_ID
style.textContent = CSS
document.head.appendChild(style)

const previewParams = new URLSearchParams(window.location.hash.slice(1))
const previewTheme = previewParams.get('theme') === 'light' ? 'light' : 'dark'
const requestedPage = Number(previewParams.get('page') ?? (previewTheme === 'light' ? 0 : 1))
const previewPage = Number.isInteger(requestedPage) ? Math.max(0, Math.min(2, requestedPage)) : 1
document.body.dataset.dshTheme = previewTheme

/**
 * 预览桩宿主：只有 `#debug=1` 才给——只为让「诊断」入口与结果面板入镜（版式截图用），
 * 发送类方法一律不真发。真实宿主里这块由 host-bridge 从 cordis 服务里探出来。
 */
const debugParam = previewParams.get('debug')
const previewBridge: HostBridge | null = debugParam
  ? {
      sessionId: 'preview',
      probe: () => ({
        routeProps: true,
        routeInput: true,
        routeSend: false,
        inputMethods: {
          insertQuote: true,
          setDraft: true,
          addReferences: true,
          canInsertReferences: true,
          submit: true,
          notify: true,
        },
        propKeys: ['inputActions'],
        actionKeys: ['sendQuote', 'insertQuote'],
        notes: ['预览桩：仅用于版式截图，不会真的发消息。'],
      }),
      sendQuote: async () => ({ ok: false, route: 'clipboard' as const, detail: '预览桩不发送' }),
      sendPlain: async () => ({ ok: false, route: 'clipboard' as const, detail: '预览桩不发送' }),
      insertReferenceChip: async () => ({ ok: false, route: 'clipboard' as const, detail: '预览桩不发送' }),
    }
  : null
/** `#debug=open` 连诊断面板一起展开（`#debug=1` 只出顶栏入口）。 */
const previewDebugOpen = debugParam === 'open'

function HostGlyph({ children }: { children: React.ReactNode }) {
  return <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
}

// DSH dockkit 的标签页结构与尺寸；标签标题直接复用工作台自己的 Title。
function HostTabStrip() {
  return (
    <div className="dsh-preview-tabStrip">
      <div className="dsh-preview-stripTabs">
        <div className="dsh-preview-tab dsh-preview-tabActive">
          <div className="dsh-preview-tabTitle"><Title /></div>
          <button type="button" className="dsh-preview-tabClose" tabIndex={-1} aria-label="关闭标签页"><HostGlyph><path d="m4 4 8 8M12 4l-8 8" /></HostGlyph></button>
        </div>
      </div>
      <button type="button" className="dsh-preview-iconButton" tabIndex={-1} aria-label="新建标签页"><HostGlyph><path d="M8 3v10M3 8h10" /></HostGlyph></button>
      <div className="dsh-preview-stripFill" />
      <button type="button" className="dsh-preview-iconButton" tabIndex={-1} aria-label="拆分面板"><HostGlyph><rect x="2" y="3" width="12" height="10" rx="1" /><path d="M8 3v10" /></HostGlyph></button>
      <div className="dsh-preview-stripChrome">
        <button type="button" className="dsh-preview-iconButton" tabIndex={-1} aria-label="展开面板"><HostGlyph><path d="M6 3H3v3M10 3h3v3M3 10v3h3M13 10v3h-3" /></HostGlyph></button>
        <button type="button" className="dsh-preview-iconButton" tabIndex={-1} aria-label="更多"><HostGlyph><path d="M4 8h.01M8 8h.01M12 8h.01" strokeWidth="2.4" /></HostGlyph></button>
      </div>
    </div>
  )
}

// DSH design-platform 主题 token（取自桌面端 0.3.0 的 dsh-client-ui-theme，逐值对齐）；
// 工作台组件样式来自上面的正式 CSS。
const hostTheme = document.createElement('style')
hostTheme.textContent = `
  :root {
    --dsw-radius-xs: 4px; --dsw-radius-sm: 8px; --dsw-radius-md: 12px; --dsw-radius-lg: 16px; --dsw-radius-xl: 20px;
    --dsw-focus-ring-width: 2px;
    --ds-ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);
    --ds-transition-duration: 0.2s;
    --ds-transition-duration-fast: 0.1s;
    --dsh-hairline-width: 0.5px;
    --dsh-content-font-size: 14px;
    --dsh-content-font-size-secondary: 13px;
  }
  body {
    color-scheme: light;
    --dsw-alias-bg-base: rgb(255, 255, 255);
    --dsw-alias-bg-layer-1: rgb(255, 255, 255);
    --dsw-alias-bg-layer-2: rgb(255, 255, 255);
    --dsw-alias-bg-layer-3: rgb(255, 255, 255);
    --dsw-alias-bg-document-preview: rgb(235, 238, 242);
    --dsw-alias-bg-skeleton: rgba(0, 0, 0, 0.04);
    --dsw-alias-label-primary: rgb(15, 17, 21);
    --dsw-alias-label-secondary: rgb(97, 102, 107);
    --dsw-alias-label-tertiary: rgb(129, 133, 140);
    --dsw-alias-label-caption: rgb(173, 178, 184);
    --dsw-alias-label-dimmed: rgb(225, 229, 238);
    --dsw-alias-label-primary-foreground: rgb(255, 255, 255);
    --dsw-alias-border-l1: rgba(0, 0, 0, 0.04);
    --dsw-alias-border-l2: rgba(0, 0, 0, 0.1);
    --dsw-alias-border-l3: rgba(0, 0, 0, 0.12);
    --dsw-alias-border-l4: rgba(0, 0, 0, 0.16);
    --dsw-alias-interactive-bg-hover: rgba(38, 49, 72, 0.06);
    --dsw-alias-interactive-bg-active: rgba(38, 49, 72, 0.1);
    --dsw-alias-interactive-bg-hover-accent: rgba(38, 49, 72, 0.14);
    --dsw-alias-button-primary-fill: rgb(15, 17, 21);
    --dsw-alias-button-primary-hover: rgb(67, 69, 74);
    --dsw-alias-state-business-primary: rgb(65, 118, 230);
    --dsw-alias-state-success-primary: rgb(34, 197, 94);
    --dsw-alias-state-warn-primary: rgb(245, 158, 11);
    --dsw-alias-state-error-primary: rgb(236, 19, 19);
    --dsw-alias-markdown-tag: rgb(241, 243, 245);
    --dsw-menu-surface-fill: rgba(252, 253, 254, 0.7);
  }
  body[data-dsh-theme='dark'] {
    color-scheme: dark;
    --dsw-alias-bg-base: rgb(21, 21, 23);
    --dsw-alias-bg-layer-1: rgb(35, 35, 36);
    --dsw-alias-bg-layer-2: rgb(44, 44, 46);
    --dsw-alias-bg-layer-3: rgb(53, 54, 56);
    --dsw-alias-bg-document-preview: rgb(21, 21, 23);
    --dsw-alias-bg-skeleton: rgba(255, 255, 255, 0.08);
    --dsw-alias-label-primary: rgb(249, 250, 251);
    --dsw-alias-label-secondary: rgb(207, 211, 214);
    --dsw-alias-label-tertiary: rgb(173, 178, 184);
    --dsw-alias-label-caption: rgb(129, 133, 140);
    --dsw-alias-label-dimmed: rgb(67, 69, 74);
    --dsw-alias-label-primary-foreground: rgb(15, 17, 21);
    --dsw-alias-border-l1: rgba(255, 255, 255, 0.06);
    --dsw-alias-border-l2: rgba(255, 255, 255, 0.12);
    --dsw-alias-border-l3: rgba(255, 255, 255, 0.16);
    --dsw-alias-border-l4: rgba(255, 255, 255, 0.2);
    --dsw-alias-interactive-bg-hover: rgba(255, 255, 255, 0.08);
    --dsw-alias-interactive-bg-active: rgba(255, 255, 255, 0.14);
    --dsw-alias-interactive-bg-hover-accent: rgba(255, 255, 255, 0.24);
    --dsw-alias-button-primary-fill: rgb(249, 250, 251);
    --dsw-alias-button-primary-hover: rgb(235, 238, 242);
    --dsw-alias-state-business-primary: rgb(122, 170, 255);
    --dsw-alias-state-success-primary: rgb(34, 197, 94);
    --dsw-alias-state-warn-primary: rgb(245, 158, 11);
    --dsw-alias-state-error-primary: rgb(242, 90, 90);
    --dsw-alias-markdown-tag: rgb(44, 44, 46);
    --dsw-menu-surface-fill: rgba(48, 49, 54, 0.64);
  }
  body {
    --dsw-shadow-lv1: 0 2px 4px 0 rgba(0, 0, 0, 0.05);
    --dsw-shadow-lv2: 0 4px 12px 0 rgba(0, 0, 0, 0.02), 0 2px 8px 0 rgba(0, 0, 0, 0.04);
    --dsw-shadow-lv3: 0 0 1px 0 rgba(0, 0, 0, 0.2), 0 0 4px 0 rgba(0, 0, 0, 0.02), 0 12px 32px 0 rgba(0, 0, 0, 0.08);
    --dsw-menu-backdrop-filter: blur(40px) saturate(150%);
    --dsw-elevation-stroke-color: var(--dsw-alias-border-l4);
  }
  body, body * {
    --dsw-elevation-stroke: 0 0 0 0.5px var(--dsw-elevation-stroke-color);
    --dsw-elevation-panel: var(--dsw-elevation-stroke), 0 3px 8px 0 rgba(0, 0, 0, 0.03), 0 0 16px 0 rgba(0, 0, 0, 0.02);
    --dsw-elevation-prominent: var(--dsw-elevation-stroke), 0 3px 8px 0 rgba(0, 0, 0, 0.04), 0 0 20px 0 rgba(0, 0, 0, 0.05);
    --dsw-elevation-soft: var(--dsw-elevation-stroke), 0 4px 16px 0 rgba(0, 0, 0, 0.03), 0 0 24px 0 rgba(0, 0, 0, 0.03);
  }
  html, body, #root { width: 100%; height: 100%; margin: 0; overflow: hidden; }
  body {
    background: var(--dsw-alias-bg-base);
    color: var(--dsw-alias-label-primary);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI Variable Text", "Segoe UI", system-ui, Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  button, input, textarea { font-family: inherit; }
  .dsh-preview-shell { display: flex; flex-direction: column; width: 100%; height: 100%; }
  .dsh-preview-panel { flex: 1; min-height: 0; }
  .dsh-preview-tabStrip {
    display: flex; flex: none; align-items: center; gap: 4px;
    height: 38px; padding: 10px 6px 0 10px;
    background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-secondary);
    font-size: 13px; line-height: 1.45; user-select: none;
  }
  .dsh-preview-stripTabs { display: flex; align-items: center; gap: 4px; flex: 0 1 auto; min-width: 0; }
  .dsh-preview-tab {
    position: relative; display: flex; align-items: center; gap: 6px;
    height: 28px; min-width: 80px; max-width: 170px; padding: 0 10px;
    border-radius: var(--dsw-radius-sm) var(--dsw-radius-sm) 0 0;
  }
  .dsh-preview-tabActive { background: var(--dsw-alias-markdown-tag); color: var(--dsw-alias-label-primary); }
  .dsh-preview-tabTitle { flex: 1; min-width: 0; display: flex; align-items: center; gap: 5px; overflow: hidden; white-space: nowrap; }
  .dsh-preview-tabTitle .ppt-title-label { overflow: hidden; text-overflow: ellipsis; }
  .dsh-preview-tabClose {
    display: flex; align-items: center; justify-content: center; flex: none;
    width: 20px; height: 20px; padding: 0; border: 0; border-radius: 4px;
    background: transparent; color: inherit; cursor: default;
  }
  .dsh-preview-tabClose svg { width: 12px; height: 12px; }
  .dsh-preview-stripFill { flex: 1; min-width: 8px; }
  .dsh-preview-stripChrome { display: flex; align-items: center; gap: 4px; }
  .dsh-preview-iconButton {
    display: inline-flex; align-items: center; justify-content: center; flex: none;
    width: 28px; height: 28px; padding: 0; border: 0; border-radius: 4px;
    background: transparent; color: var(--dsw-alias-label-secondary); cursor: default;
  }
`
document.head.appendChild(hostTheme)

const store = createPptStore('preview')
const root = createRoot(document.getElementById('root')!)
root.render(
  <div className="dsh-preview-shell">
    <HostTabStrip />
    <div className="dsh-preview-panel">
      <SkeletonPanel
        store={store}
        bridge={previewBridge}
        initialDebugOpen={previewDebugOpen}
        initialHistoryOpen={previewParams.get('view') === 'history'}
        initialHistoryRevision={previewParams.get('pick') ? Number(previewParams.get('pick')) : undefined}
      />
    </div>
  </div>,
)

async function settlePreview(): Promise<void> {
  const deadline = Date.now() + 10000
  const previewEmpty = previewParams.get('empty') === '1'
  while (Date.now() < deadline && !previewEmpty) {
    const state = store.getSnapshot()
    if (state.status === 'ready' && state.activeKey) {
      if (state.currentPage !== previewPage) store.actions.setPage(previewPage)
      await Promise.all(state.deckPages.map((_, index) => store.actions.ensurePageAst(index)))
      await store.actions.ensurePageLoaded()
      const settled =
        state.currentPage === previewPage &&
        state.currentPageData !== null &&
        state.currentPageRevision === state.lastSeenRevision &&
        state.deckPages.every((_, index) => Boolean(store.getSnapshot().pagesAst[index]))
      if (settled) break
    }
    await new Promise((resolve) => setTimeout(resolve, 40))
  }
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  // README 截图用：#intent=1 时预选一个文本元素并攒一条示例意图，让意图条入镜。
  if (previewParams.get('intent') === '1') {
    const size = (store.getSnapshot().deck?.size ?? [960, 540]) as [number, number]
    const page = store.getSnapshot().currentPageData as {
      elements?: Array<{ elementId?: string; elementType?: string; bounds?: [number, number, number, number] }>
    } | null
    const withId = (page?.elements ?? []).filter((el) => el.elementId)
    const pick = withId.find((el) => el.elementType === 'text') ?? withId[0]
    if (pick?.elementId) {
      store.actions.setSelection([pick.elementId])
      store.actions.addIntent('示例：标题想换个更有力的字体', pick.elementId)
      // 再攒一条拖拽 move 意图，展示坐标文案（目标越界就反向挪）。
      const b = pick.bounds
      if (b && b.length === 4) {
        const dx = b[0] + b[2] + 40 <= size[0] ? 40 : b[0] - 40 >= 0 ? -40 : 0
        if (dx !== 0) store.actions.addMoveIntent(pick.elementId, [b[0] + dx, b[1], b[2], b[3]])
        // 再记一条手画运动路线（阶段 3）：一段向下的小波浪，展示路线回显与芯片文案。
        const cx = b[0] + b[2] / 2
        const cy = b[1] + b[3] / 2
        const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v))
        const wave: Array<[number, number]> = [
          [cx, cy],
          [cx + 35, cy + 45],
          [cx + 70, cy + 15],
          [cx + 105, cy + 55],
        ].map(([x, y]) => [clamp(x, size[0]), clamp(y, size[1])] as [number, number])
        store.actions.addMotionPathIntent(pick.elementId, wave)
      }
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    }
  }
  // 版式截图用：#view=qa|motion|conflict 触发对应的常驻反馈区 / 横幅。
  const view = previewParams.get('view')
  if (view === 'qa') await store.actions.runCheck()
  else if (view === 'motion') await store.actions.runMotionAudit()
  else if (view === 'conflict') await store.actions.undo()
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  await Promise.all(
    Array.from(document.images).map((image) =>
      image.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            image.addEventListener('load', () => resolve(), { once: true })
            image.addEventListener('error', () => resolve(), { once: true })
          }),
    ),
  )
  document.documentElement.dataset.previewReady = 'true'
}

void settlePreview()
