#!/usr/bin/env node
// Activates (provisions) the uploaded site so it gets a public web address.
// Same as Power Pages studio > Inactive sites > Reactivate.
//
// Usage:
//   node scripts/activate-site.mjs --env https://yourorg.crm.dynamics.com --subdomain my-311-app [--name "311 Service Requests"]
//
// The site is ready at https://<subdomain>.powerappsportals.com a few minutes after this finishes.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { azToken, environmentUrl, option } from './lib/cli.mjs'

const envUrl = environmentUrl(option('env') ?? '')
const subdomain = option('subdomain')
if (!envUrl || !subdomain || !/^[a-z0-9-]{3,}$/.test(subdomain)) {
  console.error('Usage: node scripts/activate-site.mjs --env https://yourorg.crm.dynamics.com --subdomain my-311-app')
  console.error('Environment: a plain https address, like the example. Subdomain: lowercase letters, numbers and hyphens only.')
  process.exit(1)
}

const token = azToken

const here = path.dirname(fileURLToPath(import.meta.url))
const websiteYml = readFileSync(path.join(here, '..', 'site', '.powerpages-site', 'website.yml'), 'utf8')
const websiteRecordId = websiteYml.match(/^id:\s*([0-9a-f-]{36})/m)?.[1]
const siteName = option('name') ?? websiteYml.match(/^name:\s*(.+)$/m)?.[1]?.trim().replace(/^['"]|['"]$/g, '')
if (!websiteRecordId) throw new Error('Could not read the website id from site/.powerpages-site/website.yml')

const dvHeaders = { Authorization: `Bearer ${token(envUrl)}`, Accept: 'application/json' }
const who = await (await fetch(`${envUrl}/api/data/v9.2/WhoAmI`, { headers: dvHeaders })).json()
const orgDetails = await (
  await fetch(`${envUrl}/api/data/v9.2/RetrieveCurrentOrganization(AccessType=Microsoft.Dynamics.CRM.EndpointAccessType'Default')`, {
    headers: dvHeaders,
  })
).json()
const environmentId = orgDetails.Detail?.EnvironmentId
if (!environmentId) throw new Error('Could not find the environment ID')

const ppToken = token('https://api.powerplatform.com')
const res = await fetch(
  `https://api.powerplatform.com/powerpages/environments/${environmentId}/websites?api-version=2022-03-01-preview`,
  {
    method: 'POST',
    headers: { Authorization: `Bearer ${ppToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dataverseOrganizationId: who.OrganizationId,
      name: siteName,
      selectedBaseLanguage: 1033,
      subdomain,
      templateName: 'DefaultPortalTemplate',
      websiteRecordId,
    }),
  }
)
if (res.status !== 202) {
  console.error(`Activation request failed: ${res.status} ${await res.text()}`)
  process.exit(1)
}

console.log(`Activation started for https://${subdomain}.powerappsportals.com (usually 3-10 minutes)`)

const siteUrl = `https://${subdomain}.powerappsportals.com`
for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 15000))
  const list = await fetch(
    `https://api.powerplatform.com/powerpages/environments/${environmentId}/websites?api-version=2022-03-01-preview`,
    { headers: { Authorization: `Bearer ${ppToken}` } }
  )
  const site = list.ok ? (await list.json()).value?.find((w) => w.subdomain === subdomain) : undefined
  const live = site ? await fetch(siteUrl).then((r) => r.ok).catch(() => false) : false
  console.log(`  ${site?.status ?? 'provisioning'}${live ? ' (responding)' : ''}`)
  if (live) {
    console.log(`Site is live: ${siteUrl}`)
    process.exit(0)
  }
}
console.log('Still provisioning. Check Power Pages studio > Active sites in a few minutes.')
