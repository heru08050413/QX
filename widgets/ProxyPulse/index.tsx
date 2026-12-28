// ProxyPulse index.tsx — In-app setup, key management, live preview & manual speed probe
import {
  Button,
  Capsule,
  HStack,
  Navigation,
  NavigationStack,
  RoundedRectangle,
  Script,
  ScrollView,
  SecureField,
  Spacer,
  Text,
  VStack,
  Widget,
  useState,
} from 'scripting'
import {
  getLoonKey,
  getPreferredMode,
  getStashKey,
  loadSnapshot,
  refreshSnapshot,
  saveKeys,
  setPreferredMode,
  type PreferredMode,
  type Snapshot,
} from './client'

function fmtLatency(ms: number | null): string {
  if (ms === null) return '未测'
  if (ms < 0) return '超时'
  return `${ms} ms`
}

function AppView() {
  const [stashSecret, setStashSecret] = useState(getStashKey())
  const [loonKey, setLoonKey] = useState(getLoonKey())
  const [pref, setPref] = useState<PreferredMode>(getPreferredMode())
  const [snap, setSnap] = useState<Snapshot | null>(loadSnapshot())
  const [statusMsg, setStatusMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function doRefresh(runProbe: boolean) {
    if (busy) return
    setBusy(true)
    setStatusMsg(runProbe ? '正在连接本机 MCP 并测速核心节点…' : '正在连接本机 MCP 读取状态…')
    try {
      saveKeys(stashSecret, loonKey)
      setPreferredMode(pref)
      const next = await refreshSnapshot(runProbe)
      setSnap(next)
      await Widget.reloadAll()
      const label = next.engine === 'stash' ? 'Stash' : 'Loon'
      setStatusMsg(`已连接 ${label}（${next.groups.length} 个核心组），桌面组件已请求刷新`)
    } catch (e: any) {
      setStatusMsg(`连接失败：${e?.message || '请确认 Stash 或 Loon 已启动并开启本机 MCP'}`)
    } finally {
      setBusy(false)
    }
  }

  function pickMode(m: PreferredMode) {
    setPref(m)
    setPreferredMode(m)
  }

  return (
    <NavigationStack>
      <ScrollView navigationTitle="ProxyPulse">
        <VStack spacing={14} padding={16} alignment="leading">
          {/* 1. Local MCP Credentials */}
          <VStack
            spacing={10}
            padding={14}
            frame={{ maxWidth: 'infinity', alignment: 'leading' }}
            background={<RoundedRectangle cornerRadius={14} style="continuous" fill={{ light: '#FFFFFF', dark: '#1C1F27' }} />}
          >
            <Text font={14} fontWeight="bold">本机 MCP 授权（仅存 iOS 钥匙串）</Text>
            <Text font={11.5} foregroundStyle="secondaryLabel">
              仅访问本机 127.0.0.1:9090 (Stash) 与 127.0.0.1:9270 (Loon)，无任何第三方上传。
            </Text>

            <VStack spacing={4} alignment="leading" frame={{ maxWidth: 'infinity' }}>
              <Text font={12} fontWeight="semibold">Stash API Secret（端口 9090）</Text>
              <SecureField title="粘贴 Stash External Control Secret" value={stashSecret} onChanged={setStashSecret} />
            </VStack>

            <VStack spacing={4} alignment="leading" frame={{ maxWidth: 'infinity' }}>
              <Text font={12} fontWeight="semibold">Loon MCP Key（端口 9270）</Text>
              <SecureField title="粘贴 Loon 本机 MCP 授权 Key" value={loonKey} onChanged={setLoonKey} />
            </VStack>

            <HStack spacing={8}>
              {(['auto', 'stash', 'loon'] as PreferredMode[]).map(m => (
                <Button key={m} action={() => pickMode(m)}>
                  <Text
                    font={12}
                    fontWeight="semibold"
                    padding={{ horizontal: 10, vertical: 6 }}
                    foregroundStyle={pref === m ? '#FFFFFF' : 'label'}
                    background={
                      <RoundedRectangle
                        cornerRadius={8}
                        style="continuous"
                        fill={pref === m ? '#5E5CE6' : { light: '#EEF0F7', dark: '#2A303E' }}
                      />
                    }
                  >
                    {m === 'auto' ? '自动切换' : m === 'stash' ? '优先 Stash' : '优先 Loon'}
                  </Text>
                </Button>
              ))}
            </HStack>

            <HStack spacing={10}>
              <Button action={() => doRefresh(false)}>
                <Text
                  font={13}
                  fontWeight="bold"
                  padding={{ horizontal: 14, vertical: 9 }}
                  foregroundStyle="#FFFFFF"
                  background={<RoundedRectangle cornerRadius={10} style="continuous" fill="#5E5CE6" />}
                >
                  {busy ? '处理中…' : '保存并刷新'}
                </Text>
              </Button>
              <Button action={() => doRefresh(true)}>
                <Text
                  font={13}
                  fontWeight="bold"
                  padding={{ horizontal: 14, vertical: 9 }}
                  foregroundStyle="#FFFFFF"
                  background={<RoundedRectangle cornerRadius={10} style="continuous" fill="#10B981" />}
                >
                  一键测速
                </Text>
              </Button>
            </HStack>

            {statusMsg ? (
              <Text font={11.5} foregroundStyle="secondaryLabel">{statusMsg}</Text>
            ) : null}
          </VStack>

          {/* 2. Live Preview */}
          {snap ? (
            <VStack
              spacing={8}
              padding={14}
              frame={{ maxWidth: 'infinity', alignment: 'leading' }}
              background={<RoundedRectangle cornerRadius={14} style="continuous" fill={{ light: '#FFFFFF', dark: '#1C1F27' }} />}
            >
              <HStack>
                <Text font={14} fontWeight="bold">
                  {`当前在线：${snap.engine === 'stash' ? 'Stash' : 'Loon'} (${snap.mode.toUpperCase()})`}
                </Text>
                <Spacer minLength={0} />
                {snap.memoryMiB !== null ? (
                  <Text font={12} monospacedDigit foregroundStyle="secondaryLabel">
                    {`${snap.memoryMiB} MiB`}
                  </Text>
                ) : null}
              </HStack>

              {snap.groups.map(r => (
                <HStack key={r.id} spacing={8} alignment="center">
                  <Capsule frame={{ width: 4, height: 14 }} fill={r.isHome ? '#10B981' : '#5E5CE6'} />
                  <Text font={13} fontWeight="semibold" frame={{ width: 64, alignment: 'leading' }}>{r.label}</Text>
                  <Text font={12} foregroundStyle="secondaryLabel" lineLimit={1} frame={{ maxWidth: 'infinity', alignment: 'leading' }}>
                    {r.selected !== r.finalNode ? `${r.selected} → ${r.finalNode}` : r.finalNode}
                  </Text>
                  <Text font={12} monospacedDigit fontWeight="semibold">
                    {fmtLatency(r.latencyMs)}
                  </Text>
                </HStack>
              ))}
            </VStack>
          ) : null}

          <Text font={11} foregroundStyle="secondaryLabel">
            桌面添加方法：长按桌面 → 左上角「+」→ 搜索 Scripting → 选择小号 / 中号 / 大号组件 → 长按编辑组件，脚本选择「ProxyPulse」即可。
          </Text>
        </VStack>
      </ScrollView>
    </NavigationStack>
  )
}

Navigation.present({ element: <AppView /> }).then(() => Script.exit())
