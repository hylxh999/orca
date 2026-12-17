import { lazyZodSchema } from '../../../schema/lazy-zod-schema'
import { createNonSecureContextUuid } from '../../../identifiers/non-secure-context-uuid'
import { z } from 'zod'
import {
  createStructuredAgentSessionOperationId,
  structuredAgentSessionPayloadFingerprint
} from '../../../agent-session/lifecycle/operations/structured-agent-session-mutation'
import type { RelayRpcClient } from '../client/relay-rpc-client'
import type { RelaySession, RelayReply } from '../desktop-session-contract'
export type Host = 'paired' | `runtime:${string}`
export type Target = RelaySession & { key: string; fence?: number }
type Failure = Extract<RelayReply, { ok: false }>['error']
export class Refusal extends Error {
  constructor(
    readonly reason: Failure,
    readonly code?: string
  ) {
    super(reason)
  }
}
const id = lazyZodSchema(() => z.string().min(1).max(16384))
const message = lazyZodSchema(() =>
  z.object({
    body: z.object({ kind: z.literal('message'), role: z.string(), blocks: z.array(z.unknown()) })
  })
)
const block = lazyZodSchema(() => z.object({ type: z.literal('text'), text: z.string() }))
const history = lazyZodSchema(() =>
  z.object({
    ok: z.literal(true),
    page: z.object({
      sessionId: id,
      fence: z.number().int().positive().optional(),
      items: z.array(z.unknown())
    })
  })
)
const output = lazyZodSchema(() => z.object({ terminal: z.object({ tail: z.array(z.string()) }) }))
const accepted = lazyZodSchema(() => z.object({ send: z.object({ accepted: z.literal(true) }) }))
const chatAccepted = lazyZodSchema(() =>
  z.object({ ok: z.literal(true), value: z.object({ clientMessageId: id }) })
)
const tail = (value: string) =>
  value
    .slice(-128 * 1024)
    .replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[ -/]*[@-~]`, 'g'), '')

export async function request(
  client: RelayRpcClient,
  method: string,
  params?: unknown,
  host?: Host
) {
  const response = await client.sendRequest(method, params, host === 'paired' ? undefined : host)
  if (!response.ok) {
    throw new Refusal('rejected', response.error?.code)
  }
  return response.result
}

async function sendLine(
  client: RelayRpcClient,
  host: Host,
  terminal: string,
  text: string,
  clientId: string
) {
  const mobile = { type: 'mobile', id: clientId }
  let release: (() => void) | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(new Refusal('unavailable')), 20000)
      release = client.subscribe(
        'terminal.subscribe',
        {
          terminal,
          client: mobile,
          capabilities: { terminalBinaryStream: 1, mobileInputLeaseOnly: 1 }
        },
        (event) => {
          if (typeof event !== 'object' || !event || !('type' in event)) {
            return
          }
          if (event.type === 'subscribed') {
            resolve()
          }
          if (event.type === 'error' || event.type === 'end') {
            reject(new Refusal('unavailable'))
          }
        },
        host === 'paired' ? undefined : host
      )
    })
    const result = await request(
      client,
      'terminal.send',
      { terminal, client: mobile, text, enter: true, interrupt: false },
      host
    )
    if (!accepted.safeParse(result).success) {
      throw new Refusal('rejected')
    }
  } finally {
    clearTimeout(timer)
    release?.()
  }
}

export async function readSession(
  client: RelayRpcClient,
  target: Target,
  host: Host
): Promise<{ output: string; messages?: { role: string; text: string }[] }> {
  if (target.kind === 'terminal') {
    const result = output.parse(
      await request(client, 'terminal.read', { terminal: target.key, limit: 200 }, host)
    )
    return { output: tail(result.terminal.tail.join('\n')) }
  }
  const { page } = history.parse(
    await request(
      client,
      'agentSession.history',
      { sessionId: target.key, direction: 'tail', limit: 40 },
      host
    )
  )
  if (page.sessionId !== target.key) {
    throw new Refusal('invalid')
  }
  target.fence = page.fence
  const messages: { role: string; text: string }[] = []
  for (const row of page.items) {
    const item = message.safeParse(row)
    if (!item.success) {
      continue
    }
    const body = item.data.body
    const text = body.blocks
      .map((value) => block.safeParse(value).data?.text)
      .filter(Boolean)
      .join('\n')
    if (text) {
      messages.push({ role: body.role, text: tail(text) })
    }
  }
  return { messages, output: tail(messages.map((m) => [m.role, m.text].join('\n')).join('\n\n')) }
}
export async function sendSession(
  client: RelayRpcClient,
  target: Target,
  host: Host,
  text: string,
  clientId: string
) {
  if (
    !target.writable ||
    typeof text !== 'string' ||
    !text.trim() ||
    text.length > 16384 ||
    Array.from(text).some((ch) => {
      const n = ch.charCodeAt(0)
      return (n < 32 && n !== 9 && n !== 10) || n === 127
    })
  ) {
    throw new Refusal('invalid')
  }
  if (target.kind === 'terminal') {
    if (/[\n\t]/.test(text)) {
      throw new Refusal('invalid')
    }
    await sendLine(client, host, target.key, text, clientId)
  } else {
    if (target.fence === undefined) {
      throw new Refusal('unavailable')
    }
    const body = {
      kind: 'message',
      role: 'user',
      blocks: [{ type: 'text', text: text.trimEnd() }]
    }
    const sessionId = target.key
    const envelope = {
      sessionId,
      // The host ledger validates the operation timestamp before accepting a new send.
      clientOperationId: createStructuredAgentSessionOperationId(() =>
        createNonSecureContextUuid()
      ),
      expectedRuntimeFence: target.fence,
      payloadFingerprint: structuredAgentSessionPayloadFingerprint({
        method: 'agentSession.send',
        sessionId,
        fields: { body }
      })
    }
    const result = await request(client, 'agentSession.send', { envelope, body }, host)
    const refused = z
      .object({ ok: z.literal(false), refusal: z.object({ code: z.string() }) })
      .safeParse(result)
    if (refused.success) {
      const code = refused.data.refusal.code
      throw new Refusal(code === 'agent_session_operation_unknown' ? 'unknown' : 'rejected', code)
    }
    if (!chatAccepted.safeParse(result).success) {
      throw new Refusal('unknown')
    }
  }
}
