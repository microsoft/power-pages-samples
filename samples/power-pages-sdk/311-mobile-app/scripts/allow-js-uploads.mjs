#!/usr/bin/env node
// Power Pages code sites upload JavaScript files, which Dataverse blocks by default. This removes "js" from the
// environment's blocked attachment list (Power Platform admin center > Environment > Settings > Privacy + Security),
// after explaining what that means and asking.
//
// Usage:
//   node scripts/allow-js-uploads.mjs --env https://yourorg.crm.dynamics.com [--yes]
//   node scripts/allow-js-uploads.mjs --env https://yourorg.crm.dynamics.com --check
//       only checks: exits with 0 if .js files are allowed, or 3 if they're blocked. Changes nothing.

import { azToken, confirm, environmentUrl, flag, option } from './lib/cli.mjs'

const envUrl = environmentUrl(option('env') ?? '')
if (!envUrl) {
  console.error('Usage: node scripts/allow-js-uploads.mjs --env https://yourorg.crm.dynamics.com [--yes | --check]')
  process.exit(1)
}

const headers = { Authorization: `Bearer ${azToken(envUrl)}`, 'Content-Type': 'application/json', Accept: 'application/json' }
const api = `${envUrl}/api/data/v9.2`

const res = await fetch(`${api}/organizations?$select=organizationid,blockedattachments`, { headers })
if (!res.ok) throw new Error(`Read settings failed: ${res.status} ${await res.text()}`)
const org = (await res.json()).value[0]
const blocked = (org.blockedattachments ?? '').split(';').filter(Boolean)
const isJs = (ext) => ext.trim().toLowerCase() === 'js'

if (!blocked.some(isJs)) {
  console.log('This environment already accepts .js files.')
  process.exit(0)
}

if (flag('check') || !flag('yes')) {
  console.log(`This environment blocks .js file attachments, which is the default.
The website is made of JavaScript files, so uploading it needs .js allowed.

What allowing it means:
  - It's one setting for the whole environment, not just this site. Every app in the environment
    will accept .js attachments, and a .js file could contain harmful code.
  - You can block .js again in the Power Platform admin center: Environment > Settings >
    Privacy + Security > Blocked attachments. Uploading the website again later needs it allowed.`)
}
if (flag('check')) process.exit(3)
if (!(await confirm('\nAllow .js files in this environment?'))) {
  console.log('Nothing was changed.')
  process.exit(1)
}

const updated = blocked.filter((ext) => !isJs(ext)).join(';')
const patch = await fetch(`${api}/organizations(${org.organizationid})`, {
  method: 'PATCH',
  headers,
  body: JSON.stringify({ blockedattachments: updated }),
})
if (!patch.ok) throw new Error(`Update settings failed: ${patch.status} ${await patch.text()}`)
console.log('Done. This environment now accepts .js files (every app in it, not just this site).')
