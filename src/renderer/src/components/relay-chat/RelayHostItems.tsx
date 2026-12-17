import { boundHostList } from '@/components/host-picker/bounded-host-list'
import { Input } from '@/components/ui/input'
import { useState } from 'react'
import { Laptop, Server } from 'lucide-react'
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { useRelayChat } from './RelayChatProvider'

export function RelayHostItems() {
  const [query, setQuery] = useState('')
  const desk = useRelayChat()
  if (!desk) {
    return null
  }
  const { model, scope, choose, deviceLabel } = desk
  const remoteHosts = model.device?.hosts.filter((row) => row.id !== 'paired') ?? []
  const { shown } = boundHostList(remoteHosts, { query })
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuItem disabled={model.disabled} onSelect={() => void choose('paired')}>
        <Laptop className="size-4 shrink-0" />
        <span className="truncate">{deviceLabel}</span>
        {scope === 'paired' ? ' ✓' : ''}
      </DropdownMenuItem>
      {remoteHosts.length > 20 ? (
        <Input
          type="search"
          value={query}
          onKeyDown={(e) => e.stopPropagation()}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={desk.zh ? '搜索 SSH 主机' : 'Search SSH hosts'}
        />
      ) : null}
      {shown.map((row) => (
        <DropdownMenuItem
          key={row.id}
          disabled={model.disabled}
          onSelect={() => void choose(row.id)}
        >
          <Server className="size-4 shrink-0" />
          <span className="truncate" title={row.label}>
            SSH · {row.label}
          </span>
          {scope === row.id ? ' ✓' : ''}
        </DropdownMenuItem>
      ))}
    </>
  )
}
