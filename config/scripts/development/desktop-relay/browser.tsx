import './no-eval'
import { createRoot } from 'react-dom/client'
import { Monitor } from 'lucide-react'
import { gunzipSync } from 'fflate'
import { RelayBrowser } from '@/components/settings/runtime-environments/relay/RelayBrowser'
import { WEB_PAIRED_E2EE_PRIMITIVES } from '@/web/runtime/security/web-paired-e2ee-primitives'
import { DesktopRelayConnection } from '../../../../src/shared/remote-runtime/relay/desktop/connection'
import { DesktopRelaySessions } from '../../../../src/shared/remote-runtime/relay/desktop/sessions'
import { inflateCompressedFrame } from '../../../../src/shared/remote-runtime/e2ee/paired-e2ee-compressed-frame'

import {
  bindPairingStore,
  type PairingStore
} from '../../../../src/shared/remote-runtime/relay/desktop/pairing-store'

const connection = new DesktopRelayConnection({
  primitives: WEB_PAIRED_E2EE_PRIMITIVES,
  createSocket(url, events) {
    const socket = new WebSocket(url)
    socket.binaryType = 'arraybuffer'
    socket.onopen = () => events.onOpen()
    socket.onmessage = (e) => events.onMessage(e.data)
    socket.onerror = () => events.onError()
    socket.onclose = (e) => events.onClose(e.code, e.reason)
    return socket
  },
  decodeBinary: (raw) => (raw instanceof ArrayBuffer ? new Uint8Array(raw) : null),
  inflateFrame: (frame) =>
    inflateCompressedFrame(frame, {
      gunzip: (bytes, limit) => gunzipSync(bytes, { out: new Uint8Array(limit) }),
      decodeUtf8: (bytes) => new TextDecoder().decode(bytes)
    })
})
const sessions = new DesktopRelaySessions(connection)
declare global {
  interface Window {
    webkit?: { messageHandlers?: { orca2Pairing?: PairingStore } }
  }
}
const store = window.webkit?.messageHandlers?.orca2Pairing
const dispatch = store
  ? bindPairingStore(store, connection, sessions)
  : sessions.dispatch.bind(sessions)
const scheme = matchMedia('(prefers-color-scheme: dark)')
function syncTheme() {
  document.documentElement.classList.toggle('dark', scheme.matches)
}
syncTheme()
scheme.addEventListener('change', syncTheme)
const root = createRoot(document.getElementById('app')!)
window.addEventListener('pagehide', () => {
  root.unmount()
  sessions.dispose()
})
window.addEventListener('pageshow', (e) => {
  if (e.persisted) {
    location.reload()
  }
})
root.render(
  <main className="@container/settings-section mx-auto max-w-5xl space-y-5 px-5 py-12">
    <header className="flex items-center gap-3">
      <div className="rounded-xl border border-border bg-background p-3">
        <Monitor className="size-6" />
      </div>
      <div>
        <p className="text-xs text-muted-foreground">Orca2 · 0.3 · Orca Relay 非官方预览版</p>
        <h1 className="text-xl font-semibold">远程设备</h1>
      </div>
    </header>
    <RelayBrowser dispatch={dispatch} zh={true} />
    <p className="text-xs leading-5 text-muted-foreground">
      点「Codex 历史」搜索配对电脑的聊天。查看 SSH
      历史时，先选对应主机。点工作区可查看已打开的聊天和终端，终端命令发送后会自动回车。
    </p>
  </main>
)
