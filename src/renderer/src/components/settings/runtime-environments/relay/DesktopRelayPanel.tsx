import { useState } from 'react'
import { ChevronDown, ChevronRight, Monitor } from 'lucide-react'
import { useIntlLocale } from '@/i18n/use-translate'
import { Button } from '../../../ui/button'
import { RelayBrowser } from './RelayBrowser'
import type { RelayAction } from '../../../../../../shared/remote-runtime/relay/desktop-session-contract'

type Props = { dispatch: RelayAction }

export function DesktopRelayPanel({ dispatch }: Props) {
  const zh = useIntlLocale().startsWith('zh')
  const [open, setOpen] = useState(false)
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
      {open ? <RelayBrowser dispatch={dispatch} zh={zh} /> : null}
    </section>
  )
}
