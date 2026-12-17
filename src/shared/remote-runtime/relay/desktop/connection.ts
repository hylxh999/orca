import { lazyZodSchema } from '../../../schema/lazy-zod-schema'
import { createNonSecureContextUuid } from '../../../identifiers/non-secure-context-uuid'
import { z } from 'zod'
import { sha256 } from '../../../hashing/sha256'
import { normalizePairingBase64 } from '../../pairing/mobile-pairing-base64'
import { PairingOfferSchema } from '../../pairing/mobile-relay-pairing-offer'
import { PAIRING_INPUT_MAX_CHARACTERS } from '../../pairing/mobile-pairing-protocol-limits'
import type { RelayClientPlatform } from '../client/relay-client-platform'
import { connectRelayRpcClient, type RelayRpcClient } from '../client/relay-rpc-client'
import { installRelayResumeCredential, confirmRelayResume } from '../client/relay-resume-credential'
import { resolveRelayEndpoint } from '../client/relay-director-resolve'
import {
  MobileRelayEndpointSchema,
  type MobileRelayEndpoint
} from '../mobile-relay-credential-contract'

function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}
function decoded(base64: string) {
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}
function trusted(endpoint: MobileRelayEndpoint, key: string) {
  const id = encode(sha256(decoded(key))).slice(0, 16)
  return (
    endpoint.relayHostId === id &&
    (endpoint.directorUrl === 'https://relay.onorca.dev' ||
      endpoint.directorUrl === 'https://relay.orca.dev') &&
    /^https:\/\/(?:[a-z0-9-]+\.)*relay\.(?:on)?orca\.dev$/.test(endpoint.cellUrl)
  )
}

export function parseInvite(input: string) {
  if (typeof input !== 'string' || input.length > PAIRING_INPUT_MAX_CHARACTERS) {
    return null
  }
  try {
    const value = input.trim()
    const code = /^(?:orca:\/\/pair\?code=)?([a-zA-Z0-9_-]+)={0,2}$/.exec(value)?.[1]
    if (!code) {
      return null
    }
    const offer = PairingOfferSchema.parse(
      JSON.parse(
        new TextDecoder('utf-8', { fatal: true }).decode(decoded(normalizePairingBase64(code)))
      )
    )
    if (offer.scope !== 'mobile' || !offer.relay || !trusted(offer.relay, offer.publicKeyB64)) {
      return null
    }
    return { ...offer, relay: offer.relay }
  } catch {
    return null
  }
}

const storedResume = lazyZodSchema(() =>
  z
    .object({
      format: z.literal(1),
      clientId: z.string().min(1).max(128),
      relay: MobileRelayEndpointSchema,
      token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
      version: z.number().int().positive(),
      key: z.string().regex(/^[A-Za-z0-9+/]{43}=$/),
      deviceToken: z.string().min(1).max(65536),
      expiresAt: z.number().int().positive()
    })
    .strict()
)
type Resume = z.infer<typeof storedResume>

export class DesktopRelayConnection {
  constructor(private readonly platform: RelayClientPlatform) {}
  private resume?: Resume
  private link?: RelayRpcClient
  private online = false
  private generation = 0
  clientId: string = createNonSecureContextUuid()
  // Only the native shell persists this value. Never put it in a RelayReply or renderer log.
  serializeResume() {
    if (!this.resume) {
      throw new Error('not paired')
    }
    return JSON.stringify(storedResume.parse(this.resume))
  }
  restoreResume(raw: string) {
    if (this.resume || this.link || raw.length > 131072) {
      throw new Error('cannot restore pairing')
    }
    const saved = storedResume.parse(JSON.parse(raw))
    if (!trusted(saved.relay, saved.key) || btoa(atob(saved.key)) !== saved.key) {
      throw new Error('invalid pairing')
    }
    this.resume = saved
    this.clientId = saved.clientId
  }
  get expiresAt() {
    return this.resume?.expiresAt
  }
  get paired() {
    return !!this.resume
  }
  get connected() {
    return this.online
  }
  get fingerprint() {
    return this.resume
      ? (Array.from(sha256(decoded(this.resume.key)).slice(0, 8), (b) =>
          b.toString(16).padStart(2, '0')
        )
          .join('')
          .toUpperCase()
          .match(/.{4}/g)
          ?.join(' ') ?? '')
      : ''
  }

  private dial(
    relay: MobileRelayEndpoint,
    key: string,
    deviceToken: string,
    credential: string,
    version?: number
  ) {
    if (!trusted(relay, key)) {
      throw new Error('invalid relay')
    }
    const link = connectRelayRpcClient(
      {
        platform: this.platform,
        endpoint: relay,
        expectedCredentialKind: version === undefined ? 'invite' : 'resume',
        expectedResumeVersion: version,
        credential,
        desktopPublicKeyB64: key,
        authCredential: { kind: 'token', deviceToken }
      },
      {
        onClosed: () => {
          if (this.link === link) {
            this.online = false
            this.link = undefined
          }
        }
      }
    )
    this.link = link
    return link
  }

  async pair(offer: NonNullable<ReturnType<typeof parseInvite>>) {
    const { relay, publicKeyB64: key, deviceToken } = offer
    const invite = this.dial(relay, key, deviceToken, relay.inviteToken)
    const token = encode(globalThis.crypto.getRandomValues(new Uint8Array(32)))
    try {
      const result = await installRelayResumeCredential(invite, {
        token,
        hash: encode(sha256(new TextEncoder().encode(token))),
        reqId: createNonSecureContextUuid()
      })
      if (this.link !== invite || !trusted(result.relay, key)) {
        throw new Error('pairing interrupted')
      }
      this.clientId = offer.pairedDeviceId ?? createNonSecureContextUuid()
      this.resume = {
        format: 1,
        clientId: this.clientId,
        expiresAt: result.installed.resumeExpiresAt,
        relay: result.relay,
        token,
        key,
        deviceToken,
        version: result.installed.currentVersion
      }
    } finally {
      invite.close()
    }
    await this.reconnect(false)
  }

  async reconnect(resolve = true) {
    const saved = this.resume
    if (!saved) {
      throw new Error('not paired')
    }
    this.disconnect()
    const generation = this.generation
    const relay = resolve
      ? await resolveRelayEndpoint({
          relay: saved.relay,
          resumeToken: saved.token,
          fetchImpl: (url, init) => fetch(url, { ...init, redirect: 'error' })
        }).catch((error) => {
          // A file-based WebView may block director fetches via CORS. Only retry the pinned cell on transport failure.
          if (typeof window !== 'undefined' && error instanceof TypeError) {
            return saved.relay
          }
          throw error
        })
      : saved.relay
    if (generation !== this.generation) {
      throw new Error('cancelled')
    }
    const link = this.dial(relay, saved.key, saved.deviceToken, saved.token, saved.version)
    try {
      const confirmed = await confirmRelayResume(
        link,
        createNonSecureContextUuid(),
        relay.relayHostId
      )
      if (this.link !== link || confirmed.acceptedAs !== 'current') {
        throw new Error('stale connection')
      }
      saved.expiresAt = confirmed.resumeExpiresAt
      saved.relay = relay
      this.online = true
    } catch (error) {
      link.close()
      throw error
    }
  }

  client() {
    if (!this.link || !this.online) {
      throw new Error('offline')
    }
    return this.link
  }
  disconnect() {
    this.generation++
    this.online = false
    this.link?.close()
    this.link = undefined
  }
  forget() {
    this.disconnect()
    this.resume = undefined
  }
}
