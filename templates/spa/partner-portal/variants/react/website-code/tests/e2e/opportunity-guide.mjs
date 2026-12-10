import { assert, expectH1, expectText, STORAGE_KEYS, waitForUrl } from './lib.mjs'

const managed = '/opportunities/managed-opportunities/'
const distributed = '/opportunities/distributed-opportunities/'
const next = page => page.getByRole('button', { name: 'Next step', exact: true }).click()
const db = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), STORAGE_KEYS.db)
const breadcrumb = (page, name) => page.getByRole('navigation', { name: 'Breadcrumb', exact: true }).getByRole('link', { name })
const legend = page => page.getByRole('table', { name: 'Opportunities by status' })
const recordIds = table => table.getByRole('link').evaluateAll(links => links.map(a => new URL(a.href).searchParams.get('id')).sort())

async function openStatus(page, label, expected) {
  const row = legend(page).getByRole('row').filter({ has: page.getByRole('link', { name: label, exact: true }) })
  assert.equal(await row.getByRole('cell').nth(2).innerText(), String(expected.length))
  await row.getByRole('link').click()
  await expectH1(page, label === 'Delivered' ? 'Distributed opportunities' : 'Managed opportunities')
  const table = page.getByRole('table')
  await table.getByRole('link').first().waitFor()
  assert.deepEqual(await recordIds(table), expected)
  return table
}

