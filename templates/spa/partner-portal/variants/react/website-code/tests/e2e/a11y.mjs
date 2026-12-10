// axe-core WCAG 2.2 AA scan of every in-scope route for the relevant roles at desktop and mobile widths.
import AxeBuilder from '@axe-core/playwright'
import { assert, expectH1, ROLES, STORAGE_KEYS, VIEWPORTS } from './lib.mjs'
import { MATRIX } from './smoke.mjs'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function scan(page, label) {
  // Let route transitions and message enter animations settle (mid-animation colours can trip contrast checks).
  await page.waitForTimeout(1_000)
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  if (violations.length) {
    const lines = violations.flatMap(v => [
      `${v.id} (${v.impact}): ${v.help}`,
      ...v.nodes.slice(0, 5).map(n => `    target: ${n.target.join(' ')}`),
      ...(v.nodes.length > 5 ? [`    … ${v.nodes.length - 5} more`] : []),
    ])
    assert.fail(`${violations.length} axe violation(s) on ${label}:\n${lines.join('\n')}`)
  }
}

/** SPA auth pages: scanned for anonymous visitors only. */
const AUTH_PAGES = ['/login', '/registration', '/forgot-password', '/redeem-invitation', '/reset-password', '/external-login-confirmation']

const col = role => ROLES.indexOf(role)
const routesFor = (role, predicate) => MATRIX.filter(r => predicate(r.access[col(role)], r)).map(r => ({ path: r.path, h1: typeof r.h1 === 'object' ? r.h1[role] : r.h1 }))

// Which routes each role is scanned on (pages that render differently per role get extra coverage).
const PLAN = {
  anonymous: routesFor('anonymous', a => a === 'ok').concat([
    { path: '/access-denied/', h1: 'Access denied' },
    { path: '/this-page-does-not-exist/', h1: 'Page not found' },
  ]),
  'partner-admin': routesFor('partner-admin', a => a === 'ok').filter(r => !r.path.startsWith('/partner-program') && !AUTH_PAGES.some(a => r.path.startsWith(a))),
  'partner-manager': [
    { path: '/', h1: 'Welcome back, Jordan' },
    { path: '/opportunities/', h1: 'Opportunities' },
  ],
  'partner-seller': [
    { path: '/', h1: 'Welcome back, Sam' },
    { path: '/opportunities/managed-opportunities/', h1: 'Managed opportunities' },
    { path: '/opportunities/managed-opportunities/opportunity-details-shared/?id=opp-2501', h1: 'Crew scheduling optimisation' },
    { path: '/customers/customer-accounts/edit-customer-account/?id=acc-adventure', h1: 'Adventure Works Cycles' },
    { path: '/profile/manage-access/', h1: 'Access denied' },
  ],
  'non-partner': [
    { path: '/', h1: 'Apply to become a Zava partner' },
    { path: '/profile/', h1: 'Profile' },
    { path: '/profile/register-to-be-a-partner/', h1: 'Register to be a partner' },
  ],
}

const routeTests = Object.entries(PLAN).flatMap(([role, routes]) =>
  routes.flatMap(route =>
    Object.entries(VIEWPORTS).map(([vpName, viewport]) => ({
      name: `${role.padEnd(15)} ${String(viewport.width).padStart(4)}px ${route.path}`,
      role,
      viewport,
      async run({ page, goto }) {
        await goto(route.path)
        await expectH1(page, route.h1)
        await scan(page, `${route.path} (${role}, ${vpName})`)
      },
    })),
  ),
)

