import { useEffect, useRef, useState } from 'react'
import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'
import type {
  HistoryRow,
  HistoryPage,
  RelaySession
} from '../../../../../../shared/remote-runtime/relay/desktop-session-contract'

export type Catalog = {
  rows: HistoryRow[]
  issues: number
  limit: 100 | 500 | 2000
  truncated: boolean
}
export type Viewed = { record: HistoryRow; page: HistoryPage }
type Props = {
  zh: boolean
  catalog: Catalog
  viewed?: Viewed
  disabled: boolean
  load: (limit: Catalog['limit'], force: boolean) => void
  open: (row: HistoryRow, older: boolean) => void
  resume: (chat: RelaySession) => void
}

export function CodexHistoryPane({ zh, catalog, viewed, disabled, load, open, resume }: Props) {
  const [query, setQuery] = useState('')
  const [size, setSize] = useState(75)
  const transcript = useRef<HTMLDivElement>(null)
  const anchor = useRef(0)
  const filter = query.trim().toLowerCase()
  const rows = catalog.rows.filter((row) =>
    [row.label, row.cwd, row.preview].some((t) => t.toLowerCase().includes(filter))
  )
  const { page, record } = viewed || {}
  useEffect(() => {
    const el = transcript.current
    if (el) {
      el.scrollTop = el.scrollHeight - anchor.current
    }
  }, [viewed])
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          aria-label={zh ? '搜索 Codex 历史' : 'Search Codex history'}
          placeholder={zh ? '搜索标题、目录或最近的提问' : 'Title, folder or latest prompt'}
          className="min-w-40 flex-1"
          value={query}
          autoComplete="off"
          onChange={(e) => {
            setQuery(e.target.value)
            setSize(75)
          }}
        />
        <span className="text-xs text-muted-foreground">
          {rows.length} / {catalog.rows.length} {zh ? '条 Codex 记录' : 'Codex chats'}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => load(catalog.limit, true)}
        >
          {zh ? '重新扫描' : 'Rescan'}
        </Button>
        {catalog.truncated && catalog.limit < 2000 ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => load(catalog.limit === 100 ? 500 : 2000, false)}
          >
            {zh ? '查找更早会话' : 'Scan older sessions'}
          </Button>
        ) : null}
      </div>
      {catalog.issues > 0 || catalog.truncated ? (
        <p className="text-xs text-muted-foreground">
          {catalog.issues > 0
            ? zh
              ? '部分历史来源暂时不可用。'
              : 'Some sources are unavailable. '
            : ''}
          {catalog.truncated
            ? zh
              ? `当前扫描范围为主机最近 ${catalog.limit} 条记录（含其他助手）。`
              : `The scan covers ${catalog.limit} recent sessions across all agents.`
            : ''}
        </p>
      ) : null}
      <div className="grid gap-3 @lg/settings-section:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="max-h-96 min-w-0 space-y-1 scrollbar-sleek overflow-y-auto">
          {!rows.length ? (
            <p className="p-2 text-xs text-muted-foreground">
              {filter
                ? zh
                  ? '没有匹配的会话'
                  : 'No matches'
                : zh
                  ? '这台主机没有返回 Codex 记录。'
                  : 'No Codex records on this host.'}
            </p>
          ) : null}
          {rows.slice(0, size).map((row) => (
            <Button
              type="button"
              key={row.id}
              aria-pressed={row.id === record?.id}
              variant={row.id === record?.id ? 'secondary' : 'ghost'}
              disabled={disabled}
              className="h-auto w-full justify-start text-left"
              title={row.label}
              onClick={() => {
                anchor.current = 0
                open(row, false)
              }}
            >
              <span className="min-w-0 space-y-1">
                <span className="block truncate text-sm font-medium">{row.label}</span>
                <span className="block truncate text-xs font-normal text-muted-foreground">
                  {row.date.slice(0, 10)} {row.cwd}
                </span>
              </span>
            </Button>
          ))}
          {rows.length > size ? (
            <Button variant="ghost" type="button" size="sm" onClick={() => setSize(size + 75)}>
              {zh ? '显示更多' : 'Show more'}
            </Button>
          ) : null}
        </div>
        {record && page ? (
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="min-w-0 flex-1 truncate font-medium" title={record.label}>
                {record.label}
              </h3>
              {page.older ? (
                <Button
                  size="xs"
                  variant="outline"
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    const el = transcript.current
                    anchor.current = el ? el.scrollHeight - el.scrollTop : 0
                    open(record, true)
                  }}
                >
                  {zh ? '更早消息' : 'Earlier messages'}
                </Button>
              ) : null}
              {page.chat ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={disabled}
                  onClick={() => page.chat && resume({ ...page.chat, label: record.label })}
                >
                  {zh ? '继续聊天' : 'Continue chat'}
                </Button>
              ) : null}
            </div>
            <p className="truncate text-xs text-muted-foreground" title={record.cwd}>
              {record.cwd}{' '}
              {record.count !== undefined
                ? ` · ${record.count}${zh ? ' 条消息' : ' messages'}`
                : ''}
            </p>
            {!page.chat ? (
              <p className="text-xs text-muted-foreground">
                {page.previewOnly
                  ? zh
                    ? '仅预览 · 主机未返回完整正文。'
                    : 'Preview only · Full history unavailable.'
                  : zh
                    ? '只读 · 此记录没有可直接续聊的 Orca 会话。'
                    : 'Read only · No linked Orca chat.'}
              </p>
            ) : null}
            <div
              ref={transcript}
              className="h-72 space-y-3 scrollbar-sleek overflow-auto rounded-md bg-muted p-3"
            >
              {!page.messages.length ? (
                <p className="text-xs text-muted-foreground">
                  {zh ? '这一页没有文本消息。' : 'No text on this page.'}
                </p>
              ) : null}
              {page.messages.map((m, index) => (
                <div key={index} className="space-y-1">
                  <div className="text-xs font-medium text-muted-foreground">
                    {m.role === 'user'
                      ? zh
                        ? '你'
                        : 'You'
                      : m.role === 'assistant'
                        ? 'Codex'
                        : m.role}
                  </div>
                  <div className="text-sm leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {m.text}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="p-3 text-xs text-muted-foreground">
            {zh ? '选择一条历史会话查看消息。' : 'Choose a chat to read its history.'}
          </p>
        )}
      </div>
    </div>
  )
}
