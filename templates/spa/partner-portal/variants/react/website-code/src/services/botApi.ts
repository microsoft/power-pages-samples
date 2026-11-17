import { ApiError, getToken } from './http'

const apiVersion = '2022-03-01-preview'
type JsonRecord = Record<string, unknown>

function invalid(): never {
  throw new ApiError('Partner assistant returned an invalid response. Contact the site administrator.', 0, 'BOT_INVALID_RESPONSE')
}

function record(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as JsonRecord) : invalid()
}

export function botEnvironmentBase(): string {
  const portal = window.parent.Microsoft?.Dynamic365?.Portal ?? window.Microsoft?.Dynamic365?.Portal
  const environmentId = portal?.orgEnvironmentId || import.meta.env.VITE_BOT_ENVIRONMENT_ID || ''
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(environmentId)) {
    throw new ApiError('Partner assistant environment configuration is unavailable. Contact the site administrator.', 0, 'BOT_CONFIGURATION')
  }
  const compact = environmentId.replace(/-/g, '').toLowerCase()
  return `https://${compact.slice(0, -2)}.${compact.slice(-2)}.environment.api.powerplatform.com`
}

async function request(url: string, options: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, { ...options, redirect: 'error' })
  } catch {
    options.signal?.throwIfAborted()
    throw new ApiError('Partner assistant could not reach its service. Check your connection or contact the site administrator.', 0, 'BOT_NETWORK')
  }
  if (!response.ok) {
    const message =
      response.status === 404
        ? 'Partner assistant is unavailable. Ask the site administrator to publish the agent and enable its web channel.'
        : response.status === 401 || response.status === 403
          ? 'Your assistant session is unavailable. Sign in again or contact the site administrator.'
          : 'Partner assistant could not connect. Try again.'
    throw new ApiError(message, response.status, 'BOT_HTTP_ERROR')
  }
  return response
}

async function responseJson(response: Response): Promise<JsonRecord> {
  let data: unknown
  try {
    data = await response.json()
  } catch {
    return invalid()
  }
  return record(data)
}

export async function connectBot(signal: AbortSignal) {
  const base = botEnvironmentBase()
  const schemaName: string = import.meta.env.VITE_BOT_SCHEMA_NAME ?? ''
  if (!schemaName.trim()) throw new ApiError('Partner assistant agent configuration is missing. Contact the site administrator.', 0, 'BOT_CONFIGURATION')
  const options: RequestInit = { signal, credentials: 'omit', headers: { Accept: 'application/json' } }
  const channels = await responseJson(await request(`${base}/powervirtualagents/regionalchannelsettings?api-version=${apiVersion}`, options))
  const rawDomain = record(channels.channelUrlsById).directline
  if (typeof rawDomain !== 'string') return invalid()
  let domain: URL
  try {
    domain = new URL(rawDomain)
  } catch {
    return invalid()
  }
  if (
    domain.protocol !== 'https:' ||
    domain.username ||
    domain.password ||
    domain.search ||
    domain.hash ||
    !(domain.hostname === 'directline.botframework.com' || domain.hostname.endsWith('.directline.botframework.com'))
  )
    return invalid()
  const info = await responseJson(
    await request(`${base}/powervirtualagents/botsbyschema/${encodeURIComponent(schemaName)}/directline/token?api-version=${apiVersion}`, options),
  )
  if (typeof info.token !== 'string' || !info.token || typeof info.conversationId !== 'string' || !info.conversationId) return invalid()
  return { token: info.token, domain: `${domain.origin}${domain.pathname.replace(/\/?$/, '/')}v3/directline` }
}

export function botAuthenticationUrl(value: unknown): string {
  if (typeof value !== 'string') return invalid()
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return invalid()
  }
  const allowed =
    url.hostname === 'token.botframework.com' ||
    url.hostname.endsWith('.token.botframework.com') ||
    url.origin === botEnvironmentBase() ||
    url.hostname.endsWith('.api.powerva.microsoft.com')
  if (url.protocol !== 'https:' || url.username || url.password || !allowed) return invalid()
  return url.href
}

export async function authenticateBot(value: unknown, signal: AbortSignal): Promise<void> {
  const url = botAuthenticationUrl(value)
  const response = await request('/_services/auth/portalusertoken', {
    method: 'POST',
    credentials: 'same-origin',
    signal,
    headers: { Accept: 'application/jwt', __RequestVerificationToken: await getToken() },
  })
  const token = (await response.text()).trim()
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return invalid()
  await request(url, {
    method: 'POST',
    credentials: 'omit',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })
}
