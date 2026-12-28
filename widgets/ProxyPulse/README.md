# ProxyPulse · Stash + Loon 双模桌面小组件

专为 **Stash**（`Stash_Pro_V26.00.stoverride`）与 **Loon**（`Loon_V26.00`）双主力打造的极简省电 iOS 桌面小组件（基于 **Scripting** App）。

## 特性
- **双模自动切换**：自动探测本机 `127.0.0.1:9090/mcp`（Stash）与 `127.0.0.1:9270/mcp`（Loon），切换主力 App 后桌面组件自动跟切；
- **聚焦核心策略组**：一览 **家宽节点、Gemini、AI、YouTube、默认代理、Spotify/流媒体** 当前落地节点与实时延迟，大号组件额外展示家宽节点池（`US/JP/KR`）健康状态；
- **极致省电**：零后台高频定时任务（跟随 iOS 30 分钟自然调度），桌面右上角内置「刷新 / 测速」交互按钮，仅按需测当前核心落地节点；
- **100% 本地隐私**：MCP Key 仅保存在本机 iOS 钥匙串，仅访问 `127.0.0.1`，无任何第三方服务器上报。

## 一键安装（iPhone Safari 打开）
- **Scripting 一键导入**：
  `https://www.scripting.fun/import_scripts/?urls=%5B%22https%3A%2F%2Fraw.githubusercontent.com%2Fheru08050413%2FQX%2Fmain%2Fwidgets%2FProxyPulse%2FProxyPulse.scripting%22%5D`
- **直接下载 `.scripting` 包**：
  `https://raw.githubusercontent.com/heru08050413/QX/main/widgets/ProxyPulse/ProxyPulse.scripting`

## 首次使用
1. 导入后在 **Scripting** 中运行 **ProxyPulse**；
2. 分别填入你的 **Stash API Secret** 和 **Loon MCP Key**，点击 **保存并刷新**；
3. 回到桌面添加 **Scripting** 小组件（小号 / 中号 / 大号均可），长按编辑并将脚本设为 **ProxyPulse**。
