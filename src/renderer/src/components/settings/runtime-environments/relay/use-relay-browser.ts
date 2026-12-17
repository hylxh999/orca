import { relayErrors } from './relay-errors'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { Catalog, Viewed } from './CodexHistoryPane'
import type {
  RelayAction,
  RelayChoice,
  RelayCommand,
  RelayDevice,
  RelayReply,
  RelaySession
} from '../../../../../../shared/remote-runtime/relay/desktop-session-contract'

type Failure = Extract<RelayReply, { ok: false }>['error']
type Props = { dispatch: RelayAction }

export function useRelayBrowser({ dispatch, zh }: Props & { zh: boolean }) {
  const [device, setDevice] = useState<RelayDevice | null>(null)
  const [storage, setStorage] = useState<Extract<RelayReply, { ok: true }>['storage']>()
  const [remember, setRemember] = useState(true)
  const [checkedAt, setCheckedAt] = useState(0)
  const [expires, setExpires] = useState<number>()
  function applyStatus(reply: Extract<RelayReply, { ok: true }>) {
    setDevice(reply.device)
    setStorage(reply.storage)
    setCheckedAt(Date.now())
    setExpires(reply.expiresAt)
  }
  const [code, setCode] = useState('')
  const [host, setHost] = useState('')
  const [workspaces, setWorkspaces] = useState<RelayChoice[]>()
  const [catalog, setCatalog] = useState<Catalog>()
  const [viewed, setViewed] = useState<Viewed>()
  const [workspace, setWorkspace] = useState('')
  const [sessions, setSessions] = useState<RelaySession[]>()
  const [selected, setSelected] = useState<RelaySession>()
  const [output, setOutput] = useState<string>()
  const [draft, setDraft] = useState('')
  const [errorCode, setErrorCode] = useState<string>()
  const [error, setError] = useState<Failure>()
  const [busy, setBusy] = useState<RelayCommand['action']>()
  const [truncated, setTruncated] = useState(false)
  const [auto, setAuto] = useState(true)
  const [ready, setReady] = useState(false)
  const [pending, setPending] = useState(false)
  const [updated, setUpdated] = useState<Date>()
  const log = useRef<HTMLPreElement>(null)
  const follow = useRef(true)
  const reading = useRef<Promise<RelayReply> | null>(null)
  const generation = useRef(0)
  const working = useRef(false)
  function clearView() {
    setSelected(undefined)
    setOutput(undefined)
    setDraft('')
    setUpdated(undefined)
    follow.current = true
  }
  async function run(command: RelayCommand) {
    if (working.current) {
      return
    }
    working.current = true
    const seq = ++generation.current
    setError(undefined)
    setErrorCode(undefined)
    setBusy(command.action)
    try {
      if (reading.current) {
        await reading.current.catch(() => null)
      }
      if (seq !== generation.current) {
        return
      }
      const result = await dispatch(command)
      if (seq !== generation.current) {
        return
      }
      if (!result.ok) {
        setError(result.error)
        setErrorCode(result.code)
        const status = await dispatch({ action: 'status' })
        if (status.ok) {
          applyStatus(status)
        }
        return
      }
      applyStatus(result)
      if (command.action === 'saveDevice' || command.action === 'status') {
        return
      }
      if (command.action === 'history') {
        clearView()
        setSessions(undefined)
        setWorkspace('')
        setWorkspaces(undefined)
        setHost(command.host)
        setViewed(undefined)
        setTruncated(false)
        setCatalog({
          rows: result.records ?? [],
          limit: command.limit,
          issues: result.issues ?? 0,
          truncated: !!result.truncated
        })
      } else if (command.action === 'transcript') {
        const record = catalog?.rows.find((r) => r.id === command.session)
        if (record && result.page) {
          const page = result.page
          if (command.older && record.id === viewed?.record.id) {
            page.messages = [...page.messages, ...viewed.page.messages]
          }
          setViewed({ record, page })
        }
      } else if (command.action === 'send') {
        setDraft('')
        const fresh = await dispatch({ action: 'read', session: command.session }).catch(() => null)
        if (!fresh?.ok) {
          setError(fresh?.error ?? 'unavailable')
          return
        }
        setOutput(fresh.output)
        setUpdated(new Date())
        follow.current = true
      } else if (command.action === 'read') {
        setOutput(result.output)
        setUpdated(new Date())
      } else {
        clearView()
        setCatalog(undefined)
        setViewed(undefined)
        setTruncated(!!result.truncated)
        setSessions(result.sessions)
        if (command.action === 'sessions') {
          setWorkspace(command.workspace)
        } else {
          setWorkspace('')
          setWorkspaces(result.workspaces)
          setHost(command.action === 'workspaces' ? command.host : '')
        }
      }
    } catch {
      setError(command.action === 'send' ? 'unknown' : 'offline')
    } finally {
      working.current = false
      setBusy(undefined)
    }
  }
  const restore = useEffectEvent(() => {
    void run({ action: 'reconnect' })
  })
  useEffect(() => {
    let live = true
    const epoch = generation.current
    void dispatch({ action: 'status' })
      .then((r) => {
        if (!live || !r.ok) {
          return
        }
        applyStatus(r)
        if (
          r.storage === 'saved' &&
          r.device &&
          !r.device.connected &&
          (!r.expiresAt || r.expiresAt > Date.now())
        ) {
          restore()
        }
      })
      .catch(() => {
        if (live) {
          setError('offline')
        }
      })
      .finally(() => {
        if (live) {
          setReady(true)
        }
      })
    return () => {
      live = false
      generation.current = epoch + 1
    }
  }, [dispatch])
  useEffect(() => {
    if (!busy) {
      return
    }
    const timer = setTimeout(() => setPending(true), 250)
    return () => {
      clearTimeout(timer)
      setPending(false)
    }
  }, [busy])
  useEffect(() => {
    const el = log.current
    if (el && follow.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [output])
  useEffect(() => {
    if (!selected || !auto || busy || error || output === undefined || !device?.connected) {
      return
    }
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      if (!document.hidden && !working.current && !reading.current) {
        const call = dispatch({ action: 'read', session: selected.id })
        reading.current = call
        try {
          const r = await call
          if (!cancelled && !working.current) {
            if (r.ok) {
              setOutput(r.output)
              setUpdated(new Date())
            } else {
              setError(r.error)
              if (r.error === 'offline') {
                setDevice({ ...device, connected: false })
              }
            }
          }
        } catch {
          if (!cancelled) {
            setError('offline')
          }
        } finally {
          reading.current = null
        }
      }
      if (!cancelled) {
        timer = setTimeout(tick, 3000)
      }
    }
    timer = setTimeout(tick, 3000)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [selected, auto, busy, error, output, device, dispatch])

  const disabled = !ready || !!busy
  const current = workspaces?.find((w) => w.id === workspace)
  const hostName = (h: RelayChoice) =>
    h.id === 'paired' ? (zh ? '配对电脑' : 'Paired computer') : h.label
  const terminal = selected?.kind === 'terminal'
  const locked = disabled || error === 'unknown' || !selected?.writable || output === undefined
  return {
    checkedAt,
    auto,
    busy,
    catalog,
    clearView,
    code,
    current,
    device,
    disabled,
    draft,
    error,
    errorCode,
    errors: relayErrors(zh),
    expires,
    onOutputScroll: (el: HTMLPreElement) => {
      follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32
    },
    host,
    hostName,
    locked,
    log,
    output,
    pending,
    remember,
    run,
    selected,
    sessions,
    setAuto,
    setCatalog,
    setCode,
    setDraft,
    setError,
    setHost,
    setRemember,
    setSelected,
    setSessions,
    setViewed,
    setWorkspace,
    setWorkspaces,
    storage,
    terminal,
    truncated,
    updated,
    viewed,
    workspace,
    workspaces
  }
}
