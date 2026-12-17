import { boundHostList } from '../../../host-picker/bounded-host-list'
import { useState } from 'react'
import { Input } from '../../../ui/input'
import { CodexHistoryPane } from './CodexHistoryPane'
import { History, Laptop, MessageSquare, SquareTerminal } from 'lucide-react'
import { Button } from '../../../ui/button'
import { Textarea } from '../../../ui/textarea'
import { useRelayBrowser } from './use-relay-browser'
import { RelayPairingForm } from './RelayPairingForm'
import type { RelayAction } from '../../../../../../shared/remote-runtime/relay/desktop-session-contract'
export function RelayBrowser({ dispatch, zh }: { dispatch: RelayAction; zh: boolean }) {
  const model = useRelayBrowser({ dispatch, zh })
  const {
    auto,
    busy,
    catalog,
    clearView,
    checkedAt,
    current,
    device,
    disabled,
    draft,
    error,
    errorCode,
    errors,
    expires,
    onOutputScroll,
    host,
    hostName,
    locked,
    log,
    output,
    pending,
    run,
    selected,
    sessions,
    setAuto,
    setCatalog,
    setDraft,
    setError,
    setHost,
    setSelected,
    setSessions,
    setViewed,
    setWorkspace,
    setWorkspaces,
    storage,
    terminal,
    truncated,
    updated,
    viewed,
    workspace,
    workspaces
  } = model
  const placeholder = terminal
    ? zh
      ? '输入单行命令或提示词'
      : 'Enter one command or prompt'
    : zh
      ? '给 Codex 发送消息'
      : 'Message Codex'
  const [filter, setFilter] = useState('')
  const hosts = device?.hosts ?? []
  const matches =
    hosts.length > 20 && filter
      ? hosts.filter((h) => hostName(h).toLowerCase().includes(filter.toLowerCase()))
      : hosts
  const { shown } = boundHostList(matches, { limit: 20 })
  return (
    <div className="min-w-0 space-y-3 rounded-lg border border-border bg-background p-3 text-sm">
      {storage === 'blocked' || storage === 'corrupt' || !device ? (
        <RelayPairingForm model={model} zh={zh} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Laptop className="size-4" />
            <span>
              {device.connected ? (zh ? '已连接' : 'Connected') : zh ? '已断开' : 'Disconnected'}
            </span>
            <code className="mr-auto text-xs text-muted-foreground">{device.fingerprint}</code>
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={disabled}
              onClick={() => void run({ action: device.connected ? 'disconnect' : 'reconnect' })}
            >
              {device.connected ? (zh ? '断开' : 'Disconnect') : zh ? '重连' : 'Reconnect'}
            </Button>
            {!device.connected ? (
              <Button
                type="button"
                size="xs"
                variant="ghost"
                disabled={disabled}
                onClick={() => void run({ action: 'forget' })}
              >
                {zh ? '忘记设备' : 'Forget'}
              </Button>
            ) : null}
          </div>
          {storage ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {storage === 'saved' ? (
                <span>
                  {expires && expires <= checkedAt
                    ? '凭据已到期，请断开并忘记设备后重新配对。'
                    : '已在本机加密保存 · 打开远程设备时自动重连'}
                  {expires && expires > checkedAt
                    ? ` · 当前有效期至 ${new Date(expires).toLocaleDateString(zh ? 'zh-CN' : 'en-US')}`
                    : ''}
                </span>
              ) : (
                <>
                  <span>
                    {storage === 'failed' ? '系统安全存储写入失败，本次连接仍可用。' : '仅本次连接'}
                  </span>
                  {device.connected ? (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={disabled}
                      onClick={() => void run({ action: 'saveDevice' })}
                    >
                      {storage === 'failed' ? '重试保存' : '记住设备'}
                    </Button>
                  ) : null}
                </>
              )}
            </div>
          ) : null}
          {device.connected ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1">
                {hosts.length > 20 ? (
                  <Input
                    placeholder={zh ? '搜索主机' : 'Find a host'}
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  />
                ) : null}
                {shown.map((h) => (
                  <Button
                    type="button"
                    key={h.id}
                    size="sm"
                    variant={host === h.id ? 'secondary' : 'outline'}
                    aria-pressed={host === h.id}
                    disabled={disabled}
                    onClick={() => {
                      clearView()
                      setCatalog(undefined)
                      setViewed(undefined)
                      setWorkspaces(undefined)
                      setSessions(undefined)
                      setHost(h.id)
                      setWorkspace('')
                      void run({ action: 'workspaces', host: h.id })
                    }}
                  >
                    {hostName(h)}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant={catalog ? 'secondary' : 'outline'}
                  size="sm"
                  aria-pressed={!!catalog}
                  disabled={disabled}
                  onClick={() =>
                    void run({ action: 'history', host: host || 'paired', limit: 100 })
                  }
                >
                  <History />
                  {zh ? 'Codex 历史' : 'Codex history'}
                </Button>
                <span className="text-xs text-muted-foreground">
                  {zh ? '整台主机' : 'All folders on'} ·{' '}
                  {hostName(device.hosts.find((h) => h.id === host) ?? { id: 'paired', label: '' })}
                </span>
              </div>
              {catalog ? (
                <CodexHistoryPane
                  zh={zh}
                  catalog={catalog}
                  viewed={viewed}
                  disabled={disabled}
                  load={(limit, force) => void run({ action: 'history', host, limit, force })}
                  open={(row, older) => void run({ action: 'transcript', session: row.id, older })}
                  resume={(chat) => {
                    clearView()
                    setCatalog(undefined)
                    setViewed(undefined)
                    setSessions([chat])
                    setSelected(chat)
                    void run({ action: 'read', session: chat.id })
                  }}
                />
              ) : null}
              {workspaces ? (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="mr-1 text-xs text-muted-foreground">
                    {zh ? '工作区' : 'Workspaces'}
                  </span>
                  {workspaces.length === 0 ? (
                    <span>{zh ? '暂无工作区' : 'No workspaces'}</span>
                  ) : (
                    workspaces.map((w) => (
                      <Button
                        type="button"
                        key={w.id}
                        variant={workspace === w.id ? 'secondary' : 'ghost'}
                        size="xs"
                        disabled={disabled}
                        aria-pressed={workspace === w.id}
                        className="max-w-full"
                        onClick={() => {
                          clearView()
                          setSessions(undefined)
                          setWorkspace(w.id)
                          void run({ action: 'sessions', workspace: w.id })
                        }}
                      >
                        <span className="truncate">{w.label}</span>
                      </Button>
                    ))
                  )}
                </div>
              ) : null}
              {sessions ? (
                <div className="grid gap-2 @lg/settings-section:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]">
                  <div className="scrollbar-sleek max-h-72 space-y-1 overflow-y-auto">
                    {sessions.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        {zh ? '没有打开的终端或 Codex 聊天' : 'No open terminals or Codex chats'}
                      </p>
                    ) : (
                      sessions.map((s) => (
                        <Button
                          type="button"
                          disabled={disabled}
                          key={s.id}
                          size="sm"
                          variant={s.id === selected?.id ? 'secondary' : 'ghost'}
                          aria-pressed={s.id === selected?.id}
                          className="w-full justify-start"
                          onClick={() => {
                            if (selected?.id !== s.id) {
                              clearView()
                              setSelected(s)
                            }
                            void run({ action: 'read', session: s.id })
                          }}
                        >
                          {s.kind === 'terminal' ? <SquareTerminal /> : <MessageSquare />}
                          <span className="truncate">{s.label}</span>
                        </Button>
                      ))
                    )}
                  </div>
                  {selected ? (
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                        <span className="mr-auto truncate">
                          {current ? `${current.label} / ` : ''}
                          {selected.label} · {terminal ? (zh ? '终端' : 'Terminal') : 'Codex'}
                        </span>
                        {updated ? (
                          <time>{updated.toLocaleTimeString(zh ? 'zh-CN' : 'en-US')}</time>
                        ) : null}
                        <Button
                          size="xs"
                          type="button"
                          variant="ghost"
                          onClick={() => setAuto(!auto)}
                          aria-pressed={auto}
                        >
                          {auto ? (zh ? '暂停刷新' : 'Pause') : zh ? '自动刷新' : 'Auto refresh'}
                        </Button>
                        <Button
                          size="xs"
                          type="button"
                          variant="outline"
                          disabled={disabled}
                          onClick={() => void run({ action: 'read', session: selected.id })}
                        >
                          {zh ? '刷新' : 'Refresh'}
                        </Button>
                      </div>
                      <pre
                        ref={log}
                        onScroll={(e) => onOutputScroll(e.currentTarget)}
                        className="scrollbar-sleek h-64 overflow-auto rounded-md bg-muted p-3 font-mono text-xs leading-5 whitespace-pre-wrap [overflow-wrap:anywhere]"
                      >
                        {output ?? ''}
                      </pre>
                      <form
                        className="flex items-end gap-2"
                        onSubmit={(e) => {
                          e.preventDefault()
                          if (!locked && draft.trim()) {
                            void run({ action: 'send', session: selected.id, text: draft })
                          }
                        }}
                      >
                        {terminal ? (
                          <Input
                            className="min-w-0 flex-1"
                            value={draft}
                            maxLength={16384}
                            disabled={locked}
                            placeholder={placeholder}
                            aria-label={placeholder}
                            autoComplete="off"
                            spellCheck={false}
                            onPaste={(e) => {
                              if (/[\r\n\t]/.test(e.clipboardData.getData('text'))) {
                                e.preventDefault()
                                setError('invalid')
                              }
                            }}
                            onChange={(e) => setDraft(e.target.value)}
                          />
                        ) : (
                          <Textarea
                            className="min-w-0 flex-1"
                            disabled={locked}
                            value={draft}
                            maxLength={16384}
                            placeholder={placeholder}
                            aria-label={placeholder}
                            onChange={(e) => setDraft(e.target.value)}
                          />
                        )}
                        <Button type="submit" size="sm" disabled={locked || !draft.trim()}>
                          {terminal ? (zh ? '发送并回车' : 'Send + Enter') : zh ? '发送' : 'Send'}
                        </Button>
                      </form>
                      {!selected.writable ? (
                        <p className="text-xs text-muted-foreground">
                          {zh ? '此终端只读' : 'Read-only terminal'}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
              {truncated ? (
                <p className="text-xs text-muted-foreground">
                  {zh ? '主机仅返回了部分结果。' : 'The host returned a partial list.'}
                </p>
              ) : null}
            </div>
          ) : null}
        </>
      )}
      {pending ? (
        <p role="status" className="text-xs text-muted-foreground">
          {busy === 'history'
            ? zh
              ? '正在扫描远程主机上的 Codex 历史…'
              : 'Scanning Codex history…'
            : busy === 'pair' || busy === 'reconnect'
              ? zh
                ? '正在验证设备并建立加密连接…'
                : 'Verifying the device and opening an encrypted connection…'
              : busy === 'send'
                ? zh
                  ? '正在发送并刷新会话…'
                  : 'Sending and refreshing…'
                : zh
                  ? '正在读取远程数据…'
                  : 'Reading from the host…'}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {errorCode === 'agent_session_checkpoint_stale' && zh
            ? '远端会话已更新，请刷新后再发送。'
            : errorCode === 'agent_session_operation_invalid' && zh
              ? '主机拒绝了操作编号或消息格式，请核对两台电脑的时间和版本。'
              : errors[error]}
          {errorCode ? <code className="ml-2">{errorCode}</code> : null}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {storage
          ? '断开会保留已保存的配对。要从本机删除，请断开后点「忘记设备」。要撤销授权，请在对方的「移动端」设置中移除此设备。'
          : zh
            ? '凭据仅保留在当前窗口内。关闭或重载后需要重新配对。要撤销访问，请在对方的「移动端」设置中移除此设备。'
            : 'Credentials stay in this window until it closes or reloads. Revoke access in Mobile settings on the paired computer.'}
      </p>
    </div>
  )
}
