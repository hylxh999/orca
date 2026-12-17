import { useState } from 'react'
import { ChevronDown, ChevronRight, Monitor } from 'lucide-react'
import { useIntlLocale } from '@/i18n/use-translate'
import { Button } from '../../../ui/button'
import { useRelayChat } from '@/components/relay-chat/RelayChatProvider'
import { RelayPairingForm } from './RelayPairingForm'

export function DesktopRelayPanel() {
  const desk = useRelayChat()
  const zh = useIntlLocale().startsWith('zh')
  const [open, setOpen] = useState(false)
  if (!desk) {
    return null
  }
  const { model } = desk
  return (
    <section className="min-w-0 space-y-3">
      <Button
        type="button"
        variant="ghost"
        className="w-full justify-start"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? <ChevronDown /> : <ChevronRight />}
        <Monitor />
        {zh ? '远程设备' : 'Remote devices'}
        <span className="text-xs font-normal text-muted-foreground">Orca Relay</span>
      </Button>
      {open ? (
        <div className="space-y-2">
          {model.device ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <code>{model.device.fingerprint}</code>
                <span>
                  {model.device.connected
                    ? zh
                      ? '已连接'
                      : 'Connected'
                    : zh
                      ? '已断开'
                      : 'Disconnected'}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={model.disabled}
                  onClick={() =>
                    void model.run({ action: model.device?.connected ? 'disconnect' : 'reconnect' })
                  }
                >
                  {model.device.connected
                    ? zh
                      ? '断开'
                      : 'Disconnect'
                    : zh
                      ? '重连'
                      : 'Reconnect'}
                </Button>
                {model.device.connected && model.storage !== 'saved' ? (
                  <Button
                    size="sm"
                    disabled={model.disabled}
                    onClick={() => void model.run({ action: 'saveDevice' })}
                  >
                    {zh ? '记住设备' : 'Remember device'}
                  </Button>
                ) : null}
                {!model.device.connected ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={model.disabled}
                    onClick={() => {
                      desk.returnLocal()
                      void model.run({ action: 'forget' })
                    }}
                  >
                    {zh ? '忘记设备' : 'Forget device'}
                  </Button>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">
                {model.storage === 'saved'
                  ? zh
                    ? '已在本机加密保存。'
                    : 'Saved securely on this computer.'
                  : zh
                    ? '此配对仅本次有效。'
                    : 'This pairing lasts for this session.'}{' '}
                {zh
                  ? '在聊天的会话历史中，打开主机菜单切换到配对电脑或 SSH 主机。'
                  : 'Choose the paired PC or its SSH host in Session History.'}
              </p>
            </>
          ) : (
            <RelayPairingForm model={model} zh={zh} />
          )}
          {model.error ? (
            <p role="alert" className="text-sm text-destructive">
              {model.errors[model.error]}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
