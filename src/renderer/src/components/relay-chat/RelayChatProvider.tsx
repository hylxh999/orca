import { createContext, useContext, useState, type ReactNode } from 'react'
import { useIntlLocale } from '@/i18n/use-translate'
import { useRelayBrowser } from '../settings/runtime-environments/relay/use-relay-browser'
import type {
  RelayAction,
  RelaySession,
  HistoryRow
} from '../../../../shared/remote-runtime/relay/desktop-session-contract'

function useRelayChatController(dispatch: RelayAction) {
  const zh = useIntlLocale().startsWith('zh')
  const model = useRelayBrowser({ dispatch, zh, desktop: true })
  const [scope, setScope] = useState('')
  const [visible, setVisible] = useState(false)
  const [query, setQuery] = useState('')
  const [live, setLive] = useState(false)
  const deviceLabel = model.device
    ? (zh ? '配对电脑 ' : 'Paired PC ') + model.device.fingerprint.slice(-4)
    : zh
      ? '配对电脑…'
      : 'Pair computer…'
  const hostLabel = scope.startsWith('runtime:')
    ? (model.device?.hosts.find((row) => row.id === scope)?.label ?? 'SSH')
    : deviceLabel
  function close() {
    setVisible(false)
    model.setAuto(false)
  }
  function returnLocal() {
    close()
    setScope('')
  }
  async function choose(host: string, workspaces = false) {
    if (model.disabled) {
      return
    }
    close()
    setQuery('')
    setScope(host)
    setLive(workspaces)
    model.setCatalog(undefined)
    model.setSessions(undefined)
    model.setWorkspaces(undefined)
    model.setViewed(undefined)
    model.clearView()
    if (!model.device) {
      return
    }
    if (!model.device.connected) {
      const connected = await model.run({ action: 'reconnect' })
      if (!connected?.ok) {
        return
      }
    }
    await model.run(
      workspaces ? { action: 'workspaces', host } : { action: 'history', host, limit: 100 }
    )
  }
  async function open(item: RelaySession | HistoryRow, onOpened?: () => void) {
    if (model.disabled) {
      return
    }
    model.clearView()
    model.setViewed(undefined)
    model.setAuto(true)
    if ('kind' in item) {
      model.setSelected(item)
    }
    const reply = await model.run(
      'kind' in item
        ? { action: 'read', session: item.id }
        : { action: 'transcript', session: item.id }
    )
    if (reply?.ok) {
      setVisible(true)
      onOpened?.()
    }
  }
  return {
    model,
    zh,
    scope,
    live,
    visible,
    query,
    setQuery,
    choose,
    open,
    close,
    returnLocal,
    hostLabel,
    deviceLabel
  }
}
type Controller = ReturnType<typeof useRelayChatController>
const RelayContext = createContext<Controller | null>(null)
export function useRelayChat() {
  return useContext(RelayContext)
}
function ConnectedRelayProvider({
  children,
  dispatch
}: {
  children: ReactNode
  dispatch: RelayAction
}) {
  const value = useRelayChatController(dispatch)
  return <RelayContext.Provider value={value}>{children}</RelayContext.Provider>
}
export function RelayChatProvider({ children }: { children: ReactNode }) {
  const dispatch = window.api?.mobile?.desktopRelay
  return dispatch ? (
    <ConnectedRelayProvider dispatch={dispatch}>{children}</ConnectedRelayProvider>
  ) : (
    children
  )
}
