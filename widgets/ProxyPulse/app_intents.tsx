// ProxyPulse app_intents.tsx — Interactive Home Screen widget buttons
import { AppIntentManager, AppIntentProtocol, Widget } from 'scripting'
import { refreshSnapshot } from './client'

export const RefreshIntent = AppIntentManager.register({
  name: 'ProxyPulseRefreshIntent',
  protocol: AppIntentProtocol.AppIntent,
  perform: async (_: undefined) => {
    try { await refreshSnapshot(false) } catch {}
    try { await Widget.reloadAll() } catch {}
  },
})

export const ProbeIntent = AppIntentManager.register({
  name: 'ProxyPulseProbeIntent',
  protocol: AppIntentProtocol.AppIntent,
  perform: async (_: undefined) => {
    try { await refreshSnapshot(true) } catch {}
    try { await Widget.reloadAll() } catch {}
  },
})