export const tests = [
  ...[false, true].flatMap(phone => [false, true].map(custom => ({
    name: `${phone ? 'phone' : 'desktop'}: create a ${custom ? 'custom forecast with a manager-selected owner' : 'three-detail seller deal with a date shortcut'}`,
    role: custom ? 'partner-manager' : 'partner-seller',
    viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 900 },
    contextOptions: { timezoneId: 'America/Los_Angeles', hasTouch: phone, isMobile: phone },
    async run({ page, goto }) {
      // Jan 31 locally, Feb 1 in UTC; +90 days also spans the spring clock change.
      await page.clock.setFixedTime(new Date('2027-02-01T04:30:00Z'))
      await goto(`${managed}create-opportunity/`)
      const form = page.locator('form')
      const before = await db(page)
      const title = 'Warehouse routing pilot'
      const date = page.locator('#opp-close')
      const summary = form.locator('details > summary')
      const choose = async pill => {
        if (phone) await pill.tap()
        else { await pill.focus(); await page.keyboard.press('Space') }
      }
      assert.equal(await page.locator('#opp-revenue').isVisible(), false)
      assert.equal(await page.locator('#opp-customer').inputValue(), '')
      assert.equal(await date.inputValue(), '')
      await page.locator('#opp-topic').fill(title)
      await page.locator('#opp-customer').selectOption('acc-adventure')
      const early = form.getByRole('button', { name: 'In 30 days Mar 2, 2027' })
      const late = form.getByRole('button', { name: 'In 90 days May 1, 2027' })
      await choose(early)
      assert.equal(await date.inputValue(), '2027-03-02')
      await choose(late)
      assert.equal(await early.getAttribute('aria-pressed'), 'false')
      assert.equal(await late.getAttribute('aria-pressed'), 'true')
      assert.equal(await date.inputValue(), '2027-05-01')
      await expectText(page, '3 of 3 required details supplied')
      if (custom) {
        await date.fill('2027-06-18')
        assert.equal(await late.getAttribute('aria-pressed'), 'false')
        await choose(summary)
        const timeframe = form.getByRole('group', { name: 'Purchase timeframe (optional)' })
        await choose(timeframe.getByRole('button', { name: 'Immediate' }))
        await choose(timeframe.getByRole('button', { name: 'Immediate' }))
        assert.equal(await timeframe.locator('[aria-pressed=true]').count(), 0)
        await choose(timeframe.getByRole('button', { name: 'Next Quarter' }))
        await page.locator('#opp-contact').selectOption('c-sam')
        await page.locator('#opp-need').fill('Route fragile goods separately.')
        await page.locator('#opp-revenue').fill('-1')
        await choose(summary)
        await form.getByRole('button', { name: 'Create opportunity', exact: true }).click()
        const error = form.getByRole('link', { name: /Enter an estimated revenue of 0 or more/ })
        await error.waitFor()
        assert.equal(await page.locator('#opp-revenue').isVisible(), true)
        await choose(summary)
        await error.click()
        await page.waitForFunction(() => document.activeElement?.id === 'opp-revenue')
        await page.locator('#opp-revenue').fill('1200.50')
        assert.equal(await timeframe.getByRole('button', { name: 'Next Quarter' }).getAttribute('aria-pressed'), 'true')
        await choose(summary)
      }
      assert.deepEqual(await db(page), before, 'choices, disclosure and invalid saves must not write records')
      await form.getByRole('button', { name: 'Create opportunity', exact: true }).click()
      await expectH1(page, title)
      const after = await db(page)
      assert.equal(after.opportunities.length, before.opportunities.length + 1)
      const saved = after.opportunities.find(o => o.topic === title)
      assert.equal(saved.estCloseDate, custom ? '2027-06-18' : '2027-05-01')
      assert.equal(saved.customerId, 'acc-adventure')
      assert.equal(saved.partnerContactId, 'c-sam')
      assert.equal(saved.purchaseTimeframe, custom ? 'Next Quarter' : 'Unknown')
      assert.equal(saved.estRevenue, custom ? 1200.50 : 0)
      assert.equal(saved.customerNeed, custom ? 'Route fragile goods separately.' : undefined)
    },
  }))),
  {
    name: 'tour previews collapsed notes without opening them until requested; focus and draft survive',
    role: 'partner-manager',
    async run({ page, goto }) {
      await goto(`${managed}create-opportunity/`)
      await page.locator('#opp-topic').fill('Forecast workshop')
      const before = await db(page)
      await page.getByRole('link', { name: 'Tour this page' }).click()
      await next(page)
      await next(page)
      await page.locator('form details:not([open]) > summary[data-tour-highlight]').waitFor()
      await page.getByRole('button', { name: 'Go to this part of the page' }).click()
      await page.waitForFunction(() => document.activeElement?.id === 'opp-need')
      assert.equal(await page.locator('#opp-topic').inputValue(), 'Forecast workshop')
      assert.deepEqual(await db(page), before)
    },
  },
  ...['partner-admin', 'partner-manager', 'partner-seller'].map(role => ({
    name: `${role}: status counts open exactly the authorized deals, including shared details and back`,
    role,
    async run({ page, goto }) {
      const seller = role === 'partner-seller'
      await goto('/')
      const accepted = seller ? ['opp-2404', 'opp-2501'] : ['opp-2404', 'opp-2405', 'opp-2408', 'opp-2501']
      const table = await openStatus(page, 'Accepted', accepted)
      const listUrl = page.url()
      await table.getByRole('link', { name: 'Crew scheduling optimisation' }).click()
      await expectH1(page, 'Crew scheduling optimisation')
      assert.match(new URL(page.url()).pathname, /opportunity-details-shared\/$/)
      await expectText(page, /Opportunity details are read-only/)
      await breadcrumb(page, 'Managed opportunities').click()
      await expectH1(page, 'Managed opportunities')
      assert.equal(page.url(), listUrl)
      assert.deepEqual(await recordIds(table), accepted)
      await goto('/')
      await openStatus(page, 'In Progress', seller ? ['opp-2407'] : ['opp-2406', 'opp-2407'])
    },
  })),
  {
    name: 'close period follows status links into both worklists and survives detail and browser back',
    role: 'partner-manager',
    async run({ page, goto }) {
      await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'))
      await goto('/?source=journey')
      const period = page.getByLabel('Close date', { exact: true })
      await period.selectOption('quarter')
      await expectText(page, 'Opportunities closing this quarter')
      await openStatus(page, 'Accepted', ['opp-2404', 'opp-2408'])
      await expectText(page, 'This quarter')
      await page.goBack()
      await legend(page).waitFor()
      assert.equal(await period.inputValue(), 'quarter')
      assert.equal(new URL(page.url()).searchParams.get('source'), 'journey')
      const leads = await openStatus(page, 'Delivered', ['opp-2401', 'opp-2403'])
      const url = page.url()
      await leads.getByRole('link', { name: 'Fleet telematics rollout' }).click()
      await expectH1(page, 'Fleet telematics rollout')
      await breadcrumb(page, 'Distributed opportunities').click()
      await expectH1(page, 'Distributed opportunities')
      assert.equal(page.url(), url)
      assert.deepEqual(await recordIds(leads), ['opp-2401', 'opp-2403'])
      await page.getByRole('button', { name: 'Show all close dates' }).click()
      assert.deepEqual(await recordIds(leads), ['opp-2401', 'opp-2402', 'opp-2403'])
    },
  },
  {
    name: 'the four overdue seed deadlines stay actionable without counting as upcoming',
    role: 'partner-admin',
    async run({ page, goto }) {
      await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'))
      await goto('/')
      await expectText(page, '4 overdue deadlines')
      await expectText(page, /No deadlines due within 7 days/)
      await expectText(page, '3 overdue · 0 due within 7 days')
      const closing = page.getByRole('list', { name: 'Pipeline summary' }).getByRole('listitem').filter({ hasText: 'Closing in 30 days' })
      await expectText(closing, '1')
      const attention = page.getByRole('region', { name: /Needs your attention/ })
      await attention.getByRole('button', { name: 'Show all 4' }).click()
      assert.deepEqual((await attention.getByRole('listitem').allInnerTexts()).map(s => s.match(/^(\d+) days overdue/)?.[1]), ['40', '36', '31', '30'])
      await goto('/opportunities/')
      await expectText(page, '3 overdue · 0 due within 7 days')
      await goto(distributed)
      await expectH1(page, 'Distributed opportunities')
      assert.equal(await page.getByText('Past due', { exact: true }).count(), 3)
    },
  },
  {
    name: 'local midnight and DST: yesterday is overdue, today and +7 are upcoming, +8 and undated are not',
    role: 'partner-manager',
    contextOptions: { timezoneId: 'America/Los_Angeles' },
    async run({ page, goto }) {
      // 23:30 on Oct 31 locally; the UTC day is already Nov 1 and the clocks change during this window.
      await page.clock.setFixedTime(new Date('2026-11-01T06:30:00Z'))
      await goto('/')
      await page.evaluate(key => {
        const data = JSON.parse(localStorage.getItem(key))
        const leads = data.opportunities.filter(o => ['opp-2401', 'opp-2402', 'opp-2403'].includes(o.id))
        leads.forEach((o, i) => { o.expiryDate = ['2026-10-30', '2026-10-31', '2026-11-07'][i] })
        data.opportunities.push({ ...leads[0], id: 'later', topic: 'Later lead', expiryDate: '2026-11-08' })
        delete data.dealRegistrations.find(r => r.status === 'Expiring').expirationDate
        localStorage.setItem(key, JSON.stringify(data))
      }, STORAGE_KEYS.db)
      await page.reload()
      await expectText(page, '1 overdue deadline')
      await expectText(page, /2 deadlines due within 7 days/)
      for (const path of ['/', '/opportunities/']) {
        await goto(path)
        await expectText(page, '1 overdue · 2 due within 7 days')
        const attention = page.getByRole('region', { name: /Needs your attention/ })
        await attention.getByRole('button', { name: 'Show all 4' }).click()
        for (const text of ['1 day overdue', 'Today', 'In 7 days', 'No expiry date provided']) await expectText(attention, new RegExp(text))
        assert.doesNotMatch(await attention.innerText(), /Later lead/)
      }
      await goto(distributed)
      const table = page.getByRole('table')
      for (const [topic, label] of [['Fleet telematics rollout', 'Past due'], ['Retail POS modernization', 'Expires today'], ['Data platform assessment', '7 days left'], ['Later lead', '8 days left']]) {
        await expectText(table.getByRole('row').filter({ hasText: topic }), label)
      }
    },
  },
  {
    name: '390×844: topic fits on entry; keyboard checklist jumps, progress and required validation still work',
    role: 'partner-seller',
    viewport: { width: 390, height: 844 },
    contextOptions: { hasTouch: true, isMobile: true },
    async run({ page, goto }) {
      await goto(`${managed}create-opportunity/`)
      const panel = page.getByRole('complementary', { name: 'Creation checklist' })
      const summary = panel.locator('summary')
      await expectText(summary, '0 of 3 required details supplied')
      const first = page.locator('#opp-topic')
      const box = await first.boundingBox()
      const size = await panel.boundingBox()
      assert.ok(size.height <= 64 && box.y + box.height <= 844 && box.y < 680,
        `Phone entry: ${size.height}px checklist; Topic y=${box.y}, bottom=${box.y + box.height}`)
      assert.equal(await page.evaluate(() => scrollY), 0)
      await page.locator('form').getByRole('button', { name: 'Create opportunity', exact: true }).click()
      await expectText(page, /Enter a topic/)
      for (const [label, id, value] of [['Topic', 'opp-topic', 'Pilot rollout'], ['Potential customer', 'opp-customer', 'acc-adventure'], ['Estimated close date', 'opp-close', '2027-01-15']]) {
        await summary.focus()
        await page.keyboard.press('Enter')
        await panel.getByRole('button', { name: new RegExp(`^${label}\\s*: needed$`) }).click()
        assert.equal(await page.evaluate(() => document.activeElement.id), id)
        assert.equal(await panel.locator('details').getAttribute('open'), null)
        if (id === 'opp-customer') await page.locator(`#${id}`).selectOption(value)
        else await page.locator(`#${id}`).fill(value)
      }
      await expectText(summary, '3 of 3 required details supplied')
      await page.setViewportSize({ width: 1280, height: 900 })
      await panel.getByRole('heading', { name: 'Before you create' }).waitFor()
      await expectText(panel, '3 of 3 required details supplied')
      assert.equal(await first.inputValue(), 'Pilot rollout')
    },
  },
  {
    name: 'seller: tour a prefilled draft without writes, then explicitly create the deal',
    role: 'partner-seller',
    async run({ page, goto }) {
      await goto(`${managed}create-opportunity/?customer=acc-adventure&tour=1#deal`)
      const before = await db(page)
      const title = 'Warehouse migration pilot'
      await expectText(page, '1 of 3 required details supplied')
      await next(page)
      await next(page)
      await expectText(page, /You are the partner contact on deals you create/)
      await page.getByRole('button', { name: 'Finish tour' }).click()
      assert.equal(new URL(page.url()).search, '?customer=acc-adventure')
      assert.equal(new URL(page.url()).hash, '#deal')
      await page.locator('#opp-topic').fill(title)
      await page.getByRole('link', { name: 'Tour this page' }).click()
      await page.waitForFunction(() => document.activeElement?.hasAttribute('data-tour-title'))
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => document.activeElement?.matches('a.partner-guide-launch'))
      assert.equal(await page.locator('#opp-topic').inputValue(), title)
      await page.getByRole('link', { name: 'Tour this page' }).click()
      await page.getByRole('button', { name: 'Go to this part of the page' }).click()
      await page.waitForFunction(() => document.activeElement?.id === 'opp-topic')
      assert.deepEqual(await db(page), before, 'playing or exiting the guide must not write records')
      await page.getByRole('link', { name: 'Cancel', exact: true }).click()
      await page.getByRole('button', { name: 'Keep editing' }).click()
      await page.locator('#opp-close').fill('2027-04-15')
      await expectText(page, '3 of 3 required details supplied')
      await page.locator('form').getByRole('button', { name: 'Create opportunity', exact: true }).click()
      await expectH1(page, title)
      const created = (await db(page)).opportunities.find(o => o.topic === title)
      assert.equal(created.customerId, 'acc-adventure')
      assert.equal(created.partnerContactId, 'c-sam')
      assert.equal(created.status, 'In Progress')
      await breadcrumb(page, 'Managed opportunities').click()
      await page.getByRole('searchbox').fill(created.referenceCode)
      await page.getByRole('link', { name: title, exact: true }).click()
      await expectH1(page, title)
    },
  },
  {
    name: 'manager: review a filtered lead, restore its list and explicitly accept into Managed',
    role: 'partner-manager',
    async run({ page, goto }) {
      await goto('/?tour=1')
      await next(page)
      const link = page.getByRole('link', { name: 'Tour distributed opportunities' })
      assert.equal(await link.getAttribute('href'), `${distributed}?tour=1`)
      await link.click()
      await expectH1(page, 'Distributed opportunities')
      await page.getByRole('button', { name: 'Exit tour' }).click()
      await page.getByRole('searchbox').fill('Wide World Importers')
      await page.getByRole('columnheader', { name: 'Topic' }).click()
      const listUrl = page.url()
      await page.getByRole('link', { name: 'Fleet telematics rollout' }).click()
      await expectH1(page, 'Fleet telematics rollout')
      const before = await db(page)
      await page.getByRole('link', { name: 'Tour this page' }).click()
      await next(page)
      await page.getByRole('button', { name: 'Finish tour' }).click()
      assert.deepEqual(await db(page), before)
      await breadcrumb(page, 'Distributed opportunities').click()
      assert.equal(page.url(), listUrl)
      await page.getByRole('button', { name: 'Accept Fleet telematics rollout' }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Accept opportunity' }).click()
      await expectH1(page, 'Fleet telematics rollout')
      await expectText(page, 'Accepted')
      await page.getByRole('link', { name: 'Tour this page' }).click()
      await next(page)
      await next(page)
      await expectText(page, /More actions includes Return to Zava/)
      assert.doesNotMatch(await page.locator('.partner-guide').innerText(), /Register deal/)
    },
  },
  {
    name: 'managed list: customer search, status, sort and page survive a record round trip',
    role: 'partner-admin',
    async run({ page, goto }) {
      await goto(managed)
      await page.evaluate(key => {
        const data = JSON.parse(localStorage.getItem(key))
        const model = data.opportunities.find(o => o.id === 'opp-2404')
        for (let i = 0; i < 13; i++) data.opportunities.push({ ...model, id: `page-${i}`, topic: `Partner pilot ${i}`, referenceCode: `PILOT-${i}` })
        localStorage.setItem(key, JSON.stringify(data))
      }, STORAGE_KEYS.db)
      await page.reload()
      await page.getByRole('searchbox').fill('Adventure Works')
      await page.getByRole('button', { name: /^All \(/ }).click()
      await page.getByRole('columnheader', { name: 'Topic' }).click()
      await page.getByRole('button', { name: 'Next', exact: true }).click()
      await expectText(page, '11–14 of 14 records')
      const listUrl = page.url()
      const topic = await page.getByRole('table').getByRole('link').first().innerText()
      await page.getByRole('link', { name: topic, exact: true }).click()
      await expectH1(page, topic)
      await breadcrumb(page, 'Managed opportunities').click()
      assert.equal(page.url(), listUrl)
      await expectText(page, '11–14 of 14 records')
      assert.equal(await page.getByRole('table').getByRole('link').first().innerText(), topic)
      await page.getByRole('searchbox').fill('OPP-2404')
      await expectText(page, '1 record')
      assert.ok(!new URL(page.url()).searchParams.has('page'), 'a new search starts on the first page')
    },
  },
  {
    name: 'mobile seller: replay is reachable, unavailable tasks are skipped and shared details stay read-only',
    role: 'partner-seller',
    viewport: { width: 320, height: 680 },
    async run({ page, goto }) {
      await goto('/?source=home')
      assert.equal(await page.getByRole('button', { name: 'Next step' }).count(), 0)
      const replay = page.getByRole('link', { name: 'Replay site tour' })
      await replay.click()
      await expectText(page, 'Step 1 of 2')
      await next(page)
      await expectText(page, 'Step 2 of 2')
      assert.equal(await page.getByRole('link', { name: 'Tour distributed opportunities' }).count(), 0)
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => document.activeElement?.hasAttribute('data-tour-replay'))
      assert.equal(new URL(page.url()).search, '?source=home')
      await goto(`${managed}opportunity-details/?id=opp-2501&tour=1`)
      await waitForUrl(page, u => u.pathname.endsWith('/opportunity-details-shared/') && u.searchParams.get('tour') === '1', 'shared tour')
      await next(page)
      await expectText(page, /information shown here is read-only/)
      await page.getByRole('button', { name: 'Finish tour' }).click()
      assert.equal(new URL(page.url()).searchParams.get('id'), 'opp-2501')
      await breadcrumb(page, /Managed opportunities/).click()
      assert.equal(new URL(page.url()).searchParams.get('view'), 'collaborative')
    },
  },
  {
    name: 'public visitor: only a public overview is offered; private record guides remain gated',
    role: 'anonymous',
    async run({ page, goto }) {
      await goto('/?tour=1')
      await expectText(page, 'Partner program tour')
      await next(page)
      assert.equal(await page.locator('.partner-guide a[href^="/opportunities/"]').count(), 0)
      await goto(`${managed}opportunity-details/?id=opp-2406&tour=1`)
      assert.equal(await page.locator('.partner-guide').count(), 0)
    },
  },
]
