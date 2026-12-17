import type { WebContents } from 'electron'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import { pairingVault } from './pairing-vault'
import { bindPairingStore } from '../../../shared/remote-runtime/relay/desktop/pairing-store'
import type {
  RelayAction,
  RelayCommand
} from '../../../shared/remote-runtime/relay/desktop-session-contract'
import { DesktopRelaySessions } from '../../../shared/remote-runtime/relay/desktop/sessions'
import { DesktopRelayConnection } from '../../../shared/remote-runtime/relay/desktop/connection'
import { NODE_RELAY_CLIENT_PLATFORM } from '../../../shared/remote-runtime/relay/client/node/node-relay-client-platform'

export function registerDesktopRelay(ipc: IpcHandleRegistrar) {
  let owner: { sender: WebContents; dispatch: RelayAction } | undefined
  ipc.handle('mobile:desktopRelay', (event, command: RelayCommand) => {
    const sender = event.sender
    if (
      sender.isDestroyed() ||
      sender.getType() !== 'window' ||
      event.senderFrame !== sender.mainFrame
    ) {
      return { ok: false, error: 'invalid' }
    }
    if (!command || typeof command.action !== 'string') {
      return { ok: false, error: 'invalid' }
    }
    if (owner && owner.sender !== sender) {
      return { ok: false, error: 'busy' }
    }
    if (!owner) {
      const connection = new DesktopRelayConnection(NODE_RELAY_CLIENT_PLATFORM)
      const sessions = new DesktopRelaySessions(connection)
      owner = { sender, dispatch: bindPairingStore(pairingVault, connection, sessions) }
      function dispose() {
        owner = undefined
        sessions.dispose()
        sender.removeListener('destroyed', dispose)
        sender.removeListener('did-start-navigation', onNavigate)
      }
      function onNavigate(details: { isMainFrame: boolean; isSameDocument: boolean }) {
        if (details.isMainFrame && !details.isSameDocument) {
          dispose()
        }
      }
      sender.once('destroyed', dispose)
      sender.on('did-start-navigation', onNavigate)
    }
    return owner.dispatch(command)
  })
}
