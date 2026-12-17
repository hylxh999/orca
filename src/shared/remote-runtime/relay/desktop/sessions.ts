import { lazyZodSchema } from '../../../schema/lazy-zod-schema'
import { createNonSecureContextUuid } from '../../../identifiers/non-secure-context-uuid'
import { CodexHistory } from './codex-history'
import { z } from 'zod'
import { type Host, type Target, Refusal, request, readSession, sendSession } from './session-io'
import type {
  RelaySession,
  RelayChoice,
  RelayCommand,
  RelayReply
} from '../desktop-session-contract'
import type { DesktopRelayConnection } from './connection'
import { parseInvite } from './connection'

const id = lazyZodSchema(() => z.string().min(1).max(16384))
const label = lazyZodSchema(() => z.string().nullish())
const hostList = lazyZodSchema(() =>
  z.object({
    hosts: z.array(z.object({ hostId: id, label: id, relay: z.string() }))
  })
)
const workspaceList = lazyZodSchema(() =>
  z.object({
    worktrees: z.array(
      z.object({
        worktreeId: id,
        displayName: label,
        repo: label,
        branch: label,
        path: label,
        isArchived: z.boolean().optional()
      })
    ),
    truncated: z.boolean().optional()
  })
)
const terminalList = lazyZodSchema(() =>
  z.object({
    terminals: z.array(
      z.object({ handle: id, title: label, writable: z.boolean(), worktreeId: id })
    ),
    truncated: z.boolean().optional()
  })
)
const chatTab = lazyZodSchema(() =>
  z.object({
    type: z.literal('agent-session'),
    title: label,
    sessionId: id,
    agent: z.string()
  })
)
const tabList = lazyZodSchema(() => z.object({ tabs: z.array(z.unknown()) }))
function isHost(id: string): id is Host {
  return id === 'paired' || id.startsWith('runtime:')
}
export class DesktopRelaySessions {
  private hosts: RelayChoice[] = []
  private host: Host = 'paired'
  private workspaces: RelayChoice[] = []
  private targets: Target[] = []
  private active = false
  private readonly catalog = new CodexHistory()

  constructor(private readonly connection: DesktopRelayConnection) {}

  private state() {
    const { connected, paired, fingerprint } = this.connection
    return paired ? { connected, fingerprint, hosts: this.hosts } : null
  }

  dispose() {
    this.connection.forget()
    this.reset()
  }
  private reset() {
    this.catalog.clear()
    this.hosts = []
    this.workspaces = []
    this.targets = []
    this.host = 'paired'
  }

  async dispatch(command: RelayCommand): Promise<RelayReply> {
    if (command?.action === 'status') {
      return { ok: true, device: this.state() }
    }
    if (this.active) {
      return { ok: false, error: 'busy' }
    }
    this.active = true
    try {
      return await this.run(command)
    } catch (e) {
      const error =
        e instanceof Refusal
          ? e.reason
          : command?.action === 'send'
            ? 'unknown'
            : this.connection.connected
              ? 'unavailable'
              : 'offline'
      const code =
        e instanceof Refusal && e.code && /^[a-zA-Z0-9_:-]{1,80}$/.test(e.code) ? e.code : undefined
      return { ok: false, error, code }
    } finally {
      this.active = false
    }
  }

