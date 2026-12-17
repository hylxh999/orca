import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'
import type { useRelayBrowser } from './use-relay-browser'
export function RelayPairingForm({
  model,
  zh
}: {
  model: ReturnType<typeof useRelayBrowser>
  zh: boolean
}) {
  const { code, disabled, error, remember, run, setCode, setRemember, storage } = model
  return (
    <>
      {' '}
      {storage === 'blocked' || storage === 'corrupt' ? (
        <div className="space-y-2">
          <p role="alert">
            {storage === 'blocked'
              ? '无法读取系统安全存储。请解锁或允许 Orca2 访问后重试。'
              : '已保存的设备信息无效。请忘记设备并重新配对。'}
          </p>
          {storage === 'blocked' ? (
            <Button
              size="sm"
              type="button"
              disabled={disabled}
              onClick={() => void run({ action: 'status' })}
            >
              重试读取
            </Button>
          ) : (
            <Button
              size="sm"
              type="button"
              disabled={disabled}
              onClick={() => void run({ action: 'forget' })}
            >
              忘记设备
            </Button>
          )}
        </div>
      ) : (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (disabled) {
              return
            }
            setCode('')
            void run({ action: 'pair', code, remember: !!storage && remember })
          }}
        >
          {window.api?.platform?.get().platform === 'darwin' ? (
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              type="button"
              disabled={disabled}
              onClick={() => void run({ action: 'importMacPairing' })}
            >
              {zh ? '沿用 Orca2 已保存的配对' : 'Reuse Orca2 pairing'}
            </Button>
          ) : null}
          <p className="text-xs leading-5 text-muted-foreground">
            {zh
              ? '在另一台电脑的「设置 → 移动端」选择 Orca Relay，关闭「本地连接」，生成并复制配对码。只使用你信任的设备。'
              : 'On the other computer, open Settings → Mobile, choose Orca Relay, turn off Local path and copy the pairing code. Only pair trusted devices.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="password"
              autoComplete="off"
              spellCheck={false}
              className="min-w-36 flex-1"
              disabled={disabled}
              aria-invalid={error === 'invalid'}
              aria-label={zh ? '配对码' : 'Pairing code'}
              placeholder="orca://pair?code=…"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Button size="sm" disabled={disabled || !code.trim()} type="submit">
              {zh ? '配对并连接' : 'Pair and connect'}
            </Button>
          </div>
          {storage ? (
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={remember}
                disabled={disabled}
                onChange={(e) => setRemember(e.target.checked)}
              />
              记住这台设备，打开远程设备时自动重连（仅在本机加密保存）
            </label>
          ) : null}
        </form>
      )}
    </>
  )
}
