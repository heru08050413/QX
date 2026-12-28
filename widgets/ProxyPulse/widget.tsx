// ProxyPulse widget.tsx — Small / Medium / Large Home Screen widget
import {
  Button,
  Capsule,
  HStack,
  Image,
  RoundedRectangle,
  Script,
  Spacer,
  Text,
  VStack,
  Widget,
} from 'scripting'
import {
  getLoonKey,
  getStashKey,
  loadSnapshot,
  refreshSnapshot,
  type GroupRow,
  type Snapshot,
} from './client'
import { ProbeIntent, RefreshIntent } from './app_intents'

const C = {
  bg: { light: '#F5F6FA', dark: '#111318' },
  card: { light: '#FFFFFF', dark: '#1C1F27' },
  cardAlt: { light: '#EEF0F7', dark: '#242936' },
  ink: { light: '#14171F', dark: '#F3F5FA' },
  sub: { light: '#666E80', dark: '#949DB2' },
  line: { light: '#E4E7F0', dark: '#2A303E' },
  stash: '#6E56CF',
  loon: '#2B7FFF',
  home: '#10B981',
  green: '#16A34A',
  amber: '#D97706',
  red: '#DC2626',
  muted: '#8E96A8',
}

function fmtTime(ts: number): string {
  const d = new Date(ts)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

function fmtLatency(ms: number | null): { text: string; color: string } {
  if (ms === null) return { text: '—', color: C.muted }
  if (ms < 0) return { text: '超时', color: C.red }
  if (ms < 250) return { text: `${ms}ms`, color: C.green }
  if (ms < 500) return { text: `${ms}ms`, color: C.amber }
  return { text: `${ms}ms`, color: C.red }
}

function shortNode(name: string): string {
  return name.replace(/^[\u{1F1E6}-\u{1F1FF}]{2}\s*/u, '').trim()
}

function EngineBadge(props: { snap: Snapshot; stale: boolean }) {
  const accent = props.snap.engine === 'stash' ? C.stash : C.loon
  const title = props.snap.engine === 'stash' ? 'Stash' : 'Loon'
  return (
    <HStack spacing={5} alignment="center">
      <Capsule frame={{ width: 7, height: 7 }} fill={props.stale ? C.amber : C.green} />
      <Text font={11} fontWeight="bold" foregroundStyle={accent} lineLimit={1}>
        {title}
      </Text>
      {props.snap.memoryMiB !== null ? (
        <Text font={10} monospacedDigit foregroundStyle={C.sub} lineLimit={1}>
          {`${props.snap.memoryMiB}M`}
        </Text>
      ) : null}
    </HStack>
  )
}

function LatencyPill(props: { ms: number | null; compact?: boolean }) {
  const { text, color } = fmtLatency(props.ms)
  return (
    <Text
      font={props.compact ? 9.5 : 10.5}
      fontWeight="semibold"
      monospacedDigit
      lineLimit={1}
      minScaleFactor={0.75}
      foregroundStyle={color}
      frame={{ width: props.compact ? 42 : 48, alignment: 'trailing' }}
    >
      {text}
    </Text>
  )
}

function SmallView(props: { snap: Snapshot; stale: boolean }) {
  const rows = props.snap.groups.slice(0, 4)
  return (
    <VStack
      padding={12}
      spacing={6}
      frame={{ maxWidth: 'infinity', maxHeight: 'infinity', alignment: 'topLeading' }}
      background={C.bg}
    >
      <HStack alignment="center">
        <EngineBadge snap={props.snap} stale={props.stale} />
        <Spacer minLength={0} />
        <Button intent={RefreshIntent(undefined)} buttonStyle="plain">
          <Image systemName="arrow.clockwise" font={11} foregroundStyle={C.sub} />
        </Button>
      </HStack>

      <VStack spacing={5} frame={{ maxWidth: 'infinity' }}>
        {rows.map((r: GroupRow) => (
          <HStack
            key={r.id}
            spacing={4}
            padding={{ horizontal: 7, vertical: 4.5 }}
            frame={{ maxWidth: 'infinity' }}
            background={<RoundedRectangle cornerRadius={7} style="continuous" fill={C.card} />}
          >
            <Capsule frame={{ width: 3, height: 12 }} fill={r.isHome ? C.home : C.loon} />
            <Text font={10.5} fontWeight="semibold" foregroundStyle={C.ink} lineLimit={1} frame={{ width: 36, alignment: 'leading' }}>
              {r.label}
            </Text>
            <Text font={10} foregroundStyle={C.sub} lineLimit={1} minScaleFactor={0.7} frame={{ maxWidth: 'infinity', alignment: 'leading' }}>
              {shortNode(r.finalNode)}
            </Text>
          </HStack>
        ))}
      </VStack>

      <Spacer minLength={0} />
      <HStack>
        <Text font={9} monospacedDigit foregroundStyle={C.sub} lineLimit={1}>
          {props.stale ? `缓存 ${fmtTime(props.snap.updatedAt)}` : `更新 ${fmtTime(props.snap.updatedAt)}`}
        </Text>
        <Spacer minLength={0} />
        <Text font={9} foregroundStyle={C.sub} lineLimit={1}>
          {props.snap.mode.toUpperCase()}
        </Text>
      </HStack>
    </VStack>
  )
}

function MediumView(props: { snap: Snapshot; stale: boolean }) {
  const rows = props.snap.groups.slice(0, 6)
  const left = rows.filter((_, i) => i % 2 === 0)
  const right = rows.filter((_, i) => i % 2 === 1)

  const renderCard = (r: GroupRow) => (
    <HStack
      key={r.id}
      spacing={5}
      padding={{ horizontal: 8, vertical: 6 }}
      frame={{ maxWidth: 'infinity' }}
      background={<RoundedRectangle cornerRadius={8} style="continuous" fill={C.card} />}
    >
      <Capsule frame={{ width: 3, height: 18 }} fill={r.isHome ? C.home : C.stash} />
      <VStack spacing={1} alignment="leading" frame={{ maxWidth: 'infinity', alignment: 'leading' }}>
        <Text font={10} fontWeight="bold" foregroundStyle={C.ink} lineLimit={1}>
          {r.label}
        </Text>
        <Text font={9.5} foregroundStyle={C.sub} lineLimit={1} minScaleFactor={0.7}>
          {shortNode(r.finalNode)}
        </Text>
      </VStack>
      <LatencyPill ms={r.latencyMs} compact />
    </HStack>
  )

  return (
    <VStack
      padding={12}
      spacing={7}
      frame={{ maxWidth: 'infinity', maxHeight: 'infinity', alignment: 'topLeading' }}
      background={C.bg}
    >
      <HStack alignment="center" spacing={6}>
        <EngineBadge snap={props.snap} stale={props.stale} />
        <Text font={10} foregroundStyle={C.sub} lineLimit={1}>
          {props.stale ? `缓存 · ${fmtTime(props.snap.updatedAt)}` : `更新 · ${fmtTime(props.snap.updatedAt)}`}
        </Text>
        <Spacer minLength={0} />
        <Button intent={ProbeIntent(undefined)} buttonStyle="plain">
          <HStack
            spacing={3}
            padding={{ horizontal: 7, vertical: 3 }}
            background={<RoundedRectangle cornerRadius={6} style="continuous" fill={C.cardAlt} />}
          >
            <Image systemName="bolt.fill" font={9.5} foregroundStyle={C.amber} />
            <Text font={9.5} fontWeight="semibold" foregroundStyle={C.ink}>测速</Text>
          </HStack>
        </Button>
        <Button intent={RefreshIntent(undefined)} buttonStyle="plain">
          <HStack
            spacing={3}
            padding={{ horizontal: 7, vertical: 3 }}
            background={<RoundedRectangle cornerRadius={6} style="continuous" fill={C.cardAlt} />}
          >
            <Image systemName="arrow.clockwise" font={9.5} foregroundStyle={C.sub} />
          </HStack>
        </Button>
      </HStack>

      <HStack spacing={6} alignment="top" frame={{ maxWidth: 'infinity' }}>
        <VStack spacing={5} frame={{ maxWidth: 'infinity' }}>
          {left.map(renderCard)}
        </VStack>
        <VStack spacing={5} frame={{ maxWidth: 'infinity' }}>
          {right.map(renderCard)}
        </VStack>
      </HStack>
    </VStack>
  )
}

function LargeView(props: { snap: Snapshot; stale: boolean }) {
  const accent = props.snap.engine === 'stash' ? C.stash : C.loon
  return (
    <VStack
      padding={14}
      spacing={9}
      frame={{ maxWidth: 'infinity', maxHeight: 'infinity', alignment: 'topLeading' }}
      background={C.bg}
    >
      <HStack alignment="center" spacing={6}>
        <EngineBadge snap={props.snap} stale={props.stale} />
        <Text font={10.5} foregroundStyle={C.sub} lineLimit={1}>
          {`${props.snap.profile} · ${props.snap.mode.toUpperCase()}`}
        </Text>
        <Spacer minLength={0} />
        <Button intent={ProbeIntent(undefined)} buttonStyle="plain">
          <HStack
            spacing={3}
            padding={{ horizontal: 8, vertical: 4 }}
            background={<RoundedRectangle cornerRadius={7} style="continuous" fill={C.cardAlt} />}
          >
            <Image systemName="bolt.fill" font={10} foregroundStyle={C.amber} />
            <Text font={10} fontWeight="semibold" foregroundStyle={C.ink}>测延迟</Text>
          </HStack>
        </Button>
        <Button intent={RefreshIntent(undefined)} buttonStyle="plain">
          <HStack
            spacing={3}
            padding={{ horizontal: 8, vertical: 4 }}
            background={<RoundedRectangle cornerRadius={7} style="continuous" fill={C.cardAlt} />}
          >
            <Image systemName="arrow.clockwise" font={10} foregroundStyle={C.sub} />
            <Text font={10} fontWeight="semibold" foregroundStyle={C.ink}>刷新</Text>
          </HStack>
        </Button>
      </HStack>

      <VStack
        padding={10}
        spacing={6}
        frame={{ maxWidth: 'infinity' }}
        background={<RoundedRectangle cornerRadius={12} style="continuous" fill={C.card} />}
      >
        <HStack>
          <Text font={10} fontWeight="bold" foregroundStyle={C.sub}>核心策略组</Text>
          <Spacer minLength={0} />
          <Text font={10} foregroundStyle={C.sub}>策略 → 落地节点 / 延迟</Text>
        </HStack>
        {props.snap.groups.slice(0, 6).map((r: GroupRow) => (
          <HStack key={r.id} spacing={6} alignment="center" frame={{ maxWidth: 'infinity' }}>
            <Capsule frame={{ width: 3.5, height: 15 }} fill={r.isHome ? C.home : accent} />
            <Text font={11.5} fontWeight="semibold" foregroundStyle={C.ink} lineLimit={1} frame={{ width: 56, alignment: 'leading' }}>
              {r.label}
            </Text>
            <Text font={10.5} foregroundStyle={C.sub} lineLimit={1} minScaleFactor={0.75} frame={{ maxWidth: 'infinity', alignment: 'leading' }}>
              {r.selected !== r.finalNode ? `${r.selected} → ${shortNode(r.finalNode)}` : shortNode(r.finalNode)}
            </Text>
            <LatencyPill ms={r.latencyMs} />
          </HStack>
        ))}
      </VStack>

      {props.snap.homeNodes.length > 0 ? (
        <VStack
          padding={10}
          spacing={6}
          frame={{ maxWidth: 'infinity' }}
          background={<RoundedRectangle cornerRadius={12} style="continuous" fill={C.card} />}
        >
          <HStack>
            <Text font={10} fontWeight="bold" foregroundStyle={C.home}>家宽节点池</Text>
            <Spacer minLength={0} />
            <Text font={9.5} monospacedDigit foregroundStyle={C.sub}>
              {props.snap.measuredAt ? `测速 ${fmtTime(props.snap.measuredAt)}` : '点右上角「测延迟」'}
            </Text>
          </HStack>
          <HStack spacing={6} frame={{ maxWidth: 'infinity' }}>
            {props.snap.homeNodes.slice(0, 3).map(h => {
              const lat = fmtLatency(h.latencyMs)
              return (
                <VStack
                  key={h.name}
                  spacing={2}
                  padding={{ horizontal: 8, vertical: 6 }}
                  frame={{ maxWidth: 'infinity' }}
                  background={<RoundedRectangle cornerRadius={8} style="continuous" fill={C.cardAlt} />}
                >
                  <Text font={10} fontWeight="semibold" foregroundStyle={C.ink} lineLimit={1} minScaleFactor={0.7}>
                    {shortNode(h.name)}
                  </Text>
                  <Text font={10} fontWeight="bold" monospacedDigit foregroundStyle={lat.color} lineLimit={1}>
                    {lat.text}
                  </Text>
                </VStack>
              )
            })}
          </HStack>
        </VStack>
      ) : null}

      <Spacer minLength={0} />
      <HStack>
        <Text font={9.5} monospacedDigit foregroundStyle={C.sub}>
          {props.stale ? `离线缓存 · ${fmtTime(props.snap.updatedAt)}` : `实时同步 · ${fmtTime(props.snap.updatedAt)}`}
        </Text>
        <Spacer minLength={0} />
        <Text font={9.5} foregroundStyle={C.sub}>
          ProxyPulse · Stash / Loon
        </Text>
      </HStack>
    </VStack>
  )
}

function EmptyView(props: { message: string }) {
  return (
    <VStack
      padding={14}
      spacing={6}
      frame={{ maxWidth: 'infinity', maxHeight: 'infinity', alignment: 'center' }}
      background={C.bg}
    >
      <Image systemName="antenna.radiowaves.left.and.right" font={20} foregroundStyle={C.stash} />
      <Text font={12} fontWeight="bold" foregroundStyle={C.ink}>ProxyPulse</Text>
      <Text font={10.5} foregroundStyle={C.sub} multilineTextAlignment="center">
        {props.message}
      </Text>
    </VStack>
  )
}

async function run() {
  try {
    const hasAnyKey = Boolean(getStashKey() || getLoonKey())
    if (!hasAnyKey) {
      await Widget.present(<EmptyView message="请先在 Scripting App 内运行 ProxyPulse 保存 Stash 或 Loon 本机 MCP Key" />, { policy: 'never' })
      return
    }

    let snap: Snapshot | null = null
    let stale = false
    try {
      snap = await refreshSnapshot(false)
    } catch {
      snap = loadSnapshot()
      stale = true
    }

    if (!snap) {
      await Widget.present(<EmptyView message="未检测到运行中的 Stash 或 Loon，请开启代理后点刷新" />, {
        policy: 'after',
        date: new Date(Date.now() + 15 * 60 * 1000),
      })
      return
    }

    const family = String(Widget.family)
    const view = family === 'systemSmall'
      ? <SmallView snap={snap} stale={stale} />
      : family === 'systemLarge'
        ? <LargeView snap={snap} stale={stale} />
        : <MediumView snap={snap} stale={stale} />

    // Battery-friendly 30-minute natural iOS refresh cadence; user can tap Refresh/Probe anytime
    await Widget.present(view, {
      policy: 'after',
      date: new Date(Date.now() + 30 * 60 * 1000),
    })
  } finally {
    Script.exit()
  }
}

run()