  private async run(command: RelayCommand): Promise<RelayReply> {
    const connection = this.connection
    switch (command.action) {
      case 'importMacPairing':
      case 'saveDevice':
      case 'status':
        return { ok: true, device: this.state() }
      case 'forget':
      case 'disconnect':
        if (command.action === 'forget') {
          this.dispose()
        } else {
          connection.disconnect()
          this.reset()
        }
        return { ok: true, device: this.state() }
      case 'pair':
      case 'reconnect': {
        if (command.action === 'pair') {
          const invite = parseInvite(command.code)
          if (connection.paired || !invite) {
            return { ok: false, error: 'invalid' }
          }
          await connection.pair(invite)
        } else {
          await connection.reconnect()
        }
        this.reset()
        const client = connection.client()
        await request(client, 'runtime.clientCapabilities.update', {
          clientCapabilities: [
            'agent-session.structured.v1',
            'agent-session.pending-send-result.v1'
          ]
        })
        this.hosts = [{ id: 'paired', label: 'Paired computer' }]
        const list = hostList.parse(await request(client, 'mobileRelay.hosts.list'))
        for (const h of list.hosts) {
          if (h.relay === 'ready' && h.hostId.startsWith('runtime:')) {
            this.hosts.push({ id: h.hostId, label: h.label })
          }
        }
        return { ok: true, device: this.state() }
      }
      case 'history': {
        if (
          !isHost(command.host) ||
          !this.hosts.some((row) => row.id === command.host) ||
          ![100, 500, 2000].includes(command.limit)
        ) {
          throw new Refusal('invalid')
        }
        const host = command.host
        const client = connection.client()
        const result = await this.catalog.list(
          (method, params) => request(client, method, params, host),
          command.limit,
          command.force === true
        )
        this.host = host
        this.workspaces = []
        this.targets = []
        return { ok: true, device: this.state(), ...result }
      }
      case 'transcript': {
        const client = connection.client()
        const { page, owner, fence } = await this.catalog.open(
          (method, params) => request(client, method, params, this.host),
          command.session,
          command.older === true
        )
        this.targets = []
        if (owner && fence !== undefined) {
          const chat: RelaySession = {
            id: createNonSecureContextUuid(),
            label: 'Codex',
            kind: 'chat',
            writable: true
          }
          this.targets.push({ ...chat, key: owner, fence })
          page.chat = chat
        }
        return { ok: true, device: this.state(), page }
      }
      case 'workspaces': {
        if (!isHost(command.host) || !this.hosts.some((row) => row.id === command.host)) {
          throw new Refusal('invalid')
        }
        this.catalog.clear()
        this.host = command.host
        this.workspaces = []
        this.targets = []
        const result = workspaceList.parse(
          await request(connection.client(), 'worktree.ps', { limit: 200 }, this.host)
        )
        this.workspaces = result.worktrees
          .filter((row) => !row.isArchived)
          .map((row) => ({
            id: row.worktreeId,
            label:
              row.displayName ||
              [row.repo, row.branch].filter(Boolean).join(' / ') ||
              row.path ||
              row.worktreeId
          }))
        return {
          ok: true,
          device: this.state(),
          workspaces: this.workspaces,
          truncated: result.truncated
        }
      }
      case 'sessions': {
        if (!this.workspaces.some((row) => row.id === command.workspace)) {
          throw new Refusal('invalid')
        }
        this.targets = []
        const client = connection.client()
        const params = { worktree: `id:${command.workspace}` }
        const [tabs, terminals] = await Promise.all([
          request(client, 'session.tabs.list', params, this.host).then((r) => tabList.parse(r)),
          request(client, 'terminal.list', params, this.host).then((r) => terminalList.parse(r))
        ])
        for (const item of tabs.tabs) {
          const tab = chatTab.safeParse(item)
          if (!tab.success || tab.data.agent !== 'codex') {
            continue
          }
          this.targets.push({
            id: createNonSecureContextUuid(),
            kind: 'chat',
            key: tab.data.sessionId,
            label: tab.data.title || 'Codex',
            writable: true
          })
        }
        for (const terminal of terminals.terminals) {
          if (terminal.worktreeId !== command.workspace) {
            continue
          }
          this.targets.push({
            id: createNonSecureContextUuid(),
            kind: 'terminal',
            key: terminal.handle,
            label: terminal.title || terminal.handle,
            writable: terminal.writable
          })
        }
        return {
          ok: true,
          device: this.state(),
          sessions: this.targets.map(({ id, label, kind, writable }) => ({
            id,
            label,
            kind,
            writable
          })),
          truncated: terminals.truncated
        }
      }
      case 'read':
      case 'send': {
        const target = this.targets.find((item) => item.id === command.session)
        if (!target) {
          throw new Refusal('invalid')
        }
        const client = connection.client()
        if (command.action === 'read') {
          return {
            ok: true,
            device: this.state(),
            ...(await readSession(client, target, this.host))
          }
        }
        await sendSession(client, target, this.host, command.text, connection.clientId)
        return { ok: true, device: this.state() }
      }
      default:
        throw new Refusal('invalid')
    }
  }
}
