# Proposed Squad team for Power Pages templates

Use one shared engineering team across template families, with domain advisors
activated when their expertise is needed. These are proposed responsibilities,
not an installed Squad configuration. Do not run every agent for every change.

## Shared team

| Member | Responsibilities |
| --- | --- |
| Human product owner / maintainer | Approve scope, business rules, access policies, target-environment operations, and releases. Retain accountability for final decisions. |
| Coordinator / Lead | Coordinate scope, task routing, dependencies, ownership, integration, and shared decisions. |
| Solution Architect | Define frontend/Dataverse contracts, component boundaries, reuse strategy, integrations, prerequisite dependencies, and upgrade compatibility. |
| UX / Frontend Engineer | Own user journeys, responsive design, accessible UI implementation, routing, forms, API integration, and local mock behavior. |
| Platform Engineer | Own Dataverse tables and relationships, exact API identifiers, Web API integration, Server Logic, cloud flows, supporting solutions, and seed data. |
| Access / Security Reviewer | Independently review authentication, web roles, table permissions, Web API exposure, Server Logic authorization, and cross-account isolation. |
| Accessibility Reviewer | Independently check keyboard navigation, focus management, screen-reader behavior, labels, validation errors, contrast, and responsive accessibility. |
| Quality Engineer | Own functional acceptance scenarios, automated tests, role matrices, live integration, mock/live parity, and regression checks. |
| Template ALM Engineer | Ensure templates are correctly packaged and configurable for customers to install in their own environments. Deliver approved Squad changes into this samples repository through the required validation, pull request, and release process. Own prerequisites, target bindings, installation and upgrade instructions, catalog metadata, and release preparation. |
| Template Standards Reviewer | Check approved common-component adoption, consistent feature behavior, repository template contracts, documented exceptions, cross-template drift, and appropriate telemetry for later feature analysis and insights. |

The shared team has nine specialist roles plus the human maintainer, with the
relevant domain advisor added as needed. These are persistent responsibilities,
not nine agents running on every task. Activate Architecture for new templates
or structural changes, Accessibility for UI changes, and Template ALM for packaging,
configuration, and release changes. Shared decision recording belongs to
coordination rather than a separate engineering role.

## Template standards review

Start with an approved standards checklist and component inventory. Do not assume
shared components already exist or treat proposed common features as mandatory.

| Area | Checks |
| --- | --- |
| Shared components | Reuse approved chatbot shells, site tours, navigation, notifications, and loading/error states where appropriate; flag unjustified duplication. |
| Consistent behavior | Follow agreed configuration, feature-flag, missing-configuration, onboarding, and fallback conventions. |
| Template contract | Check folder layout, manifest, supporting solutions, seed data, previews, and documentation against repository standards. |
| Intentional exceptions | Document justified domain-specific differences and keep optional features optional. Apply standards appropriate to SPA artifacts versus platform-provisioned catalogs. |
| Cross-template drift | Identify inconsistent implementations and recommend shared patterns without imposing unnecessary abstractions. |
| Feature telemetry | Verify that code instruments approved feature journeys and outcomes for later usage, adoption, failure, and funnel analysis. Check consistent event names, schemas, feature/template identifiers, and duplicate-event prevention against the agreed telemetry contract. |
| Telemetry privacy and configuration | Check approved consent and collection controls, environment-specific configuration, and exclusion of credentials, personal data, customer content, and sensitive identifiers. Verify disabled telemetry preserves feature behavior and collection failures follow approved error-handling conventions. |

The Solution Architect defines reuse strategy; engineering agents implement it;
the Template Standards Reviewer checks adoption. The reviewer does not replace
Accessibility, Access / Security, Quality, or Template ALM specialist checks.

For example, chatbot presentation and configuration handling can share a standard
while Partner Portal and Modern CSS Template retain different assistant
integrations. Site tours should follow approved conventions when included, not
be added to every template automatically.

The reviewer checks that required telemetry is actually present in code and that
events support the intended analysis, rather than merely checking that an SDK is
installed. Solution Architect defines the telemetry contract; implementation
engineers add instrumentation; Quality verifies event behavior; Access / Security
reviews privacy and data exposure. The human maintainer approves collection
policy. Do not assume a telemetry backend or shared instrumentation already exists.

## Implementation and review boundaries

UX / Frontend implements accessibility; Accessibility reviews it. Platform
implements permissions; Access / Security reviews them. Quality verifies
functional and business behavior; Template ALM verifies installability and update
behavior. Template Standards checks cross-template consistency. Human approval
remains required for policy, environment operations, and releases.

## Template ALM responsibilities

