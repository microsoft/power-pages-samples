import { assert, expectH1, expectText, STORAGE_KEYS, waitForUrl } from './lib.mjs'

const managed = '/opportunities/managed-opportunities/'
const distributed = '/opportunities/distributed-opportunities/'
const next = page => page.getByRole('button', { name: 'Next step', exact: true }).click()
const db = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), STORAGE_KEYS.db)
const breadcrumb = (page, name) => page.getByRole('navigation', { name: 'Breadcrumb', exact: true }).getByRole('link', { name })

export const tests = [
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
