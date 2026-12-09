import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
function evaluate(path, imports) {
  const source = ts.transpileModule(read(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const exports = {}
  new Function('require', 'exports', source)(name => imports[name] ?? require(name), exports)
  return exports
}

function harness() {
  const calls = []
  const mappers = evaluate('src/services/mappers.ts', { '../data/types': evaluate('src/data/types.ts', {}) })
  const actions = evaluate('src/services/actions.ts', {
    './http': { webApi: { async update(...args) { calls.push(args) } } },
    './mappers': mappers,
    './config': {},
    './loaders': {},
    './productCatalog': {},
  })
  return { calls, submit: actions.submitApplication }
}
const application = {
  organizationName: ' Northstar Solutions ',
  website: ' https://northstar.example.com ',
  competencies: ' Beverage equipment ',
  geographies: ['North America'],
}

test('partner application saves supplied names and submission together in one contact PATCH', async () => {
  const { calls, submit } = harness()
  await submit('contact-id', application, { firstName: ' Alex ', lastName: ' Morgan ' })
  assert.equal(calls.length, 1)
  const [set, id, payload] = calls[0]
  assert.equal(set, 'contacts')
  assert.equal(id, 'contact-id')
  assert.equal(payload.firstname, 'Alex')
  assert.equal(payload.lastname, 'Morgan')
  assert.equal(payload.adx_organizationname, 'Northstar Solutions')
  assert.equal(payload.adx_partner_applicationsubmitted, true)
})

test('partner application does not clear an existing name when only the other name is supplied', async () => {
  for (const names of [{ lastName: ' Morgan ' }, { firstName: ' Alex ' }, {}]) {
    const { calls, submit } = harness()
    await submit('contact-id', application, names)
    const payload = calls[0][2]
    assert.equal('firstname' in payload, 'firstName' in names)
    assert.equal('lastname' in payload, 'lastName' in names)
    assert.equal(payload.adx_partner_applicationsubmitted, true)
  }
})
