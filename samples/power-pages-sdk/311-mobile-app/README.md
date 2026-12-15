# 311 Service Requests — Power Pages site and mobile app

> **Preview sample.** This sample is built on a preview of the Power Pages SDK, and some parts work
> around SDK features that aren't supported yet (see "Good to know"). Android was tested on an
> emulator; iOS is set up but hasn't been built yet. Treat it as a starting point: review and test it
> before you use it with real residents.

A ready-made city "311" service: residents report problems (a pothole, a missed bin pickup, a
broken streetlight), add a photo, and follow progress.

![The 311 app: a resident's reports, choosing what needs fixing, and following a request's progress](./screenshot.png)

The sample contains:

| Folder | What it is |
| --- | --- |
| `solution/` | The data tables (categories, service types, requests, status updates) |
| `seed-data/` | Sample categories, service types and requests |
| `site/` | The Power Pages website, including its privacy rules (who can see what) |
| `app/` | A React Native phone app (Android and iOS) that talks to the site through the Power Pages SDK |
| `sdk-test/` | An automated check that proves the site works for the SDK |
| `scripts/` | One-command setup scripts |

It does **not** need Dynamics 365 or knowledge articles. Any Power Platform environment with
Dataverse works.

The website is adapted from this repository's [311 Portal template](../../../templates/spa/311-portal/).
It adds the sign-in and privacy settings the app needs, and leaves out the knowledge-article features.

---

## What you need

- A Power Platform environment with Dataverse, and an admin account for it.
- Power Platform CLI, signed in: `pac auth create`
- Azure CLI, signed in with the same account: `az login`. Step 4 changes the site's app registration
  in Microsoft Entra, so this account must also be allowed to manage app registrations and approve
  permissions for the organization (for example, a Global Administrator or Cloud Application
  Administrator).
