import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

function compile(relative) {
  const source = readFileSync(new URL(relative, import.meta.url), 'utf8')
  return ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
}

const paths = {}
new Function('exports', compile('../src/lib/botRecordLinks.ts'))(paths)
const source = compile('../src/botRecordLink.ts')
const id = 'fa2e0897-2c47-40ca-a194-056a2d185b7c'

function openCitation(query) {
  const redirects = []
  const status = {
    textContent: 'Opening...',
    setAttribute(name, value) {
      this[name] = value
    },
  }
  class HTMLAnchorElement {
    hidden = true
  }
  const link = new HTMLAnchorElement()
  new Function('require', 'exports', 'document', 'window', 'HTMLAnchorElement', source)(
    () => paths,
    {},
    { getElementById: name => (name === 'partner-record-link-status' ? status : link) },
    { location: { search: query, replace: url => redirects.push(url) } },
    HTMLAnchorElement,
  )
  return { redirects, status, link }
}

test('native opportunity citations open the existing detail route using the actual record ID', () => {
  const result = openCitation(`?id=${id}&returnUrl=https%3A%2F%2Funtrusted.example`)
  const destination = `/opportunities/managed-opportunities/opportunity-details/?id=${id}`
  assert.deepEqual(result.redirects, [destination])
  assert.equal(result.link.href, destination)
  assert.equal(result.link.hidden, false)
})

test('citation IDs retain their identity, including encoded uppercase GUIDs', () => {
  const uppercase = id.toUpperCase()
  const result = openCitation(`?id=%66${uppercase.slice(1)}`)
  assert.deepEqual(result.redirects, [`/opportunities/managed-opportunities/opportunity-details/?id=f${uppercase.slice(1)}`])
})

test('missing, malformed and ambiguous record IDs show an explicit error without navigation', () => {
  for (const query of ['', '?id=', '?id=https://untrusted.example', '?id=%3Cscript%3E', `?id=${id}&id=${id}`]) {
    const result = openCitation(query)
    assert.deepEqual(result.redirects, [], query)
    assert.equal(result.status.role, 'alert', query)
    assert.match(result.status.textContent, /link is invalid/, query)
    assert.equal(result.link.hidden, true, query)
  }
})
