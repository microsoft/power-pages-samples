import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

const environmentId = '11111111-1111-4111-8111-111111111111'
const base = 'https://111111111111411181111111111111.11.environment.api.powerplatform.com'

test('the source and production Web Chat assets match the client integrity pin byte-for-byte', () => {
  const client = readFileSync(new URL('../src/botChat.ts', import.meta.url), 'utf8')
  const integrity = /const sdkIntegrity = '([^']+)'/.exec(client)?.[1]
  assert.ok(integrity, 'Web Chat must retain an explicit integrity pin')
  for (const relative of ['../public/webchat-4.18.0.js', '../dist/webchat-4.18.0.js']) {
    const bytes = readFileSync(new URL(relative, import.meta.url))
    assert.equal(`sha384-${createHash('sha384').update(bytes).digest('base64')}`, integrity, `${relative} fails browser integrity verification`)
  }
})

function harness(options = {}) {
  const calls = []
  const source = readFileSync(new URL('../src/services/botApi.ts', import.meta.url), 'utf8').replaceAll('import.meta.env', 'env')
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const exports = {}
  class ApiError extends Error {
    constructor(message, status, code) {
      super(message)
      this.status = status
      this.code = code
    }
  }
  const fetch = async (url, request) => {
    calls.push({ url, ...request })
    if (options.failure) return new Response('', { status: options.failure })
    if (url.includes('regionalchannelsettings')) {
      return Response.json({ channelUrlsById: { directline: options.domain ?? 'https://europe.directline.botframework.com/' } })
    }
    if (url.includes('/directline/token'))
      return Response.json(options.tokenResponse ?? { token: 'directline-fixture', conversationId: 'conversation-fixture' })
    if (url === '/_services/auth/portalusertoken') return new Response(options.jwt ?? 'header.payload.signature')
    return new Response('', { status: 200 })
  }
  const env = { VITE_BOT_ENVIRONMENT_ID: environmentId, VITE_BOT_SCHEMA_NAME: 'partner_schema', ...options.env }
  const window = { parent: { Microsoft: { Dynamic365: { Portal: options.portal } } } }
  new Function('require', 'exports', 'window', 'env', 'fetch', output)(
    () => ({
      ApiError,
      getToken: async () => {
        calls.push({ csrf: true })
        return 'csrf-fixture'
      },
    }),
    exports,
    window,
    env,
    fetch,
  )
  return { api: exports, calls }
}

test('runtime environment takes precedence and regional discovery precedes conversation token creation', async () => {
  const h = harness({ env: { VITE_BOT_ENVIRONMENT_ID: 'invalid' }, portal: { orgEnvironmentId: environmentId } })
  const connection = await h.api.connectBot(new AbortController().signal)
  assert.deepEqual(connection, { token: 'directline-fixture', domain: 'https://europe.directline.botframework.com/v3/directline' })
  assert.equal(h.calls[0].url, `${base}/powervirtualagents/regionalchannelsettings?api-version=2022-03-01-preview`)
  assert.equal(h.calls[1].url, `${base}/powervirtualagents/botsbyschema/partner_schema/directline/token?api-version=2022-03-01-preview`)
  assert.ok(h.calls.every(call => call.credentials === 'omit' && call.redirect === 'error'))
})

test('untrusted regional domains are rejected before any conversation is created', async () => {
  const h = harness({ domain: 'https://directline.botframework.com.untrusted.invalid/' })
  await assert.rejects(h.api.connectBot(new AbortController().signal), /invalid response/)
  assert.equal(h.calls.length, 1)
})

test('OAuth exchange validates the destination before reading the portal identity token', async () => {
  const h = harness()
  await assert.rejects(h.api.authenticateBot('https://untrusted.invalid/steal', new AbortController().signal), /invalid response/)
  assert.deepEqual(h.calls, [])
})

test('portal identity exchange uses CSRF and never sends portal cookies to the agent service', async () => {
  const h = harness()
  await h.api.authenticateBot('https://token.botframework.com/exchange', new AbortController().signal)
  assert.deepEqual(h.calls[0], { csrf: true })
  assert.equal(h.calls[1].credentials, 'same-origin')
  assert.equal(h.calls[1].headers.__RequestVerificationToken, 'csrf-fixture')
  assert.equal(h.calls[2].credentials, 'omit')
  assert.equal(h.calls[2].redirect, 'error')
  assert.deepEqual(JSON.parse(h.calls[2].body), { token: 'header.payload.signature' })
})

test('unpublished agents and malformed identity tokens produce explicit errors without fallback', async () => {
  const missing = harness({ failure: 404 })
  await assert.rejects(missing.api.connectBot(new AbortController().signal), /publish the agent/)
  const invalid = harness({ jwt: '<html>Sign in</html>' })
  await assert.rejects(invalid.api.authenticateBot('https://token.botframework.com/exchange', new AbortController().signal), /invalid response/)
  assert.equal(invalid.calls.length, 2)
})

test('missing agent configuration and malformed conversation responses are rejected', async () => {
  const missing = harness({ env: { VITE_BOT_SCHEMA_NAME: '' } })
  await assert.rejects(missing.api.connectBot(new AbortController().signal), /configuration is missing/)
  assert.deepEqual(missing.calls, [])
  const malformed = harness({ tokenResponse: { token: 'fixture' } })
  await assert.rejects(malformed.api.connectBot(new AbortController().signal), /invalid response/)
})