const stateTests = Object.entries(VIEWPORTS).flatMap(([vpName, viewport]) => [
  {
    name: `partner-admin   ${String(viewport.width).padStart(4)}px / with every "Show data table" toggled`,
    role: 'partner-admin',
    viewport,
    async run({ page, goto }) {
      await goto('/')
      await expectH1(page, 'Welcome back, Avery')
      const toggles = page.getByRole('button', { name: 'Show data table' })
      const count = await toggles.count()
      assert.ok(count > 0, 'expected at least one "Show data table" toggle on the dashboard')
      for (let i = 0; i < count; i++) {
        await toggles.nth(i).click()
        assert.equal(await toggles.nth(i).getAttribute('aria-pressed'), 'true', 'toggle should be pressed')
      }
      assert.ok((await page.locator('figure table').count()) >= count, 'each toggled chart should render a data table')
      // Clicking lower charts scrolls the page. Scan the settled view, not a target clipped by the sticky header.
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await scan(page, `/ data tables (${vpName})`)
    },
  },
  {
    name: `partner-admin   ${String(viewport.width).padStart(4)}px opportunity details with the "Add note" error shown`,
    role: 'partner-admin',
    viewport,
    async run({ page, goto }) {
      await goto('/opportunities/managed-opportunities/opportunity-details/?id=opp-2404')
      await expectH1(page, 'Cloud migration – phase 1')
      const composer = page.getByRole('group', { name: 'Add a note' })
      await composer.getByRole('button', { name: 'Add note' }).click()
      await composer.getByText('Enter a note before adding it.').waitFor()
      await scan(page, `Add note error state (${vpName})`)
    },
  },
  {
    name: `partner-admin   ${String(viewport.width).padStart(4)}px opportunity details with "Close opportunity as won" dialog errors`,
    role: 'partner-admin',
    viewport,
    async run({ page, goto }) {
      await goto('/opportunities/managed-opportunities/opportunity-details/?id=opp-2404')
      await expectH1(page, 'Cloud migration – phase 1')
      await page.getByRole('button', { name: 'Close opportunity' }).click()
      await page.getByRole('menuitem', { name: 'Close as won' }).click()
      const dialog = page.getByRole('dialog', { name: 'Close opportunity as won' })
      await dialog.waitFor()
      await dialog.getByLabel('Actual revenue').fill('')
      await dialog.getByRole('button', { name: 'Close as won' }).click()
      await dialog.getByText("There's a problem").waitFor()
      await scan(page, `Close as won dialog (${vpName})`)
    },
  },
])

const keyboardTests = ['ltr', 'rtl'].flatMap(direction => Object.values(VIEWPORTS).map(viewport => ({
  name: `keyboard focus and unfiltered audit ${direction} ${viewport.width}px`,
  role: 'partner-admin',
  viewport,
  async run({ page, goto }) {
    await goto('/')
    await page.waitForFunction(() => document.activeElement?.tagName === 'H1')
    await page.evaluate(dir => { document.documentElement.dir = dir }, direction)
    await page.waitForFunction(dir => getComputedStyle(document.querySelector('.fui-FluentProvider')).direction === dir, direction)
    assert.ok(await page.locator('[data-tabster-dummy]').count() >= 2, 'Boundary guards remain installed')
    await scan(page, 'initial focused dashboard')

    const tabs = page.getByRole('region', { name: 'Opportunity work lists', exact: true }).getByRole('tab')
    await tabs.first().focus()
    await page.keyboard.press(direction === 'ltr' ? 'ArrowRight' : 'ArrowLeft')
    assert.ok(await tabs.nth(1).evaluate(el => el === document.activeElement), 'Arrow navigation follows UI direction')
    await page.keyboard.press('Enter')
    assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true')
    await page.keyboard.press('Tab')
    assert.ok(await page.evaluate(() => !document.activeElement.closest('[role="tablist"]')), 'Tab leaves the roving tab list')

    const mobile = viewport.width < 1024
    const opener = page.getByRole('button', { name: mobile ? 'Open navigation menu' : 'Partner program', exact: true })
    await opener.click()
    const overlay = mobile ? page.getByRole('dialog', { name: 'Navigation', exact: true }) : page.getByRole('menu').last()
    await overlay.waitFor()
    await page.keyboard.press(mobile ? 'Tab' : 'ArrowDown')
    assert.ok(await overlay.evaluate(el => el.contains(document.activeElement)), 'Open overlay receives keyboard focus')
    if (mobile) {
      for (let i = 0; i < 30; i++) {
        await page.keyboard.press(i < 15 ? 'Tab' : 'Shift+Tab')
        assert.ok(await overlay.evaluate(el => el.contains(document.activeElement)), 'Drawer traps forward and backward focus')
      }
    }
    await scan(page, 'open navigation overlay')
    await page.keyboard.press('Escape')
    await overlay.waitFor({ state: 'hidden' })
    await page.waitForFunction(() => !document.activeElement.closest('[aria-hidden="true"]'))
    assert.ok(await opener.evaluate(el => el === document.activeElement), 'Escape restores opener focus')
    await scan(page, 'closed navigation overlay')

    await page.locator('main').focus()
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press(i < 40 ? 'Tab' : 'Shift+Tab')
      assert.ok(await page.evaluate(() => !document.activeElement.matches('[data-tabster-dummy]') && !document.activeElement.closest('[aria-hidden="true"], [inert]')), 'Focus never rests on a hidden guard or inert content')
    }
  },
})))

