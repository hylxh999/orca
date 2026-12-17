import { VaultHostScopeMenu } from '../right-sidebar/ai-vault/panel/AiVaultPanelControls'
import { useEffect, useImperativeHandle, useRef, type ReactNode, type Ref } from 'react'
import { MessageSquare, RefreshCw, SquareTerminal, Folder, ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useRelayChat } from './RelayChatProvider'
import { RelayPairingForm } from '../settings/runtime-environments/relay/RelayPairingForm'
import type { AiVaultPanelHandle } from '../right-sidebar/ai-vault/scope/ai-vault-panel-handle'

type Props = {
  menu: React.ComponentProps<typeof VaultHostScopeMenu>
  headerAction?: ReactNode
  ref?: Ref<AiVaultPanelHandle>
  onSessionOpened?: () => void
}
export function RelayHistory({ menu, headerAction, ref, onSessionOpened }: Props) {
  const desk = useRelayChat()
  const input = useRef<HTMLInputElement>(null)
  useImperativeHandle(
    ref,
    () => ({
      focusSearch: () => input.current?.select(),
      clearSearch: () => {
        if (!desk?.query) {
          return false
        }
        desk.setQuery('')
        return true
      }
    }),
    [desk]
  )
  const initialLoad =
    desk?.scope &&
    desk.model.device?.connected &&
    !desk.live &&
    !desk.model.catalog &&
    !desk.model.disabled &&
    !desk.model.error
  useEffect(() => {
    if (initialLoad && desk) {
      void desk.choose(desk.scope)
    }
  }, [desk, initialLoad])
  if (!desk) {
    return null
  }
  const { scope, model: m, choose, query, setQuery, live, open, zh, hostLabel } = desk
  const matches = (s: string) => s.toLowerCase().includes(query.trim().toLowerCase())
  const history =
    m.catalog?.rows.filter((r) => matches([r.label, r.preview, r.cwd].join(' '))) ?? []
  const places = m.workspaces?.filter((row) => matches(row.label)) ?? []
  const sessions = m.sessions?.filter((row) => matches(row.label)) ?? []
  const refresh = () =>
    live
      ? void choose(scope, true)
      : void m.run({ action: 'history', host: scope, limit: m.catalog?.limit ?? 100, force: true })
  return (
    <section className="@container/ai-vault flex h-full min-h-0 flex-col bg-sidebar">
      <div className="shrink-0 space-y-2 border-b border-sidebar-border px-2.5 py-2">
        <div className="flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold">
              {zh ? '智能体会话历史' : 'Agent Session History'}
            </div>
            <div className="truncate text-xs text-muted-foreground">{hostLabel}</div>
          </div>
          <VaultHostScopeMenu {...menu} />
          {m.device?.connected ? (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={zh ? '刷新会话' : 'Refresh sessions'}
              disabled={m.disabled}
              onClick={refresh}
            >
              <RefreshCw />
            </Button>
          ) : null}
          {headerAction}
        </div>
        {m.device?.connected ? (
          <>
            <div className="flex gap-1">
              <Button
                variant={live ? 'ghost' : 'secondary'}
                size="sm"
                aria-pressed={!live}
                disabled={m.disabled}
                onClick={() => void choose(scope)}
              >
                Codex
              </Button>
              <Button
                variant={live ? 'secondary' : 'ghost'}
                size="sm"
                aria-pressed={live}
                disabled={m.disabled}
                onClick={() => void choose(scope, true)}
              >
                {zh ? '工作区' : 'Workspaces'}
              </Button>
            </div>
            <div className="relative">
              <Input
                ref={input}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={zh ? '搜索会话' : 'Search sessions'}
              />
            </div>
          </>
        ) : null}
      </div>
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto p-2">
        {m.error ? (
          <p role="alert" className="p-2 text-xs text-destructive">
            {m.errors[m.error]}
          </p>
        ) : null}
        {!m.device ? (
          <RelayPairingForm model={m} zh={zh} />
        ) : !m.device.connected ? (
          <Button disabled={m.disabled} onClick={() => void choose(scope, live)}>
            {zh ? '重新连接' : 'Reconnect'}
          </Button>
        ) : (
          <>
            {m.pending ? (
              <p role="status" className="p-2 text-xs text-muted-foreground">
                {zh ? '正在读取…' : 'Loading…'}
              </p>
            ) : null}
            {live ? (
              <>
                {m.sessions ? (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={m.disabled}
                      onClick={() => void choose(scope, true)}
                    >
                      <ArrowLeft />
                      {m.current?.label}
                    </Button>
                    {sessions.map((session) => (
                      <Button
                        key={session.id}
                        variant={session.id === m.selected?.id ? 'secondary' : 'ghost'}
                        disabled={m.disabled}
                        className="w-full justify-start"
                        onClick={() => void open(session, onSessionOpened)}
                      >
                        {session.kind === 'chat' ? <MessageSquare /> : <SquareTerminal />}
                        <span className="truncate">{session.label}</span>
                      </Button>
                    ))}
                  </>
                ) : (
                  places.map((row) => (
                    <Button
                      key={row.id}
                      variant="ghost"
                      disabled={m.disabled}
                      className="w-full justify-start"
                      onClick={() => {
                        setQuery('')
                        void m.run({ action: 'sessions', workspace: row.id })
                      }}
                    >
                      <Folder />
                      <span className="truncate">{row.label}</span>
                    </Button>
                  ))
                )}
              </>
            ) : (
              <>
                {history.map((row) => (
                  <Button
                    key={row.id}
                    variant={row.id === m.viewed?.record.id ? 'secondary' : 'ghost'}
                    className="h-auto w-full justify-start text-left"
                    disabled={m.disabled}
                    onClick={() => void open(row, onSessionOpened)}
                  >
                    <MessageSquare className="shrink-0 text-muted-foreground" />
                    <span className="block min-w-0 flex-1 space-y-1">
                      <span className="block truncate">{row.label}</span>
                      <span
                        className="block truncate text-xs text-muted-foreground"
                        title={row.cwd}
                      >
                        {row.preview || row.cwd}
                      </span>
                    </span>
                    <span className="text-xs text-muted-foreground">{row.date.slice(5, 10)}</span>
                  </Button>
                ))}
                {m.catalog?.truncated && m.catalog.limit < 2000 ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={m.disabled}
                    onClick={() =>
                      void m.run({
                        action: 'history',
                        host: scope,
                        limit: m.catalog?.limit === 100 ? 500 : 2000
                      })
                    }
                  >
                    {zh ? '加载更多' : 'Show more'}
                  </Button>
                ) : null}
              </>
            )}
            {!m.busy &&
            !m.error &&
            !(live ? (m.sessions ? sessions.length : places.length) : history.length) ? (
              <p className="p-3 text-sm text-muted-foreground">
                {zh ? '没有匹配的会话' : 'No matching sessions'}
              </p>
            ) : null}
          </>
        )}
      </div>
    </section>
  )
}
