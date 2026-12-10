import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import ts from 'typescript'

const root = fileURLToPath(new URL('../src/', import.meta.url))
const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222']
const program = {}
new Function('exports', ts.transpileModule(readFileSync(resolve(root, 'lib', 'program.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(program)
const answerText = answer => answer.blocks.flatMap(block => block.kind === 'p' ? [block.parts.map(part => part.text).join('')] : block.items.map(parts => parts.map(part => part.text).join(''))).join('\n')

function harness({ empty = false, failure = false, invalid = false, role = 'partner-admin' } = {}) {
  const modules = new Map()
  const calls = []
  let patch
  const load = file => {
    if (modules.has(file)) return modules.get(file)
    const exports = {}
    modules.set(file, exports)
    const source = readFileSync(file, 'utf8').replaceAll('import.meta.env', 'env')
    const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
    const require = specifier => {
      const target = resolve(dirname(file), `${specifier}.ts`)
      if (target === resolve(root, 'services', 'config.ts')) return { isLive: () => true }
      if (target === resolve(root, 'services', 'loaders.ts'))
        return {
          loadOpportunityList: async view => {
            calls.push(view)
            if (failure) throw new Error('Scoped opportunity read failed')
            return view === 'managed' ? patch : { opportunities: [], dealRegistrations: [] }
          },
        }
      if (target === resolve(root, 'services', 'http.ts')) return { serverLogic: async () => { throw new Error('Unexpected server request') } }
      return load(target)
    }
    new Function('require', 'exports', 'window', 'document', 'navigator', 'env', output)(
      require, exports, { setTimeout, clearTimeout }, { documentElement: { lang: 'en-US' } }, { language: 'en-US' }, {},
    )
    return exports
  }
  const db = load(resolve(root, 'data', 'seed.ts')).createSeed()
  const session = load(resolve(root, 'lib', 'access.ts')).buildSession(db, role)
  const candidates = db.opportunities.filter(o => o.partnerId === session.partnerId && !o.collaboration)
  assert.ok(candidates.length >= 2 || role !== 'partner-admin')
  patch = {
    opportunities: empty || role !== 'partner-admin' ? [] : candidates.slice(0, 2).map((o, i) => ({
      ...o, id: invalid ? 'invalid-record' : ids[i], topic: `Live opportunity ${i + 1}`, status: 'Accepted', estRevenue: 1000 * (i + 1),
    })),
    dealRegistrations: [],
  }
  return { api: load(resolve(root, 'services', 'search.ts')), db, session, calls }
}

test('live pipeline uses fresh scoped rows, not cached seed records, and cites every real record', async () => {
  const h = harness()
  const answer = await h.api.askAssistant('Show my open pipeline by customer', h)
  assert.equal(answer.source, 'records')
  assert.equal(answer.intent, 'pipeline')
  assert.deepEqual(answer.citations.map(item => item.id), [...ids].reverse())
  assert.deepEqual(answer.blocks[1].items.map(parts => parts.at(-1).cite), [1, 2])
  assert.deepEqual(h.calls.sort(), ['distributed', 'managed'])
})

test('a fresh empty live response cannot revive stale cached opportunities', async () => {
  const h = harness({ empty: true })
  const answer = await h.api.askAssistant('what are all the open opportunities', h)
  assert.equal(answer.intent, 'pipeline')
  assert.deepEqual(answer.citations, [])
  assert.match(answer.blocks[0].parts[0].text, /no open opportunities/i)
})

test('denied or incomplete live reads fail instead of falling back to cached mock answers', async () => {
  const h = harness({ failure: true })
  await assert.rejects(h.api.askAssistant('Show my open pipeline by customer', h), /Scoped opportunity read failed/)
})

test('invalid live opportunity identifiers cannot become clickable citations', async () => {
  const h = harness({ invalid: true })
  await assert.rejects(h.api.askAssistant('Show my open pipeline by customer', h), /invalid opportunity identifier/)
})

test('unknown questions remain eligible for the connected agent without speculative record reads', async () => {
  const h = harness()
  const answer = await h.api.askAssistant('Explain supply chain sustainability', h)
  assert.equal(answer.intent, 'unknown')
  assert.deepEqual(h.calls, [])
})

test('partner-program FAQ accepts the reported typo and ordinary phrasing without record reads', async () => {
  const h = harness()
  for (const question of ['whatis partner porgram', 'what is partner program', 'What is the Zava Partner Program?', 'Tell me about the program', "What's the partner program?", "I'd like to know about the partner program"]) {
    const answer = await h.api.askAssistant(question, h)
    assert.equal(answer.intent, 'faq', question)
    assert.equal(answer.source, 'program')
    assert.match(answer.blocks[0].parts[0].text, /^The Zava Partner Program helps solution providers/)
    assert.equal(answer.citations[0].title, 'What is the Zava Partner Program?')
    assert.equal(answer.citations[0].path, '/partner-program/partner-program-FAQs/')
  }
  assert.deepEqual(h.calls, [])
})

test('non-partner questions never request partner records', async () => {
  const h = harness({ role: 'non-partner' })
  const answer = await h.api.askAssistant('Show my open pipeline by customer', h)
  assert.equal(answer.intent, 'visitor')
  assert.deepEqual(answer.citations, [])
  assert.deepEqual(h.calls, [])
})

test('all canonical FAQs use their shared page answers, including personal-sounding policy questions', async () => {
  const h = harness({ role: 'non-partner' })
  for (const [i, faq] of program.FAQS.entries()) {
    const answer = await h.api.askAssistant(faq.q, h)
    assert.equal(answer.source, 'program', faq.q)
    assert.equal(answer.intent, 'faq', faq.q)
    assert.equal(answerText(answer).trim(), faq.a)
    assert.equal(answer.citations[0].id, `faq:${i}`)
  }
  assert.deepEqual(h.calls, [])
})

test('tier requirements, benefits and comparisons are drawn from the rendered table values', async () => {
  const h = harness()
  for (const [question, snippets, absent] of [
    ['What are the Gold tier requirements?', ['Gold: 5 certified individuals', 'Gold: $1,000,000+', 'Gold: 4.3 / 5 or higher'], ['Silver:', 'Co-marketing funds']],
    ['What benefits does Silver offer?', ['Silver: Up to $10,000', 'Silver: Standard partner support', 'Silver: Self-paced + workshops'], ['Gold:', 'Annual revenue']],
    ['How much co-marketing funding does Gold get?', ['Gold: Up to $50,000'], ['Certified staff', 'Silver:']],
    ['Compare Silver and Gold tiers', ['Silver: 2 certified individuals', 'Gold: 5 certified individuals', 'Silver: Up to $10,000', 'Gold: Up to $50,000'], ['Registered:', 'Specialist:']],
    ['Explain program eligibility and benefits', ['Gold: 5 certified individuals', 'Registered: No minimum', 'Silver: Up to $10,000'], []],
  ]) {
    const answer = await h.api.askAssistant(question, h)
    assert.equal(answer.source, 'program', question)
    for (const snippet of snippets) assert.ok(answerText(answer).includes(snippet), `${question}: ${answerText(answer)}`)
    for (const snippet of absent) assert.ok(!answerText(answer).includes(snippet), question)
    assert.equal(answer.citations[0].path, '/partner-program/partner-program-details/')
  }
  assert.deepEqual(h.calls, [])
})

test('application, responsibilities and support answers cite the appropriate program subpage', async () => {
  const h = harness({ role: 'non-partner' })
  for (const [question, snippets, path] of [
    ['What information is required to apply?', ['organization name', 'website', 'number of employees', 'geographies'], 'become-a-partner/'],
    ['How long does the application review take?', ['5 business days', 'no emails are sent', 'Approved or rejected'], 'become-a-partner/'],
    ['What are partner responsibilities?', ['Protect customer data', 'keep status, estimated revenue and close dates current'], 'partner-program-details/'],
    ['How do I contact the partner team?', ['partners@zava.com'], 'partner-program-FAQs/'],
    ['What is on the partner program page?', ['distributed opportunities', 'Registered', 'Silver'], 'partner-program-FAQs/'],
    ['Partner program', [program.PROGRAM_OVERVIEW, 'Deal registration protection: 180 days'], ''],
    ['What can Partner Managers do?', ['Partner Manager works distributed and managed opportunities', 'Partner Seller works assigned'], 'partner-program-FAQs/'],
    ['What can a Partner Admin do?', ['Manage access to invite colleagues'], 'partner-program-FAQs/'],
  ]) {
    const answer = await h.api.askAssistant(question, h)
    assert.equal(answer.source, 'program', question)
    for (const snippet of snippets) assert.ok(answerText(answer).includes(snippet), `${question}: ${answerText(answer)}`)
    assert.equal(answer.citations[0].path, `/partner-program/${path}`)
  }
  assert.deepEqual(h.calls, [])
})

test('unsupported program facts do not manufacture policy or private application status', async () => {
  const h = harness()
  for (const question of ['What is the partner program membership fee?', 'How much does the Gold tier cost?']) {
    const answer = await h.api.askAssistant(question, h)
    assert.equal(answer.intent, 'none', question)
    assert.deepEqual(answer.citations, [])
    assert.match(answerText(answer), /could not find that information/i)
  }
  const privateStatus = await h.api.askAssistant('Is my application approved in the partner program?', h)
  assert.equal(privateStatus.intent, 'unknown')
  assert.deepEqual(privateStatus.citations, [])
  assert.deepEqual(h.calls, [])
})

test('record-list requests mentioning tier names still load only scoped live records', async () => {
  const h = harness()
  const answer = await h.api.askAssistant('Show my Gold tier pipeline by customer', h)
  assert.equal(answer.source, 'records')
  assert.equal(answer.intent, 'pipeline')
  assert.deepEqual(answer.citations.map(item => item.id), [...ids].reverse())
  assert.deepEqual(h.calls.sort(), ['distributed', 'managed'])
})
