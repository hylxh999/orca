export type RelayChoice = { id: string; label: string }
export type RelaySession = RelayChoice & { kind: 'terminal' | 'chat'; writable: boolean }
export type RelayDevice = {
  fingerprint: string
  connected: boolean
  hosts: RelayChoice[]
}
export type RelayCommand =
  | { action: 'status' | 'forget' | 'disconnect' | 'reconnect' }
  | { action: 'pair'; code: string; remember?: boolean }
  | { action: 'importMacPairing' }
  | { action: 'saveDevice' }
  | { action: 'history'; host: string; limit: 100 | 500 | 2000; force?: boolean }
  | { action: 'transcript'; session: string; older?: boolean }
  | { action: 'workspaces'; host: string }
  | { action: 'sessions'; workspace: string }
  | { action: 'read'; session: string }
  | { action: 'send'; session: string; text: string }
export type RelayReply =
  | {
      ok: true
      device: RelayDevice | null
      storage?: 'session' | 'saved' | 'failed' | 'blocked' | 'corrupt'
      expiresAt?: number
      records?: HistoryRow[]
      page?: HistoryPage
      issues?: number
      workspaces?: RelayChoice[]
      sessions?: RelaySession[]
      output?: string
      messages?: HistoryPage['messages']
      truncated?: boolean
    }
  | {
      ok: false
      code?: string
      error: 'keychain' | 'invalid' | 'offline' | 'unavailable' | 'busy' | 'rejected' | 'unknown'
    }
export type RelayAction = (command: RelayCommand) => Promise<RelayReply>

export type HistoryRow = RelayChoice & {
  cwd: string
  date: string
  preview: string
  count?: number
}
export type HistoryPage = {
  messages: { role: string; text: string }[]
  older: boolean
  previewOnly: boolean
  chat?: RelaySession
}