| Area | Responsibilities |
| --- | --- |
| Customer installation readiness | Ensure customers can install the template in their own environments using documented prerequisites, the correct installation order, solution import options, and website deployment steps. Verify in a clean target environment rather than relying on the Squad's development environment. |
| Environment-specific configuration | Identify and document required application dependencies, connection references, environment variables, site settings, flow and agent bindings, and role mappings. Keep source-environment credentials and private configuration out of shipped artifacts; make required customer configuration explicit. |
| Customer updates | Document upgrade steps, compatibility constraints, migration needs, and components not automatically removed by solution import or website upload. |
| Delivery to the samples repository | Integrate approved Squad output into the correct template family and framework folders, including supporting solutions, metadata, documentation, real previews, and seed data when applicable. Run required repository checks and submit changes through pull requests and maintainer approval; prepare approved releases when requested. |

Customer-environment deployment and delivery into the samples repository are
separate responsibilities. Updating repository artifacts does not itself deploy a
customer's website. Template ALM coordinates the final delivery of Squad changes,
but does not bypass human approval or replace implementation and specialist review.

## Template-specific domain advisors

The current `templates/manifest.json` lists 12 families: four SPA portals, two
domain-specific platform-provisioned templates, five starter layouts, and one
blank-page template. Six domain advisors cover the business-specific families.

| Advisor | Template family | Responsibilities |
| --- | --- | --- |
| Citizen services expert | 311 Portal | Define request classification, routing, service-area rules, status transitions, resident communications, and public/private information boundaries. |
| Accounts payable expert | Supplier Invoice Portal | Define invoice submission and approval rules, purchase-order matching, duplicate and partial invoices, rejection/resubmission, and audit expectations. |
| Partner relationship management expert | Partner Portal | Define onboarding, account affiliation, opportunity ownership, deal registration, partner hierarchy, invitations, and access lifecycle. |
| Customer service / case management expert | Modern CSS Template (`modern-css-template`) | Review personal-case ownership and lifecycle, customer-visible conversations and attachments, published external knowledge, intent-based handoff, and policies for autonomous replies and resolution. |
| Program administration expert | Program Registration | Assess eligibility, capacity, waitlists, registration windows, cancellations, and consent requirements. |
| Appointment operations expert | Schedule and Manage Meetings | Assess availability, resource capacity, time zones, cancellation/rescheduling, and double-booking rules. |

The current Program Registration and Schedule and Manage Meetings entries are
platform-provisioned catalogs, not checked-in website implementations. Their
advisors verify documented capabilities and identify customization needs; the
responsibilities above do not imply those features are already shipped.

Starter layouts and the blank-page template do not need a domain advisor until a
business scenario is selected.

Despite its name and fictional Field Services branding, Modern CSS Template is a
customer-support portal, not a CSS starter or a field-service scheduling template.
Its domain advisor must distinguish Dynamics accepting an email Send from delivery
or human review, and require explicit approval of Full automation policies.

## Domain advisor boundaries

Domain advisors own business vocabulary, proposed rules, personas, journeys,
exceptions, and realistic acceptance scenarios. They review whether implemented
behavior matches approved requirements.

They do not implement Dataverse configuration, grant permissions, or invent
organization-specific policy. Record approved rules separately from assumptions
and proposed defaults, with references where applicable. A human must approve
policy changes before implementation.

Preserve existing behavior unless a change is approved. For example, the Supplier
Invoice Portal displays over-invoicing; a domain advisor must not silently turn
that behavior into a submission prohibition.

## Conditional specialists

| Specialist | When needed |
| --- | --- |
| Copilot Studio / AI integration specialist | Configure or extend the Partner Portal's external assistant or Modern CSS Template's support assistant and optional document-verifier agent, including target bindings, publication, and authentication behavior. Coordinate Dynamics 365 Case Management Agent integration with the Platform Engineer and the customer service advisor. |
| Localization specialist | Add languages or review locale-specific content, formatting, and Dataverse language requirements. |

Power Pages AI summarization normally belongs to the Platform and UX / Frontend
Engineers, with Quality verifying behavior. It is distinct from Copilot Studio
integration.

## Working model

1. The human maintainer and relevant domain advisor agree on scope, business rules, and acceptance scenarios.
2. Solution Architect defines technical contracts and reuse strategy; Coordinator / Lead routes bounded tasks to the required specialists.
3. UX / Frontend and Platform Engineers implement changes against the agreed contracts and standards.
4. Access / Security reviews authorization; Accessibility reviews accessible behavior; Quality verifies functionality; the domain advisor reviews business correctness.
5. Template Standards checks common-feature adoption, repository contracts, and justified exceptions.
6. Template ALM verifies customer installation and configuration readiness, then delivers approved Squad artifacts into the samples repository through required checks and pull request review. Customer-environment deployment and releases require the appropriate human approval.

All template work must follow `CONTRIBUTING.md` and `templates/README.md`, including
family-level shared solutions, framework variant layout, manifest requirements,
and the distinction between repository artifacts and platform provisioning.

The release gate includes successful installation in a clean target environment
and the relevant real-user access matrix. A frontend build or manifest validation
alone is insufficient.
