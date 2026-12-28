// ProxyPulse client.ts — Stash + Loon dual-mode local MCP client (100% local, zero telemetry)
import * as S from 'scripting'

export const vault = (globalThis as any).Keychain ?? (S as any).Keychain
const reqFetch = (S as any).fetch ?? globalThis.fetch

const KEY_STASH = 'proxypulse.stash.secret.v1'
const KEY_LOON = 'proxypulse.loon.key.v1'
const KEY_SNAP = 'proxypulse.snapshot.v1'
const KEY_PREF = 'proxypulse.pref.v1'

const STASH_URL = 'http://127.0.0.1:9090/mcp'
const LOON_URL = 'http://127.0.0.1:9270/mcp'

export type Engine = 'stash' | 'loon'
export type PreferredMode = 'auto' | 'stash' | 'loon'

export interface GroupRow {
  id: string
  label: string
  groupName: string
  selected: string
  finalNode: string
  latencyMs: number | null // null = unknown, -1 = timeout/failed
  isHome: boolean
}

export interface HomeNodeStatus {
  name: string
  latencyMs: number | null
}

export interface Snapshot {
  engine: Engine
  version: string
  mode: string
  profile: string
  memoryMiB: number | null
  uptimeSec: number | null
  groups: GroupRow[]
  homeNodes: HomeNodeStatus[]
  updatedAt: number
  measuredAt: number | null
  error?: string
}

export function getStashKey(): string {
  try { return String(vault?.get(KEY_STASH) || '').trim() } catch { return '' }
}

export function getLoonKey(): string {
  try { return String(vault?.get(KEY_LOON) || '').trim() } catch { return '' }
}

export function saveKeys(stashSecret: string, loonKey: string): void {
  if (!vault) throw Error('Keychain 不可用')
  if (stashSecret.trim()) vault.set(KEY_STASH, stashSecret.trim())
  if (loonKey.trim()) vault.set(KEY_LOON, loonKey.trim())
}

export function clearKeys(): void {
  try { vault?.remove?.(KEY_STASH); vault?.set?.(KEY_STASH, '') } catch {}
  try { vault?.remove?.(KEY_LOON); vault?.set?.(KEY_LOON, '') } catch {}
}

export function getPreferredMode(): PreferredMode {
  try {
    const v = String(vault?.get(KEY_PREF) || 'auto')
    if (v === 'stash' || v === 'loon') return v
  } catch {}
  return 'auto'
}

export function setPreferredMode(mode: PreferredMode): void {
  try { vault?.set(KEY_PREF, mode) } catch {}
}

export function loadSnapshot(): Snapshot | null {
  try {
    const raw = vault?.get(KEY_SNAP)
    if (!raw) return null
    return JSON.parse(raw) as Snapshot
  } catch {
    return null
  }
}

export function saveSnapshot(snap: Snapshot): void {
  try { vault?.set(KEY_SNAP, JSON.stringify(snap)) } catch {}
}

let rpcSeq = 0