- Node.js 22 (22.13 or later), 24 (24.3 or later), or 26 or later.
- To run the app: Android Studio (emulator or phone). For iOS: a Mac with Xcode and
  [CocoaPods](https://guides.cocoapods.org/using/getting-started.html).
- The Power Pages SDK 0.1.3 preview package, unzipped. The sample doesn't include the SDK: step 5
  installs it from there (see "The SDK" below).

---

## Set it up (about 20 minutes)

**Get the sample.** Copy this repository to a folder with a short path, such as `C:\pps`, and open
this folder:

```powershell
git clone https://github.com/microsoft/power-pages-samples.git C:\pps
cd C:\pps\samples\power-pages-sdk\311-mobile-app
```

The short path matters on Windows: if it's too long, the Android build in step 5 stops with
`Filename longer than 260 characters`. On a Mac, you can use any folder instead of `C:\pps`.

Run the steps below from this folder.

**1. Install the tables, sample data and website**

```powershell
.\scripts\install.ps1 -EnvironmentUrl https://yourorg.crm.dynamics.com
```

The website is made of JavaScript (`.js`) files, and Dataverse blocks `.js` uploads by default. If
your environment blocks them, the script explains what allowing them means and asks before it changes
anything. It's one setting for the **whole environment**, not just this site: every app in it will
accept `.js` attachments. Say no and nothing is changed. To say yes in advance, add `-AllowJsUploads`.
To only check the setting: `node scripts/allow-js-uploads.mjs --env https://yourorg.crm.dynamics.com --check`.

**2. Wait** for the import to finish (the script waits for you).

**3. Turn the site on** (pick your own web address):

```powershell
node scripts/activate-site.mjs --env https://yourorg.crm.dynamics.com --subdomain my-311-app
```

**4. Connect the phone app and choose who can sign in:**

```powershell
node scripts/connect-mobile-app.mjs --env https://yourorg.crm.dynamics.com --users alex@contoso.com,sam@contoso.com
```

This one step:
- lets the phone app sign people in with Microsoft,
- links each listed person to a contact record, so the site knows who they are,
- shares the site with them if the site is private (see "Sharing a private site" below),
- restarts the site, and
- writes the site address into `app/src/siteConfig.json`.

It shows what it's going to change and asks first (add `--yes` to skip the question). It never
guesses who someone is: if two contacts match a person, or the matching contact already belongs to a
different sign-in or has its own site password, it skips that person and says why.

Run it again any time you want to add more people. It only changes what's missing.

**Sharing a private site.** The supported way is **Share** in Power Pages studio. Step 4 saves you
that step by writing studio's sharing list directly, through an internal setting that isn't a
supported API and may change or stop working. To use studio instead, add `--no-share`: step 4 then
does everything else and lists who to share the site with.

### How people get set up

The site knows who someone is through their **contact record**. A person needs one before the app
can show or send their reports. Today there are two ways to get one; either is enough:

1. **The site owner adds them in advance:** list their work email in step 4. They can open the
   app and use it straight away.
2. **They sign in to the website once:** anyone the site is shared with can open the website and
   sign in. The website creates their contact automatically. After that, the app recognises them
   too.

If someone opens the **app first**, without either of these, the app shows **"One more step"**
with an **Open the website** button. They sign in there once, come back, and tap **Try again**.

The app can't create the contact itself, because the SDK's `registerUser()` call isn't supported
yet. When it is, the app can register people the first time they sign in, and this step goes away.

**5. Run the app** (wait 3 minutes after step 4 for the site restart). Replace `<folder>` with the
folder you unzipped the SDK preview package to; it holds the two `.tgz` files:

```powershell
cd app
npm install "<folder>/microsoft-powerpages-client-0.1.3.tgz" "<folder>/microsoft-powerpages-react-native-0.1.3.tgz"
npm run android        # or, on a Mac: cd ios; pod install; cd ..; npm run ios
```

The `npm install` line installs the SDK and everything else the app needs. You only need it the
first time.

If the Android build stops with `Filename longer than 260 characters`, the folder path is too long
for Windows. Close the window the build opened, move the repository to a short folder such as
`C:\pps`, and run this step again from there.

Sign in with one of the accounts from step 4, report a problem, add a photo, and open it to see
its progress.

**The first time someone signs in**, Microsoft may ask them to:
- set up two-step verification (this depends on your organization's security settings), and
- confirm the sign-in. The prompt shows your site's name, for example *"Are you trying to sign in
  to Portals-311 Citizen Portal?"*. Choose **Continue**.

After that, the app remembers them until they sign out. **Signing out** also ends their Microsoft
session on the phone (on Android, Microsoft's sign-out page opens briefly), so the next person to use
the phone has to sign in with their own account.

To show progress, add a row to the **Status updates** table for that request (for example, in
Power Apps → Tables → Status Update → Edit). It appears in the app when you pull down to refresh.
Use status updates for anything the resident should see: **notes** on a request are for staff only.

---

## Who can sign in

| Setup | Who can sign in | Status |
| --- | --- | --- |
| **Private site** (default) | Work accounts in your organization's Microsoft Entra directory that the site is shared with (step 4, or **Share** in Power Pages studio). Existing accounts work; no new accounts are needed. | Tested end to end |
| **Public site + Microsoft Entra External ID** | Anyone with an email address or Google account (sign-up in the app) | Not tested with this sample yet. Needs an organization that allows public sites. |

Personal Microsoft accounts (outlook.com, hotmail.com) can't sign in to a private site.

Sign-in is **Microsoft only**. The site's own usernames and passwords, and resetting them, are turned
off. Open registration stays on, on purpose: it's what lets the website create a person's contact the
first time they sign in with Microsoft. On a private site, only people the site is shared with get
that far.

**On the website:** on a private site, people are signed in automatically with the Microsoft account
they used to get past the site's gate, and **Sign In** goes straight to Microsoft. Their first name,
last name and email are copied from Microsoft each time they sign in. Accounts without these
details in Microsoft show as "My profile".

## What each person can see and do

The site's privacy rules decide this, not the app (`site/.powerpages-site/table-permissions/` and
`column-permissions/`):

- Everyone signed in can read categories and service types.
- People see and send **their own** requests only. Another person's request can't be opened, even
  with its ID.
- **A request can't be changed once it's sent.** The site gives it its reference number (like
  SR-20261208-01004) and the status "Submitted". Only staff change the status or department.
- People see status updates only for their own requests.
- **Notes are for staff.** People can attach files on the website (they're saved as notes), but they
  can't read or edit any notes.
- The website's **Admin** page is only for people with the **Administrators** web role. Give it to
  staff in Power Pages studio, under Security → Web roles.

---

## Check everything works (optional)

`sdk-test/e2e.mjs` signs in as two test people and checks the rules above: each person sees only
their own requests, can send one with a photo, gets the site's reference number and status, can't
change the request afterwards or choose its status, and can't read notes. It needs two test accounts
that **sign in with only a password** (no multi-factor prompt), so it is only for test environments:

```powershell
node scripts/connect-mobile-app.mjs --env https://yourorg.crm.dynamics.com --users test1@contoso.com,test2@contoso.com --allow-password-test
cd sdk-test
npm install "<folder>/microsoft-powerpages-client-0.1.3.tgz"   # the SDK folder from step 5
$env:PP_BASE_URL="https://my-311-app.powerappsportals.com"
$env:PP_TENANT="<tenant id printed by step 4>"
$env:PP_CLIENT_ID="<client id printed by step 4>"
$env:PP_USER1="test1@contoso.com"; $env:PP_USER2="test2@contoso.com"; $env:PP_PASSWORD="<password>"
node e2e.mjs
```

It leaves its test requests on the site; delete them in Power Apps if you don't want them. When
you're done testing, turn password sign-in off again:

```powershell
node scripts/connect-mobile-app.mjs --env https://yourorg.crm.dynamics.com --remove-password-test
```

---

## The SDK

This sample doesn't include the Power Pages SDK. It's in preview and isn't on npm yet, so you
install it from the two `.tgz` files in the SDK preview package, as the SDK's own guide
(`README-TESTING.md` in the package) describes. Step 5 and "Check everything works" show the
commands.

- **npm remembers where the files are**, in `package.json`. If you move them, or other people will
  build the app from your copy, copy the two files into your project first (for example into
  `app/`) and install them from there.
- **To use a newer SDK build**, run the same commands with the new file names, then restart the
  app's bundler: `npx react-native start --reset-cache`.

When the SDK is published on npm, install it from npm instead.

---

## Pinned package versions

`app/package.json` uses `overrides` to pin patched versions of packages that the sample's
dependencies use:

- `css-what` 8.1.0, used by the CSS support in `react-native-svg` (through `css-select`), for
  [GHSA-9j36-46c5-8qff](https://github.com/advisories/GHSA-9j36-46c5-8qff),
  [GHSA-2xp8-p559-r942](https://github.com/advisories/GHSA-2xp8-p559-r942) and
  [GHSA-4x64-245j-54h4](https://github.com/advisories/GHSA-4x64-245j-54h4).
- `fast-xml-parser` 5.12.1, used by the React Native CLI, for
  [GHSA-7cfw-w2rf-f3jc](https://github.com/advisories/GHSA-7cfw-w2rf-f3jc) and
  [GHSA-474x-hrwr-fgx4](https://github.com/advisories/GHSA-474x-hrwr-fgx4).
- `glob` 14.0.7, used by ESLint (through `rimraf`), for
  [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g).
- `minimatch` 11.0.10, used by TypeScript ESLint, for
  [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4).

Remove each one when the packages that use it require a patched version themselves.

---

## Good to know

- **The SDK's "who am I" and "sign up" calls aren't supported yet.** The app works around this: it
  is created with `strictIdentity: false` and finds the signed-in person by reading their own
  contact record. See "How people get set up" above.
- **Private sites don't support Microsoft "v2" sign-in tokens yet.** Step 4 checks the site's app
  registration and switches it to "v1" only if it's set to "v2".
- **Browsing without signing in is turned off** when your organization blocks anonymous access to
  Power Pages. The app always asks people to sign in first.
- **Changes to privacy rules or site settings need a site restart** (step 4 does one).
- **Sending a report is safe to retry.** The photo goes in the same call as the report, so a report
  is saved whole or not at all. If the connection drops while sending, tapping Send again never
  creates a second report.
- **Photos from the app and the website are stored differently.** The app saves the photo on the
  request itself. The website saves attached files as notes, which only staff can see, so they don't
  show in the app.
- **If install allowed `.js` files, they stay allowed.** You can block them again in the Power
  Platform admin center (Environment → Settings → Privacy + Security → Blocked attachments), but
  uploading the website again needs them allowed.
- **The website's map uses outside services.** The map and address lookup come from
  OpenStreetMap's free services, and the map's pin images load from unpkg.com
  (`site/src/components/LeafletMap.tsx` and `site/src/pages/CreateRequest.tsx`). OpenStreetMap's
  usage policies allow only light use, so for a real service, switch to a map provider you have an
  agreement with, and serve the pin images from your own site.
- After you change `app/src/siteConfig.json`, rebuild the app.

## Before you publish the app

The app is set up for testing. Before you put it in an app store:

- **Use your own app ID.** Every copy of this sample uses `com.powerpages.service311`, both as
  the app's ID and as the address Microsoft sends people back to after they sign in. Replace it
  with your own (for example `org.yourcity.service311`) in:
  - `app/android/app/build.gradle`: `applicationId` and `appAuthRedirectScheme`
  - `app/ios/Service311/Info.plist`: both entries under `CFBundleURLTypes`
  - Xcode: **Bundle Identifier** (Service311 target → General)
  - `app/src/config.ts`: `redirectUrl`
  - `scripts/connect-mobile-app.mjs`: `MOBILE_REDIRECT`

  Then run step 4 again, so sign-in accepts the new address, and rebuild the app. If you ran step 4
  before, remove the old address from the site's app registration in Microsoft Entra
  (**Authentication**).
- **Sign it with your own key.** Android release builds are signed with React Native's shared
  debug key (`app/android/app/debug.keystore`). Create your own key, as React Native's guide
  "Publishing to Google Play Store" describes. On iOS, choose your team in Xcode under
  **Signing & Capabilities**.
- **Test it with a screen reader.** The app labels its buttons, fields and choices for TalkBack
  (Android) and VoiceOver (iOS), but it hasn't been tried with either on a real phone. City services
  usually have to meet accessibility rules, so test the app and the website before you launch.

## Remove it

Delete the site in Power Pages, then delete the "311Portal" solution in Power Apps. Step 4 also
changed the site's app registration in Microsoft Entra and added contact records; remove those if
you no longer need them. If you used `--allow-password-test`, run `--remove-password-test` first.

## License

This sample is under the MIT License; see the repository's [LICENSE.txt](../../../LICENSE.txt). The compiled website and the app
project include open-source components, such as React and Leaflet. Their notices are in
[ThirdPartyNotices.txt](ThirdPartyNotices.txt).
