# Partner Portal (Enhanced) website code

This React + Vite project is the downloadable website-code variant of the [Partner Portal (Enhanced) template](../../../README.md). Local development and browser tests use the in-memory/localStorage mock data; Power Pages-hosted deployments use live services.

The partner workspace supports Partner Admin, Partner Manager, and Partner Seller: customers, opportunities, deal registrations, and access administration. Public partner-program, authentication, and profile pages are retained. Unrecognized live web roles use non-partner pages and receive no partner capabilities.

Choose **Take the site tour** on Home, **Tour this page** in the opportunity workflow, or **Replay site tour** in the footer. A `?tour=1` link opens the guide directly (append `&tour=1` to an existing query). Tours explain the current role's actual workspace and do not submit forms or change records.

Home distinguishes overdue deadlines from those due today through seven calendar days ahead. Select a pipeline status to see its records for the selected close-date period. Delivered opens the distributed list; other statuses include both managed and shared deals you can access. Both worklists support topic, customer and reference searches; record breadcrumbs restore the original filters, sort and page.

Create opportunity asks for a topic, an active customer and a close date. Choose a dated 30- or 90-day shortcut, or enter any date in the picker. Expand **Optional details** to select a purchase timeframe, enter a forecast, review ownership or add customer notes. Closing the section keeps your entries. On narrow screens, expand the progress summary to jump to a required field; on desktop the checklist stays beside the form.

The Partner assistant (global search Ask and floating launcher) renders answers in React. Partner-program answers come from the shared published program content and are labelled as such, not as AI-generated. Live record answers read fresh, permission-scoped opportunities; failed reads surface an error rather than using stale or mock records. Record chips open the corresponding opportunity, and `/opportunity-record/?id=<GUID>` validates and redirects agent links. `partner-opportunity-link.html` provides a standalone bridge; postbuild also synchronizes it to an existing native Opportunity Record page when present.

Choose the connected-agent option for Copilot Studio. It is rendered in `bot-chat.html` with the bundled Bot Framework Web Chat 4.18.0 (`public/webchat-4.18.0.js`, MIT license, loaded with Subresource Integrity). The agent is not part of this template: publish your own agent, enable its web channel, and set `VITE_BOT_SCHEMA_NAME=<agent schema name>` in an untracked `.env.production` before building. The environment comes from the portal's `orgEnvironmentId`; `VITE_BOT_ENVIRONMENT_ID` is only a fallback. If the agent asks the user to sign in, the page posts the signed-in user's Power Pages token (`/_services/auth/portalusertoken`) to the agent's Bot Framework token-exchange URL, after checking that URL's host. Missing configuration or an unpublished agent shows an error in the chat; it does not fall back to another assistant. Local mock mode keeps seed-data record answers.

Portal-note author names are enriched through read-only activity-party permissions beneath the existing scoped comment permissions. These reads do not widen opportunity or contact access. Forms, tables, charts and search support bidirectional text, expanding content and keyboard focus.

Live opportunity products use the permission-scoped Dataverse catalog: active products or bundles with eligible units and price-list items. The picker keeps an existing active price list matching the opportunity currency; if none is assigned, a matching list is assigned only when adding a catalog product, using the opportunity version to guard concurrent updates. The currency is never changed. Unambiguous Amount prices prefill the manual unit-price override; calculated or unavailable prices must be entered explicitly. Write-in products and the local mock catalog remain available.

The included Web API settings expose the required product, unit, price-list, and price-list-item fields. Price-list items are read-only for the three partner roles. Target deployments need a readable opportunity currency and active, matching-currency price lists with configured products, unit schedules, and price-list items. Missing setup or permissions is reported without falling back to mock products. Catalog reads support cancellation, pagination, and retry.

Older browser databases are migrated without resetting sales edits: retired workspace collections, exclusive contacts, obsolete contact selections, and unsupported recent-search destinations are discarded. Retired work-order URLs now render **Page not found**. Legacy bundle patterns in `powerpages.config.json` are deletion patterns only, retained so the next upload cleans stale deployed chunks.

```bash
npm ci
npm run dev
npm run typecheck
npm run lint
npm run format:check
npm run build
npm test
pac pages upload-code-site --rootPath .
```

Run `npm test` after building to check the catalog/configuration, compiled bundle patterns, and supporting-solution contract. For browser coverage, start `npm run dev` in another terminal and run `npm run test:smoke`; this includes the retained partner flows and retired-route regression checks. Run `node tests/e2e/run.mjs --only guide` against the local mock server for the guided opportunity journeys.

Run the upload command after building, from this directory. Live invitation actions require the target environment's cloud-flow consumer ID in `VITE_FLOW_SEND_INVITATION`; configure it in a local `.env.production` and keep that file untracked. Source inclusion is enabled, as in the other React SPA templates. See the [template installation instructions](../../../README.md) for managed prerequisites, solution import, flow bindings, and real-user configuration.
