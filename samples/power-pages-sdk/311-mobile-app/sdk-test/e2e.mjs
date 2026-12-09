#!/usr/bin/env node
// End-to-end check of the 311 template through the Power Pages SDK, the same way a mobile app talks to the site.
//
// Signs in two test users with a username and password (test only: real apps use the sign-in screen),
// then checks what each one can see and do.
//
//   PP_BASE_URL   https://<your-site>.powerappsportals.com
//   PP_TENANT     your Microsoft Entra tenant ID or domain
//   PP_CLIENT_ID  the site's Application Id (Power Platform admin center > the site > Application Id)
//   PP_USER1, PP_USER2, PP_PASSWORD   two test users (no MFA) the site is shared with
//   PP_PRIVATE_SITE=0  set this if your site is public (default: private)
import { createPowerPagesClient, PowerPagesError } from '@microsoft/powerpages-client'

const env = (name, fallback) => {
  const v = process.env[name] ?? fallback
  if (v === undefined) {
    console.error(`Set ${name}. See the comment at the top of this file.`)
    process.exit(1)
  }
  return v
}
const baseUrl = env('PP_BASE_URL')
const tenant = env('PP_TENANT')
const clientId = env('PP_CLIENT_ID')
const users = [env('PP_USER1'), env('PP_USER2')]
const password = env('PP_PASSWORD')
const isPrivate = process.env.PP_PRIVATE_SITE !== '0'

async function signIn(username) {
  const res = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: clientId,
      scope: `${clientId}/PowerPages.Access openid profile email`,
      username,
      password,
    }),
  })
  const body = await res.json()
  if (!res.ok) throw new Error(`Sign-in failed for ${username}: ${body.error_description ?? body.error}`)
  return body.access_token
}

const describe = (e) =>
  e instanceof PowerPagesError ? `${e.name} kind=${e.kind} status=${e.status}: ${e.message}` : String(e?.message ?? e)
let failed = 0
const check = (ok, name, detail) => {
  if (!ok) failed++
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}
const attempt = (p) => p.then((r) => r, (e) => (e instanceof Error ? e : new Error(String(e))))

const tokens = await Promise.all(users.map(signIn))
// strictIdentity is off because sites don't support the SDK's identity check yet;
// the user's contact is found through the Web API instead (see whoAmI below).
const client = (userToken, privateToken = tokens[0]) =>
  createPowerPagesClient({
    baseUrl,
    strictIdentity: false,
    ...(userToken ? { token: userToken } : {}),
    ...(isPrivate ? { privateSite: { token: privateToken } } : {}),
  })

// The "Contact - Self" table permission returns only the signed-in person's own contact.
async function whoAmI(c) {
  const sdkAnswer = await attempt(c.whoAmI())
  if (!(sdkAnswer instanceof Error) && sdkAnswer.authenticated) return sdkAnswer.contactId
  const own = await attempt(c.webApi.retrieveMultipleRecords('contacts', { select: ['contactid'], top: 2 }))
  return !(own instanceof Error) && own.value.length === 1 ? own.value[0].contactid : null
}
const isRefusal = (e) => e instanceof PowerPagesError && [401, 403].includes(e.status)

console.log(`\n311 template end-to-end check: ${baseUrl} (${isPrivate ? 'private' : 'public'} site)\n`)

console.log('Not signed in to the app:')
const anon = client()
{
  const reqs = await attempt(anon.webApi.retrieveMultipleRecords('spa311_servicerequests', { select: ['spa311_requestnumber'] }))
  check(isRefusal(reqs) || (!(reqs instanceof Error) && reqs.value.length === 0), "cannot read anyone's requests", reqs instanceof Error ? describe(reqs) : `${reqs.value.length} visible`)
  const cats = await attempt(anon.webApi.retrieveMultipleRecords('spa311_categories', { select: ['spa311_name'] }))
  // Some tenants block anonymous access to all Power Pages sites; then categories need sign-in too.
  console.log(`  INFO  request categories without signing in: ${cats instanceof Error ? 'blocked (' + describe(cats) + ')' : cats.value.length + ' found'}`)
}

