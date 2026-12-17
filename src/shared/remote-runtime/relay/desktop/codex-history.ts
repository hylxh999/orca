import { lazyZodSchema } from '../../../schema/lazy-zod-schema'
import { createNonSecureContextUuid } from '../../../identifiers/non-secure-context-uuid'
import { z } from 'zod'
import type { HistoryPage, HistoryRow } from '../desktop-session-contract'

type Read = (method: string, params: unknown) => Promise<unknown>
const id = lazyZodSchema(() => z.string().min(1).max(16384))
const optionalText = lazyZodSchema(() => z.string().nullish())
const preview = lazyZodSchema(() => z.object({ role: z.string(), text: z.string() }))
const record = lazyZodSchema(() =>
  z.object({
    agent: z.literal('codex'),
    sessionId: id,
    title: optionalText,
    cwd: optionalText,
    filePath: optionalText,
    updatedAt: optionalText,
    modifiedAt: optionalText,
    createdAt: optionalText,
    messageCount: z.number().optional(),
    previewMessages: z.array(preview).catch([]),
    lastUserPrompt: optionalText,
    structuredSession: z.object({ sessionId: id }).nullish()
  })
)
const scan = lazyZodSchema(() =>
  z.object({
    sessions: z.array(z.unknown()),
    issues: z.array(z.unknown()).optional(),
    hiddenRowCount: z.number().optional(),
    wslReaderPreparing: z.boolean().optional()
  })
)
const textBlock = lazyZodSchema(() => z.object({ type: z.literal('text'), text: z.string() }))
const message = lazyZodSchema(() => z.object({ role: z.string(), blocks: z.array(z.unknown()) }))
const cursor = lazyZodSchema(() =>
  z.object({ epoch: id, sequence: z.number().int().nonnegative() })
)
const journal = lazyZodSchema(() =>
  z.object({
    ok: z.literal(true),
    page: z.object({
      sessionId: id,
      items: z.array(z.unknown()),
      fence: z.number().int().nonnegative().optional(),
      hasOlder: z.boolean().optional(),
      window: z.object({ oldest: cursor.nullish() }).optional()
    })
  })
)
const transcript = lazyZodSchema(() =>
  z.object({
    messages: z.array(z.unknown()),
    hasMore: z.boolean(),
    beforeOffset: z.number().int().nonnegative()
  })
)
type Entry = z.infer<typeof record>
type Position = z.infer<typeof cursor> | number
function render(rows: unknown[]) {
  return rows.flatMap((raw) => {
    const parsed = message.safeParse(raw)
    if (!parsed.success) {
      return []
    }
    const { role, blocks } = parsed.data
    const text = blocks
      .map((b) => textBlock.safeParse(b).data?.text)
      .filter(Boolean)
      .join('\n')
    return text.trim() ? [{ role, text }] : []
  })
}

export class CodexHistory {
  private entries = new Map<string, Entry>()
  private before?: { id: string; position: Position }
  clear() {
    this.entries.clear()
    this.before = undefined
  }

  async list(read: Read, limit: number, force: boolean) {
    const result = scan.parse(await read('aiVault.listSessions', { limit, force }))
    const entries = new Map<string, Entry>()
    const records: HistoryRow[] = []
    for (const raw of result.sessions) {
      const parsed = record.safeParse(raw)
      if (!parsed.success) {
        continue
      }
      const row = parsed.data
      const key = createNonSecureContextUuid()
      entries.set(key, row)
      const last =
        row.lastUserPrompt || row.previewMessages.findLast((m) => m.role === 'user')?.text || ''
      records.push({
        id: key,
        label: (row.title?.trim() || last || row.sessionId).slice(0, 512),
        cwd: row.cwd || '',
        date: row.updatedAt || row.modifiedAt || row.createdAt || '',
        count: row.messageCount,
        preview: last.slice(0, 512)
      })
    }
    records.sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0))
    this.before = undefined
    this.entries = entries
    return {
      records,
      issues: (result.issues?.length || 0) + Number(!!result.wslReaderPreparing),
      truncated: result.sessions.length + (result.hiddenRowCount ?? 0) >= limit
    }
  }

  async open(
    read: Read,
    key: string,
    older: boolean
  ): Promise<{ page: HistoryPage; owner?: string; fence?: number }> {
    const entry = this.entries.get(key)
    if (!entry || (older && this.before?.id !== key)) {
      throw new Error('Unknown history selection')
    }
    const position = older ? this.before?.position : undefined
    const owner = entry.structuredSession?.sessionId
    let next: Position | undefined
    let messages: HistoryPage['messages']
    let fence: number | undefined
    try {
      if (owner) {
        const { page } = journal.parse(
          await read('agentSession.history', {
            sessionId: owner,
            limit: 40,
            ...(position === undefined
              ? { direction: 'tail' }
              : { direction: 'before', cursor: position })
          })
        )
        if (page.sessionId !== owner) {
          throw new Error('Mismatched session')
        }
        messages = render(
          page.items.map((item) => z.object({ body: z.unknown() }).safeParse(item).data?.body)
        )
        fence = page.fence
        const head = page.window?.oldest
        if (
          page.hasOlder &&
          head &&
          (position === undefined ||
            (typeof position === 'object' &&
              position.epoch === head.epoch &&
              position.sequence > head.sequence))
        ) {
          next = head
        }
      } else {
        const page = transcript.parse(
          await read('nativeChat.readSession', {
            agent: 'codex',
            sessionId: entry.sessionId,
            limit: 40,
            transcriptPath: entry.filePath || undefined,
            beforeOffset: position,
            capabilities: { transcriptSourceOrder: 1 }
          })
        )
        messages = render(page.messages)
        if (
          page.hasMore &&
          page.beforeOffset > 0 &&
          (position === undefined || (typeof position === 'number' && page.beforeOffset < position))
        ) {
          next = page.beforeOffset
        }
      }
      if (!older && !messages.length && next === undefined && entry.previewMessages.length) {
        throw new Error('Preview only')
      }
    } catch (error) {
      if (older || !entry.previewMessages.length) {
        throw error
      }
      this.before = undefined
      return { page: { messages: entry.previewMessages, previewOnly: true, older: false } }
    }
    this.before = next === undefined ? undefined : { id: key, position: next }
    return { page: { messages, previewOnly: false, older: next !== undefined }, owner, fence }
  }
}