async function mcpCall(endpoint: string, secret: string, toolName: string, args: Record<string, any> = {}, timeoutMs = 2800): Promise<any> {
  const id = ++rpcSeq
  const res = await reqFetch(endpoint, {
    method: 'POST',
    allowInsecureRequest: true,
    redirect: 'error',
    signal: (globalThis as any).AbortSignal?.timeout?.(timeoutMs),
    headers: {
      'Authorization': secret.toLowerCase().startsWith('bearer ') ? secret : `Bearer ${secret}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id,
      method: 'tools/call',
      params: { name: toolName, arguments: args },
    }),
  })
  if (res.status === 401 || res.status === 403) throw Error('密钥鉴权失败，请检查 MCP Key')
  if (!res.ok) throw Error(`HTTP ${res.status}`)
  const raw: string = await res.text()
  let parsed: any = null
  if (/^data:/m.test(raw)) {
    for (const line of raw.split(/\r?\n/)) {
      if (line.startsWith('data:')) {
        const body = line.slice(5).trim()
        if (body) { parsed = JSON.parse(body); break }
      }
    }
  } else if (raw.trim()) {
    parsed = JSON.parse(raw)
  }
  if (!parsed) throw Error('空响应')
  if (parsed.error) throw Error(parsed.error.message || 'MCP 错误')
  const content = parsed.result?.content
  if (Array.isArray(content) && content[0]?.text) {
    try { return JSON.parse(content[0].text) } catch { return content[0].text }
  }
  return parsed.result
}

function isHomeName(name: string): boolean {
  return /家宽|家寬|home|residential/i.test(name)
}

function parseLoonDelay(raw: unknown): number | null {
  if (typeof raw === 'number') return raw > 0 ? Math.round(raw) : -1
  if (typeof raw !== 'string') return null
  const m = raw.match(/(\d+)\s*ms/i)
  if (m) return parseInt(m[1], 10)
  if (/timeout|fail/i.test(raw)) return -1
  return null
}

// ── Stash Core 5.x adapter ─────────────────────────────────────────────
const STASH_TARGETS: Array<{ id: string; label: string; names: string[] }> = [
  { id: 'home', label: '家宽', names: ['家宽节点'] },
  { id: 'gemini', label: 'Gemini', names: ['Gemini'] },
  { id: 'ai', label: 'AI', names: ['AI', '人工智能'] },
  { id: 'youtube', label: 'YouTube', names: ['YouTube', '油管视频'] },
  { id: 'proxy', label: '默认代理', names: ['默认代理', '代理节点'] },
  { id: 'spotify', label: 'Spotify', names: ['Spotify', '流媒体'] },
]

async function fetchStash(secret: string, runProbe: boolean, prev: Snapshot | null): Promise<Snapshot> {
  const [status, groupsRaw] = await Promise.all([
    mcpCall(STASH_URL, secret, 'get_status', {}, 2500),
    mcpCall(STASH_URL, secret, 'list_proxy_groups', { limit: 50 }, 3000),
  ])

  const groupList: any[] = groupsRaw?.groups || groupsRaw?.items || (Array.isArray(groupsRaw) ? groupsRaw : [])
  const byName = new Map<string, any>()
  for (const g of groupList) {
    if (g?.name) byName.set(String(g.name), g)
  }

  // Resolve nested group chain down to leaf node (prefer Stash's native `unwrap`)
  const resolveLeaf = (start: string): { selected: string; leaf: string } => {
    const g0 = byName.get(start)
    if (g0 && typeof g0.unwrap === 'string' && g0.unwrap) {
      return { selected: String(g0.now || g0.selected || g0.unwrap), leaf: g0.unwrap }
    }
    let cur = start
    const visited = new Set<string>()
    let firstSelected = ''
    while (cur && !visited.has(cur)) {
      visited.add(cur)
      const g = byName.get(cur)
      if (!g) break
      const sel = String(g.now || g.selected || '')
      if (!firstSelected) firstSelected = sel
      if (!sel || sel === cur) break
      cur = sel
    }
    return { selected: firstSelected || start, leaf: cur || start }
  }

  // Carry over cached latencies by leaf node if not actively probing
  const prevLat = new Map<string, number | null>()
  if (prev && prev.engine === 'stash') {
    for (const r of prev.groups) prevLat.set(r.finalNode, r.latencyMs)
    for (const h of prev.homeNodes) prevLat.set(h.name, h.latencyMs)
  }

  const normalizeStashDelay = (m: any): number | null => {
    if (!m || typeof m !== 'object') return null
    if (m.alive === false || m.state === 'unhealthy') return -1
    if (typeof m.delay === 'number') {
      if (m.delay <= 0 || m.delay >= 65535) return -1
      return Math.round(m.delay)
    }
    return null
  }

  // Read live cached delays from 家宽节点 + any active region pool (0 extra network probes!)
  const liveDelay = new Map<string, number | null>()
  const homeNodes: HomeNodeStatus[] = []
  const poolsToInspect = new Set<string>(['家宽节点'])
  for (const t of STASH_TARGETS) {
    const matchedName = t.names.find(n => byName.has(n))
    if (matchedName) {
      const sel = String(byName.get(matchedName)?.now || '')
      if (sel && byName.has(sel)) poolsToInspect.add(sel)
    }
  }

  await Promise.all(Array.from(poolsToInspect).slice(0, 5).map(async pool => {
    try {
      const detail = await mcpCall(STASH_URL, secret, 'get_proxy_group', { group: pool, limit: 30 }, 2500)
      const members: any[] = detail?.members || detail?.proxies || detail?.items || []
      for (const m of members) {
        const mName = typeof m === 'string' ? m : String(m?.name || '')
        if (!mName) continue
        const d = normalizeStashDelay(m)
        if (d !== null) liveDelay.set(mName, d)
        if (pool === '家宽节点') {
          homeNodes.push({ name: mName, latencyMs: d ?? prevLat.get(mName) ?? null })
        }
      }
    } catch {}
  }))

  const rows: GroupRow[] = []
  for (const t of STASH_TARGETS) {
    const matchedName = t.names.find(n => byName.has(n))
    if (!matchedName) continue
    const r = resolveLeaf(matchedName)
    rows.push({
      id: t.id,
      label: t.label,
      groupName: matchedName,
      selected: r.selected,
      finalNode: r.leaf,
      latencyMs: liveDelay.get(r.leaf) ?? prevLat.get(r.leaf) ?? null,
      isHome: isHomeName(r.selected) || isHomeName(r.leaf),
    })
  }

  let measuredAt = prev?.engine === 'stash' ? prev.measuredAt : null
  if (runProbe) {
    const uniqueLeaves = Array.from(new Set([
      ...rows.map(r => r.finalNode),
      ...homeNodes.map(h => h.name),
    ])).filter(n => n && n !== 'DIRECT' && n !== 'REJECT' && !byName.has(n))

    const results = await Promise.all(uniqueLeaves.slice(0, 8).map(async node => {
      try {
        const res = await mcpCall(STASH_URL, secret, 'test_proxy', { name: node }, 6000)
        const ms = typeof res?.delay === 'number' ? res.delay : typeof res?.latency === 'number' ? res.latency : typeof res?.ms === 'number' ? res.ms : -1
        return [node, ms > 0 && ms < 65535 ? Math.round(ms) : -1] as const
      } catch {
        return [node, -1] as const
      }
    }))
    const map = new Map<string, number>(results)
    for (const r of rows) {
      if (map.has(r.finalNode)) r.latencyMs = map.get(r.finalNode) ?? -1
    }
    for (const h of homeNodes) {
      if (map.has(h.name)) h.latencyMs = map.get(h.name) ?? -1
    }
    measuredAt = Date.now()
  }

  return {
    engine: 'stash',
    version: String(status?.core?.appVersion || '5.x'),
    mode: String(status?.configs?.mode || 'rule'),
    profile: 'Stash Pro',
    memoryMiB: null,
    uptimeSec: null,
    groups: rows,
    homeNodes,
    updatedAt: Date.now(),
    measuredAt,
  }
}

// ── Loon 3.5+ adapter ──────────────────────────────────────────────────
const LOON_TARGETS: Array<{ id: string; label: string; names: string[] }> = [
  { id: 'home', label: '家宽', names: ['家宽节点'] },
  { id: 'gemini', label: 'Gemini', names: ['Gemini'] },
  { id: 'ai', label: 'AI', names: ['人工智能', 'AI'] },
  { id: 'youtube', label: 'YouTube', names: ['油管视频', 'YouTube'] },
  { id: 'proxy', label: '默认代理', names: ['代理节点', '默认代理'] },
  { id: 'spotify', label: '流媒体', names: ['流媒体', 'Spotify'] },
]

async function fetchLoon(key: string, runProbe: boolean, prev: Snapshot | null): Promise<Snapshot> {
  const [status, mem, policies] = await Promise.all([
    mcpCall(LOON_URL, key, 'loon_status', {}, 2500),
    mcpCall(LOON_URL, key, 'loon_memory', {}, 2500).catch(() => null),
    mcpCall(LOON_URL, key, 'loon_policy_list', {}, 3000),
  ])

  const items: any[] = policies?.items || []
  const byName = new Map<string, any>()
  for (const it of items) {
    if (it?.name) byName.set(String(it.name), it)
  }

  const resolveLeaf = (start: string): { selected: string; leaf: string } => {
    let cur = start
    const visited = new Set<string>()
    let firstSelected = ''
    while (cur && !visited.has(cur)) {
      visited.add(cur)
      const g = byName.get(cur)
      if (!g) break
      const sel = String(g.selected || '')
      if (!firstSelected) firstSelected = sel
      if (!sel || sel === cur) break
      cur = sel
    }
    return { selected: firstSelected || start, leaf: cur || start }
  }

  const prevLat = new Map<string, number | null>()
  if (prev && prev.engine === 'loon') {
    for (const r of prev.groups) prevLat.set(r.finalNode, r.latencyMs)
    for (const h of prev.homeNodes) prevLat.set(h.name, h.latencyMs)
  }

  const homeNodes: HomeNodeStatus[] = []
  try {
    const hd = await mcpCall(LOON_URL, key, 'loon_policy_get', { group: '家宽节点', limit: 20 }, 2500)
    for (const m of (hd?.items || [])) {
      const mName = String(m?.name || '')
      if (mName) homeNodes.push({ name: mName, latencyMs: prevLat.get(mName) ?? null })
    }
  } catch {}

  const rows: GroupRow[] = []
  for (const t of LOON_TARGETS) {
    const matchedName = t.names.find(n => byName.has(n))
    if (!matchedName) continue
    const r = resolveLeaf(matchedName)
    rows.push({
      id: t.id,
      label: t.label,
      groupName: matchedName,
      selected: r.selected,
      finalNode: r.leaf,
      latencyMs: prevLat.get(r.leaf) ?? null,
      isHome: isHomeName(r.selected) || isHomeName(r.leaf),
    })
  }

  let measuredAt = prev?.engine === 'loon' ? prev.measuredAt : null
  if (runProbe) {
    const uniqueLeaves = Array.from(new Set([
      ...rows.map(r => r.finalNode),
      ...homeNodes.map(h => h.name),
    ])).filter(n => n && n !== 'DIRECT' && n !== 'REJECT' && !byName.has(n))

    const results = await Promise.all(uniqueLeaves.slice(0, 8).map(async node => {
      try {
        const res = await mcpCall(LOON_URL, key, 'loon_benchmark_node', { node }, 6500)
        const ms = parseLoonDelay(res?.latency ?? res?.rtt ?? res?.result ?? res?.delay)
        return [node, ms ?? -1] as const
      } catch {
        return [node, -1] as const
      }
    }))
    const map = new Map<string, number>(results)
    for (const r of rows) {
      if (map.has(r.finalNode)) r.latencyMs = map.get(r.finalNode) ?? -1
    }
    for (const h of homeNodes) {
      if (map.has(h.name)) h.latencyMs = map.get(h.name) ?? -1
    }
    measuredAt = Date.now()
  }

  const usedBytes = typeof mem?.usedBytes === 'number' ? mem.usedBytes : null
  return {
    engine: 'loon',
    version: 'Loon',
    mode: String(status?.flowMode || 'rule'),
    profile: String(status?.activeProfile || 'Loon').replace(/\.lcf$/i, ''),
    memoryMiB: usedBytes ? Math.round((usedBytes / 1048576) * 10) / 10 : null,
    uptimeSec: typeof status?.uptimeSeconds === 'number' ? status.uptimeSeconds : null,
    groups: rows,
    homeNodes,
    updatedAt: Date.now(),
    measuredAt,
  }
}

// ── Unified Auto-Switch Fetch ──────────────────────────────────────────
export async function refreshSnapshot(runProbe = false): Promise<Snapshot> {
  const prev = loadSnapshot()
  const stashKey = getStashKey()
  const loonKey = getLoonKey()
  const pref = getPreferredMode()

  if (!stashKey && !loonKey) {
    throw Error('请先在 App 中填写 Stash 或 Loon 的本机 MCP Key')
  }

  const order: Engine[] = pref === 'stash'
    ? ['stash', 'loon']
    : pref === 'loon'
      ? ['loon', 'stash']
      : ['stash', 'loon']

  const errs: string[] = []
  for (const eng of order) {
    if (eng === 'stash' && stashKey) {
      try {
        const snap = await fetchStash(stashKey, runProbe, prev)
        saveSnapshot(snap)
        return snap
      } catch (e: any) {
        errs.push(`Stash: ${e?.message || '未运行'}`)
      }
    }
    if (eng === 'loon' && loonKey) {
      try {
        const snap = await fetchLoon(loonKey, runProbe, prev)
        saveSnapshot(snap)
        return snap
      } catch (e: any) {
        errs.push(`Loon: ${e?.message || '未运行'}`)
      }
    }
  }
  throw Error(errs.join(' · ') || '未检测到运行中的 Stash 或 Loon')
}
