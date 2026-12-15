/**
 * 工作台「记住上次打开的工程」的磁盘状态。
 *
 * 形态：`~/.dsh/deck-craft-studio/state.json`
 *   { "sessions": { "<sessionId>": {
 *       "activeKey": "…",
 *       "projects": { "<key>": "<dir>" },
 *       "intents": { "<projectKey>": [ {kind,page,elementId,…}, … ] }
 *   } } }
 *
 * 设计要点：
 *   - 原子写（tmp + rename）：宿主崩溃不会留半截 JSON。
 *   - 读损坏容忍：JSON 坏了按空状态起步，不炸启动。
 *   - 目录不存在则惰性建。写失败只 log 不影响主流程（状态记忆是锦上添花）。
 *   - 只记「会话登记过哪些工程 + 当前活动工程 + 每工程攒下的意图」；revision /
 *     openRequests 等易变状态刻意不持久化——重启后 revision 以磁盘 manifest 为准，
 *     openRequests 是 TTL 60s 的推送通道，本就不该跨重启存活。
 *   - intents 是 deck-intent 阶段 2 新增字段：旧 state.json 缺该字段按空处理；
 *     saveSession 不传 intents 时保留盘上已有值（store.mjs 的工程登记写入不冲掉意图）。
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { homedir } from 'node:os'

function stateDir() {
  const base = process.env.DSH_HOME || path.join(homedir(), '.dsh')
  return path.join(base, 'deck-craft-studio')
}

export function stateFile() {
  return path.join(stateDir(), 'state.json')
}

/** @returns {{ sessions: Record<string, { activeKey: string|null, projects: Record<string, string> }> }} */
export function loadState() {
  try {
    const raw = readFileSync(stateFile(), 'utf8')
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || !parsed.sessions || typeof parsed.sessions !== 'object') {
      return { sessions: {} }
    }
    return { sessions: parsed.sessions }
  } catch {
    // 不存在 / 损坏 / 权限问题：一律按空起步
    return { sessions: {} }
  }
}

/** 原子落盘；失败抛给调用方（调用方决定 log 还是吞）。 */
export function saveState(state) {
  mkdirSync(stateDir(), { recursive: true })
  const tmp = stateFile() + '.tmp'
  writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8')
  renameSync(tmp, stateFile())
}

/** @returns {{ activeKey: string|null, projects: Record<string,string>, intents: Record<string, unknown[]> } | null} */
export function loadSession(sessionId) {
  const rec = loadState().sessions[String(sessionId || '')]
  if (!rec || typeof rec !== 'object') return null
  return {
    activeKey: typeof rec.activeKey === 'string' && rec.activeKey ? rec.activeKey : null,
    projects:
      rec.projects && typeof rec.projects === 'object'
        ? Object.fromEntries(Object.entries(rec.projects).filter(([, v]) => typeof v === 'string'))
        : {},
    intents: normalizeIntentsMap(rec.intents),
  }
}

/** intents 字段防御：只保留「key → 数组」的条目，其余（旧格式/损坏）丢弃。 */
function normalizeIntentsMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(
    Object.entries(raw).filter(([, list]) => Array.isArray(list)),
  )
}

/**
 * 写某会话记录（merge 进整体再落盘）。activeKey 为 null 时也写（表达「清空当前工程」）。
 * intents 不传（undefined）时保留盘上已有意图；显式传对象则整体替换该会话的 intents。
 */
export function saveSession(sessionId, { activeKey, projects, intents }) {
  const state = loadState()
  const sid = String(sessionId || '')
  const prev = state.sessions[sid]
  const nextIntents = intents === undefined
    ? normalizeIntentsMap(prev && prev.intents)
    : normalizeIntentsMap(intents)
  state.sessions[sid] = {
    activeKey: activeKey ?? null,
    projects: { ...projects },
    intents: nextIntents,
  }
  saveState(state)
}

/** 读某工程攒下的意图列表；无记录返回空数组。 */
export function loadIntents(sessionId, projectKey) {
  const rec = loadState().sessions[String(sessionId || '')]
  const map = normalizeIntentsMap(rec && rec.intents)
  const list = map[String(projectKey || '')]
  return Array.isArray(list) ? list : []
}

/**
 * 覆盖写某工程的意图列表（意图唯一权威在磁盘，store.mjs 内存不缓存）。
 * 空数组删除该工程字段，避免 state.json 无限膨胀。list 必须是数组（路由层先校验）。
 */
export function saveIntents(sessionId, projectKey, list) {
  if (!Array.isArray(list)) throw new TypeError('intents 必须是数组')
  const state = loadState()
  const sid = String(sessionId || '')
  const key = String(projectKey || '')
  const existing = state.sessions[sid] && typeof state.sessions[sid] === 'object'
    ? state.sessions[sid]
    : { activeKey: null, projects: {} }
  const intents = normalizeIntentsMap(existing.intents)
  if (list.length) intents[key] = list
  else delete intents[key]
  state.sessions[sid] = { ...existing, intents }
  saveState(state)
  return list.length
}
