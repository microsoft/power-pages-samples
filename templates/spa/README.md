# Power Pages SPA templates

SPA templates are installable Power Pages templates built with familiar frontend frameworks.
Use this index to choose the template that best matches the scenario you want to start from.

## Templates

| Preview | Template family | Variants | Scenario | Includes |
| --- | --- | --- | --- | --- |
| <img src="311-portal/previews/desktop-home.png" alt="311 Portal home page" width="220" /> | [311 Portal](311-portal/) | React + Vite | Citizen service requests and 311 support | Supporting unmanaged solution, downloadable website code, Dataverse seed data, service request map, knowledge base, contact flow, and preview images. |
| <img src="supplier-invoice-portal/previews/desktop-home.png" alt="Supplier Invoice Portal home page" width="220" /> | [Supplier Invoice Portal](supplier-invoice-portal/) | React + Vite | Supplier invoices and purchase orders | Supporting unmanaged solution, downloadable website code, Dataverse seed data, file-column seed files, invoice workflows, reviewer queue, and preview images. |
| <img src="modern-css-template/previews/home.png" alt="Modern CSS Template home page" width="220" /> | [Modern CSS Template](modern-css-template/) | React + Vite | Customer support cases and knowledge with Dynamics 365 Case Management Agent | Supporting unmanaged solution, downloadable website code, case conversations and documents, knowledge articles with optional AI search, agent dispatch and reviewed-response flows, and preview images. |
| — | [Partner Portal (Enhanced)](partner-portal/) | React + Vite | Partner and opportunity management | Supporting unmanaged solution, downloadable website code, server logic, partner/opportunity workflows, and access administration. |

## Common workflow

1. Open the template folder.
1. Allow `*.js` files by removing it from `Blocked Attachments` in `Privacy + Security` settings for your environment from Power Pages Admin Center.
1. Pick a framework variant.
1. Pack and import each direct folder under the template family's `solutions/` directory in case-insensitive lexical unique-name order.
1. Import `seed-data/data.json` separately if the template family includes seed data.
1. Upload the SPA site from the variant's `website-code/` folder.
1. Open the site in Power Pages and complete any template-specific setup.

For prerequisites, seed-data notes, and manual install commands, see the README in each template folder.
All framework variants share the same supporting solutions and seed data.
Sibling solutions are independent; none may require another solution from the same template family.
