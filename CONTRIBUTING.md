# Contributing

This project welcomes contributions and suggestions. Most contributions require you to
agree to a Contributor License Agreement (CLA) declaring that you have the right to,
and actually do, grant us the rights to use your contribution. For details, visit
<https://cla.microsoft.com>.

When you submit a pull request, a CLA-bot will automatically determine whether you need
to provide a CLA and decorate the PR appropriately (e.g., label, comment). Simply follow the
instructions provided by the bot. You will only need to do this once across all repositories using our CLA.

This project has adopted the [Microsoft Open Source Code of Conduct](https://opensource.microsoft.com/codeofconduct/).
For more information see the [Code of Conduct FAQ](https://opensource.microsoft.com/codeofconduct/faq/)
or contact [opencode@microsoft.com](mailto:opencode@microsoft.com) with any additional questions or comments.

## Repository layout

Samples live under `samples/`, grouped by how they are delivered to Power Pages:

- **`spa/`** - SPA sites built with a frontend framework and uploaded with the Power Platform CLI, split into two kinds:
  - **`spa/apps/<name>/<framework>/`** - full, multi-feature reference applications. Apps always keep a framework subfolder (e.g. `car-sales-website/react/`, `car-sales-website/angular/`) so multiple ports of the same app sit side by side.
  - **`spa/snippets/<topic>/`** - small, single-topic samples that each teach one capability. Snippets are React-only, so the framework subfolder is omitted and the React app sits directly under the topic folder.
  - **`spa/snippets/<topic>/<variant>/`** - a snippet family: several variants of one topic, each its own React app, with a parent `README.md` that indexes them. Variants are still React-only and still have no framework subfolder. See `spa/snippets/file-upload/` (with `notes/`, `file-column/`, `sharepoint/`, `azure-blob/` variants) as the reference.
- **`traditional/<name>/`** - non-SPA sites built with Liquid and web templates on the enhanced data model.
- **`server-logic/<name>/`** - server-side JavaScript that runs on the Power Pages runtime and can be called from both SPA and non-SPA sites.
- **`power-pages-sdk/<name>/`** - apps that run outside the website, such as phone apps, and use the Power Pages SDK to sign people in and work with the site's data. A sample can include the site it connects to.

### Where does my sample go?

- Teaches **one** capability and ships as a single React app → **`spa/snippets/`**. It stays a snippet even if it is polished - teaching one thing is what makes it a snippet.
- Shows several variants of one topic (e.g. "N ways to upload a file") → **`spa/snippets/<topic>/<variant>/`** with a parent index README.
- A **full, multi-feature** application → **`spa/apps/`**. As an objective test, choose `apps/` when the sample has **multiple routes/pages _and_ touches more than one Dataverse table or feature area**, or when it ships **more than one framework port**.
- A **non-SPA** (Liquid / web template) site → **`traditional/`**.
- A reusable **server-side** function → **`server-logic/`**.
- An app that runs **outside** the website (for example a phone app) and uses the Power Pages SDK → **`power-pages-sdk/`**.

**Snippet → app graduation:** a snippet becomes an app when it grows a second framework port (e.g. an Angular or Vue version is added). At that point, move it from `spa/snippets/<topic>/` to `spa/apps/<name>/<framework>/` so every port shares one parent. Apps are named with a `-website` or `-template` suffix (e.g. `car-sales-website`, `vue-admin-template`), so rename the topic folder accordingly on graduation (a `payments` snippet becomes `apps/payments-website/react/`, not `apps/payments/react/`).

**Server logic → `extensions/` graduation:** `server-logic/` is currently a top-level category because it is the only runtime-feature sample. When a **second, different** runtime-feature category is needed (for example a non-server-logic runtime extension), introduce a shared parent `extensions/` and move `server-logic/` under it (`extensions/server-logic/`) at that point - do not add the new feature as another top-level peer.

When adding a sample, follow the structure and README conventions of an existing sample in the same category (README with setup steps, deployment notes, and a `screenshot.png`).

## Contributing a template

Templates live under `templates/`.
They are installable starting points, not learning examples.
Use `samples/` when the contribution teaches a technique, pattern, or API.
Use `templates/` when the contribution is meant to be imported as a reusable Power Pages site.
Agents that support repository skills can use [add-template](.claude/skills/add-template/SKILL.md) to guide a template
contribution. Use [test-template](.claude/skills/test-template/SKILL.md) to validate an existing template independently,
including templates authored outside the add-template workflow.

The template catalog is `templates/manifest.json`.
Each entry must match `templates/schemas/templates-manifest.schema.json`.
SPA template families use this folder path: `templates/spa/<family>/`.
The folder name must match the manifest `id`, and the `id` must be stable kebab-case.
Each family can have one variant per framework: `react`, `vue`, `angular`, or `astro`.
Each repository template declares `dataModel` as `platform-only` or `custom`.
Every Power Pages site uses platform SDM/EDM website tables in Dataverse.
A platform-only template adds no custom business solution; a custom template owns one shared set of unpacked supporting solutions.
Framework variants contain only their website code.
Non-SPA template families use this folder path: `templates/non-spa/<family>/`.

To contribute a template:

1. Build the SPA site.
2. Export the Power Pages site and, for `custom`, its unmanaged supporting solutions.
3. Capture real PNG preview images.
4. For `custom`, author representative seed-data JSON files using this shape: `{ "entitySetName": "<plural entity set>", "records": [...] }`.
5. Create `templates/spa/<family>/` with shared `previews/` and optional `seed-data/` folders.
6. Put the site export under `templates/spa/<family>/variants/<framework>/website-code/`.
7. For `custom`, unpack each supporting solution under `templates/spa/<family>/solutions/<solution-unique-name>/`. The folder name must match `Other/Solution.xml`. For `platform-only`, omit `solutions/` and `seed-data/`.
8. Append or update the template family entry in `templates/manifest.json`.
9. Add the variant under `variants.<framework>`.
10. Run the repository-local `test-template` skill against the family root and resolve every required local/repository check.
11. Run `node templates/scripts/validate-templates.js`.
12. Run `node site/build.mjs`. The [templates site](https://microsoft.github.io/power-pages-samples/) reads `templates/manifest.json`, so the new template appears there without other changes. See [site/README.md](site/README.md).
13. Open a pull request and follow the existing CLA bot instructions.

Supporting solutions must be independently importable.
Do not add dependencies between sibling solutions in the same template family.
Import sibling solutions in case-insensitive lexical unique-name order.

Set `requiredDataverseLanguages` to the Dataverse language LCIDs the template needs before import.
Use `[1033]` for templates that only require English (United States).
Add every LCID required by localized solution components.
Put all language requirements at the family level because every framework variant uses the same supporting solutions.

Preview images listed in the manifest must be `.png` files and live under `templates/spa/<family>/previews/`.
Do not list placeholder screenshots.
If screenshots or seed data are not ready, leave `previewImages` empty or omit `seedDataPath`, then add a short README in the template folder that explains what is missing.
Family seed data lives under `templates/spa/<family>/seed-data/`.

Seed data can use either a simple single-entity shape or a Dataverse export shape.

For a simple single-entity seed file, attach local files to a record with an optional `fileAttachments` array.
Each attachment must include `columnName` and `filePath`, and may include `fileName` and `mimeType`.
The `filePath` is relative to the seed-data JSON file and must stay inside that seed-data folder.
For example:

```json
{
  "entitySetName": "accounts",
  "records": [
    {
      "name": "Contoso",
      "fileAttachments": [
        {
          "columnName": "sample_contract",
          "filePath": "files/contract.pdf",
          "fileName": "contract.pdf",
          "mimeType": "application/pdf"
        }
      ]
    }
  ]
}
```

For a Dataverse export seed file, use `tables` for entity data and `fileExports` for file-column binaries.
Each `fileExports[].path` is relative to the seed-data JSON file and must stay inside that seed-data folder.
For example:

```json
{
  "schemaVersion": 1,
  "tables": {
    "accounts": {
      "logicalName": "account",
      "entitySet": "accounts",
      "idColumn": "accountid",
      "records": []
    }
  },
  "fileExports": [
    {
      "attachmentId": "00000000-0000-0000-0000-000000000000",
      "fileColumn": "sample_file",
      "fileName": "contract.pdf",
      "contentType": "application/pdf",
      "size": 12345,
      "path": "files/contract.pdf"
    }
  ]
}
```

The validator checks that referenced paths resolve under `templates/`, each framework variant contains only `website-code/`, seed-data file attachments exist, and each family solution is an unpacked unmanaged export with readable metadata.
It also rejects committed solution ZIPs, symbolic links, generated content, and local-only files.
