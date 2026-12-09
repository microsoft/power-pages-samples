#!/usr/bin/env node
// Loads the sample data in seed-data/data.json into a Dataverse environment.
// Safe to re-run: every record has a fixed ID and is upserted (created or updated).
//
// Usage:
//   node scripts/seed.mjs --env https://yourorg.crm.dynamics.com [--contact-email someone@example.com]
//
// Sign-in: uses the Azure CLI (run `az login` first, with the account that owns the environment).
// --contact-email links every sample request to that contact so it shows up in their "My requests".

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { azToken, environmentUrl, option } from './lib/cli.mjs'

const envUrl = environmentUrl(option('env') ?? '')
const contactEmail = option('contact-email')
if (!envUrl) {
  console.error('Usage: node scripts/seed.mjs --env https://yourorg.crm.dynamics.com [--contact-email user@example.com]')
  console.error('The environment address must be a plain https address, like the example.')
  process.exit(1)
}

const getToken = () => azToken(envUrl)

let token = getToken()
const api = `${envUrl}/api/data/v9.2`

async function call(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'OData-Version': '4.0',
      'OData-MaxVersion': '4.0',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status} ${await res.text()}`)
  return res.status === 204 ? null : res.json()
}

const here = path.dirname(fileURLToPath(import.meta.url))
const data = JSON.parse(readFileSync(path.join(here, '..', 'seed-data', 'data.json'), 'utf8'))

let contactId
if (contactEmail) {
  const filter = `emailaddress1 eq '${contactEmail.replace(/'/g, "''")}' and statecode eq 0`
  const found = await call('GET', `${api}/contacts?$select=contactid&$top=2&$filter=${encodeURIComponent(filter)}`)
  if (found.value.length > 1) {
    console.error(`More than one contact has the email ${contactEmail}, so it isn't clear whose requests these should be. Nothing was loaded.`)
    process.exit(1)
  }
  contactId = found.value[0]?.contactid
  if (!contactId) {
    console.error(`No contact with email ${contactEmail} found. Sign in to the site once with that account, then re-run.`)
    process.exit(1)
  }
  console.log(`Linking sample requests to contact ${contactEmail} (${contactId})`)
}

const order = ['categories', 'serviceTypes', 'serviceRequests', 'statusUpdates']
let failures = 0
for (const key of order) {
  const table = data.tables[key]
  let ok = 0
  for (const record of table.records) {
    const { [table.idColumn]: id, ...fields } = record
    if (key === 'serviceRequests' && contactId) {
      fields['spa311_ContactId@odata.bind'] = `/contacts(${contactId})`
    }
    try {
      await call('PATCH', `${api}/${table.entitySet}(${id})`, fields)
      ok++
    } catch (err) {
      failures++
      console.error(`  ! ${key} ${id}: ${err.message}`)
    }
  }
  console.log(`${key}: ${ok}/${table.records.length} loaded`)
  token = getToken()
}

process.exit(failures ? 1 : 0)