const applicationTests = ['ltr', 'rtl'].flatMap(direction => Object.values(VIEWPORTS).map(viewport => ({
  name: `prospective compound fields, validation and mixed content ${direction} ${viewport.width}px`,
  role: 'non-partner',
  viewport,
  async run({ page, goto }) {
    await goto('/profile/register-to-be-a-partner/')
    await page.evaluate(key => {
      const db = JSON.parse(localStorage.getItem(key))
      Object.assign(db.contacts.find(contact => contact.id === 'c-taylor'), { firstName: '', lastName: '' })
      localStorage.setItem(key, JSON.stringify(db))
    }, STORAGE_KEYS.db)
    await page.reload({ waitUntil: 'networkidle' })
    await expectH1(page, 'Register to be a partner')
    await page.evaluate(dir => { document.documentElement.dir = dir }, direction)
    await page.waitForFunction(dir => getComputedStyle(document.querySelector('.fui-FluentProvider')).direction === dir, direction)
    assert.ok(await page.locator('main dd bdi[dir="ltr"]').count() > 0, 'Read-only profile machine values have explicit LTR isolation')
    const fields = page.locator('#app-first, #app-last, #app-org, #app-competencies, #app-target, #app-tech')
    for (const [value, expected] of [['', direction], ['شركة النور', 'rtl'], ['Northwind Partner', 'ltr'], ['شركة النور', 'rtl'], ['', direction], ['Northwind Partner', 'ltr'], ['', direction]]) {
      for (const field of await fields.all()) {
        await field.fill(value)
        assert.equal(await field.evaluate(el => getComputedStyle(el).direction), expected)
        assert.equal(await field.locator('xpath=ancestor::*[contains(@class,"fui-Field")][1]').evaluate(el => getComputedStyle(el).direction), direction)
      }
    }
    await page.getByRole('button', { name: 'Submit application', exact: true }).click()
    for (const id of ['app-last', 'app-org', 'app-website', 'app-competencies']) {
      const field = page.locator(`#${id}`)
      assert.equal(await field.getAttribute('aria-invalid'), 'true')
      assert.ok(await field.evaluate(el => el.getAttribute('aria-describedby').split(/\s+/).every(id => !!document.getElementById(id))), 'Validation descriptions resolve')
      assert.equal(await field.locator('xpath=ancestor::*[contains(@class,"fui-Field")][1]').evaluate(el => getComputedStyle(el).direction), direction)
    }
    await page.locator('a[href="#app-org"]').click()
    assert.ok(await page.locator('#app-org').evaluate(el => el === document.activeElement), 'Error summary focuses its field')
    await scan(page, 'prospective application errors')
    const organization = 'شركة النور Northwind 2026'
    await page.locator('#app-first').fill('Taylor')
    await page.locator('#app-last').fill('بروكس')
    await page.locator('#app-org').fill(organization)
    await page.locator('#app-website').fill('https://example.com')
    assert.equal(await page.locator('#app-website').evaluate(el => getComputedStyle(el).direction), 'ltr')
    await page.locator('#app-competencies').fill('Cloud migration')
    await page.getByRole('button', { name: 'Submit application', exact: true }).click()
    await page.getByRole('heading', { name: 'Application status', exact: true }).waitFor()
    await page.getByRole('button', { name: 'Prototype controls', exact: true }).click()
    await page.getByRole('button', { name: 'Simulate: move to Under Review', exact: true }).click()
    await page.locator('[aria-current="step"]').filter({ hasText: 'Under Review' }).waitFor()
    await page.getByRole('button', { name: 'Simulate: approve', exact: true }).click()
    await page.locator('[aria-current="step"]').filter({ hasText: 'Approved' }).waitFor()
    assert.ok(await page.locator('bdi').filter({ hasText: organization }).count() >= 3, 'Tracker, approval text and action isolate the organization name')
    await scan(page, 'approved prospective application')
  },
})))

