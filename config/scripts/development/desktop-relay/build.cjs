// From the repository root: node config/scripts/development/desktop-relay/build.cjs <output.html>
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { build } = require('esbuild')
const { compile } = require('tailwindcss')
const read = (name) => fs.readFileSync(name, 'utf8')
async function main() {
  const renderer = path.resolve('src/renderer/src')
  const entry = path.join(__dirname, 'browser.tsx')
  const bundle = await build({
    entryPoints: [entry],
    alias: { '@': renderer },
    bundle: true,
    minify: true,
    platform: 'browser',
    format: 'iife',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    write: false,
    legalComments: 'inline',
    nodePaths: (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)
  })
  const script = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
  const hash = createHash('sha256').update(script).digest('base64')
  const base = read(
    path.join(path.dirname(require.resolve('tailwindcss/package.json')), 'index.css')
  )
  const theme = read(path.join(renderer, 'assets/main.css'))
  const start = theme.indexOf('@theme {')
  const end = theme.indexOf(':root,', theme.indexOf('.dark {'))
  if (start === -1 || end <= start) {
    throw new Error('Missing renderer theme')
  }
  const compiler = await compile(
    `${base}\n${theme.slice(
      start,
      end
    )}\nbody {background:var(--muted);color:var(--foreground)} button:enabled {cursor:pointer}`
  )
  const sources = [
    entry,
    ...[
      'settings/runtime-environments/relay/RelayBrowser',
      'settings/runtime-environments/relay/RelayPairingForm',
      'settings/runtime-environments/relay/CodexHistoryPane',
      'ui/button',
      'ui/input',
      'ui/textarea'
    ].map((file) => path.join(renderer, 'components', `${file}.tsx`))
  ]
  const css = compiler.build([
    ...new Set(
      sources
        .map(read)
        .join(' ')
        .split(/[\s"'\x60]+/)
    )
  ])
  const hosts = ['relay.onorca.dev', 'relay.orca.dev'].flatMap((host) =>
    ['https://', 'wss://'].flatMap((prefix) => [prefix + host, `${prefix}*.${host}`])
  )
  const csp = `default-src 'none'; script-src 'sha256-${
    hash
  }'; style-src 'unsafe-inline'; connect-src ${hosts.join(
    ' '
  )}; base-uri 'none'; form-action 'none'`
  const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${
    csp
  }"><title>远程设备 · Orca Relay 预览版</title><style>${
    css
  }</style><body><div id="app"></div><script>${script}</script></body></html>`
  fs.writeFileSync(process.argv[2] || 'Orca-Relay-Preview.html', html)
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
