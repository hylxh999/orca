import { app, shell, dialog } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export function addOrca2CompanionMenu(template: Electron.MenuItemConstructorOptions[]) {
  if (process.platform === 'darwin' && process.env.ORCA2_DESKTOP === '1') {
    const companion = join(app.getPath('home'), 'Applications', 'Orca2.app')
    if (existsSync(companion)) {
      template.splice(-1, 0, {
        label: '远程设备',
        submenu: [
          {
            label: '打开已配对的 Orca2…',
            accelerator: 'CommandOrControl+Shift+9',
            click: async () => {
              const error = await shell.openPath(companion)
              if (error) {
                dialog.showErrorBox('Orca2', error)
              }
            }
          }
        ]
      })
    }
  }
}
