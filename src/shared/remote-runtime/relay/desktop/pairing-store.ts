import type { DesktopRelayConnection } from './connection'
import type { DesktopRelaySessions } from './sessions'
import type { RelayAction, RelayReply } from '../desktop-session-contract'

export type PairingStore = {
  readCompanion?: () => Promise<string | null>
  postMessage(
    request: { action: 'read' | 'remove' } | { action: 'save'; data: string }
  ): Promise<string | null>
}

export function bindPairingStore(
  store: PairingStore,
  connection: DesktopRelayConnection,
  sessions: DesktopRelaySessions
): RelayAction {
  let storage: NonNullable<Extract<RelayReply, { ok: true }>['storage']> = 'session'
  let loaded = false
  let active = false
  const failure = { ok: false, error: 'keychain' } as const
  async function save() {
    try {
      await store.postMessage({ action: 'save', data: connection.serializeResume() })
      storage = 'saved'
    } catch {
      storage = 'failed'
    }
  }
  return async (command) => {
    if (active) {
      return { ok: false, error: 'busy' }
    }
    active = true
    try {
      if (command.action === 'status' && !loaded) {
        let raw: string | null
        try {
          raw = await store.postMessage({ action: 'read' })
        } catch {
          return { ok: true, device: null, storage: 'blocked' }
        }
        if (raw !== null) {
          try {
            connection.restoreResume(raw)
          } catch {
            return { ok: true, device: null, storage: 'corrupt' }
          }
          storage = 'saved'
        }
        loaded = true
      }
      if (command.action === 'forget') {
        if (storage !== 'session' || !loaded) {
          try {
            await store.postMessage({ action: 'remove' })
          } catch {
            return failure
          }
        }
        storage = 'session'
        loaded = true
      }
      if (!loaded) {
        return failure
      }
      if (command.action === 'importMacPairing') {
        if (!store.readCompanion || connection.paired) {
          return failure
        }
        try {
          const resume = await store.readCompanion()
          if (!resume) {
            return failure
          }
          connection.restoreResume(resume)
          await save()
        } catch {
          return failure
        }
        const result = await sessions.dispatch({ action: 'reconnect' })
        if (!result.ok) {
          return result
        }
        return { ...result, storage, expiresAt: connection.expiresAt }
      }
      if (command.action === 'saveDevice') {
        if (!connection.connected) {
          return failure
        }
        await save()
      }
      const reply = await sessions.dispatch(
        command.action === 'saveDevice' ? { action: 'status' } : command
      )
      // The invite must have been exchanged for an authenticated resume credential.
      if (
        connection.connected &&
        ((command.action === 'pair' && command.remember === true) ||
          (command.action === 'reconnect' && storage !== 'session'))
      ) {
        await save()
      }
      if (!reply.ok) {
        return reply
      }
      return { ...reply, storage, expiresAt: connection.expiresAt }
    } finally {
      active = false
    }
  }
}
