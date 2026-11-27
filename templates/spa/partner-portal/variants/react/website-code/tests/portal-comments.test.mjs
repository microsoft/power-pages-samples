import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import ts from 'typescript'
import { ID, runEndpoint } from './server/endpoint-harness.mjs'

const require = createRequire(import.meta.url)
function evaluate(path, imports) {
  const source = ts.transpileModule(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const exports = {}
  new Function('require', 'exports', source)(name => imports[name] ?? require(name), exports)
  return exports
}
const mappers = evaluate('src/services/mappers.ts', { '../data/types': evaluate('src/data/types.ts', {}) })

test('note service calls the authenticated writer instead of a direct comment create', async () => {
  const calls = []
  const { addComment } = evaluate('src/services/actions.ts', {
    './http': {
      serverLogicPost: async (name, body) => {
        const { result, calls: connectorCalls } = runEndpoint(name, { body })
        calls.push(...connectorCalls)
        if (result.status !== 'success') throw new Error(result.message)
        return result
      },
    },
    './mappers': mappers,
    './config': {},
    './loaders': {},
    './productCatalog': {},
  })
  assert.equal(await addComment('opportunity', ID.other, 'Team update'), ID.record)
  assert.equal(calls.filter(call => call.method === 'CreateRecord').length, 1)
  const party = calls.find(call => call.method === 'CreateRecord').payload.adx_portalcomment_activity_parties[0]
  assert.equal(party['partyid_contact@odata.bind'], `/contacts(${ID.me})`)
})

test('note mapping uses each stored sender and preserves internal authors', () => {
  const rows = ['Jordan Lee', 'Taylor Brooks'].map((name, i) => ({
    activityid: String(i),
    portal_author_name: name,
    '_createdby_value@OData.Community.Display.V1.FormattedValue': '# PowerPages Data Runtime PROD',
  }))
  assert.deepEqual(rows.map(row => mappers.toComment(row, 'opportunity', ID.record).authorName), ['Jordan Lee', 'Taylor Brooks'])
  assert.equal(mappers.toComment({
    activityid: 'internal',
    '_createdby_value@OData.Community.Display.V1.FormattedValue': 'Priya Ram',
  }, 'opportunity', ID.record).authorName, 'Priya Ram')
})

test('legacy runtime notes without a sender have an honest fallback rather than the runtime account or viewer', () => {
  for (const creator of ['# PowerPages Data Runtime PROD', '# PowerPages Data Runtime TEST', undefined]) {
    assert.equal(mappers.toComment({
      activityid: 'legacy',
      '_createdby_value@OData.Community.Display.V1.FormattedValue': creator,
    }, 'contact', ID.record).authorName, 'Portal user (author not recorded)')
  }
})