const motionTests = ['ltr', 'rtl'].flatMap(direction => Object.values(VIEWPORTS).flatMap(viewport => ['no-preference', 'reduce'].map(reducedMotion => ({
  name: `sheet enter and exit trajectory ${direction} ${viewport.width}px ${reducedMotion}`,
  role: 'partner-admin',
  viewport,
  async run({ page, goto }) {
    await page.emulateMedia({ reducedMotion })
    await page.addInitScript(() => {
      window.__sheetSamples = []
      const animate = Element.prototype.animate
      Element.prototype.animate = function (frames, options) {
        const animation = animate.call(this, frames, options)
        if (this.matches('.fui-DialogSurface')) {
          const keyframes = animation.effect.getKeyframes()
          if (keyframes.some(frame => frame.transform)) {
            const duration = Number(animation.effect.getTiming().duration)
            animation.pause()
            animation.currentTime = duration / 2
            const matrix = new DOMMatrixReadOnly(getComputedStyle(this).transform)
            const { width, height } = this.getBoundingClientRect()
            window.__sheetSamples.push({ keyframes, duration, x: matrix.m41, y: matrix.m42, width, height })
            animation.currentTime = 0
            animation.play()
          }
        }
        return animation
      }
    })
    await goto('/profile/manage-access/')
    await page.evaluate(dir => { document.documentElement.dir = dir }, direction)
    await page.waitForFunction(dir => getComputedStyle(document.querySelector('.fui-FluentProvider')).direction === dir, direction)
    await page.getByRole('button', { name: 'Create partner contact', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Create partner contact', exact: true })
    await dialog.waitFor()
    await page.waitForTimeout(350)
    await dialog.getByRole('button', { name: 'Close', exact: true }).click()
    await dialog.waitFor({ state: 'hidden' })
    const samples = await page.evaluate(() => window.__sheetSamples)
    assert.equal(samples.length, 2, 'Independently captured native enter and exit animations')
    const out = viewport.width < 640 ? 'translateY(100%)' : `translateX(${direction === 'rtl' ? '-100%' : '100%'})`
    assert.equal(samples[0].keyframes[0].transform, out)
    assert.equal(samples[0].keyframes.at(-1).transform, 'none')
    assert.equal(samples[1].keyframes[0].transform, 'none')
    assert.equal(samples[1].keyframes.at(-1).transform, out)
    for (const sample of samples) {
      if (viewport.width < 640) {
        assert.ok(sample.y > 0 && sample.y < sample.height, 'Mid-trajectory sheet rises from / exits toward the bottom')
        assert.equal(sample.x, 0)
      } else {
        assert.ok(Math.abs(sample.x) > 0 && Math.abs(sample.x) < sample.width, 'Mid-trajectory sheet stays between its endpoint positions')
        assert.equal(Math.sign(sample.x), direction === 'rtl' ? -1 : 1)
        assert.equal(sample.y, 0)
      }
      assert.ok(reducedMotion === 'reduce' ? sample.duration <= 1 : sample.duration >= 200, 'Reduced motion shortens both transitions')
    }
  },
}))))

const machineValueTests = ['ltr', 'rtl'].flatMap(direction => Object.values(VIEWPORTS).map(viewport => ({
  name: `read-only account machine values ${direction} ${viewport.width}px`,
  role: 'partner-seller',
  viewport,
  async run({ page, goto }) {
    for (const route of ['/profile/parent-account/', '/customers/customer-accounts/edit-customer-account/?id=acc-adventure']) {
      await goto(route)
      await expectH1(page, route.startsWith('/profile/') ? 'Parent account' : 'Adventure Works Cycles')
      await page.evaluate(dir => { document.documentElement.dir = dir }, direction)
      await page.waitForFunction(dir => getComputedStyle(document.querySelector('.fui-FluentProvider')).direction === dir, direction)
      const machine = page.locator('main dd bdi[dir="ltr"]')
      assert.ok(await machine.count() >= 3, `Read-only account identifiers and contact syntax are classified on ${route}`)
      for (const value of await machine.all()) {
        assert.equal(await value.evaluate(el => getComputedStyle(el).direction), 'ltr')
        assert.equal(await value.locator('xpath=ancestor::dl').evaluate(el => getComputedStyle(el).direction), direction, 'Surrounding field descriptions follow the UI')
      }
      await scan(page, 'read-only account machine values')
    }
  },
})))

const faqTests = ['ltr', 'rtl'].flatMap(direction => Object.values(VIEWPORTS).map(viewport => ({
  name: `expanded program FAQ interactions ${direction} ${viewport.width}px`,
  role: 'partner-admin',
  viewport,
  async run({ page, goto }) {
    for (const [route, count] of [['/partner-program/', 3], ['/partner-program/partner-program-FAQs/', 8]]) {
      await goto(route)
      const items = page.locator('main .fui-AccordionItem')
      await items.first().waitFor()
      assert.equal(await items.count(), count)
      await page.evaluate(dir => { document.documentElement.dir = dir }, direction)
      await page.waitForFunction(dir => getComputedStyle(document.querySelector('.fui-FluentProvider')).direction === dir, direction)
      for (const item of await items.all()) {
        const button = item.getByRole('button').first()
        await button.focus()
        if (await button.getAttribute('aria-expanded') !== 'true') await page.keyboard.press('Enter')
        await page.waitForFunction(el => el.getAttribute('aria-expanded') === 'true', await button.elementHandle())
        const panel = item.locator('.fui-AccordionPanel')
        await panel.waitFor()
        await panel.evaluate(async el => {
          await Promise.all(el.getAnimations({ subtree: true }).filter(animation => animation.playState !== 'finished').map(animation => animation.finished))
        })
        await item.evaluate(el => {
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
          const nodes = []
          while (walker.nextNode()) nodes.push(walker.currentNode)
          for (const node of nodes) {
            if (node.nodeValue.trim()) node.nodeValue = `\u27e6\u0646\u0635 ${node.nodeValue} ${node.nodeValue}\u27e7`
          }
        })
        assert.equal(await panel.evaluate(el => getComputedStyle(el).direction), direction)
        const headerBounds = await button.boundingBox()
        const panelBounds = await panel.boundingBox()
        assert.ok(headerBounds && panelBounds && headerBounds.y + headerBounds.height <= panelBounds.y + 1, 'Expanded question and answer must not overlap')
        const escapedText = await item.evaluate(el => {
          const bounds = el.getBoundingClientRect()
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
          const escaped = []
          while (walker.nextNode()) {
            const range = document.createRange()
            range.selectNodeContents(walker.currentNode)
            for (const rect of range.getClientRects()) {
              if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1) escaped.push(walker.currentNode.textContent)
            }
          }
          return escaped
        })
        assert.deepEqual(escapedText, [], `Expanded question and answer text must fit ${route}`)
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      await scan(page, 'all program questions expanded')
      for (const button of await items.getByRole('button').all()) {
        await button.focus()
        await page.keyboard.press('Enter')
        assert.equal(await button.getAttribute('aria-expanded'), 'false')
      }
      if (count === 8) {
        await page.getByRole('button', { name: 'Expand all', exact: true }).click()
        assert.equal(await items.locator('button[aria-expanded="true"]').count(), count)
        await page.getByRole('button', { name: 'Collapse all', exact: true }).click()
        assert.equal(await items.locator('button[aria-expanded="true"]').count(), 0)
      }
    }
  },
})))

export const tests = [...routeTests, ...stateTests, ...keyboardTests, ...applicationTests, ...motionTests, ...machineValueTests, ...faqTests]
