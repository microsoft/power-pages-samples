#!/usr/bin/env node
// Lets the mobile app (and the SDK test) sign people in and use the site. Run it after the site is activated, and
// again whenever you want to add app users. It works out what needs to change, shows you, and asks before changing
// anything. Running it again only changes what's missing.
//
// Usage:
//   node scripts/connect-mobile-app.mjs --env https://yourorg.crm.dynamics.com --users alex@contoso.com,sam@contoso.com
//       --yes                  go ahead without asking
//       --no-share             don't share a private site with the people; share it in Power Pages studio instead
//                              (see 3 below)
//       --allow-password-test  also let the automated test (sdk-test) sign in with a password. For test sites only;
//                              turn it off again with --remove-password-test.
//   node scripts/connect-mobile-app.mjs --env https://yourorg.crm.dynamics.com --remove-password-test
//       turns password sign-in off again and changes nothing else.
//
// Needs Azure CLI signed in (az login) as someone who can manage app registrations and grant admin consent
// (for example a Global Administrator or Cloud Application Administrator) and edit the environment.
//
// What it does:
//   1. Sign-in. A private site only accepts sign-ins made for its own app registration, which Power Pages created
//      when the site was activated, so the app signs in through that one. The script adds what the app needs:
//      the "PowerPages.Access" permission, the app's return address, and people's name and email in sign-in passes,
//      and approves the permissions for the organization. Anything already there is left as it is.
//   2. People. Links each person's Microsoft work account to their contact record, which is how the site knows who
//      they are, and creates the contact if there isn't one. It never guesses: if two contacts match, or the matching
//      contact already has a different sign-in or its own site password, it skips that person and says why
//      (and exits with code 2).
//   3. Sharing. If the site is private, shares it with each person. Share in Power Pages studio is the supported way
//      to do this. The script saves you that step by writing studio's sharing list directly: an internal environment
//      variable (powerpages_sharedwithusers_<site id>) that isn't a supported API and may change or stop working.
//      With --no-share it leaves the list alone and tells you who to share the site with in studio.
//   4. Restarts the site if people or sharing changed, and writes the app's settings to app/src/siteConfig.json.

import { randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { azToken, confirm, environmentUrl, flag, option } from './lib/cli.mjs'

const MOBILE_REDIRECT = 'com.powerpages.service311://auth'
const TEST_REDIRECT = 'http://localhost'
const GRAPH_APP_ID = '00000003-0000-0000-c000-000000000000'
const GRAPH_SCOPES = ['openid', 'profile', 'email', 'offline_access', 'User.Read']
const SCOPE = 'PowerPages.Access'
const CLAIMS = ['email', 'given_name', 'family_name']

const envUrl = environmentUrl(option('env') ?? '')
const emails = (option('users') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
const allowPasswordTest = flag('allow-password-test')
const removePasswordTest = flag('remove-password-test')
const noShare = flag('no-share')
if (!envUrl || (removePasswordTest && (allowPasswordTest || emails.length))) {
  console.error(`Usage:
  node scripts/connect-mobile-app.mjs --env https://yourorg.crm.dynamics.com --users a@contoso.com,b@contoso.com [--yes] [--no-share] [--allow-password-test]
  node scripts/connect-mobile-app.mjs --env https://yourorg.crm.dynamics.com --remove-password-test [--yes]`)
  process.exit(1)
}

async function call(url, tok, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${tok}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  if (!res.ok) throw Object.assign(new Error(`${method} ${url.split('?')[0]} failed: ${res.status} ${text}`), { status: res.status, text })
  return text ? JSON.parse(text) : {}
}
// Every value is encoded, so an email with + or ' in it can't break the query.
const query = (params) => '?' + Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')
const str = (s) => `'${String(s).replace(/'/g, "''")}'`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const list = (title, lines) => lines.length && console.log(`\n${title}\n${lines.map((l) => `  - ${l}`).join('\n')}`)

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, '..')
const websiteYml = readFileSync(path.join(root, 'site', '.powerpages-site', 'website.yml'), 'utf8')
const websiteRecordId = websiteYml.match(/^id:\s*([0-9a-f-]{36})/m)?.[1]
if (!websiteRecordId) throw new Error('Could not read the website id from site/.powerpages-site/website.yml')

const dv = azToken(envUrl)
const graph = azToken('https://graph.microsoft.com')
const pp = azToken('https://api.powerplatform.com')
const dataApi = `${envUrl}/api/data/v9.2`
const G = 'https://graph.microsoft.com/v1.0'

// ---- Find the site and its app registration
const org = await call(`${dataApi}/RetrieveCurrentOrganization(AccessType=Microsoft.Dynamics.CRM.EndpointAccessType'Default')`, dv)
const environmentId = org.Detail?.EnvironmentId
const tenantId = org.Detail?.TenantId
const sitesUrl = `https://api.powerplatform.com/powerpages/environments/${environmentId}/websites`
const site = (await call(`${sitesUrl}?api-version=2022-03-01-preview`, pp)).value?.find((w) => w.websiteRecordId === websiteRecordId)
if (!site) throw new Error('The site is not activated in this environment yet. Run scripts/activate-site.mjs first.')
const clientId = site.applicationUserAadAppId
if (!clientId) throw new Error('The site is still being set up. Try again in a few minutes.')
const isPrivate = String(site.siteVisibility).toLowerCase() === 'private'
const app = (
  await call(
    `${G}/applications${query({ $filter: `appId eq ${str(clientId)}`, $select: 'id,displayName,api,publicClient,isFallbackPublicClient,optionalClaims,requiredResourceAccess' })}`,
    graph,
  )
).value[0]
if (!app) throw new Error(`Could not find the site's app registration ${clientId}. You need rights to manage app registrations.`)
console.log(`Site: ${site.websiteUrl} (${isPrivate ? 'private' : 'public'})`)
console.log(`App registration: "${app.displayName}" (${clientId}). Power Pages created it for this site; the website and the app both sign in through it.`)

const appChanges = {}
const signIn = []
const redirects = app.publicClient?.redirectUris ?? []

// ---- Turning password sign-in off is a separate, small job
if (removePasswordTest) {
  if (app.isFallbackPublicClient) {
    appChanges.isFallbackPublicClient = false
    signIn.push('turn off password sign-in')
  }
  if (redirects.includes(TEST_REDIRECT)) {
    appChanges.publicClient = { ...app.publicClient, redirectUris: redirects.filter((u) => u !== TEST_REDIRECT) }
    signIn.push(`remove the automated test's return address, ${TEST_REDIRECT}`)
  }
  if (!signIn.length) {
    console.log('\nPassword sign-in is already off. Nothing to change.')
    process.exit(0)
  }
  list('This will change the app registration:', signIn)
  if (!(await confirm('\nGo ahead?'))) {
    console.log('Nothing was changed.')
    process.exit(1)
  }
  await call(`${G}/applications/${app.id}`, graph, { method: 'PATCH', body: appChanges })
  console.log('\nDone. Password sign-in is off.')
  process.exit(0)
}

// ---- 1. Sign-in: work out what the app registration is missing
const scopes = app.api?.oauth2PermissionScopes ?? []
let scope = scopes.find((s) => s.value === SCOPE)
const api = { ...app.api }
if (!scope) {
  scope = {
    id: randomUUID(),
    value: SCOPE,
    type: 'User',
    isEnabled: true,
    adminConsentDisplayName: 'Use the Power Pages site',
    adminConsentDescription: 'Lets the app read and change site data as the signed-in person, within what the site allows them.',
    userConsentDisplayName: 'Use the Power Pages site',
    userConsentDescription: 'Lets the app use the site as you.',
  }
  api.oauth2PermissionScopes = [...scopes, scope]
  appChanges.api = api
  signIn.push(`add the permission "${SCOPE}", which the app asks for when someone signs in`)
}
// Private sites don't support version 2.0 sign-in passes yet, so the app registration must issue version 1.0.
if (app.api?.requestedAccessTokenVersion === 2) {
  api.requestedAccessTokenVersion = 1
  appChanges.api = api
  signIn.push("switch its sign-in passes from version 2.0 to 1.0, because private sites don't support version 2.0 yet. This applies to everything that uses this app registration")
}
const newRedirects = [MOBILE_REDIRECT, ...(allowPasswordTest ? [TEST_REDIRECT] : [])].filter((u) => !redirects.includes(u))
if (newRedirects.length) {
  appChanges.publicClient = { ...app.publicClient, redirectUris: [...redirects, ...newRedirects] }
  if (newRedirects.includes(MOBILE_REDIRECT)) signIn.push(`add the phone app's return address, ${MOBILE_REDIRECT}`)
  if (newRedirects.includes(TEST_REDIRECT)) signIn.push(`add the automated test's return address, ${TEST_REDIRECT}`)
}
if (allowPasswordTest && !app.isFallbackPublicClient) {
  appChanges.isFallbackPublicClient = true
  signIn.push('turn on password sign-in, for the automated test only. Turn it off afterwards with --remove-password-test')
}
const missingClaims = (claims = []) => CLAIMS.filter((name) => !claims.some((c) => c.name === name))
const withClaims = (claims = []) => [...claims, ...missingClaims(claims).map((name) => ({ name, essential: false, additionalProperties: [] }))]
if (missingClaims(app.optionalClaims?.accessToken).length || missingClaims(app.optionalClaims?.idToken).length) {
  appChanges.optionalClaims = {
    ...app.optionalClaims,
    accessToken: withClaims(app.optionalClaims?.accessToken),
    idToken: withClaims(app.optionalClaims?.idToken),
  }
  signIn.push("include each person's name and email in sign-in passes")
}

const graphSp = (await call(`${G}/servicePrincipals${query({ $filter: `appId eq ${str(GRAPH_APP_ID)}`, $select: 'id,oauth2PermissionScopes' })}`, graph)).value[0]
const graphScopeIds = GRAPH_SCOPES.map((v) => graphSp.oauth2PermissionScopes.find((s) => s.value === v)?.id).filter(Boolean)
const access = structuredClone(app.requiredResourceAccess ?? [])
const request = (resourceAppId, ids) => {
  let entry = access.find((r) => r.resourceAppId === resourceAppId)
  if (!entry) access.push((entry = { resourceAppId, resourceAccess: [] }))
  const missing = ids.filter((id) => !entry.resourceAccess.some((a) => a.id === id))
  entry.resourceAccess.push(...missing.map((id) => ({ id, type: 'Scope' })))
  return missing.length
}
if (request(clientId, [scope.id]) + request(GRAPH_APP_ID, graphScopeIds)) {
  appChanges.requiredResourceAccess = access
  signIn.push(`list the permissions the app asks for: ${SCOPE}, and ${GRAPH_SCOPES.join(', ')} from Microsoft Graph`)
}

let sp = (await call(`${G}/servicePrincipals${query({ $filter: `appId eq ${str(clientId)}`, $select: 'id' })}`, graph)).value[0]
const grantFor = async (resourceId) =>
  (
    await call(
      `${G}/oauth2PermissionGrants${query({ $filter: `clientId eq ${str(sp.id)} and resourceId eq ${str(resourceId)} and consentType eq 'AllPrincipals'` })}`,
      graph,
    )
  ).value[0]
const granted = (grant) => (grant?.scope ?? '').split(' ').filter(Boolean)
const ownGranted = sp ? granted(await grantFor(sp.id)) : []
const graphGranted = sp ? granted(await grantFor(graphSp.id)) : []
const unapproved = [...[SCOPE].filter((s) => !ownGranted.includes(s)), ...GRAPH_SCOPES.filter((s) => !graphGranted.includes(s))]
if (unapproved.length) signIn.push(`approve ${unapproved.join(', ')} for everyone in the organization, so nobody is asked to approve them`)

// ---- 2. People: find each person and decide what their contact needs
const issuer = `https://sts.windows.net/${tenantId}/`
const people = []
const skipped = []

async function findUser(email) {
  const select = 'id,givenName,surname,displayName,mail,userPrincipalName'
  try {
    return { user: await call(`${G}/users/${encodeURIComponent(email)}${query({ $select: select })}`, graph) }
  } catch (e) {
    if (e.status !== 404) throw e
  }
  // Not a user name, so try it as an email address.
  const matches = (await call(`${G}/users${query({ $filter: `mail eq ${str(email)}`, $select: select, $top: '2' })}`, graph)).value
  if (matches.length === 1) return { user: matches[0] }
  return { reason: matches.length ? 'more than one person in this organization has that email' : 'no one in this organization has that email or user name' }
}

// The site finds a signed-in person's contact by their account's object id and this issuer.
const findLink = async (objectId) =>
  (
    await call(
      `${dataApi}/adx_externalidentities${query({ $select: '_adx_contactid_value', $filter: `adx_username eq ${str(objectId)} and adx_identityprovidername eq ${str(issuer)}` })}`,
      dv,
    )
  ).value[0]
// True when the contact is already linked to some other account.
const otherSignIn = async (contactId, objectId) =>
  (
    await call(
      `${dataApi}/adx_externalidentities${query({ $select: 'adx_externalidentityid', $filter: `_adx_contactid_value eq ${contactId} and adx_username ne ${str(objectId)}`, $top: '1' })}`,
      dv,
    )
  ).value.length > 0

async function planPerson(user) {
  const fields = 'contactid,fullname,adx_identity_logonenabled'
  const link = await findLink(user.id)
  if (link) {
    if (!link._adx_contactid_value) return { reason: 'their existing sign-in link has no contact. Delete it in the Portal Management app, then run this again' }
    const contact = await call(`${dataApi}/contacts(${link._adx_contactid_value})${query({ $select: fields })}`, dv)
    return { contact, action: contact.adx_identity_logonenabled ? 'ready' : 'enable' }
  }
  const upn = user.userPrincipalName
  const mail = user.mail ?? upn
  const matches = (
    await call(
      `${dataApi}/contacts${query({ $select: fields, $filter: `(adx_identity_username eq ${str(upn)} or emailaddress1 eq ${str(mail)}) and statecode eq 0`, $top: '2' })}`,
      dv,
    )
  ).value
  if (!matches.length) return { action: 'create' }
  if (matches.length > 1) return { reason: `more than one contact matches ${mail}. Merge them or deactivate the extra one, then run this again` }
  const [contact] = matches
  if (await otherSignIn(contact.contactid, user.id)) return { reason: `the matching contact "${contact.fullname}" already belongs to a different sign-in` }
  // Only checks whether a password exists; the password data itself is never read.
  const withPassword = (
    await call(`${dataApi}/contacts${query({ $select: 'contactid', $filter: `contactid eq ${contact.contactid} and adx_identity_passwordhash ne null` })}`, dv)
  ).value
  if (withPassword.length) return { reason: `the matching contact "${contact.fullname}" has its own site password, so it may belong to someone else` }
  return { contact, action: 'link' }
}

const seen = new Set()
for (const email of emails) {
  const found = await findUser(email)
  if (found.user) {
    if (seen.has(found.user.id)) continue // the same person listed twice, e.g. by user name and by email
    seen.add(found.user.id)
  }
  const plan = found.user ? await planPerson(found.user) : found
  const sameContact = plan.contact && people.find((p) => p.contact?.contactid === plan.contact.contactid)
  if (sameContact) skipped.push(`${email}: matches the same contact as ${sameContact.email}, so it isn't clear whose it is`)
  else if (plan.reason) skipped.push(`${email}: ${plan.reason}`)
  else people.push({ email, user: found.user, ...plan })
}

// ---- 3. Sharing: who isn't on the private site's list yet
const schemaname = `powerpages_sharedwithusers_${site.id}`
async function readSharing() {
  const def = (
    await call(`${dataApi}/environmentvariabledefinitions${query({ $select: 'environmentvariabledefinitionid', $filter: `schemaname eq ${str(schemaname)}` })}`, dv)
  ).value[0]
  const record = def
    ? (
        await call(
          `${dataApi}/environmentvariablevalues${query({ $select: 'environmentvariablevalueid,value', $filter: `_environmentvariabledefinitionid_value eq ${def.environmentvariabledefinitionid}` })}`,
          dv,
        )
      ).value[0]
    : undefined
  const value = record?.value === '""' ? '' : (record?.value ?? '')
  return { def, record, ids: value.split(',').filter((id) => id.trim()) }
}
const isShared = (ids, id) => ids.some((v) => v.trim() === id)
const shareHere = isPrivate && !noShare
const current = shareHere && people.length ? await readSharing() : { ids: [] }
const toShare = shareHere ? people.filter((p) => !isShared(current.ids, p.user.id)) : []

// ---- Show the plan and ask
const peopleChanges = people.filter((p) => p.action !== 'ready')
const describe = {
  ready: () => 'already set up',
  enable: (p) => `turn sign-in back on for their contact "${p.contact.fullname}"`,
  link: (p) => `link their account to the existing contact "${p.contact.fullname}"`,
  create: () => 'create a contact and link their account',
}
list('Sign-in (on the app registration above):', signIn)
list('People:', people.map((p) => `${p.email}: ${describe[p.action](p)}`))
list(
  'Sharing:',
  toShare.length
    ? [
        `share the private site with ${toShare.map((p) => p.email).join(', ')}. This writes the list behind Share in Power Pages ` +
          "studio through an internal setting, which isn't a supported API. To share in studio instead (the supported way), " +
          'run this with --no-share',
      ]
    : [],
)
list('Skipped:', skipped)
if (!emails.length) console.log('\nNo people given. Add --users to give people access.')

const changing = signIn.length + peopleChanges.length + toShare.length > 0
if (!changing) {
  console.log('\nEverything is already set up.')
} else {
  if (peopleChanges.length || toShare.length) console.log('\nThe site restarts afterwards so the changes take effect (about 2-3 minutes).')
  if (!(await confirm('\nGo ahead with these changes?'))) {
    console.log('Nothing was changed.')
    process.exit(1)
  }

  // ---- Apply
  if (Object.keys(appChanges).length) await call(`${G}/applications/${app.id}`, graph, { method: 'PATCH', body: appChanges })
  if (unapproved.length) {
    sp ??= await call(`${G}/servicePrincipals`, graph, { method: 'POST', body: { appId: clientId } })
    const approve = async (resourceId, wanted) => {
      const grant = await grantFor(resourceId)
      if (!grant) {
        await call(`${G}/oauth2PermissionGrants`, graph, { method: 'POST', body: { clientId: sp.id, resourceId, consentType: 'AllPrincipals', scope: wanted.join(' ') } })
        return
      }
      const have = granted(grant)
      const all = [...new Set([...have, ...wanted])]
      if (all.length !== have.length) await call(`${G}/oauth2PermissionGrants/${grant.id}`, graph, { method: 'PATCH', body: { scope: all.join(' ') } })
    }
    // A newly added permission can take a few seconds to become approvable.
    for (let i = 0; ; i++) {
      try {
        await approve(sp.id, [SCOPE])
        break
      } catch (e) {
        if (i >= 5) throw e
        await sleep(5000)
      }
    }
    await approve(graphSp.id, GRAPH_SCOPES)
  }
  if (signIn.length) console.log('\nSign-in: done')

  for (const p of peopleChanges) {
    const u = p.user
    // Checked again in case something changed since the plan was made, for example they signed in to the website.
    if (p.action !== 'enable' && (await findLink(u.id))) {
      console.log(`${p.email}: already set up`)
      continue
    }
    if (p.action === 'link' && (await otherSignIn(p.contact.contactid, u.id))) {
      skipped.push(p.email)
      console.log(`${p.email}: skipped, because the contact "${p.contact.fullname}" was linked to a different sign-in in the meantime`)
      continue
    }
    let contactId = p.contact?.contactid
    if (p.action === 'create') {
      const contact = await call(`${dataApi}/contacts`, dv, {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: {
          firstname: u.givenName ?? '',
          lastname: u.surname ?? u.displayName ?? u.userPrincipalName,
          emailaddress1: u.mail ?? u.userPrincipalName,
          adx_identity_username: u.userPrincipalName,
          adx_identity_logonenabled: true,
          adx_identity_emailaddress1confirmed: true,
          adx_identity_securitystamp: randomUUID(),
        },
      })
      contactId = contact.contactid
    } else if (!p.contact.adx_identity_logonenabled) {
      await call(`${dataApi}/contacts(${contactId})`, dv, { method: 'PATCH', body: { adx_identity_logonenabled: true } })
    }
    if (p.action !== 'enable') {
      await call(`${dataApi}/adx_externalidentities`, dv, {
        method: 'POST',
        body: { adx_identityprovidername: issuer, adx_username: u.id, 'adx_contactid@odata.bind': `/contacts(${contactId})` },
      })
    }
    console.log(`${p.email}: done`)
  }

  if (toShare.length) {
    await share(toShare.map((p) => p.user.id))
    console.log(`Shared the site with ${toShare.length} ${toShare.length === 1 ? 'person' : 'people'}`)
  }
  if (peopleChanges.length || toShare.length) {
    await call(`${sitesUrl}/${site.id}/restart?api-version=2024-10-01`, pp, { method: 'POST' })
    console.log('Restarted the site. Changes take effect in about 2-3 minutes.')
  }
}

// Adds people to the private site's list. The list is only written if nobody else changed it since it was read
// (for example with Share in studio at the same moment); otherwise it's read again and retried. If the list keeps
// changing, or this table can't do that check (error 0x80060893), it's read once more and written the way studio does.
async function share(ids) {
  let checked = true
  for (let attempt = 1; ; attempt++) {
    const { def, record, ids: have } = await readSharing()
    const missing = ids.filter((id) => !isShared(have, id))
    if (!missing.length) return
    const value = [...have, ...missing].join(',')
    if (!record) {
      const defId =
        def?.environmentvariabledefinitionid ??
        (
          await call(`${dataApi}/environmentvariabledefinitions`, dv, {
            method: 'POST',
            headers: { Prefer: 'return=representation' },
            body: { schemaname, displayname: 'Power Pages Site Shared Users', type: 100000000 },
          })
        ).environmentvariabledefinitionid
      await call(`${dataApi}/environmentvariablevalues`, dv, {
        method: 'POST',
        body: { schemaname, value, 'EnvironmentVariableDefinitionId@odata.bind': `/environmentvariabledefinitions(${defId})` },
      })
      return
    }
    const etag = checked ? record['@odata.etag'] : undefined
    try {
      await call(`${dataApi}/environmentvariablevalues(${record.environmentvariablevalueid})`, dv, {
        method: 'PATCH',
        headers: etag ? { 'If-Match': etag } : {},
        body: { value },
      })
      return
    } catch (e) {
      if (e.status === 412 && attempt < 5) continue
      if (etag && (e.status === 412 || (e.status === 400 && /0x80060893|concurrency/i.test(e.text)))) {
        checked = false
        continue
      }
      throw e
    }
  }
}

// ---- The app's settings
writeFileSync(path.join(root, 'app', 'src', 'siteConfig.json'), JSON.stringify({ siteUrl: site.websiteUrl, tenantId, clientId, privateSite: isPrivate }, null, 2) + '\n')
console.log('Wrote the app settings to app/src/siteConfig.json')
if (isPrivate && noShare && people.length) {
  console.log(
    `\nThe site is private. If you haven't already, share it with these people in Power Pages studio (Share):\n  ${people.map((p) => p.email).join(', ')}`,
  )
}
if (allowPasswordTest) {
  console.log(`\nFor the automated test (sdk-test): PP_BASE_URL=${site.websiteUrl} PP_TENANT=${tenantId} PP_CLIENT_ID=${clientId}`)
  console.log(`Password sign-in is on. Turn it off when testing is done:\n  node scripts/connect-mobile-app.mjs --env ${envUrl} --remove-password-test`)
} else if (app.isFallbackPublicClient) {
  console.log(`\nPassword sign-in is still on from an earlier test. Turn it off with:\n  node scripts/connect-mobile-app.mjs --env ${envUrl} --remove-password-test`)
}
if (skipped.length) {
  console.log(`\n${skipped.length} ${skipped.length === 1 ? 'person was' : 'people were'} skipped (see above). Fix that, then run this again.`)
  process.exit(2)
}
