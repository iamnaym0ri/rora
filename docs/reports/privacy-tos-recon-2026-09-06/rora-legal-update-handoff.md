# Rora legal update implementation handoff

Prepared6 September2026 from branch `main` / HEAD `4fc7df4341654c78a2b336ce7a2770b28d92acd3` and the separate current working tree. Read [the factual report](rora-privacy-tos-recon.md), [machine inventory](rora-data-processing-inventory.json), [owner questions](#required-research-and-owner-inputs) and [final checkpoint](checkpoint-end.json) before implementing the later researched brief.

## Phase boundary

This phase produced audit artifacts only. Existing Terms/Privacy, application/runtime/config/schema/deployment files were not edited. Do not treat this handoff as authorization to repair/deploy or as replacement legal text. The next brief should specify approved language, operator facts, release scope and engineering/operations work. Preserve request/response contracts and unrelated functions unless explicitly required. Recheck applicable AGENTS instructions. Current age/auth/legal/landing work is pre-existing and belongs to concurrent work; do not reset or rebuild it as a cleanup step.

## Exact content, route and acceptance dependencies

| Location | Role / implementation consequence |
| --- | --- |
| [TermsOfService.jsx](../../../rora-frontend/src/pages/TermsOfService.jsx) | Authoritative current Terms content;14 sections/date2026-03-12; retain approved legal-reader integration |
| [PrivacyPolicy.jsx](../../../rora-frontend/src/pages/PrivacyPolicy.jsx) | Authoritative current Privacy content;12 sections/date2026-09-05; DOB additions are current dirty work, not older public variant |
| [Contact.jsx](../../../rora-frontend/src/pages/Contact.jsx) | Public business-domain contact and mailto/help destinations; verify owner-approved identity/contact |
| [LegalDocument.jsx](../../../rora-frontend/src/pages/legal/LegalDocument.jsx) | Shared legal rendering, section navigation and acceptance/status context; content schema and anchor IDs must remain coherent |
| [InfoPageFrame.jsx](../../../rora-frontend/src/pages/legal/InfoPageFrame.jsx), [InfoRouteHost.jsx](../../../rora-frontend/src/pages/legal/InfoRouteHost.jsx) | Public/direct versus authenticated overlay/return routing; test fresh external URL and in-app exit |
| [InfoLink.jsx](../../../rora-frontend/src/pages/legal/InfoLink.jsx), [infoNavigation.js](../../../rora-frontend/src/pages/legal/infoNavigation.js) | Legal/contact navigation state and origin/return behavior; update link uses consistently |
| [legal-document.css](../../../rora-frontend/src/pages/legal/legal-document.css) | Reader layout/accessibility/mobile handling; avoid unnecessary visual rewrite |
| [main.jsx](../../../rora-frontend/src/main.jsx) | /terms,/privacy,/contact registration and InfoRouteHost integration |
| [Register.jsx](../../../rora-frontend/src/pages/Register.jsx), [RegisterComplete.jsx](../../../rora-frontend/src/pages/RegisterComplete.jsx) | Password and OAuth final checkbox/links; current draft persistence includes token/code fields and prior accepted choice |
| [Auth.jsx](../../../rora-frontend/src/Auth.jsx), [LegalConsentOverlay.jsx](../../../rora-frontend/src/components/LegalConsentOverlay.jsx) | Existing-account legal-status and required-document interaction; legal routes bypass overlay to remain readable |
| [legalPolicy.js](../../../backend-logic/roraArch/contracts/legalPolicy.js) | Canonical required version/date contract; coordinate text/effective date, never silently increment both without approved scope |
| [legalConsentService.js](../../../backend-logic/roraArch/services/legalConsentService.js) | Authenticated status and current-version persistence; settings.legal latest-value stamping, no append-only history/hash |
| [authOnboardingService.js](../../../backend-logic/roraArch/services/authOnboardingService.js) | Signup/OAuth final validation and acceptance persistence; caught failures can let account creation continue |
| [signupCompleteProfileSchema.js](../../../backend-logic/roraArch/schemas/signupCompleteProfileSchema.js), [oauthCompleteProfileSchema.js](../../../backend-logic/roraArch/schemas/oauthCompleteProfileSchema.js) | Required DOB and acceptedTerms/acceptedPrivacy true schema contracts |
| [mainController.js](../../../backend-logic/roraArch/mainController.js) | Auth/legal/birthday routes and validator/middleware registration; preserve current service signatures |
| [settingsService.js](../../../backend-logic/roraArch/services/settingsService.js) | Service-owned legal settings and distinct recommendation/data preferences; generic settings patch should not forge acceptance |
| [birthdayPolicy.js](../../../backend-logic/roraArch/contracts/birthdayPolicy.js), [birthdayService.js](../../../backend-logic/roraArch/services/birthdayService.js) | Exact-date validation and null-only save; missing correction/global eligibility behavior is engineering, not policy copy |
| [sessionGuard.js](../../../backend-logic/roraArch/contracts/sessionGuard.js), [requireAuth.js](../../../backend-logic/middlewares/requireAuth.js) | Refresh birthdayRequired without disclosing date; auth gate not universal DOB/assent denial |
| [experienceContent.js](../../../rora-landing/src/lib/experienceContent.js) | Current landing legal/contact/app links and examples; coordinate with landing refinement owner, do not deploy unreviewed concurrent work |
| [waitlistRoute.js](../../../backend-logic/waitlistRoute.js) | Public pre-account collection separate from account signup; review waitlist notice/contact-use scope |


Frontend settings/help/footer and signup references must be re-searched for `/terms`, `/privacy`, `/contact`, `InfoLink`, `LEGAL_POLICY_VERSIONS` and equivalent constants at implementation time. Source may change after the audit. Keep historical policies/acceptance evidence if approved research requires them; do not replace old timestamps with new values merely to make status green.

The deployed public document baseline remains older than the current working reader/privacy/birthday changes. Publish against a chosen release, not an assumed union of all source branches. Recheck production body/date, backend required versions and feature enforcement after an authorized rollout. The original audit attempted a health fetch but did not independently recertify today’s backend SHA; prior product report’s SHA proof is dated evidence.

## Changes wording alone cannot perform

| Work package | Evidence / implementation boundary | Reviewable acceptance criteria for later work |
| --- | --- | --- |
| Private attachments/public creation images | F-01/F-11; messagingService upload/default bucket/local fallback; translation applyCreationVisuals; media contract/domain routes | Synthetic member/nonmember/revoked-member byte fetches prove desired authority; migration strategy for existing URLs/objects; explicit public identity-image notice if intentional |
| Request logging/operational redaction | F-02/F-18; server pinoHttp/shared logger; Observer context/redaction | Synthetic cookie/token/query and personal-text probes absent from actual configured log/provider payload; retention/access/historic sink plan documented |
| Learning/search/reset controls | F-03; verseService logFeedEvent/applyTasteSignalFromPostInteraction/searchSubmit; Main event/V2/daily stats | A matrix separately proves collection/calculation/use/display/existing-history behavior and background jobs for each toggle; avoid treating single UI state as complete opt-out |
| Deletion/retention/retries | F-04/F-05/F-14; accountDeletionService/model/manifest, live FK/trigger definitions, persona script, objects/queues/backups | Isolated failure/retry+dependency tests, byte/derived cleanup proof, job execution evidence and backup-restore erasure reconciliation; do not run mutating pgproof against production |
| Age scope/correction/rejected signup | F-06; exact DOB schema/current UI/backend and pre-age pending credentials | Approved age/guardian/DOB rationale, endpoint timing and existing-account gate; null-only correction alternative; safe rejected/pending retention behavior |
| Durable assent/versioning/change notice | F-08/F-16; latest settings/current stamping and caught persistence error | No required-evidence loss on failure; approved version/hash/history and notice/reacceptance/decline model; migrations only if later brief authorizes |
| Rights/copyright/incident/support process | F-09/F-15; contact/cases/appeals, scoped support grants | Assigned responsible roles, identity verification, request tracking, formats/scope and response process; export tool where needed; safe handling of nonuser/case evidence |
| Optional providers and vendor contracts | F-07/F-13/F-17/F-20; live AI routing and builder-view eligibility, local absence booleans, DB email log mode | Read-only deployed config/account confirmation and applicable contracts; source SDK presence must not activate a feature or create a policy guarantee |
| Public representations | F-19 and REP matrix; deployed landing no-algorithm, current suggestion/opt-out/owner/persona claims | Remove overbroad representations in approved release; verify source and public rendering; coordinate existing landing work |


## Tests and safe verification

Current tests to inspect and use narrowly after the approved change:

- `rora-frontend/tests/visual/legal-pages.spec.ts`: public/direct/overlay legal reader and layout/navigation behavior.
- `rora-frontend/tests/visual/signup-redesign.spec.ts` and `auth.spec.ts`: signup/OAuth links, checkbox, birthday and auth UI. Inspect fixtures, API intercepts and screenshot output paths first; use audit/disposable output rather than rewriting tracked baselines unless authorized.
- `backend-logic/tests/birthdayPolicy.test.mjs`: pure date/calendar/schema/session projection tests.
- `backend-logic/tests/birthdayCompletion.test.mjs`: mocked data/logger and isolated Express birthday completion tests; inspect any imports before execution.
- `backend-logic/tests/accountDeletionManifest.pgproof.mjs`: **not run in recon** because live pgproof suites may mutate; isolate database fixtures before using it.
- Existing translation, intelligence, moderation and resource contract suites can validate the relevant affected contract; avoid broad application boots, real provider calls, migrations or production signup/deletion actions.

Recon verification actually performed: explicit read-only SQL metadata/config/aggregate queries; anonymous public/local browser GETs; static parse success for1,730 files; five pure birthday/session assertions; installed request-serializer synthetic exposure check; saved-FK/manifest comparison; final JSON/reference/source-link/redaction/checkpoint validation. No claim of a passed application-wide build, lint, full auth flow, actual send, paid inference, private-object fetch or destructive lifecycle test is made. Run only the smallest realistic tests appropriate to later edits and approved isolated data.

## Required research and owner inputs

| Question | Needed next | Blocks |
| --- | --- | --- |
| Q-01 Who operates Rora legally, from what business location, and which public legal/privacy contact should be used? | Supply registered/person operator name, public business/service address where appropriate, and monitored mailbox owner; no personal location inferred. | Accurate drafting and publication |
| Q-02 Which markets are targeted/available, what audience/age is intended, and why retain exact DOB? | List intended/offered markets and exclusions; choose minimum age/guardian approach and exact-date versus eligibility rationale. | Accurate age/rights/market drafting and publication |
| Q-03 Which deployed provider accounts, regions, contracts and retention/training/tracking settings actually apply? | Read-only export/screenshot of per-service region and account setting names, applicable DPAs/contracts and options for AI, mail, media/calls/connectors; redact credentials. | Accurate vendor/transfer disclosures; some deployment choices |
| Q-04 What are the real backup, old-project, mailbox/download and log retention/erasure practices? | Owner-run inventory of copy category, host, responsible person, rotation period, deletion trigger, access and restore-erasure reconciliation; do not send user contents. | Accurate retention drafting and reliable deletion promises |
| Q-05 What is the intended behavior of learning/search/reset controls and private attachments? | Approve control semantics by collection/calculation/use/display/history dimension and public-vs-private byte policy; later isolated tests implement that decision. | Affected promises/publication if implementation is to be represented as corrected |
| Q-06 Who handles data requests, underage reports, incidents, moderation/copyright complaints and staff access? | Provide responsible role, identity-check workflow, response tracking, authorized staff/contractors and escalation/deletion/incident steps without case contents. | Accurate procedures/rights disclosures and publication |
| Q-07 What permissions should Rora and Verse owners have over member content, AI inputs/derivatives and community continuation? | Decide hosting/display/technical transformation, promotion/republication, AI input eligibility, post-exit license duration and ownership-transfer/shutdown expectations; legal research then reviews choices. | Substantive Terms drafting |
| Q-08 What are the commercial plans and contractual dispute/risk choices? | Confirm paid/donation/ads/subscription plans and backer promises; give counsel/researcher jurisdiction and dispute/liability preferences, without importing another service’s terms. | Commercial/dispute clauses; optional future features can remain out of scope |
| Q-09 Which release should the updated policies describe, and what is the material-change notice/acceptance plan? | Choose approved feature release and effective date, old-version archive, reacceptance/decline behavior and in-app/email notice responsibility. | Publication coordination |


Researchers should return a flow-to-purpose/legal-basis matrix based on verified markets/operator facts; recipient/transfer/retention requirements; age/children and optional-choice analysis; content-owner/member/AI/source-license choices; complaint/rights/incident procedures; and review of existing warranty/liability/termination/change provisions. Do not import another platform’s language as a ready-made answer. Do not assume legal “sale/sharing,” “anonymous,” “processor/controller,” biometric processing or automatic-decision status solely from technical labels.

The execution brief should distinguish approved Privacy edits, Terms edits, supporting notices, manual operations and engineering tasks. Supply exact effective dates/version IDs, supported languages, contact/entity facts, content-license/contract choices, release scope and acceptance/notification requirements. It should state any unresolved owner fact that prevents publication rather than filling it with a placeholder legal claim.

## Same-agent continuation checklist

1. Read the final checkpoint comparison and current git status; refresh material files changed since audit. Preserve concurrent auth/legal/landing work.
2. Read the researched brief and verified owner facts. Map each approved change to FL/DE/REC/R/UC/F/CLAIM/REP/OM IDs; keep unfixed behavior visible.
3. Implement the smallest cohesive approved change. Do not alter unrelated backend functions or contracts. Security/auth/moderation edits require fresh verification first.
4. Run targeted safe tests and document actual results under docs/reports. Prepare a concrete reviewable change before any final deployment/publication approval required by the next brief.
5. On authorized release, verify public rendered text/date/links, server required versions, signup/OAuth/existing-account acceptance and relevant feature behavior. Do not equate a successful frontend build with backend/schema deployment.
6. Report fixed, partially fixed, deferred and audit-mismatch items separately. Close a finding only with changed-file evidence and concrete verification.

The factual packet is complete at its stated observation/coverage boundaries. The remaining questions are assigned, not silently assumed. Await the researched legal execution brief before replacement drafting or product changes.
