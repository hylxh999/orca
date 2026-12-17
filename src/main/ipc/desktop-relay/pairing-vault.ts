import { readKeychainPassword } from '../../macos-keychain/generic-password'
import { app, safeStorage } from 'electron'
import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PairingStore } from '../../../shared/remote-runtime/relay/desktop/pairing-store'

function requireEncryption(): void {
  if (
    !safeStorage.isEncryptionAvailable() ||
    (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')
  ) {
    throw new Error('System encryption unavailable')
  }
}

export const pairingVault: PairingStore = {
  async readCompanion() {
    if (
      process.platform !== 'darwin' ||
      process.env.ORCA_E2E_USER_DATA_DIR ||
      process.env.ORCA2_DESKTOP !== '1'
    ) {
      return null
    }
    return readKeychainPassword('local.hylxh999.orca2.relay.resume', 'paired-computer')
  },
  async postMessage(request) {
    const path = join(app.getPath('userData'), 'orca2-desktop-pairing.bin')
    switch (request.action) {
      case 'read': {
        let bytes: Buffer
        try {
          bytes = await readFile(path)
        } catch (error) {
          if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
            return null
          }
          throw error
        }
        requireEncryption()
        return safeStorage.decryptString(bytes)
      }
      case 'save': {
        requireEncryption()
        const temporary = `${path}.${randomUUID()}`
        try {
          await writeFile(temporary, safeStorage.encryptString(request.data), {
            flag: 'wx',
            mode: 0o600
          })
          await rename(temporary, path)
        } finally {
          await rm(temporary, { force: true })
        }
        return null
      }
      case 'remove':
        await rm(path, { force: true })
        return null
    }
  }
}
