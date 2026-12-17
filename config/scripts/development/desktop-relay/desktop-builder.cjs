const base = require('../../../electron-builder.config.cjs')
const productName = 'Orca2 Desktop'

module.exports = {
  ...base,
  appId: 'local.hylxh999.orca2.desktop',
  productName,
  extraMetadata: { ...base.extraMetadata, name: 'orca2-desktop', productName },
  protocols: [],
  publish: null,
  mac: {
    ...base.mac,
    fileAssociations: [],
    target: ['dmg'],
    artifactName: 'Orca2-Desktop-mac-${arch}.${ext}',
    identity: '-',
    notarize: false
  },
  win: {
    ...base.win,
    executableName: productName,
    target: ['nsis'],
    signtoolOptions: {}
  },
  nsis: {
    artifactName: 'Orca2-Desktop-windows-${arch}-Setup.${ext}',
    shortcutName: productName,
    uninstallDisplayName: productName,
    createDesktopShortcut: 'always'
  }
}
