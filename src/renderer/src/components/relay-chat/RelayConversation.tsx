import { useEffect, useEffectEvent, useRef, type KeyboardEvent } from 'react'
import { ArrowUp, ChevronUp, Laptop, RefreshCw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useRelayChat } from './RelayChatProvider'

export function RelayConversation() {
  const desk = useRelayChat()
  const workspaceId = useAppStoreKey('activeWorktreeId')
  const tabId = useAppStoreKey('activeTabId')
  const origin = useRef({ workspaceId, tabId })
  const leave = useEffectEvent(() => desk?.close())
  useEffect(() => {
    if (origin.current.workspaceId !== workspaceId || origin.current.tabId !== tabId) {
      leave()
    }
  }, [workspaceId, tabId])
  const viewport = useRef<HTMLDivElement>(null)
  const bottom = useRef(true)
  const composer = useRef<HTMLTextAreaElement>(null)
  const m = desk?.model
  const messages = m?.messages ?? m?.viewed?.page.messages
  const record = m?.viewed?.record
  const id = record?.id ?? m?.selected?.id
  useEffect(() => {
    bottom.current = true
    composer.current?.focus({ preventScroll: true })
  }, [id])
  useEffect(() => {
    const el = viewport.current
    if (el && bottom.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [messages, m?.output])
  if (!desk || !m) {
    return null
  }
  const { zh, hostLabel } = desk
  const title = record?.label ?? m.selected?.label
  const submit = () => {
    if (m.selected && !m.locked && m.draft.trim()) {
      bottom.current = true
      void m.run({ action: 'send', session: m.selected.id, text: m.draft })
    }
  }
  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      event.keyCode !== 229
    ) {
      event.preventDefault()
      submit()
    }
    event.stopPropagation()
  }
  return (
    <section
      aria-label={title}
      className="absolute inset-0 z-10 flex min-h-0 min-w-0 flex-col bg-background"
    >
      <header
        className="flex h-(--app-header-height) shrink-0 items-center gap-2 border-b border-border px-3"
        style={{ paddingRight: 'calc(var(--window-controls-width, 0px) + 3rem)' }}
      >
        <Laptop className="size-4 shrink-0 text-muted-foreground" />
        <span className="truncate text-xs text-muted-foreground">{hostLabel}</span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium" title={title}>
          {title}
        </span>
        {m.selected ? (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={zh ? '刷新' : 'Refresh'}
            disabled={m.disabled}
            onClick={() => m.selected && void m.run({ action: 'read', session: m.selected.id })}
          >
            <RefreshCw />
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={zh ? '关闭远程会话' : 'Close remote session'}
          onClick={desk.close}
        >
          <X />
        </Button>
      </header>
      <div
        className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto"
        ref={viewport}
        onScroll={(e) => {
          const el = e.currentTarget
          bottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48
        }}
      >
        <div className="mx-auto max-w-3xl space-y-5 px-5 py-6">
          {record && m.viewed?.page.older ? (
            <Button
              variant="ghost"
              size="sm"
              className="mx-auto flex"
              disabled={m.disabled}
              onClick={() => {
                m.setAuto(false)
                bottom.current = false
                void m.run({ action: 'transcript', session: record.id, older: true })
              }}
            >
              <ChevronUp />
              {zh ? '查看更早消息' : 'Earlier messages'}
            </Button>
          ) : null}
          {m.terminal ? (
            <pre className="font-mono text-sm whitespace-pre-wrap wrap-anywhere">{m.output}</pre>
          ) : (
            messages?.map((msg, index) => (
              <article
                key={[msg.role, msg.text.slice(0, 30), index].join('-')}
                className={
                  msg.role === 'user'
                    ? 'ml-auto w-fit max-w-[85%] rounded-2xl bg-muted px-4 py-3'
                    : 'space-y-1'
                }
              >
                {msg.role !== 'user' ? (
                  <div className="text-xs font-medium text-muted-foreground">
                    {msg.role === 'assistant' ? 'Codex' : msg.role}
                  </div>
                ) : null}
                <div className="text-sm leading-6 whitespace-pre-wrap wrap-anywhere select-text">
                  {msg.text}
                </div>
              </article>
            ))
          )}
        </div>
      </div>
      <footer className="mx-auto w-full max-w-3xl shrink-0 space-y-2 px-5 pb-5">
        {m.error ? (
          <div role="alert" className="text-sm text-destructive">
            {m.errors[m.error]} {m.errorCode}
          </div>
        ) : null}
        {m.selected?.writable ? (
          <form
            className="space-y-1 rounded-2xl border border-border bg-background p-2 shadow-sm"
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            <Textarea
              ref={composer}
              value={m.draft}
              maxLength={16384}
              disabled={m.busy === 'send'}
              onChange={(e) => m.setDraft(e.target.value)}
              onKeyDown={onKey}
              placeholder={
                m.terminal
                  ? zh
                    ? '输入单行命令'
                    : 'Enter a command'
                  : zh
                    ? '给 Codex 发消息'
                    : 'Message Codex'
              }
              variant="composite"
              className="max-h-48 min-h-16 resize-none"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="truncate px-2 text-xs text-muted-foreground">
                {hostLabel} ·{' '}
                {m.terminal ? (zh ? '终端 · 回车执行' : 'Terminal · Enter to execute') : 'Codex'}
              </span>
              {!m.auto ? (
                <Button type="button" size="sm" variant="ghost" onClick={() => m.setAuto(true)}>
                  {zh ? '回到最新' : 'Back to latest'}
                </Button>
              ) : null}
              <Button
                type="submit"
                aria-label={zh ? '发送' : 'Send'}
                size="icon-sm"
                disabled={m.locked || !m.draft.trim()}
              >
                <ArrowUp />
              </Button>
            </div>
          </form>
        ) : (
          <div className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
            {zh
              ? '这条历史记录只支持查看。可在「工作区」中打开正在运行的聊天。'
              : 'Read-only history. Open a live chat under Workspaces to reply.'}
          </div>
        )}
      </footer>
    </section>
  )
}
