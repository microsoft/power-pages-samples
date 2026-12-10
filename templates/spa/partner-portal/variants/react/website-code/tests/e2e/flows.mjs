// Key partner flows, driven through role/label-based locators.
import { assert, expectFieldMessage, expectH1, expectText, setMockLatency, STORAGE_KEYS, waitForUrl } from './lib.mjs'

const OPP = '/opportunities/managed-opportunities'
const details = id => `${OPP}/opportunity-details/?id=${id}`

/** Page-level notice: a Fluent MessageBar above the routed page (cards also use role="group", so match the bar). */
function notice(page, text) {
  return page.getByRole('main').locator('.fui-MessageBar').filter({ hasText: text })
}

async function expectNotice(page, text) {
  await notice(page, text).first().waitFor()
}

/** Inline feedback beside the control or section that caused it (a polite live region). */
async function expectInline(scope, text) {
  await scope.getByRole('status').filter({ hasText: text }).first().waitFor()
}

export const tests = [
  ...['ltr', 'rtl'].map(direction => ({
    name: `locale-aware customer totals and pagination ${direction} with a different browser locale`,
    role: 'partner-admin',
    contextOptions: { locale: 'de-DE' },
    async run({ page, goto }) {
      await goto('/customers/')
      await page.evaluate(key => {
        const db = JSON.parse(localStorage.getItem(key))
        const template = db.accounts.find(account => account.id === 'acc-adventure')
        for (const account of db.accounts) {
          if (account.classification === 'Customer' && account.managingPartnerId === template.managingPartnerId) account.active = true
        }
        const count = db.accounts.filter(account => account.classification === 'Customer' && account.managingPartnerId === template.managingPartnerId).length
        db.accounts.push(...Array.from({ length: 1234 - count }, (_, index) => ({ ...template, id: `format-account-${index}`, name: `Formatting account ${index}` })))
        localStorage.setItem(key, JSON.stringify(db))
      }, STORAGE_KEYS.db)
      await page.reload({ waitUntil: 'networkidle' })
      await page.evaluate(dir => { document.documentElement.dir = dir }, direction)
      await page.getByRole('link', { name: /^Customer accounts/ }).first().getByText('1,234', { exact: true }).waitFor()
      await page.getByRole('link', { name: /^Customer accounts/ }).first().click()
      await page.getByText(/of 1,234 records$/, { exact: false }).waitFor()
      assert.equal(await page.evaluate(() => document.documentElement.lang), 'en-US', 'The approved site locale, not browser preferences, controls display formatting')
    },
  })),
  ...['ltr', 'rtl'].flatMap(direction => [360, 390].map(width => ({
    name: `bidi ${direction} keeps expanded public hero actions visible at ${width}px`,
    role: 'anonymous',
    viewport: { width, height: 844 },
    async run({ page, goto }) {
      for (const expanded of [false, true]) {
        await goto('/')
        await page.evaluate(dir => { document.documentElement.dir = dir }, direction)
        await page.waitForFunction(dir => getComputedStyle(document.querySelector('.fui-FluentProvider')).direction === dir, direction)
        if (expanded) {
          await page.evaluate(() => {
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
            const nodes = []
            while (walker.nextNode()) {
              const parent = walker.currentNode.parentElement
              if (parent && !/^(SCRIPT|STYLE|SVG|CODE|PRE)$/.test(parent.tagName)) nodes.push(walker.currentNode)
            }
            for (const node of nodes) {
              if (node.nodeValue.trim()) node.nodeValue = `\u27e6\u0646\u0635 ${node.nodeValue} ${node.nodeValue}\u27e7`
            }
          })
        }
        const action = await page.locator('[data-bidi-id="public-hero"] a[href="/partner-program/become-a-partner/"]').boundingBox()
        assert.ok(action && action.x >= 0 && action.x + action.width <= width && action.y >= 0 && action.y + action.height <= 844, JSON.stringify({ expanded, action }))
      }
    },
  }))),
  ...['ltr', 'rtl'].flatMap(direction => [1280, 1440].flatMap(width => [
    { route: '/', label: 'Opportunity work lists', tabCount: 3 },
    { route: '/opportunities/', label: 'Opportunity lists', tabCount: 4 },
  ].map(({ route, label, tabCount }) => ({
    name: `bidi ${direction} contains expanded work-list data at ${width}px on ${route}`,
    role: 'partner-admin',
    viewport: { width, height: 900 },
    async run({ page, goto }) {
      for (let tabIndex = 0; tabIndex < tabCount; tabIndex++) {
        await goto(route)
        await page.evaluate(dir => { document.documentElement.dir = dir }, direction)
        await page.waitForFunction(dir => getComputedStyle(document.querySelector('.fui-FluentProvider')).direction === dir, direction)
        const work = page.getByRole('region', { name: label, exact: true })
        await work.getByRole('tab').nth(tabIndex).click()
        const table = work.locator('table')
        await table.waitFor()
        await table.evaluate(el => {
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
          const nodes = []
          while (walker.nextNode()) nodes.push(walker.currentNode)
          for (const node of nodes) {
            if (node.nodeValue.trim()) node.nodeValue = `\u27e6\u0646\u0635 ${node.nodeValue} ${node.nodeValue}\u27e7`
          }
        })
        const overflow = await table.locator('tbody td').evaluateAll(cells => cells.flatMap(cell => {
          const bounds = cell.getBoundingClientRect()
          const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT)
          const escaped = []
          while (walker.nextNode()) {
            if (!walker.currentNode.nodeValue.trim()) continue
            const range = document.createRange()
            range.selectNodeContents(walker.currentNode)
            for (const rect of range.getClientRects()) {
              if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1) {
                escaped.push({ text: walker.currentNode.nodeValue, cell: bounds.toJSON(), textBounds: rect.toJSON() })
              }
            }
          }
          return escaped
        }))
        assert.deepEqual(overflow, [], `Expanded work-list tab ${tabIndex} text must remain inside its own cells`)
      }
    },
  })))),
  ...['ltr', 'rtl'].flatMap(direction => [390, 1440].map(width => ({
    name: `bidi ${direction} contains expanded headings, tabs and roles at ${width}px`,
    role: 'partner-admin',
    viewport: { width, height: 900 },
    async run({ page, goto }) {
      for (const path of ['/', '/opportunities/managed-opportunities/', '/profile/manage-access/']) {
        await goto(path)
        if (path === '/') await page.locator('[data-bidi-id="chronological-plot"]').waitFor()
        await page.evaluate(dir => { document.documentElement.dir = dir }, direction)
        await page.waitForFunction(dir => getComputedStyle(document.querySelector('.fui-FluentProvider')).direction === dir, direction)
        await page.evaluate(() => {
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
          const nodes = []
          while (walker.nextNode()) {
            const parent = walker.currentNode.parentElement
            if (parent && !/^(SCRIPT|STYLE|CODE|PRE|SVG)$/.test(parent.tagName)) nodes.push(walker.currentNode)
          }
          for (const node of nodes) {
            if (node.nodeValue.trim()) node.nodeValue = `\u27e6\u0646\u0635 ${node.nodeValue} ${node.nodeValue}\u27e7`
          }
        })
        await page.waitForTimeout(300)
        if (path === '/') {
          await page.locator('[data-bidi-id="chronological-chart"] table').waitFor()
          const legend = page.getByRole('region', { name: 'Opportunities by status', exact: true })
          await legend.focus()
          const before = await legend.evaluate(el => ({ scroll: el.scrollLeft, overflows: el.scrollWidth > el.clientWidth }))
          await page.keyboard.press(direction === 'ltr' ? 'ArrowRight' : 'ArrowLeft')
          await page.waitForTimeout(300)
          const after = await legend.evaluate(el => ({ scroll: el.scrollLeft, focused: el === document.activeElement }))
          assert.ok(after.focused && (!before.overflows || Math.abs(after.scroll - before.scroll) > 1), 'Expanded pipeline status data remains keyboard-scrollable')
          await page.getByRole('status').filter({ hasText: 'Chart labels need more room' }).waitFor()
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), path)
        const heading = await page.locator('h1').boundingBox()
        assert.ok(heading && heading.width >= Math.min(240, width - 48), JSON.stringify(heading))
        const header = await page.locator('header').boundingBox()
        for (const control of await page.locator('header button:visible, header a:visible, [role="tab"]:visible').all()) {
          const r = await control.boundingBox()
          assert.ok(r && r.x >= -1 && r.x + r.width <= width + 1, JSON.stringify(r))
          if (await control.evaluate(el => !!el.closest('header'))) {
            assert.ok(r.y >= header.y - 1 && r.y + r.height <= header.y + header.height + 1, JSON.stringify({ r, header }))
          }
        }
      }
    },
  }))),
  ...['ltr', 'rtl'].flatMap(direction => [390, 1440].map(width => ({
    name: `bidi ${direction} contains all open pipeline tooltips at ${width}px`,
    role: 'partner-admin',
    viewport: { width, height: 900 },
    async run({ page, goto }) {
      await goto('/')
      await expectH1(page, 'Welcome back, Avery')
      await page.evaluate(dir => { document.documentElement.dir = dir }, direction)
      const segments = page.locator('[role="group"][aria-label^="Opportunities by"] > div > div:last-child > a')
      assert.equal(await segments.count(), 5)
      for (const segment of await segments.all()) {
        await segment.hover()
        const tip = page.locator('[data-bidi-id="pipeline-tooltip"]')
        await tip.waitFor()
        await tip.evaluate(el => {
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
          while (walker.nextNode()) walker.currentNode.nodeValue += ` \u0646\u0635 ${walker.currentNode.nodeValue}`
        })
        await page.waitForTimeout(150)
        const geometry = await tip.evaluate(el => {
          const surface = el.closest('[role="tooltip"]') ?? el
          const r = surface.getBoundingClientRect()
          return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, direction: getComputedStyle(surface).direction }
        })
        assert.ok(geometry.x >= -1 && geometry.right <= width + 1 && geometry.y >= -1 && geometry.bottom <= 901, JSON.stringify(geometry))
        assert.equal(geometry.direction, direction)
        await page.mouse.move(0, 0)
        await tip.waitFor({ state: 'hidden' })
      }
      for (const status of ['Delivered', 'Accepted', 'In Progress', 'Won', 'Lost']) {
        const link = page.getByRole('link', { name: status, exact: true })
        await link.focus()
        await link.evaluate(el => el.scrollIntoView({ block: 'center' }))
        const tip = page.locator('[data-bidi-id="pipeline-tooltip"]')
        await tip.waitFor()
        await page.waitForTimeout(150)
        const bounds = await tip.evaluate(el => el.closest('[role="tooltip"]').getBoundingClientRect().toJSON())
        assert.ok(bounds.x >= -1 && bounds.right <= width + 1 && bounds.y >= -1 && bounds.bottom <= 901, JSON.stringify({ status, bounds }))
      }
    },
  }))),
  ...['ltr', 'rtl'].flatMap(direction => [390, 1440].map(width => ({
    name: `bidi ${direction} adapts compound fields and preserves machine values at ${width}px`,
    role: 'partner-admin',
    viewport: { width, height: 900 },
    async run({ page, goto }) {
      await goto('/customers/customer-accounts/create-customer-account/')
      await page.evaluate(dir => { document.documentElement.dir = dir }, direction)
      await page.waitForFunction(dir => getComputedStyle(document.querySelector('.fui-FluentProvider')).direction === dir, direction)
      for (const selector of ['#acc-name', '#acc-description']) {
        const control = page.locator(selector)
        const field = page.locator(`.fui-Field:has(${selector})`)
        for (const [value, expected] of [['', direction], ['\u0634\u0631\u0643\u0629 \u0627\u0644\u0646\u0648\u0631', 'rtl'], ['', direction], ['Northwind Demo', 'ltr'], ['', direction]]) {
          await control.fill(value)
          assert.equal(await control.evaluate(el => getComputedStyle(el).direction), expected)
          assert.equal(await field.evaluate(el => getComputedStyle(el).direction), direction)
        }
      }
      await page.locator('#acc-email').fill('partner@example.com')
      assert.equal(await page.locator('#acc-email').evaluate(el => getComputedStyle(el).direction), 'ltr')
      await page.getByRole('button', { name: 'Create account', exact: true }).click()
      await expectFieldMessage(page, 'acc-name', 'Enter account name')
      assert.equal(await page.locator('.fui-Field:has(#acc-name)').evaluate(el => getComputedStyle(el).direction), direction)
    },
  }))),
  ...['ltr', 'rtl'].flatMap(direction => [390, 1440].map(width => ({
    name: `bidi ${direction} adapts list search fields at ${width}px`,
    role: 'partner-admin',
    viewport: { width, height: 900 },
    async run({ page, goto }) {
      for (const [path, selector] of [
        ['/customers/customer-accounts/', '#accounts-search'],
        ['/opportunities/managed-opportunities/', '#opp-search'],
      ]) {
        await goto(path)
        await page.evaluate(dir => { document.documentElement.dir = dir }, direction)
        const control = page.locator(selector)
        for (const [value, expected] of [['', direction], ['\u0634\u0631\u0643\u0629 \u0627\u0644\u0646\u0648\u0631', 'rtl'], ['', direction], ['Northwind Demo', 'ltr'], ['', direction]]) {
          await control.fill(value)
          assert.equal(await control.evaluate(el => getComputedStyle(el).direction), expected)
          assert.equal(await page.locator(`.fui-Field:has(${selector})`).evaluate(el => getComputedStyle(el).direction), direction)
        }
      }
    },
  }))),
  ...['ltr', 'rtl'].flatMap(direction => [390, 1440].map(width => ({
    name: `bidi ${direction} reaches the portalled navigation at ${width}px`,
    role: 'partner-admin',
    viewport: { width, height: 900 },
    async run({ page, goto }) {
      await goto('/')
      await expectH1(page, 'Welcome back, Avery')
      await page.evaluate(dir => { document.documentElement.dir = dir }, direction)
      await page.waitForFunction(dir => getComputedStyle(document.querySelector('.fui-FluentProvider')).direction === dir, direction)
      if (width < 1024) {
        const opener = page.getByRole('button', { name: 'Open navigation menu' })
        await opener.click()
        const drawer = page.getByRole('dialog', { name: 'Navigation', exact: true })
        await drawer.waitFor()
        assert.equal(await drawer.evaluate(el => getComputedStyle(el).direction), direction)
        await drawer.getByRole('button', { name: 'Close navigation menu' }).click()
        await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Open navigation menu')
      } else {
        await page.getByRole('button', { name: 'Partner program', exact: true }).click()
        const menu = page.getByRole('menu').last()
        await menu.waitFor()
        assert.equal(await menu.evaluate(el => getComputedStyle(el).direction), direction)
        await page.keyboard.press('Escape')
      }
      await page.keyboard.press('Control+k')
      await page.locator('[data-bidi-id="assistant-launcher"]').click()
      await page.getByRole('button', { name: 'Restore to chat window' }).click()
      await page.getByRole('button', { name: 'Expand to full screen', exact: true }).click()
      const assistant = page.locator('[data-assistant-surface]')
      await assistant.waitFor()
      await page.waitForTimeout(500)
      const bounds = await assistant.boundingBox()
      assert.ok(bounds && Math.abs(bounds.x) <= 1 && Math.abs(bounds.y) <= 1 && Math.abs(bounds.width - width) <= 1 && Math.abs(bounds.height - page.viewportSize().height) <= 1, JSON.stringify(bounds))
    },
  }))),
  ...['anonymous', 'partner-admin'].flatMap(role => [320, 360, 390, 768, 1024, 1440].map(width => ({
    name: `${role} keeps the longer site identity separate from search at ${width}px`,
    role,
    viewport: { width, height: 900 },
    async run({ page, goto }) {
      await goto('/')
      const header = page.getByRole('banner')
      const brand = await header.locator('a[href="/"]').first().boundingBox()
      const search = await header.getByRole('search').boundingBox()
      assert.ok(brand && search, 'Brand and search must both remain visible')
      assert.ok(search.width >= 32, `Search must retain its control width: ${JSON.stringify(search)}`)
      assert.ok(brand.x + brand.width <= search.x + 1, `Brand overlaps search: ${JSON.stringify({ brand, search })}`)
      assert.ok(search.x + search.width <= width, 'Search must remain inside the viewport')
    },
  }))),
  ...['partner-admin', 'partner-manager'].map(role => ({
    name: `${role} creates and adds a customer contact from an empty opportunity picker`,
    role,
    async run({ page, goto }) {
      await goto(details('opp-2406'))
      const customerId = await page.evaluate(keys => {
        const db = JSON.parse(localStorage.getItem(keys.db))
        db.contacts = db.contacts.filter(c => c.partnerRole)
        const opportunity = db.opportunities.find(o => o.id === 'opp-2406')
        opportunity.customerContactIds = []
        localStorage.setItem(keys.db, JSON.stringify(db))
        return opportunity.customerId
      }, STORAGE_KEYS)
      await goto(details('opp-2406'))
      const picker = page.getByRole('form', { name: 'Add customer contact' })
      await expectText(picker, 'No unlinked customer contacts are available. Create a contact below.')
      assert.equal(await picker.getByRole('button', { name: 'Add contact', exact: true }).isEnabled(), false)
      await picker.getByRole('button', { name: 'Create and add contact', exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Create customer contact' })
      await dialog.waitFor()
      assert.equal(await dialog.getByLabel('Customer account').inputValue(), customerId)
      await dialog.getByRole('button', { name: 'Create and add contact', exact: true }).click()
      await expectFieldMessage(dialog, 'cc-new-first', 'Enter first name')
      await expectFieldMessage(dialog, 'cc-new-last', 'Enter last name')
      await dialog.getByLabel('First name').fill('Inline')
      await dialog.getByLabel('Last name').fill('Contact')
      await dialog.getByLabel('Email', { exact: true }).fill('invalid')
      await dialog.getByRole('button', { name: 'Create and add contact', exact: true }).click()
      await expectFieldMessage(dialog, 'cc-new-email', 'Enter an email address in the correct format, like name@example.com')
      await dialog.getByLabel('Email', { exact: true }).fill('inline@example.com')
      await dialog.getByRole('button', { name: 'Create and add contact', exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })
      const table = page.getByRole('table', { name: 'Customer contacts', exact: true })
      await expectText(table, 'Inline Contact')
      const contact = await page.evaluate(keys => {
        const db = JSON.parse(localStorage.getItem(keys.db))
        const matches = db.contacts.filter(c => c.email === 'inline@example.com')
        return { count: matches.length, id: matches[0]?.id, linked: db.opportunities.find(o => o.id === 'opp-2406').customerContactIds }
      }, STORAGE_KEYS)
      assert.equal(contact.count, 1)
      assert.deepEqual(contact.linked, [contact.id])
      await table.getByRole('button', { name: 'Remove Inline Contact' }).click()
      await picker.getByLabel('Add an existing contact').selectOption(contact.id)
      await picker.getByRole('button', { name: 'Add contact', exact: true }).click()
      await expectText(table, 'Inline Contact')
      await goto(details('opp-2406'))
      await expectText(page.getByRole('table', { name: 'Customer contacts', exact: true }), 'Inline Contact')
    },
  })),
  {
    name: 'inline contact panel supports narrow layouts, expanded labels and both text directions',
    role: 'partner-admin',
    viewport: { width: 390, height: 844 },
    async run({ page, goto }) {
      await goto(details('opp-2406'))
      await page.getByRole('button', { name: 'Create and add contact', exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Create customer contact' })
      for (const dir of ['ltr', 'rtl']) {
        await page.evaluate(dir => {
          document.documentElement.dir = dir
          for (const provider of document.querySelectorAll('.fui-FluentProvider')) provider.dir = dir
        }, dir)
        const first = dialog.getByLabel('First name')
        await first.fill('Alex Morgan')
        assert.equal(await first.getAttribute('dir'), 'auto')
        await first.fill('')
        assert.equal(await first.evaluate(el => getComputedStyle(el).direction), dir)
        assert.equal(await dialog.getByLabel('Email', { exact: true }).getAttribute('dir'), 'ltr')
        assert.equal(await dialog.getByLabel('Business phone').getAttribute('dir'), 'ltr')
        const geometry = await dialog.evaluate(async element => {
          await Promise.all(element.getAnimations({ subtree: true }).map(animation => animation.finished))
          const label = element.querySelector('label[for="cc-new-first"]')
          label.textContent = 'First name of the customer contact who will collaborate on this opportunity'
          const controls = [...element.querySelectorAll('input,select,button,label')].map(control => {
            const rect = control.getBoundingClientRect()
            return { left: rect.left, right: rect.right }
          })
          return { controls, viewport: innerWidth, overflow: element.scrollWidth - element.clientWidth }
        })
        assert.ok(geometry.controls.every(rect => rect.left >= -1 && rect.right <= geometry.viewport + 1), JSON.stringify(geometry))
        assert.ok(geometry.overflow <= 1, JSON.stringify(geometry))
      }
    },
  },
  {
    name: 'inline contact creation preserves seller and closed-opportunity restrictions',
    role: 'partner-admin',
    async run({ page, goto }) {
      await goto(details('opp-2406'))
      await page.evaluate(keys => localStorage.setItem(keys.role, JSON.stringify('partner-seller')), STORAGE_KEYS)
      await goto(details('opp-2404'))
      await expectH1(page, 'Cloud migration – phase 1')
      assert.equal(await page.getByRole('button', { name: 'Create and add contact', exact: true }).count(), 0)
      await page.evaluate(keys => localStorage.setItem(keys.role, JSON.stringify('partner-admin')), STORAGE_KEYS)
      await goto(details('opp-2409'))
      await expectH1(page, 'Field service mobile app')
      assert.equal(await page.getByRole('button', { name: 'Create and add contact', exact: true }).count(), 0)
      assert.equal(await page.getByRole('form', { name: 'Add customer contact' }).count(), 0)
    },
  },
  ...[
    { firstName: '', lastName: '', enteredFirst: '  Alex  ', enteredLast: '  Morgan  ', expectedFirst: 'Alex' },
    { firstName: 'Alex', lastName: '   ', enteredLast: '  Morgan  ', expectedFirst: 'Alex' },
    { firstName: ' ', lastName: 'Morgan', enteredFirst: '', expectedFirst: ' ' },
    { firstName: 'Alex', lastName: 'Morgan', expectedFirst: 'Alex' },
  ].map(({ firstName, lastName, enteredFirst, enteredLast, expectedFirst }) => ({
    name: `partner application completes only missing names (${JSON.stringify([firstName, lastName])}) and persists after reload`,
    role: 'non-partner',
    async run({ page, goto }) {
      await goto('/profile/register-to-be-a-partner/')
      await expectH1(page, 'Register to be a partner')
      await page.evaluate(
        ({ key, firstName, lastName }) => {
          const db = JSON.parse(localStorage.getItem(key))
          Object.assign(db.contacts.find(c => c.id === 'c-taylor'), { firstName, lastName })
          localStorage.setItem(key, JSON.stringify(db))
        },
        { key: STORAGE_KEYS.db, firstName, lastName },
      )
      await page.reload()
      await expectH1(page, 'Register to be a partner')
      assert.equal(await page.locator('#app-first').count(), firstName.trim() ? 0 : 1)
      assert.equal(await page.locator('#app-last').count(), lastName.trim() ? 0 : 1)
      await page.locator('#app-org').fill('Northstar Solutions')
      await page.locator('#app-website').fill('https://northstar.example.com')
      await page.locator('#app-competencies').fill('Beverage equipment')
      if (!lastName.trim()) {
        await page.locator('#app-last').fill('   ')
        await page.getByRole('button', { name: 'Submit application', exact: true }).click()
        await expectFieldMessage(page, 'app-last', 'Enter last name')
      }
      if (enteredFirst !== undefined) await page.locator('#app-first').fill(enteredFirst)
      if (enteredLast !== undefined) await page.locator('#app-last').fill(enteredLast)
      await page.getByRole('button', { name: 'Submit application', exact: true }).click()
      await expectText(page, 'Application submitted')
      await page.reload()
      await expectText(page, 'Application submitted')
      const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).contacts.find(c => c.id === 'c-taylor'), STORAGE_KEYS.db)
      assert.equal(saved.firstName, expectedFirst)
      assert.equal(saved.lastName, 'Morgan')
      assert.equal(saved.application.organizationName, 'Northstar Solutions')
      assert.equal(saved.application.status, 'Submitted')
    },
  })),
  {
    name: 'partner-admin accepts a distributed opportunity -> details page, then in Managed list',
    role: 'partner-admin',
    async run({ page, goto }) {
      const topic = 'Fleet telematics rollout'
      await goto('/opportunities/distributed-opportunities/')
      await expectH1(page, 'Distributed opportunities')
      await page.getByRole('button', { name: `Accept ${topic}` }).click()
      const dialog = page.getByRole('dialog', { name: 'Accept opportunity' })
      await dialog.waitFor()
      await dialog.getByRole('button', { name: 'Accept opportunity', exact: true }).click()
      await waitForUrl(page, u => u.pathname.endsWith('/opportunity-details/') && !!u.searchParams.get('id'), 'opportunity details page')
      await expectH1(page, topic)
      await expectNotice(page, `"${topic}" accepted. Next, add products and customer contacts.`)
      await expectText(page.getByRole('main'), /^Accepted$/)

      await goto(`${OPP}/`)
      await expectH1(page, 'Managed opportunities')
      // Live search (no Search button) within the default "Open" status filter.
      await page.getByRole('searchbox', { name: 'Search by topic' }).fill(topic)
      const table = page.getByRole('table', { name: 'Managed opportunities, open' })
      await expectText(table, topic)
      await page.waitForFunction(() => document.querySelectorAll('main table tbody tr').length === 1, null, { timeout: 5_000 }).catch(() => assert.fail('search should narrow the list to one row'))
    },
  },
  {
    name: 'partner-admin creates an opportunity (error summary + inline errors, then success -> details page)',
    role: 'partner-admin',
    async run({ page, goto }) {
      const topic = `E2E opportunity ${Date.now()}`
      await goto(`${OPP}/create-opportunity/`)
      await expectH1(page, 'Create opportunity')
      const submit = page.locator('form').getByRole('button', { name: 'Create opportunity', exact: true })
      await submit.click()
      await expectText(page, "There's a problem")
      await expectFieldMessage(page, 'opp-topic', 'Enter a topic')
      await expectFieldMessage(page, 'opp-customer', 'Select a potential customer')
      await expectFieldMessage(page, 'opp-close', 'Enter an estimated close date')

      await page.getByLabel('Topic').fill(topic)
      await page.getByLabel('Potential customer').selectOption({ label: 'Adventure Works Cycles' })
      await page.getByLabel('Estimated close date').fill('2027-03-31')
      await submit.click()
      await waitForUrl(page, u => u.pathname.endsWith('/opportunity-details/') && !!u.searchParams.get('id'), 'opportunity details page')
      await expectH1(page, topic)
      await expectNotice(page, `Opportunity "${topic}" created. Next, add products and customer contacts.`)
      await expectText(page.getByRole('main'), /^In progress$/i)
      await expectText(page.getByRole('main'), 'Next steps')
    },
  },
  {
    name: 'partner-admin registers a deal and simulates vendor review -> Approved',
    role: 'partner-admin',
    async run({ page, goto }) {
      await goto(details('opp-2406'))
      await expectH1(page, 'Analytics dashboards')
      // One primary "Register deal" in the header (the Next steps checklist and empty registration panel repeat it).
      await page.getByRole('button', { name: 'Register deal', exact: true }).first().click()
      const dialog = page.getByRole('dialog', { name: 'Register deal' })
      await dialog.waitFor()
      await dialog.getByRole('button', { name: 'Submit registration' }).click()
      await expectText(dialog, "There's a problem")
      await expectFieldMessage(dialog, 'reg-reason', 'Enter a reason for registering this deal')
      await dialog.getByLabel('Reason for registering').fill('Sourced through our analytics workshop.')
      await dialog.getByRole('button', { name: 'Submit registration' }).click()
      await dialog.waitFor({ state: 'hidden' })
      await expectNotice(page, 'Your deal registration has been sent to Zava for review.')

      await page.getByRole('button', { name: 'Simulate vendor review (move to Under Review)' }).click()
      await expectInline(page, 'Simulated: registration moved to Under Review.')
      await page.getByRole('button', { name: 'Simulate vendor review (approve)' }).click()
      await expectInline(page, 'Simulated: registration approved for 180 days.')
      const registration = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Analytics dashboards – registration' }) })
      await expectText(registration, 'Approved')
      assert.equal(await page.getByRole('button', { name: /Simulate vendor review/ }).count(), 0, 'simulation button should disappear once Approved')
      assert.equal(await page.getByRole('button', { name: 'Register deal', exact: true }).count(), 0, 'Register deal should be gone once a registration is active')
    },
  },
  {
    name: 'partner-admin closes an opportunity as won (dialog captures actual revenue + date)',
    role: 'partner-admin',
    async run({ page, goto }) {
      await goto(details('opp-2404'))
      await expectH1(page, 'Cloud migration – phase 1')
      await page.getByRole('button', { name: 'Close opportunity' }).click()
      await page.getByRole('menuitem', { name: 'Close as won' }).click()
      const dialog = page.getByRole('dialog', { name: 'Close opportunity as won' })
      await dialog.waitFor()
      const revenue = dialog.getByLabel('Actual revenue')
      await revenue.fill('')
      await dialog.getByRole('button', { name: 'Close as won' }).click()
      await expectText(dialog, "There's a problem")
      await expectFieldMessage(dialog, 'close-revenue', 'Enter the actual revenue')
      await revenue.fill('123456')
      await dialog.getByLabel('Actual close date').fill('2026-10-15')
      await dialog.getByRole('button', { name: 'Close as won' }).click()
      await dialog.waitFor({ state: 'hidden' })
      await expectNotice(page, 'The opportunity has been closed as won.')
      await page.getByRole('button', { name: 'Reopen opportunity' }).waitFor()
      assert.equal(await page.getByRole('button', { name: 'Close opportunity' }).count(), 0, 'Close opportunity should be gone after closing')
      const main = page.getByRole('main')
      await expectText(main, 'Actual revenue')
      await expectText(main, /(?<!CA)\$123,456/)
      await expectText(main, 'Oct 15, 2026')
    },
  },
  {
    name: 'partner-manager creates a customer account (inline error, then success)',
    role: 'partner-manager',
    async run({ page, goto }) {
      const name = `E2E Customer ${Date.now()}`
      await goto('/customers/customer-accounts/create-customer-account/')
      await expectH1(page, 'Create customer account')
      const submit = page.getByRole('button', { name: 'Create account', exact: true })
      await submit.click()
      await expectText(page, "There's a problem")
      await expectFieldMessage(page, 'acc-name', 'Enter account name')
      await page.getByLabel('Account name').fill(name)
      await submit.click()
      await waitForUrl(page, u => u.pathname.includes('/edit-customer-account') && !!u.searchParams.get('id'), 'edit customer account page')
      await expectH1(page, name)
      await expectNotice(page, `${name} created.`)
      await page.getByRole('button', { name: 'Save account', exact: true }).waitFor()
    },
  },
  {
    name: 'partner-admin changes a partner contact role in Manage access (overflow menu -> Change role)',
    role: 'partner-admin',
    async run({ page, goto }) {
      await goto('/profile/manage-access/')
      await expectH1(page, 'Manage access')
      const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: 'Riley Okafor' }) })
      await expectText(row, 'Partner Seller')
      await page.getByRole('button', { name: 'More actions for Riley Okafor' }).click()
      await page.getByRole('menuitem', { name: 'Change role' }).click()
      const dialog = page.getByRole('dialog', { name: 'Change role' })
      await dialog.waitFor()
      assert.ok(await dialog.getByRole('radio', { name: /^Partner Seller/ }).isChecked(), 'current role should be preselected')
      await dialog.getByRole('radio', { name: /^Partner Manager/ }).check()
      await dialog.getByRole('button', { name: 'Save role' }).click()
      await dialog.waitFor({ state: 'hidden' })
      await expectNotice(page, "Riley Okafor's role has been updated.")
      await expectText(row, 'Partner Manager')
    },
  },
  {
    name: 'partner-seller sees collaborative opp-2501 read-only (no Close opportunity, no inputs)',
    role: 'partner-seller',
    async run({ page, goto }) {
      await goto(`${OPP}/opportunity-details-shared/?id=opp-2501`)
      await expectH1(page, 'Crew scheduling optimisation')
      await expectText(page, 'Collaborative opportunity')
      const main = page.getByRole('main')
      assert.equal(await main.getByRole('button', { name: 'Close opportunity' }).count(), 0, 'seller must not see Close opportunity on a shared opportunity')
      assert.equal(await main.getByRole('button', { name: /Register deal|Extend registration|Reopen opportunity/ }).count(), 0, 'no opportunity actions on a shared opportunity')
      assert.equal(await main.getByRole('button', { name: 'More actions' }).count(), 0, 'no overflow (Return to Zava) menu on a shared opportunity')
      // Read-only users get a label/value list instead of disabled inputs.
      assert.equal(await main.getByRole('textbox', { name: 'Topic' }).count(), 0, 'Topic should not be an input')
      await expectText(main.locator('dt'), 'Topic')
      // Notes can still be added on a collaborative opportunity.
      await main.getByRole('button', { name: 'Add note' }).waitFor()
      // The editable route redirects collaborative opportunities to the shared view.
      await goto(details('opp-2501'))
      await waitForUrl(page, u => u.pathname.endsWith('/opportunity-details-shared/'), 'shared details redirect')
    },
  },
  {
    name: 'anonymous self-registration enforces the password policy, then starts the partner application',
    role: 'anonymous',
    async run({ page, goto }) {
      await goto('/registration')
      await expectH1(page, 'Create an account')
      await page.locator('#reg-email').fill('new.partner@example.com')
      await page.locator('#reg-password').fill('lowercaseonly')
      await page.locator('#reg-confirm').fill('lowercaseonly')
      const submit = page.locator('form').getByRole('button', { name: 'Create account', exact: true })
      await submit.click()
      await expectFieldMessage(page, 'reg-password', 'Password must include 3 of these: lowercase letters, uppercase letters, numbers and symbols')
      await page.locator('#reg-password').fill('Partner-2026')
      await page.locator('#reg-confirm').fill('Partner-2027')
      await submit.click()
      await expectFieldMessage(page, 'reg-confirm', 'Passwords don’t match. Enter the same password in both fields.')
      await page.locator('#reg-confirm').fill('Partner-2026')
      await submit.click()
      await expectH1(page, 'Register to be a partner')
    },
  },
  {
    name: 'anonymous redeems an invitation with an existing account -> sign-in carries the invitation code',
    role: 'anonymous',
    async run({ page, goto }) {
      await goto('/redeem-invitation?invitation=NWP-3T8H-6R1Z')
      await expectH1(page, 'Redeem invitation')
      assert.equal(await page.locator('#redeem-code').inputValue(), 'NWP-3T8H-6R1Z')
      await page.getByRole('checkbox', { name: 'Sign in with an existing account instead of registering' }).check()
      await page.locator('form').getByRole('button', { name: 'Redeem invitation', exact: true }).click()
      await waitForUrl(page, u => u.pathname === '/login' && u.searchParams.get('invitationCode') === 'NWP-3T8H-6R1Z', 'sign-in with invitation code')
      await expectH1(page, 'Sign in')
      await expectText(page, /Sign in to redeem invitation NWP-3T8H-6R1Z\./)
    },
  },
  {
    name: 'page notice follows the create redirect, can be dismissed, and expires on the next navigation',
    role: 'partner-admin',
    async run({ page, goto }) {
      const name = `E2E Notice ${Date.now()}`
      await goto('/customers/customer-accounts/create-customer-account/')
      await page.getByLabel('Account name').fill(name)
      await page.getByRole('button', { name: 'Create account', exact: true }).click()
      await waitForUrl(page, u => u.pathname.includes('/edit-customer-account'), 'edit customer account page')
      await expectNotice(page, `${name} created.`)
      await notice(page, `${name} created.`).getByRole('button', { name: 'Dismiss message' }).click()
      await notice(page, `${name} created.`).waitFor({ state: 'detached' })
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'main', 'focus returns to the page after dismissing')

      await goto('/profile/manage-access/')
      await page.getByRole('button', { name: 'More actions for Riley Okafor' }).click()
      await page.getByRole('menuitem', { name: 'Change role' }).click()
      const dialog = page.getByRole('dialog', { name: 'Change role' })
      await dialog.getByRole('radio', { name: /^Partner Manager/ }).check()
      await dialog.getByRole('button', { name: 'Save role' }).click()
      await expectNotice(page, "Riley Okafor's role has been updated.")
      await page.getByRole('link', { name: 'Riley Okafor' }).click()
      await waitForUrl(page, u => u.pathname.includes('/edit-partner-contact'), 'edit partner contact page')
      // A notice expires when the user navigates on (after its exit motion).
      await notice(page, 'role has been updated').waitFor({ state: 'detached', timeout: 3000 })
    },
  },
  {
    name: 'inline feedback: "Saved" sits beside Save and clears on the next edit; Undo restores a removed product',
    role: 'partner-admin',
    async run({ page, goto }) {
      await goto('/customers/customer-accounts/edit-customer-account/?id=acc-adventure')
      await page.getByLabel('Account number').fill('ACC-1001')
      await page.getByRole('button', { name: 'Save account', exact: true }).click()
      const footer = page.getByRole('button', { name: 'Save account', exact: true }).locator('..')
      await expectInline(footer, 'Account saved.')
      assert.equal(await notice(page, 'Account saved.').count(), 0, 'a same-page save is not repeated as a page notice')
      await page.getByLabel('Account number').fill('ACC-1002')
      await footer.getByRole('status').filter({ hasText: 'Account saved.' }).waitFor({ state: 'detached' })

      await goto(details('opp-2404'))
      const products = page.locator('.fui-Card').filter({ has: page.getByRole('heading', { name: 'Products', exact: true }) })
      await products.getByRole('button', { name: 'Remove Cloud Migration Services' }).click()
      await expectInline(products, 'Removed Cloud Migration Services.')
      await products.getByRole('button', { name: 'Undo', exact: true }).click()
      await expectInline(products, 'Cloud Migration Services restored.')
      await products.getByRole('button', { name: 'Remove Cloud Migration Services' }).waitFor()
    },
  },
  {
    name: 'currency: amounts and money hints use US dollars, never CA$',
    role: 'partner-admin',
    async run({ page, goto }) {
      await goto(details('opp-2404'))
      await expectH1(page, 'Cloud migration – phase 1')
      const main = page.getByRole('main')
      await expectText(main, /^\$25,000$/)
      await expectText(main, 'In US dollars (USD)')
      assert.equal(await main.getByText(/CA\$|Canadian/).count(), 0, 'no Canadian currency text on the page')
    },
  },
  {
    name: 'pending actions: confirm dialog stays open with "Accepting…", ignores Esc and repeat clicks, then navigates',
    role: 'partner-admin',
    async run({ page, context, goto }) {
      await setMockLatency(context, 1500)
      const topic = 'Fleet telematics rollout'
      await goto('/opportunities/distributed-opportunities/')
      await expectH1(page, 'Distributed opportunities')
      await page.getByRole('button', { name: `Accept ${topic}` }).click()
      const dialog = page.getByRole('dialog', { name: 'Accept opportunity' })
      await dialog.waitFor()
      const confirm = dialog.getByRole('button', { name: 'Accept opportunity', exact: true })
      await confirm.dblclick()
      const busy = dialog.getByRole('button', { name: 'Accepting…' })
      await busy.waitFor()
      assert.equal(await busy.getAttribute('aria-disabled'), 'true', 'the pending button is disabled but focusable')
      assert.equal(await dialog.getByRole('button', { name: 'Cancel' }).getAttribute('aria-disabled'), 'true', 'Cancel is blocked while the write runs')
      await page.keyboard.press('Escape')
      assert.ok(await dialog.isVisible(), 'Esc does not close the dialog while the write runs')
      await waitForUrl(page, u => u.pathname.endsWith('/opportunity-details/') && !!u.searchParams.get('id'), 'opportunity details page')
      await expectH1(page, topic)
      await expectNotice(page, `"${topic}" accepted. Next, add products and customer contacts.`)
    },
  },
  {
    name: 'pending actions: a double click on Add note writes one note and shows "Adding…"',
    role: 'partner-admin',
    async run({ page, context, goto }) {
      await setMockLatency(context, 1000)
      const text = `E2E pending note ${Date.now()}`
      await goto(details('opp-2404'))
      const notes = page.getByRole('group', { name: 'Add a note' })
      await notes.getByLabel('New note').fill(text)
      await notes.getByRole('button', { name: 'Add note' }).dblclick()
      await notes.getByLabel('New note').press('Control+Enter')
      await notes.getByRole('button', { name: 'Adding…' }).waitFor()
      await expectInline(notes, 'Note added.')
      await notes.getByRole('button', { name: 'Add note' }).waitFor()
      assert.equal(await page.getByRole('main').getByText(text, { exact: true }).count(), 1, 'exactly one note is written')
    },
  },
  {
    name: 'retired workspace storage is discarded without resetting sales edits or granting partner UX',
    role: 'anonymous',
    async run({ page, goto }) {
      await goto('/')
      await page.evaluate(keys => {
        const db = JSON.parse(localStorage.getItem(keys.db))
        db.accounts[0].description = 'Preserve this account edit'
        db.opportunities[0].description = 'Preserve this opportunity edit'
        db.contacts.push({ id: 'c-marco', firstName: 'Retired', lastName: 'User', active: true, fieldTechnician: true })
        db.contacts.push({ id: 'c-custom-retired', firstName: 'Old', lastName: 'Contact', active: true, fieldTechnician: true })
        db.contacts.find(c => c.id === 'c-sam').fieldTechnician = true
        db.workOrders = [{ id: 'wo-old' }]
        db.bookings = [{ id: 'bk-old', resourceContactId: 'c-marco' }]
        db.invitations.push({ id: 'old-invitation', contactId: 'c-marco' })
        db.comments.push({ id: 'old-comment', regardingType: 'contact', regardingId: 'c-custom-retired' })
        localStorage.setItem(keys.db, JSON.stringify(db))
        localStorage.setItem(keys.role, JSON.stringify('partner-technician'))
        localStorage.setItem(keys.contact, JSON.stringify({ contactId: 'c-marco', role: 'partner-technician' }))
        localStorage.setItem('contoso-partner-portal:search-recent:v1:c-taylor', JSON.stringify([
          { kind: 'query', text: 'Keep this search' },
          { kind: 'item', item: { type: 'workorder', id: 'wo-old', title: 'Old visit', fields: {} } },
          { kind: 'item', item: { type: 'page', id: 'old-page', title: 'Old workspace', path: '/work-orders/', fields: {} } },
        ]))
      }, STORAGE_KEYS)
      await goto('/')
      await expectH1(page, 'Apply to become a Zava partner')
      const migrated = await page.evaluate(keys => ({
        db: JSON.parse(localStorage.getItem(keys.db)),
        contact: localStorage.getItem(keys.contact),
        role: JSON.parse(localStorage.getItem(keys.role)),
      }), STORAGE_KEYS)
      assert.equal(migrated.role, 'non-partner')
      assert.equal(migrated.contact, null)
      assert.ok(!('workOrders' in migrated.db) && !('bookings' in migrated.db))
      assert.ok(!migrated.db.contacts.some(c => ['c-marco', 'c-kenji', 'c-dmitri', 'c-custom-retired'].includes(c.id)))
      assert.ok(migrated.db.contacts.every(c => !('fieldTechnician' in c)))
      assert.ok(migrated.db.contacts.some(c => c.id === 'c-sam' && c.partnerRole === 'Partner Seller'))
      assert.ok(!migrated.db.invitations.some(i => i.id === 'old-invitation'))
      assert.ok(!migrated.db.comments.some(c => c.id === 'old-comment'))
      assert.equal(migrated.db.accounts[0].description, 'Preserve this account edit')
      assert.equal(migrated.db.opportunities[0].description, 'Preserve this opportunity edit')
      const recent = await page.evaluate(async () => {
        const { loadRecent } = await import('/src/services/search.ts')
        const entries = loadRecent({ role: 'non-partner', contact: { id: 'c-taylor' } })
        return { entries, stored: JSON.parse(localStorage.getItem('contoso-partner-portal:search-recent:v1:c-taylor')) }
      })
      assert.deepEqual(recent.entries, [{ kind: 'query', text: 'Keep this search' }])
      assert.deepEqual(recent.stored, recent.entries)
      const nav = page.getByRole('navigation', { name: 'Primary', exact: true })
      assert.equal(await nav.getByText('Work orders', { exact: true }).count(), 0)
      await goto('/work-orders/work-order-details/?id=wo-old')
      await expectH1(page, 'Page not found')
      await goto('/login')
      assert.equal(await page.getByRole('radio', { name: /Partner Technician/ }).count(), 0)
    },
  },
  {
    name: 'unknown live web roles map to non-partner and never dispatch a retired workspace',
    role: 'anonymous',
    async run({ page, context, goto }) {
      await context.addInitScript(() => {
        window.Microsoft = { Dynamic365: { Portal: { User: { contactId: 'live-user', userRoles: ['Partner Technician', 'Unknown role'] } } } }
      })
      const requested = []
      await page.route('**/_api/serverlogics/**', async route => {
        requested.push(new URL(route.request().url()).pathname)
        await route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({ Success: true, Data: JSON.stringify({
            status: 'success', me: { contactid: 'live-user', firstname: 'Live', lastname: 'User' }, account: null,
          }) }),
        })
      })
      await goto('/')
      await expectH1(page, 'Apply to become a Zava partner')
      const { roleFromWebRoles } = await page.evaluate(async () => {
        const loader = await import('/src/services/loaders.ts')
        return { roleFromWebRoles: [
          loader.roleFromWebRoles(['Partner Technician'], true),
          loader.roleFromWebRoles(['Unknown role'], true),
          loader.roleFromWebRoles(['Partner Technician', 'Partner Seller'], true),
          loader.roleFromWebRoles(['Partner Technician'], false),
        ] }
      })
      assert.deepEqual(roleFromWebRoles, ['non-partner', 'non-partner', 'partner-seller', 'anonymous'])
      assert.ok(requested.every(path => path.endsWith('/contact-directory')))
      const nav = page.getByRole('navigation', { name: 'Primary', exact: true })
      assert.equal(await nav.getByText('Work orders', { exact: true }).count(), 0)
      await goto('/opportunities/')
      await expectH1(page, 'Access denied')
      await goto('/work-orders/')
      await expectH1(page, 'Page not found')
      await goto('/profile/')
      await expectH1(page, 'Profile')
    },
  },
  // Record lists show the Dataverse createdon date; sorting it descending brings the newest record to the top.
  ...[
    { role: 'partner-admin', path: '/opportunities/managed-opportunities/', table: /^Managed opportunities/ },
    { role: 'partner-admin', path: '/opportunities/distributed-opportunities/', table: 'Distributed opportunities' },
    { role: 'partner-admin', path: '/customers/customer-accounts/', table: 'Customer accounts' },
    { role: 'partner-admin', path: '/customers/customer-contacts/', table: 'Customer contacts' },
    { role: 'partner-admin', path: '/profile/manage-access/', table: 'Partner contacts and their portal access' },
  ].map(({ role, path, table }) => ({
    name: `${role} sorts ${path} by Created on, newest first`,
    role,
    async run({ page, goto }) {
      await goto(path)
      const grid = page.getByRole('table', { name: table })
      const header = grid.getByRole('columnheader', { name: /Created on/ })
      await header.waitFor()
      await header.getByRole('button').click()
      await header.getByRole('button').click()
      assert.equal(await header.getAttribute('aria-sort'), 'descending')
      const { index, cells } = await grid.evaluate(t => {
        const index = [...t.querySelectorAll('thead th')].findIndex(th => /Created on/.test(th.textContent ?? ''))
        return { index, cells: [...t.querySelectorAll('tbody tr')].map(tr => tr.querySelectorAll('td')[index]?.textContent?.trim() ?? '') }
      })
      assert.ok(index >= 0 && cells.length > 0, 'Created on column has rows')
      const times = cells.map(c => (c === '—' ? Number.NEGATIVE_INFINITY : Date.parse(c)))
      assert.ok(times.every(t => !Number.isNaN(t)), `Created on shows dates: ${cells.join(' | ')}`)
      assert.ok(times.every((t, i) => i === 0 || times[i - 1] >= t), `newest first: ${cells.join(' | ')}`)
    },
  })),
]