const results = []
for (const [i, username] of users.entries()) {
  console.log(`\nSigned in as ${username}:`)
  const c = client(tokens[i], tokens[i])
  const contactId = await whoAmI(c)
  check(Boolean(contactId), 'the site recognizes them as a contact', contactId ? `contact ${contactId}` : 'no linked contact - see README, "How people get set up"')
  if (!contactId) {
    results.push(null)
    continue
  }
  const me = { contactId }

  const cats = await attempt(c.webApi.retrieveMultipleRecords('spa311_categories', { select: ['spa311_name'] }))
  check(!(cats instanceof Error) && cats.value.length >= 5, 'can read request categories', cats instanceof Error ? describe(cats) : `${cats.value.length} found`)
  const types = await attempt(c.webApi.retrieveMultipleRecords('spa311_servicetypes', { select: ['spa311_name'] }))
  check(!(types instanceof Error) && types.value.length >= 9, 'can read service types', types instanceof Error ? describe(types) : `${types.value.length} found`)

  // A 1x1 PNG stands in for a photo taken in the app.
  const photo = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  const report = {
    spa311_description: `Test request from the SDK end-to-end check (${username})`,
    spa311_address: '1 Test Street',
    spa311_urgency: 100000001,
    'spa311_CategoryId@odata.bind': '/spa311_categories(10000000-0000-4000-8000-000000000001)',
    'spa311_ServiceTypeId@odata.bind': '/spa311_servicetypes(20000000-0000-4000-8000-000000000001)',
    'spa311_ContactId@odata.bind': `/contacts(${me.contactId})`,
  }
  const chosen = await attempt(c.webApi.createRecord('spa311_servicerequests', { ...report, spa311_status: 100000004 }))
  check(isRefusal(chosen), 'cannot choose the status of a new request', chosen instanceof Error ? describe(chosen) : `created ${chosen.id}`)

  const created = await attempt(c.webApi.createRecord('spa311_servicerequests', { ...report, spa311_photo: photo }))
  check(!(created instanceof Error), 'can submit a new request with a photo', created instanceof Error ? describe(created) : created.id)

  const mine = await attempt(
    c.webApi.retrieveMultipleRecords('spa311_servicerequests', {
      select: ['spa311_requestnumber', '_spa311_contactid_value'],
    }),
  )
  const onlyOwn = !(mine instanceof Error) && mine.value.every((r) => r._spa311_contactid_value === me.contactId)
  const includesNew = created instanceof Error || (!(mine instanceof Error) && mine.value.some((r) => r.spa311_servicerequestid === created.id))
  check(!(mine instanceof Error) && onlyOwn && includesNew, 'sees their own requests, and only those', mine instanceof Error ? describe(mine) : `${mine.value.length} visible`)

  if (!(created instanceof Error)) {
    // Selecting the photo column returns a small preview of the photo.
    const saved = await attempt(
      c.webApi.retrieveMultipleRecords('spa311_servicerequests', {
        select: ['spa311_requestnumber', 'spa311_status', 'spa311_photo'],
        filter: `spa311_servicerequestid eq ${created.id}`,
      }),
    )
    const row = saved instanceof Error ? undefined : saved.value[0]
    check(
      /^SR-\d{8}-\d{5,}$/.test(row?.spa311_requestnumber ?? '') && row?.spa311_status === 100000000,
      'the site gives it a reference number and the status "Submitted"',
      saved instanceof Error ? describe(saved) : `${row?.spa311_requestnumber}, status ${row?.spa311_status}`,
    )
    check(Boolean(row?.spa311_photo), 'can see the photo on their request', saved instanceof Error ? describe(saved) : row?.spa311_photo ? 'preview returned' : 'no photo')

    const edit = await attempt(c.webApi.updateRecord('spa311_servicerequests', created.id, { spa311_status: 100000004 }))
    check(isRefusal(edit), 'cannot change the request after sending it', edit instanceof Error ? describe(edit) : 'the change was saved')

    // The website attaches files as notes. Notes are for staff: residents can add them but not read them.
    const note = await attempt(
      c.webApi.createRecord('annotations', {
        subject: 'Attachment: photo.png',
        filename: 'photo.png',
        mimetype: 'image/png',
        documentbody: photo,
        isdocument: true,
        notetext: 'photo.png',
        'objectid_spa311_servicerequest@odata.bind': `/spa311_servicerequests(${created.id})`,
      }),
    )
    check(!(note instanceof Error), 'can attach a file to their request, as the website does', note instanceof Error ? describe(note) : note.id)

    const notes = await attempt(
      c.webApi.retrieveRecord('spa311_servicerequests', created.id, {
        select: ['spa311_description'],
        expand: [{ property: 'spa311_servicerequest_Annotations', select: ['annotationid', 'notetext'] }],
      }),
    )
    const readable = notes instanceof Error ? 0 : (notes.spa311_servicerequest_Annotations ?? []).length
    check(isRefusal(notes) || readable === 0, 'cannot read notes on their request', notes instanceof Error ? describe(notes) : `${readable} readable`)

    const updates = await attempt(
      c.webApi.retrieveMultipleRecords('spa311_statusupdates', {
        select: ['spa311_name'],
        filter: `_spa311_servicerequestid_value eq ${created.id}`,
      }),
    )
    check(!(updates instanceof Error), 'can read status updates on their request', updates instanceof Error ? describe(updates) : `${updates.value.length} found`)
  }
  results.push({ username, client: c, requestId: created instanceof Error ? null : created.id })
}

const [first, second] = results
if (first?.requestId && second) {
  console.log('\nPrivacy between users:')
  const peek = await attempt(second.client.webApi.retrieveRecord('spa311_servicerequests', first.requestId, { select: ['spa311_description'] }))
  check(peek instanceof Error, `${second.username} cannot open ${first.username}'s request`, peek instanceof Error ? 'refused' : 'it was visible')
}

console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.')
process.exit(failed ? 1 : 0)
