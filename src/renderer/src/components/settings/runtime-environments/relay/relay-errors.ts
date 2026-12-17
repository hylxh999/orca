import type { RelayReply } from '../../../../../../shared/remote-runtime/relay/desktop-session-contract'
type Failure = Extract<RelayReply, { ok: false }>['error']
export function relayErrors(zh: boolean): Record<Failure, string> {
  return zh
    ? {
        keychain: '无法访问系统安全存储。请检查访问权限后重试。',
        invalid: '配对码或输入无效。请使用未过期的移动端 Relay 码，终端每次只能发送一行。',
        offline: '连接中断。请确认对方的 Orca 在线，再重连或重新配对。',
        busy: '正在完成上一项操作，请稍后重试。',
        unavailable: '无法读取此会话或取得输入权限。请刷新列表并检查对端版本。',
        rejected: '对端未接受请求。请检查会话状态和操作权限。',
        unknown: '发送结果未知。请先刷新会话核对，避免重复发送。'
      }
    : {
        keychain: 'Unable to access Keychain. Check permissions and retry.',
        invalid:
          'Use an unexpired mobile Relay code or valid input. Terminal input must be a single line.',
        offline: 'Connection lost. Check the paired computer, then reconnect or pair again.',
        busy: 'Another request is in progress. Try again shortly.',
        unavailable: 'Session or input unavailable. Refresh the list and check the host version.',
        rejected: 'The host declined this request. Check the session and its permissions.',
        unknown: 'Delivery unconfirmed. Refresh the session before sending again.'
      }
}
