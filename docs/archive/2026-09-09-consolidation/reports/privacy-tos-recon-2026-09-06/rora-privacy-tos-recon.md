# Rora Privacy / Terms factual reconnaissance

Phase 1 • 6 September 2026 • branch `main` • HEAD `4fc7df4341654c78a2b336ce7a2770b28d92acd3`

This packet is the factual foundation for later policy/legal research and an implementation brief. It does **not** draft replacement policies, decide applicable law, certify compliance, or repair/deploy the issues it identifies. All product, legal, runtime, schema and deployment files were left untouched by this audit. Supporting collection and validation scripts are confined to this directory.

## Start here

Rora collects more than account details and posts. Its current source processes pending signup credentials and verification data, exact birthdays in the new onboarding work, linked Verse personas and relationships, plaintext conversations, public and restricted media, event/search histories, inferred taste vectors and labels, moderation/support cases, and substantial operational telemetry. Some of this reaches external providers through AI, email, OAuth, media fetching or optional connectors. A self-hosted Supabase database does not remove the hosting/provider relationships.

The most consequential findings are public storage for Main DM attachments (F-01), authentication material potentially retained by the request logger (F-02), learning/search preferences that do not control every writer/history copy (F-03), and incomplete proof of deletion across database/object/log/backup/migration copies (F-04/F-05). The aesthetic naming path lacks an enforced public-post eligibility boundary, although actual private transmission was not observed (F-20). The exact-birthday/schema/frontend/backend/policy release states differ (F-06). AI and inferred data require much more explicit assessment than the current policies provide (F-07). The deployed landing has a broad no-algorithm claim contradicted by the ranking implementation (F-19).

The inventory accounts for **261 live relations, 2977 columns, 3 buckets, 32 distinct processing mechanisms, 25 technical recipients and 22 browser-storage families**. It names nested fields through 4753 static object shapes, while clearly marking unresolved spreads, arbitrary content and legacy/script reachability. Metadata existence is never treated as proof that a feature actively collects a field.

Use [the JSON inventory](rora-data-processing-inventory.json) for stable IDs and per-column/source-shape detail, [the implementation handoff](rora-legal-update-handoff.md) for the later execution agent, and the flow/retention/claim matrices below for human review. [Coverage reconciliation](coverage-reconciliation.json) records counts, candidates and exclusions.

## Checkpoint, methods and release boundaries

Audit start: `2026-09-06T04:40:19.645040+00:00`. The original [checkpoint](checkpoint-start.json) records the branch/HEAD, complete porcelain status and SHA256 values for 2,213 material files. There were 436 pre-existing status entries, including auth/birthday/legal work, landing source/assets/build outputs and reports. These changes belong to the existing work and were not reset, overwritten or rebuilt. The final [checkpoint comparison](checkpoint-end.json) and [verification record](packet-verification.json) state any concurrent differences precisely.

Evidence dimensions are separate in the JSON: implementation state (active/exposed, conditional/disabled, foundation, legacy, absent within scope), environment (dirty tree/HEAD/local runtime/production/provider configuration), strength (direct observation/traced implementation/documented intent/inference/unknown), and coverage (fully/partly traced/outside repo/excluded). A source assertion, a comment and a prior production report have different evidentiary weight. “Fully traced” for a flow means the mechanism’s inputs/authority/transformation/storage/recipients/lifecycle have been followed in source; it is not an end-to-end production test of every branch.

Read-only SQL used the already configured backend database connection, explicit `BEGIN READ ONLY`, bounded statements and rollback; no app was booted. [Metadata](database-metadata.json) includes schemas, all discovered columns/FKs/policies/triggers/routine identities/publications and bucket flags. [Runtime facts](runtime-facts.json) contain only selected nonsecret settings, aggregate job/AI/expiry counts and selected lifecycle function definitions. No user account/content rows, birthdays, message bodies, session values, object names or files were sampled. The September 3 [cutover closeout](../../../docs/reports/infrastructure/post-cutover-closeout-and-certification.md) documents OVH authority and the local env switch; that corroborates, but does not provider-certify, the connection’s production identity.

Fresh isolated browsers loaded public Terms, Privacy, landing and waitlist plus existing local legal/landing servers. Only GET/HEAD/OPTIONS were permitted; no signup, login, code, invitation, publishing, deletion, moderation, payment or paid AI call was submitted. Existing servers were not started/stopped. Browser artifacts retain host/resource/query-key/cookie-attribute/storage-key metadata, not HARs or values. XSRF-TOKEN was observed before login on api.rorasocial.com (Secure, readable, SameSite=None, path/, session lifetime). App/old landing/waitlist requested Google Fonts; the new local landing used local assets and a motion session key.

The prior September 5 product report ties public deployed SHA to this HEAD. Today’s public legal/browser content is directly observed, but the attempted health fetch was unsuccessful and today’s backend deployed SHA was not independently recertified. Exact-date schema existence is directly observed; current dirty birthday enforcement and redesigned legal/landing sources must not silently inherit the earlier deployed-SHA claim. Local frontend legal loads also contacted the production API anonymously; that does not establish a local backend or a new deployment.

Static AST extraction parsed 1,730 JS/TS files with zero parse failures; 4,753 object candidates are names/types/references only. The companion discovery index preserves source locators, with raw matching lines and generated-distribution duplicates removed. Python worker inputs/outputs were traced manually. Operational scripts, constants, views and SQL were followed beyond literal `.from` matches. Synthetic pure checks verified calendar-age boundaries and DOB omission from session payload; the installed request serializer preserved synthetic query/cookie/authorization markers. These are safe concrete verification, not proof of completed deletion or provider behavior.

## Current documents, dates and acceptance

**Concurrent-work refresh:** 11 baseline material files changed while this audit was running, all in landing source/tests/README or its report/evidence area. The current landing report and changed source components were re-read; no new network/persistence mechanism was found in those components, and the key access/AI/persona/suggestion representations above were rechecked. Static extraction and anonymous browser observations were refreshed. New screenshots and dist assets in git status belong to the concurrent landing work; this audit did not build them. Exact paths/hashes are in checkpoint-end.json.

Changed material paths: `docs/reports/assets/landing-refinement-2026-09-06/browser-verification.json`, `docs/reports/assets/landing-refinement-2026-09-06/accessibility-final.json`, `rora-landing/tests/visual/landing.spec.ts`, `docs/reports/rora-landing-refinement-2026-09-06.md`, `rora-landing/src/components/experience/Opening.jsx`, `rora-landing/src/components/experience/Connected.jsx`, `rora-landing/src/components/experience/Closing.jsx`, `rora-landing/src/components/experience/Aesthetic.jsx`, `rora-landing/src/components/experience/Primitives.jsx`, `rora-landing/src/components/experience/MakeSpace.jsx`, `rora-landing/README.md`.

| Variant | Source / route | Observed date/content | Release evidence |
| --- | --- | --- | --- |
| Working Terms | rora-frontend/src/pages/TermsOfService.jsx; /terms | 2026-03-12;14 sections; business-domain contact; new reader/navigation | E-terms/E-legalreport; dirty tree |
| Working Privacy | rora-frontend/src/pages/PrivacyPolicy.jsx; /privacy | 2026-09-05;12 sections; DOB/age additions; business-domain contact | E-privacy/E-birthdayreport; dirty tree |
| Committed Terms/Privacy | HEAD sources; extracted UTF8 snapshots | March12; old layout/contact; Privacy lacks DOB | HEAD hash and policy-claims.json |
| Production Terms/Privacy | https://rorasocial.com/terms and /privacy | 200; older rendered content/Privacy March12; historical contact redacted | E-browser; production-terms.txt/production-privacy.txt |
| Canonical versions | backend-logic/roraArch/contracts/legalPolicy.js | Terms2026-03-12; working Privacy2026-09-05; committed Privacy older | E-versions; source value != independent deployed server value |
| Public landing | https://landing.rorasocial.com | Old public design/copy incl no-algorithm/current-free/owner-control claims | E-browser; production-landing.txt |
| Current local landing | existing localhost:4177 | New three-recipe examples, public/unlisted/invite-only and scoped suggestion copy | E-browser/E-landingreport; local-landing.txt |
| Waitlist | https://join.rorasocial.com | Public200; required email/optional name, Instagram, reason | E-browser/E-waitlist; public-waitlist.txt |


Complete UTF8 content is preserved in [working Terms](terms-working_tree-extracted.txt), [committed Terms](terms-committed_head-extracted.txt), [working Privacy](privacy-working_tree-extracted.txt), [committed Privacy](privacy-committed_head-extracted.txt), [rendered production Terms](production-terms.txt) and [rendered production Privacy](production-privacy.txt). Only the historical personal-domain public contact has been replaced with a redaction marker. Dates and UI/status chrome are separately mapped; extracted clause text is not a proposed rewrite. There were no additional translated legal documents found in the source/route search.

The final signup/OAuth UI says **“I agree to the Terms of Service and Privacy Policy.”** It is one checkbox, initially false; a restored local draft can preserve a previous choice. Final schemas require `acceptedTerms === true` and `acceptedPrivacy === true`; the server stamps current versions/time in `rora_main_settings.settings.legal`. Exact fields: `acceptedTermsVersion`, `acceptedTermsAt`, `acceptedPrivacyVersion`, `acceptedPrivacyAt`. Settings classify legal values as service-owned. The current authenticated acceptance route uses server-current versions without preserving the client document hash/version as submitted evidence. Latest values replace old acceptance history. Account completion catches persistence failure and can continue, so durable evidence and account creation can diverge. Version comparison powers an in-app required-status flow, but `requireAuth` does not universally reject pending birthday or outdated assent. A link, privacy acknowledgment or Terms acceptance does not demonstrate a lawful basis of consent for all optional processing.

No universal append-only document/acceptance archive, comprehensive material-change delivery record, cookie-choice flow or guardian-permission workflow was established. The later release must coordinate source text, versions, links, notices, acceptance failure behavior and actual feature deployment.

## Systems, recipients and authority

Documented topology: Vercel-facing web surfaces; Railway backend/worker/private bridge processes; OVH self-hosted Supabase Postgres/Storage/service components reached over Tailscale; public media delivery through the Rora gateway/Cloudflare. The old managed Supabase project and retired WSL volumes are retention surfaces rather than current authority. Contracted regions, storage encryption, provider snapshots, staff locations and contracts remain unverified. No exact hidden operational/admin URL or credential is portable in this packet.

| System | Implementation state | Scope |
| --- | --- | --- |
| SYS-web Public frontends: rora-frontend, rora-landing, rora-waitlist | active/exposed; local and deployed differ | Public routes/auth/content/settings/example landing |
| SYS-api backend-logic and shared contracts | active/exposed | HTTP authority, content, auth and service orchestration |
| SYS-data Self-hosted Supabase stack on documented OVH plane | active/exposed | Public domain tables plus Supabase auth/storage/realtime/framework relations |
| SYS-workers Embedding/aesthetic/recommendation and retention workers | active with specific optional/foundation paths | Hosted inference, seed source imports, derived signals and lifecycle jobs |
| SYS-admin Administrative portal, moderation, control plane and Observer | active/exposed capabilities | Staff authority, cases, support grants, automated diagnosis and bounded operations |
| SYS-external Conditional external service processing | per-recipient state | Provider payloads, media fetching and optional connectors/calls |
| SYS-legacy Retained legacy recipes and migration systems | legacy with retained data | Retired/disabled recipes, migration_backup, old managed and stopped WSL copies |
| SYS-device Browser and in-process ephemeral state | active/exposed | Cookies/local/session/history, app maps, rate counters, request payloads |

| Recipient ID / technical recipient | What can reach it | Routing / enabled evidence | Location / retention |
| --- | --- | --- | --- |
| REC-public Public visitors | Public profiles/posts/works and public-bucket media | Public API/media references; a public object does not require membership; active/exposed | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-members Friends and authorized participants | Audience-filtered profiles, messages, content/media and activity | Relationship/thread/Verse/channel checks; prior downloads cannot be recalled; active/exposed | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-owners Verse owners/moderators | Scoped community content/member/config/moderation and support decisions | Capability and membership checks; no blanket ownership of member IP or private data; active/exposed | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-operator Rora operator/staff/service processes | Database/storage/logs/support/moderation and operational data; technical host/service-role access | Privileged sessions/tiers and host accounts; actual staff roster/manual practices unknown; active/exposed | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-ovh OVH-hosted self-managed Supabase | PostgreSQL rows, objects, indexes, jobs, backups and service telemetry | Server processing on documented OVH data plane over private bridge; documented active, DB metadata directly observed | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-railway Railway application/worker hosting | API plaintext, inference images/text, credentials in protected runtime, logs and service/network metadata | Backend, workers and private bridge hosting; documented active; worker ledger corroborates work | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-vercel Vercel frontend hosting | Visitor request/asset metadata and builds | Browser to app/landing/waitlist host; HTTP/browser observation and deployment evidence | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-cloudflare Cloudflare DNS/edge/media and operational API | Media bytes/cache references, visitor request/network metadata; infra metrics | Configured public media/CDN and monitoring; DNS alone does not prove every page is proxied; documented media topology; no dashboard check | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-tailscale Tailscale private networking | Service/device identity, connection/routing metadata; application bytes traverse tunnel | Private Railway/OVH networking; management API/collector; documented active topology | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-redis Redis runtime; hosting details require operator confirmation | rl:* counters may include raw email/IP/user/session; realtime pub/sub envelopes. Ranking/GIF caches are separately in process memory. | Backend rate limits/cache/realtime; local URL configured; no key/value scan; configured/source traced | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-resend Resend transactional email capability | Recipient/sender/subject/code/text/html and optional unread-count digests | api.resend.com/emails when selected configured sender; Live selected DB mode log; local key absent; deployed account needs confirmation | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-googleoauth Google sign-in | OAuth request/consent metadata; imported id/email/name/avatar | Optional browser/provider/backend exchange; profile/email scopes; source-exposed; provider console not inspected | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-discord Discord login/link | identify/email and optionally connections; profile/avatar | Optional OAuth and connector snapshot; source-exposed; deployed scopes unverified | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-googlefonts Google Fonts and font CDN | Browser IP, user-agent/referrer/request metadata | Direct fonts.googleapis.com/fonts.gstatic.com; Observed production app/landing/waitlist; current local landing self-hosts fonts | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-openai OpenAI inference API | Text Verse briefs and schemas; naming representative image URLs/captions; usage/output | Responses adapter store=false; DB-selected roles; Active routing and aggregate successful ledger calls observed | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-anthropic Anthropic inference API | Bounded credential-redacted operational/anomaly context and output/usage | Messages adapter; current Observer roles; Active routing and aggregate successful ledger calls observed | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-vision Google Cloud Vision SafeSearch | imageUri/fetched image and request metadata; likelihood results | Worker optional API; embed and moderation-queue failure handling differs; Capability; deployed worker key/actual calls not proved | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-embed Hosted Rora OpenCLIP embedding service | Text/images/URLs plus job/target identifiers and512dim vectors | Pretrained model inference inside hosted worker, not user device; Worker execution success observed | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-pexels Pexels API and image CDN | Import search/source IDs; photos/creator/license metadata; browser requests if direct | Seed import/source fetch and retained assets; Established source provenance; current volume unqueried | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-openverse Openverse adapter | Query, image/source/license/creator metadata | Server import adapter; Capability found; active import not proved | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-giphy Giphy API/media CDN | Search query/lang/rating/pagination; browser metadata on previews/media | Authenticated backend search proxy then direct media URLs; Capability, local key absent; authenticated production picker not exercised | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-remotecontent User-selected external content/link hosts | Request network metadata and fetched source/creator information | Browser, backend or worker depending path; arbitrary user-selected URLs; Conditional; exhaustive arbitrary future hosts cannot be enumerated | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-spotify Spotify optional connector | OAuth/profile/current and recent listening requests | Scopes user-read-currently-playing/user-read-recently-played; encrypted retained tokens; Local unconfigured; deployed enablement unknown | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-livekit Configured LiveKit endpoint | Audio/video/room/participant/session/network data if joined | Client/provider media with backend token/room/webhook calls; Local unconfigured; deployed enablement/Cloud vs selfhost unknown | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |
| REC-oldsupabase Old managed Supabase project | Frozen older DB/storage copies and project metadata | Historical production before OVH cutover; Legacy retained per dated report; not current primary | Not independently verified; vendor accounts/contracts and edge/log/backup settings needed |


Technical recipient labels are not legal “processor/controller/sale/sharing” conclusions. The actual provider ledger shows current routed successes for OpenAI translation (gpt-5.5-2026-04-23) and naming (gpt-5.4-nano-2026-03-17), and Anthropic Observer tiers (claude-haiku-4-5-20251001, claude-sonnet-5, claude-opus-5). These are saved runtime strings, not current vendor catalog recommendations. Other retained bake-off model groups are historical attempts, not additional active routing rules. All three translation/naming/Observer paths can carry user-linked information despite not generating authored posts. OpenAI adapter `store=false` does not establish provider no-training, zero retention or a particular region. No model weight training/fine-tuning loop was found; embedding inference, interest-profile updates and evaluation datasets are different operations.

The local backend allowlisted env presence check found AI and Redis configuration, but no local OAuth/Resend/Spotify/LiveKit/Vision/Giphy credentials. Live selected DB `email_sender_mode` is `log`, signup mode `public`. This evidence does not inspect the deployed worker/API environment, provider consoles or actual delivery. Therefore optional-service activity remains conditional, while actual retained AI/worker success has direct aggregate evidence.

| Data surface | Ordinary recipient/authority | Important limit |
| --- | --- | --- |
| Account secrets/exact DOB/internal links | Backend/auth/authorized operator; not normal public session/profile projection | Hashing/encryption of selected credentials does not anonymize a person or encrypt all content |
| Profiles/personas/relationship fields | Per-field audience and block/profile projection | Personas remain linked to main account internally; default public fields and counts matter |
| Main DM text | Thread participants; scoped platform moderation/service/operator paths | Plaintext on server; close/hide is not deletion |
| Main DM attachment bytes | Default public bucket or public local fallback | Possession of URL/reference can bypass member-only row access; F-01 |
| Channel Hub private attachments | Membership/channel/domain content authorization; private bucket | Short signed URL lifetime is not object deletion; revoke cannot recall downloads |
| Reader/Showcase public works | Public Verse AND public work; owner author/curator authority | Resources/creation identity images have independent publicity and lifecycle |
| Owner/community analytics | Scoped operational summaries/config/member decisions | A community owner is not blanket controller of all members’ messages or IP |
| Support grants | Owner-approved limited read capabilities/purpose/time | Config may contain authored text; grant expiry not recall; DB operator access separately privileged |
| Moderation cases/appeals/audits | Role/capability-limited platform or scoped owner review | Evidence/text/subject references can survive content removal and ID nulling |
| AI operational context | Bounded credential-redacted telemetry to routed provider | No general guarantee arbitrary strings/IDs cannot identify people |


## End-to-end processing traces

These 32 mechanisms are source-traced unless a saved runtime observation is explicitly attached. Each has stable field/container/recipient/control/retention links in the JSON. Public, restricted and internal payloads are not assumed to share the same projection.

```mermaid
flowchart LR
  Person[Visitor or account holder] --> Browser[Browser requests and local state]
  Browser --> API[Validated API and authority checks]
  API --> DB[(Postgres rows and JSON)]
  API --> Storage[(Public or private objects)]
  API --> Queues[Events and job queues]
  Queues --> Derived[Embeddings, taste and moderation]
  API --> Providers[Conditional OAuth, email and AI providers]
  Derived --> Providers
  DB --> Views[Audience-filtered API and realtime]
  Storage --> Delivery[Domain authorization or public media delivery]
  DB --> Copies[Logs, support evidence and backup copies]
```

### 1. FL-visitor — Anonymous app, landing and waitlist visits

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Person loads a public host; browser fetches HTML, assets, fonts and app session status. |
| Inputs and linkage | Request IP, user agent, path/query/referrer, response/error metadata; fonts/assets; local sample content and motion setting. |
| Conditions/default/authority | Before login; no form action performed in this audit. Local landing example text stays in React memory; motion persists in session storage. |
| Purpose/transformation/readers | Hosting/CDN serves pages. App initializes API/auth requests. Production Google Fonts requests expose browser network metadata; current local landing fonts are local. |
| Primary rows and other copies | Transient/browser/host systems; see nonrelational containers |
| Recipients/location | REC-vercel, REC-cloudflare, REC-railway, REC-googlefonts, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Host/CDN/request log duration unknown; local session motion lasts tab session. R-browser |
| Actual controls | UC-browser |
| Policy/Terms connection | Privacy collection/cookies/third-party media; distinguish passive visits from product event tracking. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-browser, E-landing, E-motion, E-server, E-infra.  |

### 2. FL-waitlist — Waitlist and pre-account interest collection

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Anonymous POST /waitlist from join.rorasocial.com. |
| Inputs and linkage | Required email; optional name, instagram_handle, reason; creation/status metadata; IP anti-abuse counters. |
| Conditions/default/authority | 3/IP/hour in process memory; validation and disposable-domain checks; no account, DOB or policy acceptance requirement in this endpoint. |
| Purpose/transformation/readers | Normalize email; insert waitlist_signups. Optional text may concern nonusers. Public page asks for early-access notification; no observed bulk marketing-send/unsubscribe implementation. |
| Primary rows and other copies | waitlist_signups |
| Recipients/location | REC-railway, REC-ovh, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | No row TTL or operating purge established; rate-counter memory prunes each10min after1h. R-unknown |
| Actual controls | UC-support |
| Policy/Terms connection | Missing purpose, optional fields, eligibility timing and later contact/use decision. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-waitlist, E-browser.  |

### 3. FL-signup — Pending email signup, verification and abandoned/rejected attempts

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Email signup start, verify, resend and final profile completion. |
| Inputs and linkage | email, password (transient), bcrypt password_hash, signup token/identifier, six-digit code (transient), SHA256 code hash, expires_at, attempts, verified_at, consumed_at; browser draft includes email, verificationCode, signupToken, username/displayName/backerKey/assent state. |
| Conditions/default/authority | Server starts pending record before birth-date check or assent. Local redesigned client validates DOB before start; API start accepts credentials alone.5/email/15min and10/IP/15min start limits. |
| Purpose/transformation/readers | Normalize email; bcrypt10; random codes; pending verification; final validation rejects invalid/under16 DOB; successful completion creates account. An age rejection does not eagerly erase prior pending credentials. |
| Primary rows and other copies | pending_signups, email_verification_codes, rora, oauth_identities |
| Recipients/location | REC-railway, REC-ovh, REC-redis, REC-resend, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Pending expiry30min; verification validity10min; expiry does not delete rows. Cleanup script exists, schedule not established; 73 expired pending and107 expired codes observed. R-auth, R-browser |
| Actual controls | UC-signup, UC-browser, UC-support |
| Policy/Terms connection | Privacy needs pre-account collection/failed attempts; age eligibility is not proof no child data enters. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-signup, E-authmodel, E-register, E-birthday, E-runtime, E-authcleanup. DB/log/provider/browser/migration copies have separate lives; local sender mode log means no email delivered from that selected configuration. |

### 4. FL-age — Exact birthday and age eligibility

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Password/OAuth final profile creation, or authenticated existing-user birthday completion. |
| Inputs and linkage | birthDate YYYY-MM-DD -> rora.birth_date SQL date; derived birthdayRequired flag; no exact DOB in normal session projection. |
| Conditions/default/authority | Required by current final schemas; >=16 UTC calendar check, year>=1900, valid date/no future. Existing value cannot be changed through null-only completion. |
| Purpose/transformation/readers | Validate and persist exact date, not just an eligibility boolean. Self-declared, no document/guardian verification. requireAuth refreshes missing-date flag but does not globally reject such requests; frontend provides gate. Live DB CHECK accepts NULL or1900+ dates at least16years before CURRENT_DATE; this is a write-time constraint, not absence-of-DOB rejection. |
| Primary rows and other copies | rora, session |
| Recipients/location | REC-railway, REC-ovh, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Account lifecycle and backups; exact-date correction requires support/implementation. R-unknown |
| Actual controls | UC-birthday, UC-accountdelete, UC-support |
| Policy/Terms connection | Local Privacy discloses DOB; production Privacy still old. Terms16/guardian wording must be reconciled with partial rollout and no guardian workflow. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-birthday, E-birthdayservice, E-sessionguard, E-guard, E-register, E-oauthui, E-synthetic, E-birthdayreport, E-views. Live schema proves birth_date exists, not deployment of current birthday enforcement. No actual dates were queried. |

### 5. FL-oauth — Google/Discord OAuth and account links

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | User selects provider login/signup/link then provider callback. |
| Inputs and linkage | Provider ID, email/verification, names/display name/avatar; provider and intent/state/trace; Discord connections only when granted; transient authorization code/access token; pending signup fields. |
| Conditions/default/authority | Google profile/email, Discord identify/email; connections scope for optional link snapshot. Existing-account/link safeguards and verified-email checks apply. Completion requires local birthday/assent schemas. |
| Purpose/transformation/readers | Normalize provider claims; persist oauth_identities/connector profile snapshots, establish pending or account session; transient tokens not equivalent to retained Spotify credentials. |
| Primary rows and other copies | oauth_identities, pending_signups, user_connectors, user_profiles, session |
| Recipients/location | REC-googleoauth, REC-discord, REC-railway, REC-ovh, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Identity links until unlink/account purge; pending expiry separate; provider independently retains account/activity. R-auth, R-browser |
| Actual controls | UC-oauth, UC-sessions, UC-browser, UC-accountdelete |
| Policy/Terms connection | Provider categories, imported data, linkability and unlink limitations need detail. |
| State/strength/coverage | active/exposed; traced implementation; partly traced |
| Evidence and limits | E-passport, E-signup, E-authmodel, E-oauthui. Source scopes traced; live provider app configuration and granted consents not inspected. |

### 6. FL-session — Login, session/device security, password reset and 2FA

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Login/logout, reset request/confirmation, password change, email 2FA, session list/revocation. |
| Inputs and linkage | Credential input; sid and JSON session (user id/email/username and auth flags), expiry; coarse browser/platform and network prefix; security code hash/attempt/expiry; XSRF token; IP/email keyed rate counters. |
| Conditions/default/authority | Reset response avoids account enumeration; password change requires current secret; own-session identity checks. Cookies and privileged cookies have distinct authorities. |
| Purpose/transformation/readers | bcrypt compare/hash; SHA256 verification codes; session validation/rotation/revoke. PostgreSQL session expiry30days rolling, pruner15min; session descriptor coarsens IP, while request logging can still retain full IP/headers. |
| Primary rows and other copies | session, email_verification_codes, rora, rora_main_settings |
| Recipients/location | REC-railway, REC-ovh, REC-redis, REC-resend, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Codes10min validation; other auth expiry rules field-specific. Sessions prune expiry; reset/2FA codes require cleanup. R-auth, R-session |
| Actual controls | UC-sessions, UC-security, UC-accountdelete, UC-browser |
| Policy/Terms connection | Security/session/cookie disclosure; no encryption-at-rest or E2EE claim follows from hashing passwords. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-server, E-security, E-sessionguard, E-ratelimit, E-email.  |

### 7. FL-profile — Main identity, Verse personas and social graph

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Register/edit profile, create persona, friend/block/restrict or display a profile. |
| Inputs and linkage | Account id/email/name; profiledata images/bio/display name; persona user_id/versetype/settings/slot and lifecycle; friendships/blocks/restricts; audience allowlist IDs. |
| Conditions/default/authority | Persona remains linked to account internally. Profile field settings and relationship-specific projection gates apply; owner/member role differs from platform access. |
| Purpose/transformation/readers | Project visible fields; main profile public default. Saved/friends-list default friends, linked accounts default public, connector activity self; public count fields; activity supports public/friends/specific/self. |
| Primary rows and other copies | rora, user_profiles, verse_sub_accounts, rora_main_settings, verse_user_settings, friends, user_blocks, friend_content_seen |
| Recipients/location | REC-ovh, REC-railway, REC-public, REC-members, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Until edited, removed, deactivated or account purge; caches, history, notifications and another person’s copies can remain. R-unknown |
| Actual controls | UC-profile, UC-block, UC-persona, UC-accountdelete |
| Policy/Terms connection | Explain personas versus anonymity, audience defaults, social links and nonuser mentions. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-identity, E-profiles, E-settings, E-verse.  |

### 8. FL-presence — Presence, activity, notifications and email digests

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Presence heartbeats, friendship/content/community actions, unread state and optional digest schedule. |
| Inputs and linkage | User/subaccount IDs, connection/last-seen timestamps, activities/actor/target IDs, notifications payload/deep links/read state; digest groups/counts. |
| Conditions/default/authority | Presence and activity audiences/settings; notification emission gates; digest enabled must be true, frequency and lastSentAt checked. |
| Purpose/transformation/readers | Create person-linked events, recipient inbox rows and realtime invalidations; digest reads event_type/created_at counts up to500, not raw message bodies. |
| Primary rows and other copies | user_presence, friend_activity_events, user_verse_activity_events, verse_activity_events, connector_activity, inbox_events, notifications, message_unread_signals, verse_chat_presence, verse_presence_traces |
| Recipients/location | REC-ovh, REC-railway, REC-redis, REC-members, REC-resend, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Unread doorbells30days daily runtime success; inbox script30days dismissed/archived and90days all; activity scripts distinct suggested TTLs. Digest schedule not proven. R-impression, R-inbox |
| Actual controls | UC-notifications, UC-profile, UC-block, UC-accountdelete |
| Policy/Terms connection | Usage/activity and email details missing; turning off an email does not erase source activity. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-digest, E-server, E-verse, E-settings, E-runtime. Presence should not be described as exact location or durable location tracking. |

### 9. FL-maincontent — Main posts, comments, shares, likes and saved items

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Publish/edit/view/react/save/delete Main content. |
| Inputs and linkage | Text, arbitrary user content envelope, files/GIFs, hashtags/mentions, author id, visibility, timestamps, reply/share/like/view relations, saves and boards. |
| Conditions/default/authority | Authenticated writers; visibility/profile/block/moderation projection gates; public can reach explicitly public surfaces. |
| Purpose/transformation/readers | Store plaintext text and media references; normalize moderation subjects; emit notifications/realtime; likes/views/saves also feed recommendation mechanisms. |
| Primary rows and other copies | rora_posts, rora_comments, rora_post_likes, rora_post_shares, rora_post_views, saved_content, verse_boards, verse_board_items |
| Recipients/location | REC-ovh, REC-railway, REC-public, REC-members, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Content deletion/soft flags and account manifest differ; attachments/moderation/saved metadata/history can outlive source row. R-unknown |
| Actual controls | UC-content, UC-profile, UC-block, UC-accountdelete |
| Policy/Terms connection | Content license, audiences, replies/reshare, nonuser subjects, retained copies and responsibility for rights. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-identity, E-verse, E-subjects, E-upload.  |

### 10. FL-mainmsg — Private Main conversations and groups

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Member starts/sends/edits/removes message or closes/leaves group thread. |
| Inputs and linkage | main_messages.body, sender_id/thread_id/reply/edit timestamps, attachments name/type/size/url/storageProvider/storageBucket/storageObjectKey, meta/GIF data; membership/unread/notification IDs. |
| Conditions/default/authority | Thread membership, blocks and DM policy gate API reads/writes; close/hide is not erase. Group membership loss prevents subsequent authorized reads, not copies already obtained. |
| Purpose/transformation/readers | Store plaintext messages. Fire-and-forget moderation receives body and media. Main attachment uploader writes raw bytes to default public rora-media; fallback writes publicly served uploads/main-messages files without a production-only prohibition. |
| Primary rows and other copies | main_messages, main_message_threads, main_message_participants, message_unread_signals, inbox_events, moderation_subject_state, moderation_media_jobs |
| Recipients/location | REC-ovh, REC-railway, REC-members, REC-operator, REC-vision, REC-cloudflare. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Owned-message/thread cleanup attempts referenced object deletion; account manifest deletes rows without this object helper; other recipients/local/provider/log copies separate. R-media |
| Actual controls | UC-messages, UC-block, UC-content, UC-accountdelete |
| Policy/Terms connection | Critical access discrepancy for attachments; describe actual automated/staff processing, no E2EE promise. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-messages, E-upload, E-server, E-subjects, E-mediareview, E-db, E-mediaauth, E-mediarouter. A public URL does not become member-authorized because its string was initially returned only to a member. No real attachment was fetched. |

### 11. FL-versemsg — Verse chat, DMs, Channel Hub and private attachments

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Join/chat/send/upload, request channel access, approve/deny member, delete message; legacy Verse DMs remain. |
| Inputs and linkage | Persona/account IDs, room/channel/thread, text/replies/reactions/pins/reads; files plus staged object key, receipt, size/hash/MIME and ownership IDs. |
| Conditions/default/authority | Verse membership and channel policies/public vs member/private channels; member moderation authority is scoped. Channel Hub attachment bucket private and domain content route reauthorizes. |
| Purpose/transformation/readers | Store plaintext messages and relations, moderation/notifications/realtime. Attachment staging receipts tie bytes to authorized send; cleanup worker has claim, retry and authorization checks. |
| Primary rows and other copies | verse_chat_messages, verse_chat_rooms, verse_chat_room_members, verse_chat_channels, verse_chat_memberships, verse_chat_channel_reads, verse_channel_access_requests, verse_channel_pins, dm_messages, dm_threads, dm_members, channel_hub_attachment_stages, channel_hub_send_receipts, channel_hub_message_attachments |
| Recipients/location | REC-ovh, REC-railway, REC-members, REC-owners, REC-operator, REC-vision. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Private short signed URLs: default120sec clamp30..300; staged/failed cleanup workflow. Row lifecycles and byte lifecycle differ; live cleanup cadence not independently proved. R-media |
| Actual controls | UC-messages, UC-block, UC-content, UC-persona, UC-accountdelete |
| Policy/Terms connection | Distinguish scoped owners/moderators from platform staff; members may retain received copies. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-verse, E-subjects, E-mediareview, E-resource, E-realtime, E-privateattach. Access revocation prevents future authorized fetches; does not recall downloads. Legacy dm_* remains in primary and migration schemas. |

### 12. FL-creation — Create a Verse with a text brief and images

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Authenticated multipart /verses/generate. |
| Inputs and linkage | name,slug,privacy,description; heroImage/backgroundImage/searchImage and crop position; actor id; AI plan recipe/structure/framing/overrides; resources/config/ledger IDs. |
| Conditions/default/authority | 10/user/hour, input schema, slug availability and identity text moderation before model calls; current three recipes Channel Hub/Reader/Showcase. |
| Purpose/transformation/readers | Planner sends bounded text description and fixed choice-space/schema to current routed OpenAI roles. Validated plan provisions Verse/config and owner identity/scaffold. Images are applied afterward as public resources even if Verse privacy is restricted; they are not planner image inputs in this path. |
| Primary rows and other copies | verses, verse_recipe_instances, verse_configs, verse_config_revisions, verse_resources, verse_resource_links, verse_sub_accounts, intelligence_runs, intelligence_calls, intelligence_call_valuations |
| Recipients/location | REC-ovh, REC-railway, REC-openai, REC-cloudflare, REC-public, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Config/revisions/resources/ledgers persist; failed apply/seed can trigger discard, not demonstrated full byte purge. R-ledger |
| Actual controls | UC-verseowner, UC-content, UC-accountdelete |
| Policy/Terms connection | AI input/output use, image publicity, ownership and generated scaffolding, availability/error behavior. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-translation, E-planner, E-provider, E-runtime, E-resourceservice, E-ledger. No paid call or publishing performed. Provider account retention/training unverified. Identity text moderation is evidenced; universal image moderation at creation is not established. |

### 13. FL-publishing — Reader/Showcase works and public profile publications

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Owner authors/curates/publishes works, member comments/interacts, public reads/share links. |
| Inputs and linkage | Typed rora_posts.metadata.reader/showcase fields, title/body/statement, medium/year/credits/series/cover resource, tags/visibility, curator author IDs; publications/comments/likes/shares. |
| Conditions/default/authority | Recipe owner authority for authoring/curation. Public read requires both public Verse and public work; direct resource authority evaluated separately. |
| Purpose/transformation/readers | Store authored content, cover resources and publication projections; moderation suppression affects returned content. Reader/Showcase are current creatable; old recipes retain tables/instances. |
| Primary rows and other copies | rora_posts, profile_verse_publications, profile_verse_comments, profile_verse_likes, profile_verse_shares, verse_resources |
| Recipients/location | REC-ovh, REC-railway, REC-public, REC-members, REC-owners, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Work soft/hard removal and Verse lifecycle separate from byte deletion and user snapshots/shares. R-unknown |
| Actual controls | UC-content, UC-verseowner, UC-accountdelete |
| Policy/Terms connection | Verse owner does not acquire every member’s copyright/data rights. Publication licenses, attribution and republication require owner/legal decisions. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-verse, E-resourceservice, E-translation, E-db, E-reader, E-showcase.  |

### 14. FL-ownership — Verse access, invitations/referrals and owner lifecycle

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Invite/share/referral conversion/join/leave/remove, ownership transfer, archive/restore/reroll/discard. |
| Inputs and linkage | Owner/member/subaccount IDs, public/unlisted/invite-only visibility, invite/referral token/expiry/use count, join request text/status/decision actor, transfer/dormancy/config/audit history. |
| Conditions/default/authority | Capability and membership gates; unlisted means discovery restriction, not necessarily confidentiality. Invite-only content has membership checks; public discovery/media may retain separate surfaces. |
| Purpose/transformation/readers | Record memberships, conversion attribution and decisions; owner manages community/config/invites/moderation, transfer requires explicit recipient workflow. Archive/dormancy hide/freeze but retain data. |
| Primary rows and other copies | verses, verse_memberships, verse_invites, verse_join_requests, verse_referrals, verse_referral_conversions, verse_ownership_transfer_requests, verse_dormancy_records, verse_owner_audit_events, verse_audit_events, verse_setup_tasks |
| Recipients/location | REC-ovh, REC-railway, REC-members, REC-owners, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Leaving/deactivation not full account or content erasure. Deleted owner can leave dormant ownerless Verse in force path. Referral/transfer/audit TTL not established. R-unknown |
| Actual controls | UC-verseowner, UC-persona, UC-accountdelete, UC-block |
| Policy/Terms connection | Terms need distinct community authority, owner continuity, removal/transfer and shutdown rules; invitees/nonusers may be represented. |
| State/strength/coverage | active/exposed; traced implementation; partly traced |
| Evidence and limits | E-verse, E-delete, E-runtime. Exact invitation/referral field limits remain in source shapes/columns; no production invite or membership exercise performed. |

### 15. FL-media — Object media, resource delivery, originals and CDN caches

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Upload content/profile/resources; retrieve/download/import/display a media reference. |
| Inputs and linkage | Raw file bytes (including embedded metadata), original filename/MIME/size/hash/dimensions, object keys, resource title/description/metadata, public/signed/domain references and crop coordinates. |
| Conditions/default/authority | Multer permitted MIME/size differs by route;3 bucket metadata observed. Public references stateless signed pointers are not expiring private authorization; private content route checks authority. |
| Purpose/transformation/readers | Storage writes raw buffer; dimension/crop presentation does not establish EXIF stripping. Some frontend crop/export paths can reencode specific avatars; no universal original sanitizer. Media gateway/CDN proxies known object references; external URLs can still fetch directly. |
| Primary rows and other copies | verse_resources, verse_resource_links, storage.objects |
| Recipients/location | REC-ovh, REC-railway, REC-cloudflare, REC-public, REC-members, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Public bytes/CDN/browser downloads can outlive row visibility; resource deletion helper exists but soft resource deletion does not establish its invocation. Private resource sign default120sec clamp30..600. R-media |
| Actual controls | UC-content, UC-profile, UC-verseowner, UC-accountdelete |
| Policy/Terms connection | Explain originals, public file scope, no universal metadata removal or recall guarantee. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-upload, E-multer, E-resource, E-resourceservice, E-messages, E-db, E-infra, E-mediaauth, E-mediarouter. No actual file bodies or object names were listed. Physical replica/snapshot retention outside repo. |

### 16. FL-hubsignals — Main Verse recommendation event collection and V2 taste profiles

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Client exposure/action event; joins/leaves; background daily statistics and ranked discovery. |
| Inputs and linkage | event_type impression/click/enter/join/dismiss/undismiss/like/unlike/dwell/return; user_id/verse_id/time; context passthrough; candidateId/verseInstance/recommendationTraits; stats/tag weights/taste profiles/checkpoints. |
| Conditions/default/authority | allowPersonalization false prevents selected personalized writes/trait enrichment, not insertion of raw user-linked hub event. V2 taste/co-occurrence/use* switches gate distinct writes/reads. |
| Purpose/transformation/readers | Enrich context with recommendation traits; aggregate counts/co-occurrence and weighted tags; derive rank/explanations/taste projections. Trait snapshot can survive source Verse removal. Daily co-occurrence script reads raw histories without user-setting lookup. |
| Primary rows and other copies | verse_hub_events, verse_user_verse_stats, verse_user_tag_weights, verse_user_taste_profiles, verse_user_taste_checkpoints, verse_global_stats_daily, verse_pair_stats_daily, verse_dismissed_suggestions, verse_likes |
| Recipients/location | REC-ovh, REC-railway, REC-redis, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Raw hub event TTL not established. Checkpoint retain_until730days and daily cleanup runtime success. Opt-out deletes selected taste projections/checkpoints and invalidates cache, not all raw events. R-taste |
| Actual controls | UC-recommendations, UC-accountdelete |
| Policy/Terms connection | Policy profiling/derived interests/choice granularity missing; not anonymous merely because a later count is aggregate. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-events, E-recs, E-daily, E-settings, E-runtime. Background computations can reuse retained histories. Confirm desired collection versus use semantics before policy promises. |

### 17. FL-aesthetic — Aesthetic events, searches, taste vectors and tracker labels

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Browse/interact/search in aesthetics; refresh tracker; disable tracking/save-search-history or reset taste. |
| Inputs and linkage | Feed impression/view/click/open/dwell/like/comment/save/search events; user/subaccount IDs; query,seedText,seedTags;512dim taste_emb/keywords, tracker core/lately/evolution/distinctiveness/population comparisons; timestamps/timezone/resetAt. |
| Conditions/default/authority | Separate controls have separate consumers. taste.tracking gates selected tracker recent-event reads; logFeedEvent/applyTasteSignalFromPostInteraction still update profiles. discovery.saveSearchHistory false omits named history row but searchSubmit still logs query in feed meta and updates taste. |
| Purpose/transformation/readers | Combine post/seed features and signals into linked semantic taste profiles; infer aesthetic labels and rank content. resetAt bounds selected calculations, not historical deletion or necessarily all existing-vector use. |
| Primary rows and other copies | verse_feed_events, verse_feed_impressions, verse_search_history, verse_feed_user_profiles, verse_tracker_snapshots, verse_user_settings, verse_sub_accounts, verse_classification_tripwire, verse_feed_score_tripwire, verse_explore_engagement_tripwire, verse_taste_update_tripwire, verse_tracker_tripwire |
| Recipients/location | REC-ovh, REC-railway, REC-embed, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Impressions30days cleanup; tripwires60days weekly configured; raw feed event/search/vector/snapshot duration not generally enforced. R-impression, R-taste, R-browser |
| Actual controls | UC-aesthetic, UC-search, UC-accountdelete |
| Policy/Terms connection | High priority choice mismatch and missing inferred data disclosure. Sensitive interests may be revealed by content/labels; no demonstrated sensitive-category classifier or biometric identification. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-verse, E-versemodel, E-embed, E-server. No claim that every switch is broken: current tracker read gates exist. Specific independent writers and query copies are the discrepancy. |

### 18. FL-signals — Self-Verse signal and feature foundations; retained legacy recipes

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Supported generic interactions from current/legacy recipe machinery; queue/feature workers; retained historical recipe records. |
| Inputs and linkage | viewer/account/subaccount, role, event/target types/IDs, weight/value/dwell/duration/session; allowlisted meta lane/tag/promptKey/mediaType/source; target vectors, stats, cluster IDs and interest profile. |
| Conditions/default/authority | Rollout and recipe gates differ. Discovery Loop is default-off in examined source; existing instances and data are not absent. Report safety signals do not update taste; hide can contribute negative taste. |
| Purpose/transformation/readers | Normalize target identity; derive features, counters/weighted interest profiles; cluster media; maintain queue retries. Legacy Hearth/Open Hours/Atlas/Discovery Loop have prompts/responses/streaks/runs and schedules. |
| Primary rows and other copies | self_verse_signal_events, self_verse_target_feature_jobs, self_verse_target_features, self_verse_interest_profiles, self_verse_target_signal_stats, self_verse_media_clusters, verse_hearth_drops, verse_hearth_pins, verse_open_hours_featured_responses, verse_open_hours_streaks, verse_prompt_responses, verse_prompt_response_reactions, verse_prompts, verse_cadences, verse_cadence_runs, verse_ambient_state |
| Recipients/location | REC-ovh, REC-railway, REC-embed, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Job/feature retention varies; no universal TTL established. Source removal handlers/cascades exist but delayed job races were not exercised. R-unknown |
| Actual controls | UC-aesthetic, UC-content, UC-persona, UC-accountdelete |
| Policy/Terms connection | Include retained legacy data and recommendation foundations without calling every stored recipe newly available. |
| State/strength/coverage | legacy with retained data; active and foundation paths distinguished in narrative; traced implementation; partly traced |
| Evidence and limits | E-verse, E-embed, E-db, E-runtime, E-selfsignal, E-selfschema.  |

### 19. FL-embedding — Embedding worker inference and feature queues

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Content ingestion queues, text/image embedding endpoint, scheduled embed processing and stale-job retry. |
| Inputs and linkage | Post/seed image URLs, images fetched as bytes, caption/tags/text; linked post/seed/job/persona IDs,512dim L2normalized vectors, safety output/error and worker telemetry. |
| Conditions/default/authority | Worker/service auth and configured origins; local OpenCLIP ViT-B-32 pretrained laion2b_s34b_b79k model. Railway worker hosting still means external infrastructure processing. |
| Purpose/transformation/readers | Fetch URLs then infer embeddings; upsert post/seed feature stores and profile consumers. Optional Google Vision SafeSearch sends imageUri. Vision failure returns empty result in embed path; explicit media-review path handles skips/retries separately. |
| Primary rows and other copies | verse_embedding_jobs, verse_seed_embedding_jobs, verse_feed_post_features, verse_seed_asset_features, verse_aesthetics_seed, verse_seed_assets, moderation_subject_state, platform_process_runs |
| Recipients/location | REC-embed, REC-railway, REC-ovh, REC-vision, REC-remotecontent, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Job completion is not byte/vector erasure; feature lifespan tracks source handling imperfectly; worker execution success observed, provider key not verified in deployed worker. R-unknown |
| Actual controls | UC-content, UC-aesthetic, UC-accountdelete |
| Policy/Terms connection | Inference versus training distinction; remote image fetch and safety provider disclosure; no actual fine-tune/training loop found. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-embed, E-runtime, E-mediareview. Do not describe hosted embeddings as on-device or anonymous. Actual Vision activation requires worker provider setting confirmation. |

### 20. FL-seed — Imported seed assets, Pexels/Openverse and emergent aesthetic naming

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Operator/worker imports licensed seed material; builder discovers clusters and requests aesthetic name/label. |
| Inputs and linkage | Source platform/id/URL/photographer/license/attribution metadata, caption/tags/images, moderation/dedupe/embedding; cluster representative/sample_sources captions and identifiers, naming outputs/centroids. |
| Conditions/default/authority | Pexels established source/import history; Openverse adapter presence is capability, not proved active provider account. Naming uses routed OpenAI fast; confirmed historical/current ledger successes. |
| Purpose/transformation/readers | Live verse_builder_feature_sources unions embedded posts and approved processed seed assets. The post branch joins rora_posts and projects text_content/media URLs with no visibility or moderation filter (moderation_status is literal approved). Builder SQL filters verse/time/vector/canonical eligibility, not post visibility. Naming selects representative image plus up to10 captions and5 nearest canonical names/similarities with optional clusterSize; current service invokes the routed provider using imageUrlPart+textPart. Local deterministic fallback keeps discovery running if naming fails. It stores representative_source and up to50 sample_sources including captions/IDs/URLs. |
| Primary rows and other copies | verse_seed_assets, verse_seed_asset_features, verse_seed_asset_events, verse_seed_fetch_state, verse_seed_embedding_jobs, verse_aesthetics_seed, verse_aesthetic_builder_runs, verse_builder_feature_sources, verse_canonical_similarity_snapshots, verse_resource_import_runs, intelligence_runs, intelligence_calls |
| Recipients/location | REC-pexels, REC-openverse, REC-remotecontent, REC-openai, REC-embed, REC-ovh, REC-railway, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Imported bytes/attribution/derived labels and sample metadata retained; licensing/deletion/backup lifecycle needs operator policy. R-ledger |
| Actual controls | UC-content, UC-support, UC-accountdelete |
| Policy/Terms connection | Third-party content rights and AI naming input/derived labels; do not promise only public user content reaches naming without source-view eligibility verification. |
| State/strength/coverage | active/exposed; traced implementation; partly traced |
| Evidence and limits | E-provider, E-embed, E-runtime, E-db, E-views, E-builder, E-naming. No actual private post/media/caption or provider prompt was read. Restricted-post eligibility is a conditional lineage finding, not proof of an actual private-content transmission; depends on the post having eligible features and clustering/naming execution. |

### 21. FL-moderation — Reports, automated moderation, human decisions and appeals

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Content/profile write hooks; user report; classifier/media review; owner/platform review and appeal submission. |
| Inputs and linkage | Subject type/id/author linkage, text/media payload, metadata_snapshot; reporter id/reason/details/evidence; scores/reasons/policy version/visibility state; sanctions, notes, appeal statement/events. |
| Conditions/default/authority | Auth/rate/subject access gates; platform roles and Verse owner scopes differ. Private DMs are normalizable by platform moderation. Some bans not appeal-eligible in requireAuth response; appeal rules not universally available. |
| Purpose/transformation/readers | Local patterns and active policy evaluate text; Vision optional for images; decisions can flag/quarantine/remove and affect read filters; reviewers can restore/override. Automated Verse review reads scoped content, emits reports; infrastructure Observer is separate. |
| Primary rows and other copies | content_reports, moderation_subject_state, moderation_events, moderation_media_jobs, moderation_policy_versions, verse_moderation_reports, verse_moderation_actions, user_case_notes, appeal_submissions, appeal_events |
| Recipients/location | REC-ovh, REC-railway, REC-owners, REC-operator, REC-vision. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Account manifest nulls selected actor/reporter references; text/subject IDs/JSON/audit and appealed evidence can remain. No general moderation retention limit established. R-audit |
| Actual controls | UC-report, UC-appeal, UC-block, UC-accountdelete |
| Policy/Terms connection | Meaningful automated moderation and human access details, reports about nonusers, complaints/appeal limits, retention exceptions. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-subjects, E-reports, E-moderation, E-appeals, E-mediareview, E-guard. Policy/classifier presence does not establish complete detection or perfect security. No report or enforcement action was submitted. |

### 22. FL-support — Bug reports, feedback and scoped owner support grants

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | User sends bug/feedback; Verse owner requests or approves scoped support access; staff reviews/responds. |
| Inputs and linkage | title/description/category/severity, page/environment/browser/context/attachments where supplied; reporter/assignee IDs; comments/internal notes; support purpose, capability set, expiry/revocation/access events. |
| Conditions/default/authority | Staff tier/scope checks; owner grant purpose>=12 chars and bounded1hour..7days. Grant adapters offer selected summary/config/resource metadata/binding-state reads, not a universal private-message entitlement. |
| Purpose/transformation/readers | Classify/routable support cases, track statuses and responses; config metadata can itself contain authored text. Platform service-role/host operators remain technically privileged independently of owner-facing grant UI. |
| Primary rows and other copies | bug_reports, bug_report_comments, bug_report_events, feedback_submissions, feedback_responses, verse_support_requests, verse_support_request_capabilities, verse_support_grants, verse_support_grant_capabilities, verse_support_access_events, rora_support_service_policies |
| Recipients/location | REC-ovh, REC-railway, REC-operator, REC-owners. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | No blanket TTL; internal notes/attachments and mailbox copies need manual retention inventory. Grant expiry stops authorized future reads, not prior staff copies. R-audit |
| Actual controls | UC-support, UC-supportgrant, UC-accountdelete |
| Policy/Terms connection | Support/rights distinction, nonuser details, staff access and retention disclosure. |
| State/strength/coverage | active/exposed; traced implementation; partly traced |
| Evidence and limits | E-bugs, E-feedback, E-controlplane, E-db, E-supportreads. Manual mailbox downloads, recipient staff roster and export practices outside repo. |

### 23. FL-observer — Operational telemetry, Observer diagnosis and AI advice

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Request/client error reporting, worker completion, probes/rollups and Observer scheduled diagnosis. |
| Inputs and linkage | System/source/run IDs, state/timings/counts/error reason/fingerprint, anomaly history/dependencies, redacted observations/correlation, allowed operation IDs; client error route/stack/component/browser envelope; analyses/recommendations/reports. |
| Conditions/default/authority | Privileged read/scope routes; bounded context. Claimed versePrivateContentIncluded:false in context describes construction intent, not a universal no-personal-data sanitizer. |
| Purpose/transformation/readers | Collect structured evidence; redact credential keys/patterns, truncate; send tier-specific context to Anthropic current routes. Strings/IDs/reasons may still identify people or contain accidental personal text. Output is nonexecutable advice; independent control-plane authority/step-up governs operations. |
| Primary rows and other copies | platform_observations, platform_observer_runs, platform_observer_reports, platform_observer_state, platform_analyses, platform_anomalies, platform_recommendations, platform_client_errors, platform_process_runs, platform_probe_observations, platform_heartbeats, platform_incidents, platform_incident_events, verse_operational_events, verse_operational_rollups |
| Recipients/location | REC-ovh, REC-railway, REC-anthropic, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Observer configs30d observations,90d runs,180d analyses/reports,365d anomaly/recommendation; cleanup machinery exists, exact per-table running enforcement not all measured. Hosting logs separate. R-observer |
| Actual controls | UC-support, UC-accountdelete |
| Policy/Terms connection | Missing operational AI and diagnostic transfer/retention disclosures; no direct chat-history feed found in this context builder. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-observer, E-observerredact, E-observerai, E-observerretention, E-runtime, E-server, E-opretention. Provider output guard cannot ensure prompt contains no personal data. Provider regions/retention/training options unknown. |

### 24. FL-aicost — AI routing, retries, evaluations and accounting

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Any translation/naming/Observer call; operator pricing/routing activation; explicit evaluation scripts. |
| Inputs and linkage | Invocation workload/callRole/instructions/content/schema/budget; provider/model/revision; request attempt, run/user/Verse IDs where supplied, usage/cache/reasoning tokens/timing/status/error/cost valuation and retain_until. |
| Conditions/default/authority | DB routing selects provider per role; missing route/provider refuses. Bounded retries remain within resolved execution policy; no unobserved cross-provider fallback is assumed. |
| Purpose/transformation/readers | OpenAI Responses request sets store=false; Anthropic Messages adapter; optional identifiers only if supplied. Ledger records usage not full raw prompts as accounting fields; facade can debug-log prompts under explicit opt-in. Evals/corpora are operational artifacts and not evidence of model weight training. |
| Primary rows and other copies | intelligence_runs, intelligence_calls, intelligence_call_valuations, intelligence_accounting_gaps, intelligence_pricing_rates, intelligence_pricing_revisions, intelligence_routing_revisions, intelligence_routing_rules |
| Recipients/location | REC-openai, REC-anthropic, REC-ovh, REC-railway, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | retain_until present;0 expired calls observed, not proof of purge because deployment recent. Billing/eval/provider retention separate and unverified. R-ledger |
| Actual controls | UC-verseowner, UC-support, UC-accountdelete |
| Policy/Terms connection | AI vendors, purposes and accounting; store=false does not establish no-training or zero provider retention. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-intelligence, E-ledger, E-openai, E-anthropic, E-provider, E-runtime, E-aimigration, E-naming. No paid calls were triggered; actual destinations established using aggregate ledger groups only. |

### 25. FL-connectors — Optional Spotify and linked external activity

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | User authorizes connector; backend fetch/refresh/poll; unlink/disconnect. |
| Inputs and linkage | Spotify account/display/profile snapshot, current/recent track/activity; scopes, AES256GCM access_token_enc/refresh_token_enc/expires_at/status; transient plaintext OAuth token. |
| Conditions/default/authority | Spotify client/secret/key configuration required; scopes user-read-currently-playing user-read-recently-played. Local backend env has no Spotify config; deployed activation unknown. |
| Purpose/transformation/readers | Store encrypted tokens; fetch me/activity; project according to profile/activity privacy. Disconnect clears token fields/status but does not establish provider-side revocation or erasure of historical connector_activity. |
| Primary rows and other copies | user_connectors, connector_activity, user_profiles |
| Recipients/location | REC-spotify, REC-discord, REC-railway, REC-ovh, REC-operator, REC-members. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Tokens until disconnect/expiry-refresh/account purge; historical activity separate; provider lifetime independent. R-inbox |
| Actual controls | UC-oauth, UC-profile, UC-accountdelete |
| Policy/Terms connection | Optional scopes, listening interests, visibility, token handling and disconnect limitations. |
| State/strength/coverage | configured capability; deployed enablement unknown; traced implementation; partly traced |
| Evidence and limits | E-spotify, E-passport, E-profiles, E-synthetic.  |

### 26. FL-calls — Voice/video LiveKit capability and signaling records

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Authorized thread participant creates/joins/ends call; provider webhook reconciles state. |
| Inputs and linkage | scope, thread/session/participant user or persona IDs, deterministic room name, join token/grants, call state/events/webhook IDs and timing; audio/video/network metadata if provider joined. |
| Conditions/default/authority | LIVEKIT_URL/key/secret all required; readiness gate prevents unconfigured call start. Local env absent; live provider account/host not inspected. |
| Purpose/transformation/readers | Backend issues room token; provider carries media; DB call_events/participants/sessions persist. No recording/transcription pipeline found in inspected call service/UI paths. |
| Primary rows and other copies | call_sessions, call_participants, call_events, call_webhook_events |
| Recipients/location | REC-livekit, REC-railway, REC-ovh, REC-members, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Call end attempts room delete; failure logged; record retention and provider media/signaling retention unknown. R-unknown |
| Actual controls | UC-messages, UC-sessions, UC-accountdelete |
| Policy/Terms connection | Terms already mentions calls; identify release state, connection data, consent/recording decisions, no E2EE assertion. |
| State/strength/coverage | foundation/capability; deployed enablement unknown; traced implementation; partly traced |
| Evidence and limits | E-calls, E-synthetic.  |

### 27. FL-external — GIF search, remote images and external links

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Authenticated GIF picker/search; import/select remote image; link/preview/display. |
| Inputs and linkage | Search query/lang/rating/limit/offset, API key server-side; selected GIF id/title/URLs/dimensions/provider; browser IP/referrer when media loads or external link followed. |
| Conditions/default/authority | Actual API proxy supports Giphy; tenor is accepted in selected GIF metadata but that is not a proven active search integration. Optional provider credentials required. |
| Purpose/transformation/readers | Backend caches search results and supplies normalized media URLs. Browser fetches remote GIF/content provider/CDN; proxy search does not proxy every media byte. |
| Primary rows and other copies | rora_posts, main_messages, dm_messages, verse_chat_messages |
| Recipients/location | REC-giphy, REC-remotecontent, REC-railway, REC-public, REC-members, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | In-process GIF cache TTL/cap; stored selected URL metadata follows content lifecycle; provider logs independent. R-unknown |
| Actual controls | UC-content, UC-browser, UC-support |
| Policy/Terms connection | Existing remote-media caveat is directionally supported; enumerate actual destinations and choice conditions. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-giphy, E-browser, E-upload. No support for blanket no-third-party-tracking claim. Links to social sites are user-triggered navigation, not proof embedded advertising. |

### 28. FL-admin — Privileged staff, control-plane operations and audit/export

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Staff login/review/action, scoped operation preview/approval/execution, operational diagnostics/export. |
| Inputs and linkage | Staff account/password hash/TOTP, hashed session and CSRF/step-up proofs; tier/actions/scopes/reasons/intent/run/verification/evidence payload; audit timestamps/network metadata; exported report/case data where authorized. |
| Conditions/default/authority | Distinct privileged session cookie8h, HttpOnly/Secure/SameSite strict; TOTP/step-up and root/admin/support capability checks. Backend service role bypasses ordinary database RLS within authority of application/operator. |
| Purpose/transformation/readers | Record immutable-style event/intent/run histories, tier safety constraints and verified operations. Observer advice has no direct mutation authority; automation has its own bounded policies/bindings. Staff transparency UI downloads aggregate JSON/CSV; backer UI supports one-time raw-code CSV exports. These are distinct from general personal-data export. |
| Primary rows and other copies | privileged_accounts, privileged_sessions, privilege_audit_log, privileged_execution_intents, privileged_ops_runs, automation_policies, automation_policy_conditions, automation_policy_decisions, automation_runtime_state, platform_emergency_state, verse_platform_containment, verse_platform_containment_events, verse_service_bindings, verse_service_taps, verse_service_results, event_consumer_cursors, agent_docs |
| Recipients/location | REC-ovh, REC-railway, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Privileged session8h and step-up5min; audit/run/case exports/local downloads retention unknown. Do not infer anonymization from hash or revoked session. R-session, R-observer, R-audit |
| Actual controls | UC-support |
| Policy/Terms connection | Security claims require staff/offline procedures; separate technical privileges from vendor legal roles. |
| State/strength/coverage | active/exposed; traced implementation; partly traced |
| Evidence and limits | E-privsession, E-privauth, E-controlplane, E-observerai, E-opretention, E-exports. No hidden administrative URL or staff identifier included; no privileged action executed. |

### 29. FL-deletion — Account request, hold, cancellation, purge and residual copies

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | User requests deletion, cancels during hold, operator/scheduled sweep processes due request. |
| Inputs and linkage | Authenticated user ID, deletion reason/additional_info, plan_snapshot/owned-Verse descriptors, request network prefix, hold/eligible/purge status, dormancy/audit/feedback notifications. |
| Conditions/default/authority | 30day hold. Ordinary active owned Verse with other active members blocks; force path creates dormancy, later ownerless communities. Eligibility rechecked before normal purge. |
| Purpose/transformation/readers | Notify and revoke other sessions best effort; null selected references then per-column deletes; any error prevents final rora deletion but earlier operations remain. Live trigger deletes more dependents; force finalizer removes publications and retains ownerless dormant Verse. Runtime does not call manifest-coverage assertion despite contract comment. |
| Primary rows and other copies | account_deletion_requests, account_deactivation_requests, verse_dormancy_records, rora, session, feedback_submissions |
| Recipients/location | REC-ovh, REC-railway, REC-operator, REC-members. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Scheduler not proven.9 direct FK columns missing explicit manifest classification; not proof9 leaks because FK actions exist. Nulled JSON/text/subject IDs, buckets/local files, Redis, provider/log/backup/migration copies outside complete proven purge. R-delete, R-backup |
| Actual controls | UC-accountdelete, UC-support |
| Policy/Terms connection | Self-service exists (manual-only policy stale) but no complete erasure promise justified; wider rights requests need separate procedure. |
| State/strength/coverage | active/exposed; traced implementation; fully traced |
| Evidence and limits | E-delete, E-deletemodel, E-manifest, E-runtime, E-db, E-synthetic, E-accountcron. Early nulling account_deletion_requests.user_id can lose retry linkage if a later table operation fails; requires isolated failure-path engineering verification. No actual deletion performed. |

### 30. FL-personadelete — Persona, content and Verse removal/restore

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Deactivate persona, leave/remove membership, delete work/message/resource, archive/discard/reroll or restore Verse. |
| Inputs and linkage | subaccount deactivated_at/purge_after/purged_at/profile settings; content delete/visibility markers; Verse archive/discard/dormancy/config revisions; authored and interaction dependencies. |
| Conditions/default/authority | Owner/user capability, target authority and lifecycle stage checked; these actions have distinct scopes and reversible holds. |
| Purpose/transformation/readers | Persona sweep batches dependent deletes then scrubs profile/tombstones; it logs and continues on some per-table errors. Resource soft-delete can preserve bytes; Main message delete has explicit attachment removal helper. Derived features/queues/saves need target-specific cleanup. |
| Primary rows and other copies | verse_sub_accounts, verses, verse_resources, rora_posts, verse_memberships |
| Recipients/location | REC-ovh, REC-railway, REC-operator, REC-members. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | Persona due-date script scheduling not proven. Restore can resurface retained data; restored backups can reintroduce erased data without a reconciliation procedure. R-delete |
| Actual controls | UC-persona, UC-content, UC-verseowner, UC-accountdelete |
| Policy/Terms connection | Terms and exit notices must distinguish hide/leave/archive/erase; no universal cascade proof. |
| State/strength/coverage | active/exposed; traced implementation; partly traced |
| Evidence and limits | E-personapurge, E-verse, E-resourceservice, E-messages, E-runtime.  |

### 31. FL-commercial — Backer privileges, reservations and commercial foundations

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Redeem authorized backer code, change ad preference, request/review username reservation. |
| Inputs and linkage | Backer claim code/hash/redemption/issued_by/time/user entitlement; backer badge/ad preference; requested/reserved username/email/reason/status; referral conversion IDs. |
| Conditions/default/authority | Backer entitlement capped in contract; claimed permanent ad-toggle privilege. No working checkout/payment processor/subscription billing or ad network SDK found in searched runtime roots. |
| Purpose/transformation/readers | Validate claim/uniqueness/entitlement, record status and settings; operational code generation/reservations distinct from payment collection. No evidence supports permanent platform pricing promise. |
| Primary rows and other copies | backer_claim_codes, username_reservations, username_reservation_requests, verse_referrals, verse_referral_conversions |
| Recipients/location | REC-ovh, REC-railway, REC-operator. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | No definite code/reservation/business-record TTL established; credentials/codes treated as confidential claim material. R-unknown |
| Actual controls | UC-profile, UC-support, UC-accountdelete |
| Policy/Terms connection | Backer entitlement promises, eligibility/reservations, promotions/referrals and future commercialization require owner decisions; no invented refund commitment. |
| State/strength/coverage | active/exposed; traced implementation; partly traced |
| Evidence and limits | E-backer, E-signup, E-db.  |

### 32. FL-infrastructure — Data-plane hosting, Redis, logs, backups and residual migration systems

| Trace dimension | Observed/traced behavior |
| --- | --- |
| Source/trigger | Any API/worker/database operation, fan-out/rate-limit, operational monitoring/deployment/backup/import/export. |
| Inputs and linkage | Relational rows/objects; service credentials in protected env/vault (metadata only inspected), request/log envelopes, queue/cache keys, copied SQL/storage exports, backups and old projects. |
| Conditions/default/authority | OVH self-hosted Supabase stack is documented current authority; Railway processes/workers; private Tailscale transport and media bridge; Vercel frontends/Cloudflare public media. |
| Purpose/transformation/readers | Postgres/RLS with service-role application access; Storage; Redis rl:* keys can include raw email/IP/user/session and TTLs, plus realtime pub/sub; ranking/GIF snapshots are separate in-process caches; host/collector telemetry. Self-hosted is infrastructure processing, not anonymity. |
| Primary rows and other copies | system_settings, verse_settings, verse_configs, verse_metadata |
| Recipients/location | REC-ovh, REC-railway, REC-redis, REC-cloudflare, REC-vercel, REC-tailscale, REC-operator, REC-oldsupabase. See recipient records. Service topology is documented; contracted regions and provider retention were not verified. |
| Lifetime/enforcement | 16 migration_backup tables with nonzero estimated row counts; old managed retained divergent data and stopped WSL volumes, verified dated backups. Current deletion does not demonstrably reach those copies. R-backup |
| Actual controls | UC-support, UC-accountdelete, UC-browser |
| Policy/Terms connection | Locations, hosting recipients, security/backup limits and manual retention policy required. |
| State/strength/coverage | active/exposed; traced implementation; partly traced |
| Evidence and limits | E-infra, E-db, E-runtime, E-server, E-logger, E-ratelimit. No provider console, backup restore, real Redis key scan or private record inspection. At-rest encryption, exact regions, provider telemetry retention and offline downloads remain unverified. |


## Retention, exit, deletion and restoration

“Expire,” “hide,” “leave,” “archive,” “discard,” “null an author ID,” and “delete bytes everywhere” are distinct operations. The account workflow is not a general personal-data request process. No actual account/persona/content purge or backup restore was performed for this audit.

```mermaid
flowchart LR
  Request[Authenticated deletion request] --> Eligible[Ownership eligibility]
  Eligible --> Hold[30-day hold and possible cancel]
  Eligible --> Dormant[Force path: community dormancy]
  Hold --> Sweep[Due sweep: schedule not verified]
  Dormant --> Sweep
  Sweep --> Nulls[Null selected actor references]
  Nulls --> Deletes[Delete manifest rows and live dependent trigger]
  Deletes --> Remain[Retained audit JSON, objects, logs and backups need separate handling]
  Deletes --> Fail[Partial failures require reliable retry linkage]
```

The manifest’s “anonymise” disposition means setting a named column to null. It does not inspect or sanitize all nested JSON, free text, subject IDs or attached evidence. Its runtime caller does not invoke the schema-coverage assertion despite a comment saying it runs before every purge. The saved FK comparison found nine direct-user columns outside explicit classification; FK actions/cascades may already handle these, so this is a completeness/retry verification gap, not nine proven leaks. Final `rora` removal is withheld on earlier errors, but preceding updates/deletes remain committed. Nulled request linkage and dependent-ID lookup order need isolated failure tests. Persona cleanup likewise continues after some dependent-table failures before tombstoning.

Sixteen `migration_backup` relations have nonzero estimated live counts: dm_messages, friend_activity_events, inbox_events, main_messages, notifications, rora_posts, saved_content, self_verse_target_feature_jobs, session, user_profiles, verse_activity_events, verse_aesthetics_seed, verse_boards, verse_embedding_jobs, verse_sub_accounts and verse_user_settings. Estimates are not exact user/content counts. Neither current manifest deletion nor row expiry demonstrates removal from these copied tables, retired volumes, database dumps or provider caches. Backup restoration can reintroduce erased data absent a reconciliation process; this is a potential lifecycle consequence, not an observed restore incident.

| Rule/category | Configured interval/trigger | Mechanism/scheduling | Execution evidence |
| --- | --- | --- | --- |
| R-auth Pending and verification | Pending30min; verification/reset10min validity | Expired/consumed/code-age cleanup function/scripts; schedule unproved | 73 expired pending/107 expired codes observed; E-runtime, E-authcleanup |
| R-session App/privileged sessions | App30days rolling and15min DB prune; staff8h; step-up5min | Session store/revoke/expiry checks | Source and anonymous cookie metadata, no account session exercised; E-server, E-security, E-privsession, E-privauth, E-browser |
| R-delete Account/persona lifecycle | Account30day hold; persona purge_after | Standalone sweeps suggested; nontransactional error/retry gaps | No due account requests; no proof purge works; E-delete, E-deletemodel, E-manifest, E-runtime, E-synthetic |
| R-impression Impressions, unread signals, tripwires | Impressions30days and unread30days daily; tripwire60days weekly | In-process timer/model deletes | Recorded success for impression/message signals; weekly run not established; E-server, E-versemodel, E-runtime |
| R-taste V2 checkpoints vs history | Checkpoints730days retain_until; current profile until selected reset/delete; raw history no generalTTL | Daily checkpoint prune, setting-driven projection removal | Checkpoint cleanup success observed; E-server, E-recs, E-runtime |
| R-inbox Inbox and activity | Inbox dismissed/archived30days/all90days; activity scripts friend/userVerse14days/connector30days | Standalone scripts, no verified live schedule | Configured/proposed intervals, not operating guarantees; E-inboxcleanup |
| R-observer Observer/operational data | Observation30d/run90d/analysis+report180d/anomaly+recommendation365d; operational event90d/hour400d/day1095d/slices<=400d; current rollups separate Process-run evidence and client-error rows separately30days. | Retention/recompute/prune code; host logs independent | Not every table/scheduler execution proved; E-observerretention, E-opretention, E-runtime |
| R-ledger AI accounting | Migration retain_until default400days runs/calls/gaps; route/pricing revisions separate | Columns not self-executing; universal active prune not established | 0 expired calls soon after introduction is not purge proof; E-aimigration, E-ledger, E-runtime |
| R-media Objects/attachments | No public-object automatic expiry; private URL token expiry differs from data deletion | Target-specific delete/stage cleanup; account-global traversal unproved | Bucket flags verified, no actual objects fetched; E-upload, E-resource, E-privateattach, E-db |
| R-browser Browser drafts/caches | Signup local fallback6h on read/session path bypass; OAuth pending15min; impression/deep-link10min; other local data no generalTTL | Read/clear/session/manual browser controls | Source plus anonymous keys observed; E-register, E-oauthui, E-browser, E-hubresume |
| R-audit Moderation/support/audit | No general maximum established | Selected actor reference nulling leaves JSON/text/subject/evidence | No real records inspected; E-subjects, E-deletemodel, E-manifest, E-db |
| R-backup Backups/migration copies | No rotation/erasure/restore-reconciliation interval established | Dated OVH backup evidence; retained managed/stopped WSL;16 migration tables | Metadata/nonzero estimates; no offline user records read; E-infra, E-db, E-runtime |
| R-unknown Remaining core data | No duration/universal enforcement established | Specific content/account lifecycles may apply with known limits | No reassuring period invented; E-db, E-manifest |

## Browser storage and request metadata

Every name below is a pattern/category, never an actual token or user value. Cookie domain/path attributes are separate from database lifetimes. Browser-local examples do not mean a host keeps no access logs. The literal operations reconcile to these 22 families; dynamic helper paths are cited.

| ID / name | Mechanism / fields | TTL/clearing | Purpose, security and limits |
| --- | --- | --- | --- |
| BS-session connect.sid | cookie; Opaque signed session ID | 30days rolling; logout/revoke; DB prune15min | App session; HttpOnly, host-only path/, production Secure/SameSite=None; local override Lax; E-browser-session, E-browser |
| BS-xsrf XSRF-TOKEN; legacy csrf_token read compatibility | cookie; CSRF token category | Session/no explicit expiry | Readable; path/; production Secure/SameSite=None. Observed on api.rorasocial.com before login; legacy read does not prove current write; E-browser-xsrf, E-browser |
| BS-priv priv_session | cookie; Privileged session token | 8h max; expiry/revoke | HttpOnly/Secure/SameSite=Strict; protected cookie path omitted to avoid administrative URL disclosure; E-browser-priv, E-browser |
| BS-lastvisit lastVisit | cookie; Timestamp | Session cookie; no expires | Legacy welcome recency; path/; writer does not set Secure/HttpOnly/SameSite; mounted reachability unresolved; E-browser-lastvisit, E-browser |
| BS-registersession rora:signup:register:draft:v1 | sessionStorage; step,signupToken,email,verificationCode,username,displayName,backerKey,legalAccepted,tokenExpired,statusText,skipStepNotice,updatedAt | Session returned before localTTL check; success/restart clear | Resume signup; password/DOB omitted; E-browser-registersession, E-browser |
| BS-registerlocal rora:signup:register:draft-local:v1 | localStorage; Same signup fields, including signupToken and verificationCode | 6h on fallback read; no background cleanup | Resume signup; not universally cleared by logout; E-browser-registerlocal, E-browser |
| BS-oauthsession rora:signup:register-complete:draft:v1 | sessionStorage; token,via,next,username,displayName,backerKey,legalAccepted,updatedAt | Session; success/restart clear; separate from localTTL | Resume OAuth completion; no DOB/password; E-browser-oauthsession, E-browser |
| BS-oauthlocal rora:signup:register-complete:draft-local:v1 | localStorage; Same OAuth completion fields | 6h on fallback read | Resume OAuth; JS-readable token; E-browser-oauthlocal, E-browser |
| BS-oauthintent rora.oauth.pending; rora.oauth.trace | sessionStorage; provider,intent,createdAt,trace,next; trace string | Pending15min; trace flow-cleared, no independentTTL | OAuth return/correlation; E-browser-oauthintent, E-browser |
| BS-motion rora-landing-motion | sessionStorage; paused/running | Tab session | Landing motion setting; observed local; E-browser-motion, E-browser |
| BS-impression rora.main.verses.impressions.v1 | sessionStorage; Exposure IDs/keys and timestamps | 10min dedup/read pruning; tab lifetime | Suppress repeated product impressions; E-browser-impression, E-browser |
| BS-return rora.main.deepLinkOrigin; history.state roraDeepLinkReturn/roraDeepLinkRestore | sessionStorage/history; pathname,search,createdAt,scroll/navigation state | 10min origin read check/consumption; history independent | Return navigation may retain query context; E-browser-return, E-browser |
| BS-thread main.messages.openThreadId | sessionStorage; Thread ID | Consumed on message navigation; otherwise tab | Open chosen conversation; E-browser-thread, E-browser |
| BS-mainsearch rora.main.recent-searches.v1:{userId} | localStorage; Recent search text/target entries | Bounded list; no clockTTL established | Per-account local search convenience; E-browser-mainsearch, E-browser |
| BS-likes rora.main.profile.likes.{userId} | localStorage; Liked profile/publication IDs | NoTTL | Like UI cache; E-browser-likes, E-browser |
| BS-tracker aesthetic:tracker-seen:{verseType}:{verseId\|global}:{subAccId\|self} | localStorage; Core/evolution signature or seen marker | Until replaced/clear; noTTL | Aesthetic update display state; E-browser-tracker, E-browser |
| BS-launcher rora:selfVerseCmdLauncher:pos:v2; rora:selfVerseCmdLauncher:collapsed:v2 | localStorage; x/y; collapsed boolean | NoTTL | Command launcher UI; E-browser-launcher, E-browser |
| BS-postdraft rora:aesthetics:postDraft:{verseId} | localStorage; Text/caption/tag/edit metadata envelope; file objects excluded | Until publish/delete/manual clear; noTTL | Resume composer; key not account-scoped; E-browser-postdraft, E-browser |
| BS-setup rora.channel_hub.setup_tasks.{verseId\|anon} | localStorage; Task completion map | NoTTL | Owner setup convenience; E-browser-setup, E-browser |
| BS-versesearch rora:{verseType}:user-search-history; rora:{verseType}:tablet:user-history | localStorage; Recent searched-user display/target entries; legacy fallback | NoTTL | Verse-type key not account-scoped; E-browser-versesearch, E-browser |
| BS-hubresume rora:channel-hub:v1:resume:u{userId}:v{verseId} | localStorage; version,roomId,channelId | Replace/clear/version check; noTTL | Resume channel/room; separate composer contract memory-only; E-browser-hubresume, E-browser |
| BS-appearance portal_pfp_{accountId}; portal_bg_{accountId}; portal_bg_opacity_{accountId} | localStorage; Locally cropped JPEG data URLs, opacity | Reset/clear; noTTL | Privileged root appearance, not product profile upload; E-browser-appearance, E-browser |

## Self-service and manual capability inventory

These are implemented capabilities and limits, not conclusions about legal rights or legal sufficiency. In particular, a support mailbox is not evidence of response deadlines, identity verification, export scope or deletion of all retained copies.

| Control | What changes | What does not follow |
| --- | --- | --- |
| UC-browser Browser storage | Browser can clear/block cookies/storage; local/session preferences and drafts persist. | No universal logout wipe; disabling cookies can break login and does not stop host logs. |
| UC-signup Signup restart/correction | Edit fields/restart and clear draft; token validity expires. | No eager age-rejection erasure or pre-account export/erasure UI established. |
| UC-birthday Birthday completion | Authenticated null-only exact-date completion, >=16 calendar validation. | No edit of existing DOB, guardian verification or global API eligibility denial. |
| UC-sessions Session management | List coarse devices, revoke own other sessions, logout. | Not provider-session revocation, log or browser draft erasure. |
| UC-security Password/email2FA | Current-password change, code reset and optional email2FA. | Challenge validity differs from retained-row lifetime; selected email log mode prevents delivery. |
| UC-oauth Link/unlink/connectors | Identity safeguards; Spotify disconnect clears tokens/status. | Provider-side revocation and historical activity erasure not guaranteed. |
| UC-profile Profile and audiences | Edit identity/profile fields and individual field/activity audiences. | Internal persona linkage and previously received copies remain. |
| UC-block Block/restrict/mute | Communication/projection/unread/hide controls. | Not erasure or recall of public objects and recipient copies. |
| UC-notifications Notification/digest settings | Emission rules and explicit email digest opt-in/frequency. | Source event remains; running digest schedule unverified. |
| UC-content Content edit/removal | Target-specific owner checks; message byte helper, soft/hard work/resource paths. | No uniform byte/CDN/moderation/history erasure. |
| UC-messages Conversation controls | Send/edit/delete where authorized, close/hide/leave. | Plaintext server data; Main attachments public; other people can retain copies. |
| UC-verseowner Owner administration | Configure/publish/archive/transfer/remove/moderate within scope. | Does not grant ownership of all member IP; generated identity images are public. |
| UC-recommendations Main recommendations | allowPersonalization/allowTasteLearning/allowCooccurrenceLearning and useTaste/useSimilarity/useFriendSignals/useMomentum gate distinct operations; selected projection/checkpoint removal. | Raw linked hub events continue; daily aggregation lacks setting lookup. |
| UC-aesthetic Aesthetic learn/reset | taste.tracking and taste.resetAt gate selected tracker reads/history windows. | Separate profile writers and existing vectors can continue; reset not history erasure. |
| UC-search Save search history | discovery.saveSearchHistory gates named history writer. | searchSubmit retains query in feed meta and learns taste even when false. |
| UC-report Content/user report | Authenticated reason/details/evidence and scoped review. | Evidence may outlive content; response deadline not established. |
| UC-appeal Moderation appeal | Eligible submission with statement and review/uphold/overturn/escalate. | Not universal; some bans marked appeal_eligible:false. |
| UC-support Contact/bugs/feedback | Current business contact plus authenticated case routes/staff responses. | No comprehensive user-data export, exact-DOB correction or privacy-request SLA found. |
| UC-supportgrant Scoped owner support grant | Purpose and bounded1h..7day read capabilities; expiry/revoke checked. | Does not constrain host/database operators or recall prior copies. |
| UC-accountdelete Account deletion/cancel | Authenticated request,30day hold, normal owner blocker and force dormancy. | Schedule and full cross-store purge not proven; broader privacy requests separate. |
| UC-persona Leave/deactivate | Hide/deactivate/restore and due-date purge script. | Not account deletion; job/failure-handling gaps. |

## Policy claim-by-claim comparison

All current and committed clauses are included, with full exact text from the sanitized extraction, evidence, actual practice and next track. Repeated text remains repeated to preserve version-specific coverage. Two “Rora Main” UI labels are excluded as nonmaterial; 125 material clauses are evaluated across the four document snapshots. Public content snapshots separately substantiate the deployed variant. Legal obligation/disclaimer clauses are sent to research rather than labelled technically compliant.

### DOC-terms-working_tree

| Claim / section / exact text | Actual practice and evidence | Disposition / follow-up |
| --- | --- | --- |
| CLAIM-terms-working_tree-1 / acceptance-of-terms<br>These Terms of Service govern your access to and use of Rora, including the website, apps, and related features such as posting, messaging, voice/video calling, and verses (sub-experiences). | Account completion checkbox and current-version status exist; passive visitor assent is not technically evidenced. Calls are capability-gated. No automatic acceptance of every processing purpose follows.<br>FL-signup, FL-oauth, FL-creation, FL-calls; E-consent, E-signup, E-terms | Legal applicability or clause choice requiring research/review<br>Assent scope/legal research and durable evidence engineering |
| CLAIM-terms-working_tree-2 / acceptance-of-terms<br>By creating an account, accessing, or using the service, you agree to these Terms. If you do not agree, do not use the service. | Account completion checkbox and current-version status exist; passive visitor assent is not technically evidenced. Calls are capability-gated. No automatic acceptance of every processing purpose follows.<br>FL-signup, FL-oauth, FL-creation, FL-calls; E-consent, E-signup, E-terms | Legal applicability or clause choice requiring research/review<br>Assent scope/legal research and durable evidence engineering |
| CLAIM-terms-working_tree-3 / eligibility<br>You must be at least 16 years old to use the service. If you are under 18, you represent that you have permission from a parent or legal guardian where required by law. | Terms minimum16; current final schemas validate exact DOB, server pending signup precedes age gate; no guardian permission/age assurance flow. Availability/market exclusions outside repo.<br>FL-age, FL-signup, FL-waitlist; E-birthday, E-guard, E-signup, E-birthdayreport | Product/process capability missing; wording alone cannot implement it<br>Audience/guardian decision, release alignment and legal review |
| CLAIM-terms-working_tree-4 / eligibility<br>You may not use the service if you are prohibited from doing so under applicable law. | Terms minimum16; current final schemas validate exact DOB, server pending signup precedes age gate; no guardian permission/age assurance flow. Availability/market exclusions outside repo.<br>FL-age, FL-signup, FL-waitlist; E-birthday, E-guard, E-signup, E-birthdayreport | Legal applicability or clause choice requiring research/review<br>Audience/guardian decision, release alignment and legal review |
| CLAIM-terms-working_tree-5 / accounts-and-security<br>You are responsible for your account and for maintaining the confidentiality of your credentials. You agree to provide accurate information, keep it up to date, and not impersonate others. | Passwords, identity edits, session revocation and moderation restrictions exist. Accurate/nonimpersonating details and nonsharing are user obligations, not verified compliance.<br>FL-session, FL-profile, FL-moderation; E-security, E-identity, E-guard | Legal applicability or clause choice requiring research/review<br>Account obligations and support/security procedure review |
| CLAIM-terms-working_tree-6 / accounts-and-security<br>Do not share your password. | Passwords, identity edits, session revocation and moderation restrictions exist. Accurate/nonimpersonating details and nonsharing are user obligations, not verified compliance.<br>FL-session, FL-profile, FL-moderation; E-security, E-identity, E-guard | Legal applicability or clause choice requiring research/review<br>Account obligations and support/security procedure review |
| CLAIM-terms-working_tree-7 / accounts-and-security<br>Notify us promptly if you suspect unauthorized access. | Passwords, identity edits, session revocation and moderation restrictions exist. Accurate/nonimpersonating details and nonsharing are user obligations, not verified compliance.<br>FL-session, FL-profile, FL-moderation; E-security, E-identity, E-guard | Supported but incompletely described<br>Account obligations and support/security procedure review |
| CLAIM-terms-working_tree-8 / accounts-and-security<br>We may suspend accounts that appear compromised or used abusively. | Passwords, identity edits, session revocation and moderation restrictions exist. Accurate/nonimpersonating details and nonsharing are user obligations, not verified compliance.<br>FL-session, FL-profile, FL-moderation; E-security, E-identity, E-guard | Supported but incompletely described<br>Account obligations and support/security procedure review |
| CLAIM-terms-working_tree-9 / user-content<br>The service lets you create and share content, including text, images, videos, audio, GIFs, messages, and profile information. | Users author/upload content; typed works, generated scaffold, hosted originals, moderation and derived vectors exist. Code does not determine legal ownership, license duration/scope or source-license sufficiency.<br>FL-maincontent, FL-publishing, FL-media, FL-creation, FL-ownership, FL-seed; E-terms, E-verse, E-upload, E-planner | Supported but incompletely described<br>Content/AI/third-party asset license and owner-member relationship decisions |
| CLAIM-terms-working_tree-10 / user-content<br>You retain ownership of your user content. However, you grant Rora a worldwide, non-exclusive, royalty-free license to host, store, reproduce, modify (for formatting/technical purposes), and display your content to operate and improve the service. | Users author/upload content; typed works, generated scaffold, hosted originals, moderation and derived vectors exist. Code does not determine legal ownership, license duration/scope or source-license sufficiency.<br>FL-maincontent, FL-publishing, FL-media, FL-creation, FL-ownership, FL-seed; E-terms, E-verse, E-upload, E-planner | Legal applicability or clause choice requiring research/review<br>Content/AI/third-party asset license and owner-member relationship decisions |
| CLAIM-terms-working_tree-11 / user-content<br>You are responsible for your content and represent that you have all rights needed to post it. | Users author/upload content; typed works, generated scaffold, hosted originals, moderation and derived vectors exist. Code does not determine legal ownership, license duration/scope or source-license sufficiency.<br>FL-maincontent, FL-publishing, FL-media, FL-creation, FL-ownership, FL-seed; E-terms, E-verse, E-upload, E-planner | Legal applicability or clause choice requiring research/review<br>Content/AI/third-party asset license and owner-member relationship decisions |
| CLAIM-terms-working_tree-12 / community-rules-and-prohibited-conduct<br>Prohibited conduct includes: | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Supported but incompletely described<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-working_tree-13 / community-rules-and-prohibited-conduct<br>Harassment, hate speech, threats, or incitement of violence. | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Legal applicability or clause choice requiring research/review<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-working_tree-14 / community-rules-and-prohibited-conduct<br>Illegal content, sexual content involving minors, or non-consensual sexual content. | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Legal applicability or clause choice requiring research/review<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-working_tree-15 / community-rules-and-prohibited-conduct<br>Doxxing, stalking, or sharing personal information without consent. | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Legal applicability or clause choice requiring research/review<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-working_tree-16 / community-rules-and-prohibited-conduct<br>Spamming, scraping, or attempts to overload the service. | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Legal applicability or clause choice requiring research/review<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-working_tree-17 / community-rules-and-prohibited-conduct<br>Uploading malware or attempting to exploit security vulnerabilities. | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Legal applicability or clause choice requiring research/review<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-working_tree-18 / community-rules-and-prohibited-conduct<br>Circumventing blocks, privacy settings, or access controls. | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Legal applicability or clause choice requiring research/review<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-working_tree-19 / community-rules-and-prohibited-conduct<br>We may remove content, restrict features, or suspend/terminate accounts for violations. | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Supported but incompletely described<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-working_tree-20 / messaging-calls-and-real-time-features<br>Rora may provide real-time features such as direct messages and voice/video calling. Availability may vary and features may be disabled or rate-limited to protect users and system stability. | Messages/realtime persist/process data; calls require provider configuration. Private content accessible to scoped systems/staff; public Main attachment discrepancy. Technical connection data exists but legal basis cannot be inferred from contractual consent wording.<br>FL-mainmsg, FL-versemsg, FL-calls, FL-presence; E-messages, E-calls, E-realtime, E-subjects | Supported but incompletely described<br>Messaging/media/provider details and lawful-basis/consent research |
| CLAIM-terms-working_tree-21 / messaging-calls-and-real-time-features<br>You consent to collection and processing of technical data required to deliver real-time features (for example, connection metadata and call session identifiers). | Messages/realtime persist/process data; calls require provider configuration. Private content accessible to scoped systems/staff; public Main attachment discrepancy. Technical connection data exists but legal basis cannot be inferred from contractual consent wording.<br>FL-mainmsg, FL-versemsg, FL-calls, FL-presence; E-messages, E-calls, E-realtime, E-subjects | Legal applicability or clause choice requiring research/review<br>Messaging/media/provider details and lawful-basis/consent research |
| CLAIM-terms-working_tree-22 / third-party-services<br>Some features may rely on third-party services (for example OAuth providers, GIF providers, email delivery, or real-time media infrastructure). Your use of those services may be subject to their own terms and privacy policies. | Providers used or conditionally available include more than OAuth/GIF/email/media: AI, hosted embeddings/CDN and optional connectors. Responsibility disclaimer is a legal choice.<br>FL-external, FL-oauth, FL-aicost, FL-connectors, FL-infrastructure; E-giphy, E-passport, E-runtime, E-infra | Supported but incompletely described<br>Provider descriptions and third-party limitation review |
| CLAIM-terms-working_tree-23 / third-party-services<br>We are not responsible for third-party services, outages, or API changes. | Providers used or conditionally available include more than OAuth/GIF/email/media: AI, hosted embeddings/CDN and optional connectors. Responsibility disclaimer is a legal choice.<br>FL-external, FL-oauth, FL-aicost, FL-connectors, FL-infrastructure; E-giphy, E-passport, E-runtime, E-infra | Legal applicability or clause choice requiring research/review<br>Provider descriptions and third-party limitation review |
| CLAIM-terms-working_tree-24 / privacy<br>Our Privacy Policy explains how we collect, use, and share information. By using the service, you agree to the Privacy Policy. | Policy links and separate acceptedPrivacyVersion timestamp exist, but one combined checkbox; acceptance is not proof every processing operation uses consent.<br>FL-signup, FL-oauth; E-consent, E-versions, E-privacy | Legal applicability or clause choice requiring research/review<br>Separate Terms assent/privacy notice/optional consent concepts |
| CLAIM-terms-working_tree-25 / beta-disclaimer<br>The service is in beta. Features may change, break, or be removed at any time. We do not guarantee uninterrupted availability or that data will never be lost. | Beta availability/failure/deprecation and lifecycle paths exist; local backup exhortation is not an implemented personal-data export or promised platform backup service.<br>FL-creation, FL-personadelete, FL-calls; E-terms, E-translation, E-verse | Legal applicability or clause choice requiring research/review<br>Review beta/data-loss/backup expectations and available exports |
| CLAIM-terms-working_tree-26 / beta-disclaimer<br>Please keep backups of anything important. | Beta availability/failure/deprecation and lifecycle paths exist; local backup exhortation is not an implemented personal-data export or promised platform backup service.<br>FL-creation, FL-personadelete, FL-calls; E-terms, E-translation, E-verse | Legal applicability or clause choice requiring research/review<br>Review beta/data-loss/backup expectations and available exports |
| CLAIM-terms-working_tree-27 / termination<br>You may stop using the service at any time. We may suspend or terminate access if we reasonably believe you violated these Terms, created risk or legal exposure, or used the service abusively. | Stop use, suspension/ban and self-service deletion are different.30day hold, owner blockers/force dormancy, retained communities/copies and appeal eligibility matter.<br>FL-deletion, FL-ownership, FL-moderation; E-delete, E-guard, E-appeals | Supported but incompletely described<br>Exit/community continuity/termination detail and procedure review |
| CLAIM-terms-working_tree-28 / disclaimers<br>THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE." TO THE MAXIMUM EXTENT PERMITTED BY LAW, RORA DISCLAIMS ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT. | As-is/warranty exclusions and liability cap greater of USD100 or12months paid are existing drafted provisions. No technical evidence establishes enforceability or business suitability.<br>FL-commercial; E-terms | Legal applicability or clause choice requiring research/review<br>Verify entity/markets/commercial model and obtain applicable-law review; no new cap inferred |
| CLAIM-terms-working_tree-29 / limitation-of-liability<br>TO THE MAXIMUM EXTENT PERMITTED BY LAW, RORA WILL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS, DATA, OR GOODWILL, ARISING FROM OR RELATED TO YOUR USE OF THE SERVICE. | As-is/warranty exclusions and liability cap greater of USD100 or12months paid are existing drafted provisions. No technical evidence establishes enforceability or business suitability.<br>FL-commercial; E-terms | Legal applicability or clause choice requiring research/review<br>Verify entity/markets/commercial model and obtain applicable-law review; no new cap inferred |
| CLAIM-terms-working_tree-30 / limitation-of-liability<br>IN NO EVENT WILL RORA'S TOTAL LIABILITY EXCEED THE GREATER OF (A) $100 USD OR (B) THE AMOUNT YOU PAID TO RORA (IF ANY) IN THE 12 MONTHS BEFORE THE EVENT GIVING RISE TO LIABILITY. | As-is/warranty exclusions and liability cap greater of USD100 or12months paid are existing drafted provisions. No technical evidence establishes enforceability or business suitability.<br>FL-commercial; E-terms | Legal applicability or clause choice requiring research/review<br>Verify entity/markets/commercial model and obtain applicable-law review; no new cap inferred |
| CLAIM-terms-working_tree-31 / changes-to-these-terms<br>We may update these Terms from time to time. If changes are material, we will provide reasonable notice (for example, in-app notice). Your continued use after changes means you accept the updated Terms. | Version comparison and UI reacceptance can require acknowledgment; no append-only policy/acceptance history or comprehensive material-change outbound notice process established.<br>FL-signup, FL-oauth; E-versions, E-consent | Product/process capability missing; wording alone cannot implement it<br>Material notice/reacceptance/change archive procedure and engineering |
| CLAIM-terms-working_tree-32 / contact<br>Questions about these Terms? Contact: rora-contact@rorasocial.com. | Working business-domain mailbox differs from historical deployed personal-domain contact (redacted in packet). Mailbox owner, monitoring and legal entity unverified.<br>FL-support, FL-visitor; E-browser, E-terms | Outside-repo fact or operator decision required<br>Confirm public legal contact, operator identity and handling process |

### DOC-terms-committed_head

| Claim / section / exact text | Actual practice and evidence | Disposition / follow-up |
| --- | --- | --- |
| CLAIM-terms-committed_head-1 / <br>Rora Main | Application title, not policy claim.<br>FL-visitor; E-terms, E-privacy | Nonmaterial UI chrome<br>Excluded from material clause count |
| CLAIM-terms-committed_head-2 / acceptance-of-terms<br>These Terms of Service govern your access to and use of Rora, including the website, apps, and related features such as posting, messaging, voice/video calling, and verses (sub-experiences). | Account completion checkbox and current-version status exist; passive visitor assent is not technically evidenced. Calls are capability-gated. No automatic acceptance of every processing purpose follows.<br>FL-signup, FL-oauth, FL-creation, FL-calls; E-consent, E-signup, E-terms | Legal applicability or clause choice requiring research/review<br>Assent scope/legal research and durable evidence engineering |
| CLAIM-terms-committed_head-3 / acceptance-of-terms<br>By creating an account, accessing, or using the service, you agree to these Terms. If you do not agree, do not use the service. | Account completion checkbox and current-version status exist; passive visitor assent is not technically evidenced. Calls are capability-gated. No automatic acceptance of every processing purpose follows.<br>FL-signup, FL-oauth, FL-creation, FL-calls; E-consent, E-signup, E-terms | Legal applicability or clause choice requiring research/review<br>Assent scope/legal research and durable evidence engineering |
| CLAIM-terms-committed_head-4 / eligibility<br>You must be at least 16 years old to use the service. If you are under 18, you represent that you have permission from a parent or legal guardian where required by law. | Terms minimum16; current final schemas validate exact DOB, server pending signup precedes age gate; no guardian permission/age assurance flow. Availability/market exclusions outside repo.<br>FL-age, FL-signup, FL-waitlist; E-birthday, E-guard, E-signup, E-birthdayreport | Product/process capability missing; wording alone cannot implement it<br>Audience/guardian decision, release alignment and legal review |
| CLAIM-terms-committed_head-5 / eligibility<br>You may not use the service if you are prohibited from doing so under applicable law. | Terms minimum16; current final schemas validate exact DOB, server pending signup precedes age gate; no guardian permission/age assurance flow. Availability/market exclusions outside repo.<br>FL-age, FL-signup, FL-waitlist; E-birthday, E-guard, E-signup, E-birthdayreport | Legal applicability or clause choice requiring research/review<br>Audience/guardian decision, release alignment and legal review |
| CLAIM-terms-committed_head-6 / accounts-and-security<br>You are responsible for your account and for maintaining the confidentiality of your credentials. You agree to provide accurate information, keep it up to date, and not impersonate others. | Passwords, identity edits, session revocation and moderation restrictions exist. Accurate/nonimpersonating details and nonsharing are user obligations, not verified compliance.<br>FL-session, FL-profile, FL-moderation; E-security, E-identity, E-guard | Legal applicability or clause choice requiring research/review<br>Account obligations and support/security procedure review |
| CLAIM-terms-committed_head-7 / accounts-and-security<br>Do not share your password. | Passwords, identity edits, session revocation and moderation restrictions exist. Accurate/nonimpersonating details and nonsharing are user obligations, not verified compliance.<br>FL-session, FL-profile, FL-moderation; E-security, E-identity, E-guard | Legal applicability or clause choice requiring research/review<br>Account obligations and support/security procedure review |
| CLAIM-terms-committed_head-8 / accounts-and-security<br>Notify us promptly if you suspect unauthorized access. | Passwords, identity edits, session revocation and moderation restrictions exist. Accurate/nonimpersonating details and nonsharing are user obligations, not verified compliance.<br>FL-session, FL-profile, FL-moderation; E-security, E-identity, E-guard | Supported but incompletely described<br>Account obligations and support/security procedure review |
| CLAIM-terms-committed_head-9 / accounts-and-security<br>We may suspend accounts that appear compromised or used abusively. | Passwords, identity edits, session revocation and moderation restrictions exist. Accurate/nonimpersonating details and nonsharing are user obligations, not verified compliance.<br>FL-session, FL-profile, FL-moderation; E-security, E-identity, E-guard | Supported but incompletely described<br>Account obligations and support/security procedure review |
| CLAIM-terms-committed_head-10 / user-content<br>The service lets you create and share content, including text, images, videos, audio, GIFs, messages, and profile information. | Users author/upload content; typed works, generated scaffold, hosted originals, moderation and derived vectors exist. Code does not determine legal ownership, license duration/scope or source-license sufficiency.<br>FL-maincontent, FL-publishing, FL-media, FL-creation, FL-ownership, FL-seed; E-terms, E-verse, E-upload, E-planner | Supported but incompletely described<br>Content/AI/third-party asset license and owner-member relationship decisions |
| CLAIM-terms-committed_head-11 / user-content<br>You retain ownership of your user content. However, you grant Rora a worldwide, non-exclusive, royalty-free license to host, store, reproduce, modify (for formatting/technical purposes), and display your content to operate and improve the service. | Users author/upload content; typed works, generated scaffold, hosted originals, moderation and derived vectors exist. Code does not determine legal ownership, license duration/scope or source-license sufficiency.<br>FL-maincontent, FL-publishing, FL-media, FL-creation, FL-ownership, FL-seed; E-terms, E-verse, E-upload, E-planner | Legal applicability or clause choice requiring research/review<br>Content/AI/third-party asset license and owner-member relationship decisions |
| CLAIM-terms-committed_head-12 / user-content<br>You are responsible for your content and represent that you have all rights needed to post it. | Users author/upload content; typed works, generated scaffold, hosted originals, moderation and derived vectors exist. Code does not determine legal ownership, license duration/scope or source-license sufficiency.<br>FL-maincontent, FL-publishing, FL-media, FL-creation, FL-ownership, FL-seed; E-terms, E-verse, E-upload, E-planner | Legal applicability or clause choice requiring research/review<br>Content/AI/third-party asset license and owner-member relationship decisions |
| CLAIM-terms-committed_head-13 / community-rules-and-prohibited-conduct<br>Prohibited conduct includes: | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Supported but incompletely described<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-committed_head-14 / community-rules-and-prohibited-conduct<br>Harassment, hate speech, threats, or incitement of violence. | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Legal applicability or clause choice requiring research/review<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-committed_head-15 / community-rules-and-prohibited-conduct<br>Illegal content, sexual content involving minors, or non-consensual sexual content. | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Legal applicability or clause choice requiring research/review<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-committed_head-16 / community-rules-and-prohibited-conduct<br>Doxxing, stalking, or sharing personal information without consent. | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Legal applicability or clause choice requiring research/review<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-committed_head-17 / community-rules-and-prohibited-conduct<br>Spamming, scraping, or attempts to overload the service. | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Legal applicability or clause choice requiring research/review<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-committed_head-18 / community-rules-and-prohibited-conduct<br>Uploading malware or attempting to exploit security vulnerabilities. | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Legal applicability or clause choice requiring research/review<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-committed_head-19 / community-rules-and-prohibited-conduct<br>Circumventing blocks, privacy settings, or access controls. | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Legal applicability or clause choice requiring research/review<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-committed_head-20 / community-rules-and-prohibited-conduct<br>We may remove content, restrict features, or suspend/terminate accounts for violations. | Report categories/patterns/scoped moderation and sanctions implement parts of conduct rules; no proof of complete prevention/detection. Appeals and authority differ by action. Copyright report category is not a complete legal notice process.<br>FL-moderation, FL-admin, FL-mainmsg, FL-versemsg; E-moderation, E-reports, E-appeals, E-guard | Supported but incompletely described<br>Conduct/copyright/automation rules, moderation/appeal detail and legal review |
| CLAIM-terms-committed_head-21 / messaging-calls-and-real-time-features<br>Rora may provide real-time features such as direct messages and voice/video calling. Availability may vary and features may be disabled or rate-limited to protect users and system stability. | Messages/realtime persist/process data; calls require provider configuration. Private content accessible to scoped systems/staff; public Main attachment discrepancy. Technical connection data exists but legal basis cannot be inferred from contractual consent wording.<br>FL-mainmsg, FL-versemsg, FL-calls, FL-presence; E-messages, E-calls, E-realtime, E-subjects | Supported but incompletely described<br>Messaging/media/provider details and lawful-basis/consent research |
| CLAIM-terms-committed_head-22 / messaging-calls-and-real-time-features<br>You consent to collection and processing of technical data required to deliver real-time features (for example, connection metadata and call session identifiers). | Messages/realtime persist/process data; calls require provider configuration. Private content accessible to scoped systems/staff; public Main attachment discrepancy. Technical connection data exists but legal basis cannot be inferred from contractual consent wording.<br>FL-mainmsg, FL-versemsg, FL-calls, FL-presence; E-messages, E-calls, E-realtime, E-subjects | Legal applicability or clause choice requiring research/review<br>Messaging/media/provider details and lawful-basis/consent research |
| CLAIM-terms-committed_head-23 / third-party-services<br>Some features may rely on third-party services (for example OAuth providers, GIF providers, email delivery, or real-time media infrastructure). Your use of those services may be subject to their own terms and privacy policies. | Providers used or conditionally available include more than OAuth/GIF/email/media: AI, hosted embeddings/CDN and optional connectors. Responsibility disclaimer is a legal choice.<br>FL-external, FL-oauth, FL-aicost, FL-connectors, FL-infrastructure; E-giphy, E-passport, E-runtime, E-infra | Supported but incompletely described<br>Provider descriptions and third-party limitation review |
| CLAIM-terms-committed_head-24 / third-party-services<br>We are not responsible for third-party services, outages, or API changes. | Providers used or conditionally available include more than OAuth/GIF/email/media: AI, hosted embeddings/CDN and optional connectors. Responsibility disclaimer is a legal choice.<br>FL-external, FL-oauth, FL-aicost, FL-connectors, FL-infrastructure; E-giphy, E-passport, E-runtime, E-infra | Legal applicability or clause choice requiring research/review<br>Provider descriptions and third-party limitation review |
| CLAIM-terms-committed_head-25 / privacy<br>Our Privacy Policy explains how we collect, use, and share information. By using the service, you agree to the Privacy Policy. | Policy links and separate acceptedPrivacyVersion timestamp exist, but one combined checkbox; acceptance is not proof every processing operation uses consent.<br>FL-signup, FL-oauth; E-consent, E-versions, E-privacy | Legal applicability or clause choice requiring research/review<br>Separate Terms assent/privacy notice/optional consent concepts |
| CLAIM-terms-committed_head-26 / beta-disclaimer<br>The service is in beta. Features may change, break, or be removed at any time. We do not guarantee uninterrupted availability or that data will never be lost. | Beta availability/failure/deprecation and lifecycle paths exist; local backup exhortation is not an implemented personal-data export or promised platform backup service.<br>FL-creation, FL-personadelete, FL-calls; E-terms, E-translation, E-verse | Legal applicability or clause choice requiring research/review<br>Review beta/data-loss/backup expectations and available exports |
| CLAIM-terms-committed_head-27 / beta-disclaimer<br>Please keep backups of anything important. | Beta availability/failure/deprecation and lifecycle paths exist; local backup exhortation is not an implemented personal-data export or promised platform backup service.<br>FL-creation, FL-personadelete, FL-calls; E-terms, E-translation, E-verse | Legal applicability or clause choice requiring research/review<br>Review beta/data-loss/backup expectations and available exports |
| CLAIM-terms-committed_head-28 / termination<br>You may stop using the service at any time. We may suspend or terminate access if we reasonably believe you violated these Terms, created risk or legal exposure, or used the service abusively. | Stop use, suspension/ban and self-service deletion are different.30day hold, owner blockers/force dormancy, retained communities/copies and appeal eligibility matter.<br>FL-deletion, FL-ownership, FL-moderation; E-delete, E-guard, E-appeals | Supported but incompletely described<br>Exit/community continuity/termination detail and procedure review |
| CLAIM-terms-committed_head-29 / disclaimers<br>THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE." TO THE MAXIMUM EXTENT PERMITTED BY LAW, RORA DISCLAIMS ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT. | As-is/warranty exclusions and liability cap greater of USD100 or12months paid are existing drafted provisions. No technical evidence establishes enforceability or business suitability.<br>FL-commercial; E-terms | Legal applicability or clause choice requiring research/review<br>Verify entity/markets/commercial model and obtain applicable-law review; no new cap inferred |
| CLAIM-terms-committed_head-30 / limitation-of-liability<br>TO THE MAXIMUM EXTENT PERMITTED BY LAW, RORA WILL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS, DATA, OR GOODWILL, ARISING FROM OR RELATED TO YOUR USE OF THE SERVICE. | As-is/warranty exclusions and liability cap greater of USD100 or12months paid are existing drafted provisions. No technical evidence establishes enforceability or business suitability.<br>FL-commercial; E-terms | Legal applicability or clause choice requiring research/review<br>Verify entity/markets/commercial model and obtain applicable-law review; no new cap inferred |
| CLAIM-terms-committed_head-31 / limitation-of-liability<br>IN NO EVENT WILL RORA'S TOTAL LIABILITY EXCEED THE GREATER OF (A) $100 USD OR (B) THE AMOUNT YOU PAID TO RORA (IF ANY) IN THE 12 MONTHS BEFORE THE EVENT GIVING RISE TO LIABILITY. | As-is/warranty exclusions and liability cap greater of USD100 or12months paid are existing drafted provisions. No technical evidence establishes enforceability or business suitability.<br>FL-commercial; E-terms | Legal applicability or clause choice requiring research/review<br>Verify entity/markets/commercial model and obtain applicable-law review; no new cap inferred |
| CLAIM-terms-committed_head-32 / changes-to-these-terms<br>We may update these Terms from time to time. If changes are material, we will provide reasonable notice (for example, in-app notice). Your continued use after changes means you accept the updated Terms. | Version comparison and UI reacceptance can require acknowledgment; no append-only policy/acceptance history or comprehensive material-change outbound notice process established.<br>FL-signup, FL-oauth; E-versions, E-consent | Product/process capability missing; wording alone cannot implement it<br>Material notice/reacceptance/change archive procedure and engineering |
| CLAIM-terms-committed_head-33 / contact<br>Questions about these Terms? Contact: [historical personal-domain public contact redacted]. | Working business-domain mailbox differs from historical deployed personal-domain contact (redacted in packet). Mailbox owner, monitoring and legal entity unverified.<br>FL-support, FL-visitor; E-browser, E-terms | Outside-repo fact or operator decision required<br>Confirm public legal contact, operator identity and handling process |

### DOC-privacy-working_tree

| Claim / section / exact text | Actual practice and evidence | Disposition / follow-up |
| --- | --- | --- |
| CLAIM-privacy-working_tree-1 / overview<br>This Privacy Policy explains how Rora collects, uses, and shares information when you use the service. We aim to minimize unnecessary data collection and reduce data leakage from embedded third-party media where feasible. | Minimization/media-leakage language is qualified intent; server raw originals, public DM bytes and remote browser requests prevent broad assurances. Organizational minimization assessment outside code.<br>FL-visitor, FL-media, FL-mainmsg; E-privacy, E-upload, E-browser | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-2 / information-we-collect<br>Account information: email, username, display name, date of birth, and authentication identifiers. Your date of birth is not displayed on your public profile. | Local clause adds exact DOB and nonpublic intent; server keeps pending hashes/codes/OAuth and account identity. Committed/deployed clause omits DOB.<br>FL-signup, FL-age, FL-oauth; E-signup, E-birthday, E-db | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-3 / information-we-collect<br>Profile information: profile photo, banner/background images, and bio if provided. | Profiles/personas/linked accounts/relationships/settings and visibility defaults exceed photo/banner/bio examples.<br>FL-profile, FL-connectors; E-profiles, E-identity | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-4 / information-we-collect<br>Content you create: posts, messages, attachments, and related metadata. | Content includes typed works, resources, comments, reports and information about nonusers; bodies/media accessible to automated moderation/staff by scope.<br>FL-maincontent, FL-mainmsg, FL-versemsg, FL-publishing, FL-support; E-subjects, E-verse, E-messages | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-5 / information-we-collect<br>Usage/device data: logs for security/debugging and basic device/browser data. | Linked impressions/interactions/search queries, taste vectors/labels and operational AI exceed basic logs/device description; logs may retain full headers/query.<br>FL-aesthetic, FL-hubsignals, FL-observer, FL-session; E-verse, E-events, E-observer, E-server, E-synthetic | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-6 / information-we-collect<br>Cookies: session cookies and security cookies (for example CSRF protection). | Session/XSRF plus local/session draft tokens, searches, composer and navigation state need a similar-technologies inventory.<br>FL-visitor, FL-signup, FL-session; E-register, E-server, E-browser | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-7 / how-we-use-information<br>Provide and operate the service (account access, content delivery, messaging). | Core operation supported; recommendation/semantic profiling, AI creation/naming, moderation and optional connector purposes materially omitted.<br>FL-creation, FL-aesthetic, FL-hubsignals, FL-embedding; E-planner, E-events, E-verse, E-embed | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-8 / how-we-use-information<br>Secure the service (fraud prevention, abuse detection, and rate limiting). | Anti-abuse/rate/code/auth/moderation exist; automated safety decisions and staff evidence use need explanation.<br>FL-moderation, FL-session, FL-admin; E-moderation, E-security, E-ratelimit | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-9 / how-we-use-information<br>Check that you meet Rora’s minimum age requirement. | Current exact-date validation supports stated use at final completion; deployment/global/pre-account limits remain.<br>FL-age; E-birthday, E-guard, E-birthdayreport | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-10 / how-we-use-information<br>Improve performance and reliability (monitoring and debugging). | Telemetry/probes and routed AI infrastructure diagnosis support purpose; provider transfer and retention omitted.<br>FL-observer, FL-aicost; E-observer, E-observerai, E-runtime | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-11 / how-we-use-information<br>Send transactional emails (verification codes and security notices). | Verification/security sender exists; live selected mode log; optional opt-in count digest and waitlist contact intentions separate.<br>FL-signup, FL-session, FL-presence; E-email, E-digest, E-runtime | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-12 / how-we-share-information<br>We share information only as needed to operate the service, including with service providers that help us run Rora. | Operational providers include AI and fonts/remote media; necessity for each disclosure is an operator/legal assessment, not established by existence of an integration.<br>FL-aicost, FL-seed, FL-observer, FL-visitor; E-runtime, E-provider, E-observer, E-browser | Outside-repo fact or operator decision required<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-13 / how-we-share-information<br>Infrastructure/hosting providers (application, database, and storage). | OVH self-hosted data, Railway workers/app, Vercel, Cloudflare/Tailscale roles; old managed/backup copies. Contracted regions unknown.<br>FL-infrastructure; E-infra, E-db | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-14 / how-we-share-information<br>Email delivery providers for verification and security emails. | Resend path exists, selected mode log; provider tracking/bounce/retention and live config unresolved.<br>FL-session, FL-presence; E-email, E-runtime | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-15 / how-we-share-information<br>OAuth providers when you choose those sign-in methods. | Optional Google/Discord scopes; connector imports and profile privacy require detail.<br>FL-oauth, FL-connectors; E-passport, E-spotify | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-16 / how-we-share-information<br>Real-time communications providers for voice/video features. | LiveKit capability; current deployed account/host enablement unknown.<br>FL-calls; E-calls, E-synthetic | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-17 / how-we-share-information<br>GIF providers when you search for GIFs. | Giphy server search proxy; selected media URLs load remotely; Tenor metadata accepted does not prove active search provider.<br>FL-external; E-giphy | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-18 / how-we-share-information<br>We may also share information if required by law, or to protect the rights, safety, and security of Rora and its users. | No disclosure-to-authority/legal-request workflow or actual disclosures inspected. Safety data/case records exist.<br>FL-moderation, FL-support, FL-admin; E-reports, E-feedback | Outside-repo fact or operator decision required<br>Owner incident/legal-request practices and applicable-law research |
| CLAIM-privacy-working_tree-19 / third-party-content-and-embedded-media<br>Some user content may include links or embedded media hosted by third parties. When media is loaded directly from third-party domains, that third party may receive your IP address and request metadata. | Direct remote media/fonts expose browser request metadata; some search/backend/media gateway proxy paths exist. Proxy does not cover every image/provider or remove originals metadata.<br>FL-external, FL-media, FL-visitor, FL-embedding; E-giphy, E-upload, E-browser, E-embed | Supported and adequately described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-20 / third-party-content-and-embedded-media<br>Where feasible, we route certain discovery requests through our backend to reduce exposure. | Direct remote media/fonts expose browser request metadata; some search/backend/media gateway proxy paths exist. Proxy does not cover every image/provider or remove originals metadata.<br>FL-external, FL-media, FL-visitor, FL-embedding; E-giphy, E-upload, E-browser, E-embed | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-21 / cookies-and-similar-technologies<br>We use cookies to keep you signed in and protect your account and the service. Session cookies are typically required for core functionality. | Authentication/security cookies supported; complete local/session/history inventory includes sensitive draft data and behavior caches. Browser settings can break login but do not erase server events.<br>FL-visitor, FL-signup, FL-session; E-server, E-register, E-oauthui, E-browser | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-22 / cookies-and-similar-technologies<br>You can control cookies through browser settings, but disabling cookies may break login and other features. | Authentication/security cookies supported; complete local/session/history inventory includes sensitive draft data and behavior caches. Browser settings can break login but do not erase server events.<br>FL-visitor, FL-signup, FL-session; E-server, E-register, E-oauthui, E-browser | Supported and adequately described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-23 / data-retention<br>We retain information as long as needed to provide the service and comply with legal obligations. We may delete or anonymize data when it is no longer needed. | Category-specific configured lifetimes differ; some jobs observed, others schedule unknown; raw histories/buckets/audit/migration/backup copies lack demonstrated universal purge. Nulled references are not proven anonymous.<br>FL-deletion, FL-aesthetic, FL-observer, FL-infrastructure; E-server, E-runtime, E-manifest, E-infra | Supported but incompletely described<br>Retention schedule, operation proof, erasure engineering and policy specificity |
| CLAIM-privacy-working_tree-24 / data-retention<br>Beta note: certain event logs and activity streams may be retained for limited periods based on operational needs. | Category-specific configured lifetimes differ; some jobs observed, others schedule unknown; raw histories/buckets/audit/migration/backup copies lack demonstrated universal purge. Nulled references are not proven anonymous.<br>FL-deletion, FL-aesthetic, FL-observer, FL-infrastructure; E-server, E-runtime, E-manifest, E-infra | Supported but incompletely described<br>Retention schedule, operation proof, erasure engineering and policy specificity |
| CLAIM-privacy-working_tree-25 / security<br>We use reasonable security measures including HTTPS, access controls, and monitoring. However, no system is 100% secure. | HTTPS/access checks/RLS/monitoring implemented; service-role/operator access remains. At-rest encryption and E2EE not proven; public attachment/log risks require action. Reasonableness is not certified.<br>FL-session, FL-admin, FL-media, FL-infrastructure; E-server, E-privsession, E-infra, E-synthetic | Supported but incompletely described<br>Remediate confirmed issues and assess security representations |
| CLAIM-privacy-working_tree-26 / your-choices-and-rights<br>You can update profile information in the app. | Ordinary profile edits supported; exact-DOB correction absent from null-only completion.<br>FL-profile, FL-age; E-identity, E-profiles, E-birthdayservice | Supported and adequately described<br>Privacy detail and factual verification |
| CLAIM-privacy-working_tree-27 / your-choices-and-rights<br>You can request account deletion by contacting us (beta: manual processing). | Self-service request/hold/cancel with owner blockers and force dormancy now exists; manual-only beta description is stale and full erasure unproven.<br>FL-deletion; E-delete, E-privacy | Contradicted or materially overstated<br>Update actual workflow and engineering/process limits |
| CLAIM-privacy-working_tree-28 / your-choices-and-rights<br>Depending on your location, you may have rights to access, correct, or delete personal data. | Location-dependent rights are a legal question; comprehensive access/export/correction/objection case process not found. Contact route alone does not implement statutory handling.<br>FL-support, FL-deletion; E-feedback, E-delete | Product/process capability missing; wording alone cannot implement it<br>Rights applicability research plus owner process/tooling |
| CLAIM-privacy-working_tree-29 / children-s-privacy<br>The service is not intended for children under 16. We do not knowingly collect personal information from children under 16. If you believe a child provided personal information, contact us and we will take steps to delete it. | Audience intent under16 excluded in Terms; self-declared final DOB checks current tree only. Pre-age pending collection and waitlist lack hard age check; no automatic underage report/erasure procedure proved.<br>FL-age, FL-signup, FL-waitlist; E-signup, E-guard, E-birthday, E-birthdayreport | Outside-repo fact or operator decision required<br>Audience/knowledge/manual response facts, age release and legal review |
| CLAIM-privacy-working_tree-30 / changes-to-this-policy<br>We may update this Privacy Policy over time. We will update the "Last updated" date and provide notice in-app if changes are material. | Date/version and in-app comparison exist; rendered production remains old; material notification/reacceptance/history is not complete universal evidence.<br>FL-signup, FL-oauth, FL-visitor; E-versions, E-consent, E-browser | Product/process capability missing; wording alone cannot implement it<br>Release/notice/acceptance procedure and testing |
| CLAIM-privacy-working_tree-31 / contact<br>Privacy questions? Contact: rora-contact@rorasocial.com. | Working business contact differs from deployed historical personal contact. Mailbox monitoring/legal operator facts unresolved.<br>FL-support, FL-visitor; E-privacy, E-browser | Outside-repo fact or operator decision required<br>Owner contact/process confirmation |

### DOC-privacy-committed_head

| Claim / section / exact text | Actual practice and evidence | Disposition / follow-up |
| --- | --- | --- |
| CLAIM-privacy-committed_head-1 / <br>Rora Main | Application title, not policy claim.<br>FL-visitor; E-terms, E-privacy | Nonmaterial UI chrome<br>Excluded from material clause count |
| CLAIM-privacy-committed_head-2 / overview<br>This Privacy Policy explains how Rora collects, uses, and shares information when you use the service. We aim to minimize unnecessary data collection and reduce data leakage from embedded third-party media where feasible. | Minimization/media-leakage language is qualified intent; server raw originals, public DM bytes and remote browser requests prevent broad assurances. Organizational minimization assessment outside code.<br>FL-visitor, FL-media, FL-mainmsg; E-privacy, E-upload, E-browser | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-3 / information-we-collect<br>Account information: email, username, display name, and authentication identifiers. | Local clause adds exact DOB and nonpublic intent; server keeps pending hashes/codes/OAuth and account identity. Committed/deployed clause omits DOB.<br>FL-signup, FL-age, FL-oauth; E-signup, E-birthday, E-db | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-4 / information-we-collect<br>Profile information: profile photo, banner/background images, and bio if provided. | Profiles/personas/linked accounts/relationships/settings and visibility defaults exceed photo/banner/bio examples.<br>FL-profile, FL-connectors; E-profiles, E-identity | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-5 / information-we-collect<br>Content you create: posts, messages, attachments, and related metadata. | Content includes typed works, resources, comments, reports and information about nonusers; bodies/media accessible to automated moderation/staff by scope.<br>FL-maincontent, FL-mainmsg, FL-versemsg, FL-publishing, FL-support; E-subjects, E-verse, E-messages | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-6 / information-we-collect<br>Usage/device data: logs for security/debugging and basic device/browser data. | Linked impressions/interactions/search queries, taste vectors/labels and operational AI exceed basic logs/device description; logs may retain full headers/query.<br>FL-aesthetic, FL-hubsignals, FL-observer, FL-session; E-verse, E-events, E-observer, E-server, E-synthetic | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-7 / information-we-collect<br>Cookies: session cookies and security cookies (for example CSRF protection). | Session/XSRF plus local/session draft tokens, searches, composer and navigation state need a similar-technologies inventory.<br>FL-visitor, FL-signup, FL-session; E-register, E-server, E-browser | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-8 / how-we-use-information<br>Provide and operate the service (account access, content delivery, messaging). | Core operation supported; recommendation/semantic profiling, AI creation/naming, moderation and optional connector purposes materially omitted.<br>FL-creation, FL-aesthetic, FL-hubsignals, FL-embedding; E-planner, E-events, E-verse, E-embed | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-9 / how-we-use-information<br>Secure the service (fraud prevention, abuse detection, and rate limiting). | Anti-abuse/rate/code/auth/moderation exist; automated safety decisions and staff evidence use need explanation.<br>FL-moderation, FL-session, FL-admin; E-moderation, E-security, E-ratelimit | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-10 / how-we-use-information<br>Improve performance and reliability (monitoring and debugging). | Telemetry/probes and routed AI infrastructure diagnosis support purpose; provider transfer and retention omitted.<br>FL-observer, FL-aicost; E-observer, E-observerai, E-runtime | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-11 / how-we-use-information<br>Send transactional emails (verification codes and security notices). | Verification/security sender exists; live selected mode log; optional opt-in count digest and waitlist contact intentions separate.<br>FL-signup, FL-session, FL-presence; E-email, E-digest, E-runtime | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-12 / how-we-share-information<br>We share information only as needed to operate the service, including with service providers that help us run Rora. | Operational providers include AI and fonts/remote media; necessity for each disclosure is an operator/legal assessment, not established by existence of an integration.<br>FL-aicost, FL-seed, FL-observer, FL-visitor; E-runtime, E-provider, E-observer, E-browser | Outside-repo fact or operator decision required<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-13 / how-we-share-information<br>Infrastructure/hosting providers (application, database, and storage). | OVH self-hosted data, Railway workers/app, Vercel, Cloudflare/Tailscale roles; old managed/backup copies. Contracted regions unknown.<br>FL-infrastructure; E-infra, E-db | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-14 / how-we-share-information<br>Email delivery providers for verification and security emails. | Resend path exists, selected mode log; provider tracking/bounce/retention and live config unresolved.<br>FL-session, FL-presence; E-email, E-runtime | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-15 / how-we-share-information<br>OAuth providers when you choose those sign-in methods. | Optional Google/Discord scopes; connector imports and profile privacy require detail.<br>FL-oauth, FL-connectors; E-passport, E-spotify | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-16 / how-we-share-information<br>Real-time communications providers for voice/video features. | LiveKit capability; current deployed account/host enablement unknown.<br>FL-calls; E-calls, E-synthetic | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-17 / how-we-share-information<br>GIF providers when you search for GIFs. | Giphy server search proxy; selected media URLs load remotely; Tenor metadata accepted does not prove active search provider.<br>FL-external; E-giphy | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-18 / how-we-share-information<br>We may also share information if required by law, or to protect the rights, safety, and security of Rora and its users. | No disclosure-to-authority/legal-request workflow or actual disclosures inspected. Safety data/case records exist.<br>FL-moderation, FL-support, FL-admin; E-reports, E-feedback | Outside-repo fact or operator decision required<br>Owner incident/legal-request practices and applicable-law research |
| CLAIM-privacy-committed_head-19 / third-party-content-and-embedded-media<br>Some user content may include links or embedded media hosted by third parties. When media is loaded directly from third-party domains, that third party may receive your IP address and request metadata. | Direct remote media/fonts expose browser request metadata; some search/backend/media gateway proxy paths exist. Proxy does not cover every image/provider or remove originals metadata.<br>FL-external, FL-media, FL-visitor, FL-embedding; E-giphy, E-upload, E-browser, E-embed | Supported and adequately described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-20 / third-party-content-and-embedded-media<br>Where feasible, we route certain discovery requests through our backend to reduce exposure. | Direct remote media/fonts expose browser request metadata; some search/backend/media gateway proxy paths exist. Proxy does not cover every image/provider or remove originals metadata.<br>FL-external, FL-media, FL-visitor, FL-embedding; E-giphy, E-upload, E-browser, E-embed | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-21 / cookies-and-similar-technologies<br>We use cookies to keep you signed in and protect your account and the service. Session cookies are typically required for core functionality. | Authentication/security cookies supported; complete local/session/history inventory includes sensitive draft data and behavior caches. Browser settings can break login but do not erase server events.<br>FL-visitor, FL-signup, FL-session; E-server, E-register, E-oauthui, E-browser | Supported but incompletely described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-22 / cookies-and-similar-technologies<br>You can control cookies through browser settings, but disabling cookies may break login and other features. | Authentication/security cookies supported; complete local/session/history inventory includes sensitive draft data and behavior caches. Browser settings can break login but do not erase server events.<br>FL-visitor, FL-signup, FL-session; E-server, E-register, E-oauthui, E-browser | Supported and adequately described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-23 / data-retention<br>We retain information as long as needed to provide the service and comply with legal obligations. We may delete or anonymize data when it is no longer needed. | Category-specific configured lifetimes differ; some jobs observed, others schedule unknown; raw histories/buckets/audit/migration/backup copies lack demonstrated universal purge. Nulled references are not proven anonymous.<br>FL-deletion, FL-aesthetic, FL-observer, FL-infrastructure; E-server, E-runtime, E-manifest, E-infra | Supported but incompletely described<br>Retention schedule, operation proof, erasure engineering and policy specificity |
| CLAIM-privacy-committed_head-24 / data-retention<br>Beta note: certain event logs and activity streams may be retained for limited periods based on operational needs. | Category-specific configured lifetimes differ; some jobs observed, others schedule unknown; raw histories/buckets/audit/migration/backup copies lack demonstrated universal purge. Nulled references are not proven anonymous.<br>FL-deletion, FL-aesthetic, FL-observer, FL-infrastructure; E-server, E-runtime, E-manifest, E-infra | Supported but incompletely described<br>Retention schedule, operation proof, erasure engineering and policy specificity |
| CLAIM-privacy-committed_head-25 / security<br>We use reasonable security measures including HTTPS, access controls, and monitoring. However, no system is 100% secure. | HTTPS/access checks/RLS/monitoring implemented; service-role/operator access remains. At-rest encryption and E2EE not proven; public attachment/log risks require action. Reasonableness is not certified.<br>FL-session, FL-admin, FL-media, FL-infrastructure; E-server, E-privsession, E-infra, E-synthetic | Supported but incompletely described<br>Remediate confirmed issues and assess security representations |
| CLAIM-privacy-committed_head-26 / your-choices-and-rights<br>You can update profile information in the app. | Ordinary profile edits supported; exact-DOB correction absent from null-only completion.<br>FL-profile, FL-age; E-identity, E-profiles, E-birthdayservice | Supported and adequately described<br>Privacy detail and factual verification |
| CLAIM-privacy-committed_head-27 / your-choices-and-rights<br>You can request account deletion by contacting us (beta: manual processing). | Self-service request/hold/cancel with owner blockers and force dormancy now exists; manual-only beta description is stale and full erasure unproven.<br>FL-deletion; E-delete, E-privacy | Contradicted or materially overstated<br>Update actual workflow and engineering/process limits |
| CLAIM-privacy-committed_head-28 / your-choices-and-rights<br>Depending on your location, you may have rights to access, correct, or delete personal data. | Location-dependent rights are a legal question; comprehensive access/export/correction/objection case process not found. Contact route alone does not implement statutory handling.<br>FL-support, FL-deletion; E-feedback, E-delete | Product/process capability missing; wording alone cannot implement it<br>Rights applicability research plus owner process/tooling |
| CLAIM-privacy-committed_head-29 / children-s-privacy<br>The service is not intended for children under 16. We do not knowingly collect personal information from children under 16. If you believe a child provided personal information, contact us and we will take steps to delete it. | Audience intent under16 excluded in Terms; self-declared final DOB checks current tree only. Pre-age pending collection and waitlist lack hard age check; no automatic underage report/erasure procedure proved.<br>FL-age, FL-signup, FL-waitlist; E-signup, E-guard, E-birthday, E-birthdayreport | Outside-repo fact or operator decision required<br>Audience/knowledge/manual response facts, age release and legal review |
| CLAIM-privacy-committed_head-30 / changes-to-this-policy<br>We may update this Privacy Policy over time. We will update the "Last updated" date and provide notice in-app if changes are material. | Date/version and in-app comparison exist; rendered production remains old; material notification/reacceptance/history is not complete universal evidence.<br>FL-signup, FL-oauth, FL-visitor; E-versions, E-consent, E-browser | Product/process capability missing; wording alone cannot implement it<br>Release/notice/acceptance procedure and testing |
| CLAIM-privacy-committed_head-31 / contact<br>Privacy questions? Contact: [historical personal-domain public contact redacted]. | Working business contact differs from deployed historical personal contact. Mailbox monitoring/legal operator facts unresolved.<br>FL-support, FL-visitor; E-privacy, E-browser | Outside-repo fact or operator decision required<br>Owner contact/process confirmation |

### Missing topics, kept separate from implementation

| Omission | Flows/evidence | Follow-up track |
| --- | --- | --- |
| OM-01 Operating entity, business/public contact and market scope | FL-visitor, FL-support; E-browser, E-bugs, E-controlplane, E-db, E-feedback, E-infra, E-landing, E-motion, E-server, E-supportreads | Owner facts + legal applicability |
| OM-02 Pre-account/waitlist/rejected signup and exact DOB/correction | FL-signup, FL-waitlist, FL-age; E-authcleanup, E-authmodel, E-birthday, E-birthdayreport, E-birthdayservice, E-browser, E-guard, E-oauthui, E-register, E-runtime, E-sessionguard, E-signup, E-synthetic, E-views, E-waitlist | Privacy + notice + engineering |
| OM-03 Linked personas, audience defaults, nonuser information and social graph | FL-profile, FL-ownership, FL-maincontent; E-delete, E-identity, E-profiles, E-runtime, E-settings, E-subjects, E-upload, E-verse | Privacy + Terms |
| OM-04 Public/restricted bytes, private-message processing and original metadata | FL-media, FL-mainmsg, FL-versemsg; E-db, E-infra, E-mediaauth, E-mediareview, E-mediarouter, E-messages, E-multer, E-privateattach, E-realtime, E-resource, E-resourceservice, E-server, E-subjects, E-upload, E-verse | Engineering + Privacy + upload notice |
| OM-05 Public creation visuals despite restricted Verse | FL-creation, FL-media; E-db, E-infra, E-ledger, E-mediaauth, E-mediarouter, E-messages, E-multer, E-planner, E-provider, E-resource, E-resourceservice, E-runtime, E-translation, E-upload | Product decision + notice |
| OM-06 Raw interaction/search history, inferred interests/vectors and ranking explanations | FL-hubsignals, FL-aesthetic, FL-signals; E-daily, E-db, E-embed, E-events, E-recs, E-runtime, E-selfschema, E-selfsignal, E-server, E-settings, E-verse, E-versemodel | Privacy + personalization engineering |
| OM-07 Distinct opt-out/reset collection, calculation, use and erasure semantics | FL-aesthetic, FL-hubsignals; E-daily, E-embed, E-events, E-recs, E-runtime, E-server, E-settings, E-verse, E-versemodel | Engineering + settings notice |
| OM-08 AI planning/naming, operational diagnosis, Vision and hosted embeddings | FL-creation, FL-seed, FL-observer, FL-embedding, FL-aicost; E-aimigration, E-anthropic, E-builder, E-db, E-embed, E-intelligence, E-ledger, E-mediareview, E-naming, E-observer, E-observerai, E-observerredact, E-observerretention, E-openai, E-opretention, E-planner, E-provider, E-resourceservice, E-runtime, E-server, E-translation, E-views | Privacy + AI/input notices + provider research |
| OM-09 Provider account regions/retention/training/contracts and cross-border arrangements | FL-aicost, FL-infrastructure; E-aimigration, E-anthropic, E-db, E-infra, E-intelligence, E-ledger, E-logger, E-naming, E-openai, E-provider, E-ratelimit, E-runtime, E-server | Owner/vendor facts + legal research |
| OM-10 Cookies/local/session/history keys, draft secrets and browser privacy choices | FL-visitor, FL-signup, FL-oauth; E-authcleanup, E-authmodel, E-birthday, E-browser, E-infra, E-landing, E-motion, E-oauthui, E-passport, E-register, E-runtime, E-server, E-signup | Cookie notice + engineering |
| OM-11 Staff/owner/scoped-support/automated moderation roles and appeals | FL-moderation, FL-support, FL-admin; E-appeals, E-bugs, E-controlplane, E-db, E-exports, E-feedback, E-guard, E-mediareview, E-moderation, E-observerai, E-opretention, E-privauth, E-privsession, E-reports, E-subjects, E-supportreads | Privacy + Terms + procedure |
| OM-12 Per-category retention, jobs, error/retry behavior and archive/backup copies | FL-deletion, FL-infrastructure, FL-observer; E-accountcron, E-db, E-delete, E-deletemodel, E-infra, E-logger, E-manifest, E-observer, E-observerai, E-observerredact, E-observerretention, E-opretention, E-ratelimit, E-runtime, E-server, E-synthetic | Operations/engineering + Privacy |
| OM-13 Account versus persona/content/community exit and ownerless continuation | FL-deletion, FL-personadelete, FL-ownership; E-accountcron, E-db, E-delete, E-deletemodel, E-manifest, E-messages, E-personapurge, E-resourceservice, E-runtime, E-synthetic, E-verse | Terms + Privacy + exit notices |
| OM-14 Access/export/DOB correction/objection and identity/response workflow | FL-support, FL-age, FL-deletion; E-accountcron, E-birthday, E-birthdayreport, E-birthdayservice, E-bugs, E-controlplane, E-db, E-delete, E-deletemodel, E-feedback, E-guard, E-manifest, E-oauthui, E-register, E-runtime, E-sessionguard, E-supportreads, E-synthetic, E-views | Process/tooling + researched rights |
| OM-15 Guardian/eligibility collection timing and knowledge response | FL-age, FL-signup, FL-waitlist; E-authcleanup, E-authmodel, E-birthday, E-birthdayreport, E-birthdayservice, E-browser, E-guard, E-oauthui, E-register, E-runtime, E-sessionguard, E-signup, E-synthetic, E-views, E-waitlist | Owner + legal research + engineering |
| OM-16 Content license duration/scope, member ownership, redistribution and AI derivatives | FL-publishing, FL-seed, FL-creation, FL-ownership; E-builder, E-db, E-delete, E-embed, E-ledger, E-naming, E-planner, E-provider, E-reader, E-resourceservice, E-runtime, E-showcase, E-translation, E-verse, E-views | Terms + operator license decisions |
| OM-17 Copyright complaint procedure, permissions for third-party assets and takedown disputes | FL-seed, FL-moderation, FL-publishing; E-appeals, E-builder, E-db, E-embed, E-guard, E-mediareview, E-moderation, E-naming, E-provider, E-reader, E-reports, E-resourceservice, E-runtime, E-showcase, E-subjects, E-translation, E-verse, E-views | Legal research + manual procedure |
| OM-18 Backer entitlements, reservations/referrals, optional ads and future commercialization | FL-commercial, FL-ownership; E-backer, E-db, E-delete, E-runtime, E-signup, E-verse | Terms + operator plans; no checkout/price promise inferred |
| OM-19 Material changes, durable version/acceptance history and notices | FL-signup, FL-oauth; E-authcleanup, E-authmodel, E-birthday, E-oauthui, E-passport, E-register, E-runtime, E-signup | Engineering + policy maintenance |
| OM-20 Optional connectors/calls, scope/revocation/recording and release state | FL-connectors, FL-calls; E-calls, E-passport, E-profiles, E-spotify, E-synthetic | Product/provider facts + Privacy/Terms |
| OM-21 Availability, exports and shutdown/restore behavior for community content | FL-ownership, FL-personadelete; E-delete, E-messages, E-personapurge, E-resourceservice, E-runtime, E-verse | Terms + operations |
| OM-22 Dispute/governing-law/liability/warranty/indemnity choices | FL-commercial; E-backer, E-db, E-signup | Legal research; no invented clauses |

### Signup/settings/landing/email representations

| Surface / statement | Actual practice | Status / evidence |
| --- | --- | --- |
| REP-01 Deployed landing<br>There’s no single public timeline, no algorithm pushing content at you. | Ranked Verse recommendations and aesthetic feed/taste mechanisms exist. Broad no-algorithm wording is materially overstated. Local replacement describes scoped Main feed differently. | Contradicted or materially overstated; E-browser, E-events, E-verse |
| REP-02 Deployed landing<br>You have full control; completely closed to outsiders. | Owner access controls are scoped, public creation images/DM bytes differ, staff systems/host retain authority. Broad confidentiality/absolute owner-control reading unsupported. | Supported but incompletely described; E-browser, E-translation, E-messages, E-controlplane |
| REP-03 Deployed landing<br>Free to join/use/create/join Verses; transparent if that changes. | No runtime checkout/payment pipeline found in searched roots; current free representation observed. No promise free forever. Commercial plan and price-change procedure owner facts. | Outside-repo fact or operator decision required; E-browser, E-backer |
| REP-04 Current local landing<br>Rora suggests places rather than posts, explains why, and lets you switch any of that off. | Main Verse recommendation controls/explanations exist; scope matters because aesthetics ranks content and raw event collection can continue after selected opt-outs. | Supported but incompletely described; E-browser, E-events, E-verse, E-settings |
| REP-05 Current local landing<br>Invite only, unlisted or public; unlisted reachable by address without being listed. | Directionally aligned distinct access/discovery states; file/identity-publication scope and staff access need separate notices. | Supported but incompletely described; E-browser, E-verse, E-translation |
| REP-06 Current local landing<br>Rora prepares structure, appearance and framing; you add posts/works/images/conversations. | Text brief AI planning and bounded scaffold match current creation path; model-generated naming and inferred labels are separate. | Supported and adequately described; E-browser, E-planner, E-provider |
| REP-07 Current local landing<br>Separate name/image/bio for every Verse; each place sees the version you set up. | Persona customization implemented but remains linked to main account internally; visibility defaults and public projections govern. | Supported but incompletely described; E-browser, E-profiles, E-verse |
| REP-08 Signup birthday field<br>16+ · Not public; your birthday stays off your public profile. | Exact date is not ordinary session/public projection; staff/database still store it. Current final validation/local release caveat and null-only correction apply. | Supported but incompletely described; E-birthdayservice, E-synthetic, E-birthdayreport |
| REP-09 Signup/OAuth checkbox<br>I agree to the Terms of Service and Privacy Policy. | False default with draft restore; final schema requires two booleans. Server version stamping/persistence failure/history gaps. | Supported but incompletely described; E-register, E-oauthui, E-consent, E-signup |
| REP-10 Aesthetic settings<br>Learn from what I do here; Start my taste over; save search history. | Selected read/reset/named-history behavior exists; independent learning and query-copy writers remain. | Contradicted or materially overstated; E-verse |
| REP-11 Waitlist<br>Leave your email first. Add the rest only if you want to. | Email required; name/Instagram/reason optional; no account/age or policy acceptance gate on endpoint. Launch-notification intention needs retention/use process. | Supported but incompletely described; E-waitlist, E-browser |
| REP-12 Email templates/digest<br>Verification/security code messages and optional unread digest. | Templates transmit code/transactional content; digest count groups only, opt-in; actual selected sender log mode and scheduling/tracking outside confirmation. | Supported but incompletely described; E-email, E-digest, E-runtime |


### Absolute-claim check

The inspected Terms/Privacy do **not** contain a blanket “no tracking,” “no sale/sharing,” “anonymous,” “end-to-end encrypted,” “no AI training/provider access,” “all data stays in one location” or “free forever” promise. These are missing questions for later assessment, not fabricated policy contradictions. Qualified security/retention/minimization wording still needs the actual limitations above. The deployed landing does contain a broad no-algorithm claim and a current-free-with-possible-change statement; the former conflicts with implementation, the latter is not permanent pricing. “Private” row authorization, a hashed code, an aggregate/vector, an owner grant or a private network does not establish any of those absolutes.

## Prioritized findings and work categories

**Fixed by this recon: none.** **Partially fixed/pre-existing work:** birthday schema and current validators/UI exist but release/enforcement/correction gaps remain; selected retention jobs have observed success but cross-store erasure is not proved. **Deferred:** every remediation/operations/policy change below awaits the researched execution brief. **Audit mismatches:** stale manual-deletion policy; “manifest checked before every purge” comment versus caller; old “no media classify endpoint” comment versus current worker `/moderation/scan-media`; older managed-primary reports versus dated OVH cutover; optional SDKs versus actual routing/enablement; public no-algorithm representation versus ranking. These are factual discrepancies, not silently fixed product behavior.

| Finding/priority | Evidence and affected mechanism | Required next action / track |
| --- | --- | --- |
| F-01 P1 Private Main message bytes use public storage | Uploader defaults to public rora-media (live flag verified); fallback files are publicly served. Membership checks only govern message rows.<br>FL-mainmsg, FL-media; E-messages, E-upload, E-server, E-db, E-mediaauth | Private delivery/migration decision and isolated unauthed/revoked-member byte tests.<br>engineering |
| F-02 P1 Request logs can retain authentication material | Pino-http has no redaction configuration; installed serializer preserves Cookie/Authorization/code query in synthetic check. Real logs not inspected.<br>FL-session, FL-oauth, FL-infrastructure; E-server, E-logger, E-synthetic | Boundary redaction; sanitized deployed sink check; historical log retention/access decision.<br>engineering/operations |
| F-03 P1 Aesthetic choices do not govern every writer/history copy | Tracking gate affects some reads, separate profile writers continue; disabled search history still retains query in event meta and updates taste.<br>FL-aesthetic, FL-hubsignals; E-verse, E-events, E-daily, E-settings | Define collection/use/reset semantics across writers/readers/jobs and verify isolated opt-out fixtures.<br>engineering/notices |
| F-04 P1 Complete cross-store erasure is unproved | No demonstrated global object/Redis/provider/log/backup/migration purge;16 migration tables retained. Null references can leave linkable JSON/text/subject IDs.<br>FL-deletion, FL-media, FL-infrastructure, FL-moderation; E-deletemodel, E-manifest, E-db, E-runtime, E-infra | Per-category/store erasure and backup restore reconciliation; demonstrate byte/derived-copy cleanup.<br>engineering/operations |
| F-05 P1 Cleanup scheduling and retry safety gaps | Account sweep only suggested schedule; runtime never calls manifest guard;9 direct-user FK columns unclassified. Early deletion-request user nulling can impair retry linkage. Persona sweep continues on some errors.<br>FL-deletion, FL-personadelete; E-accountcron, E-deletemodel, E-manifest, E-synthetic, E-personapurge | Isolated failure/retry proof, FK disposition coverage and observable operating schedules. Unclassified FK is not proof a row survives.<br>engineering/operations |
| F-06 P1 Age enforcement and policy rollout differ | Live birthday schema, local final validators/UI, deployed old policy. Pending credentials can precede server DOB check; requireAuth does not globally enforce missing birthday/assent.<br>FL-age, FL-signup, FL-oauth; E-birthdayreport, E-browser, E-birthday, E-guard, E-signup | Audience and exact-date necessity decision; complete release alignment, correction/rejection handling.<br>release/engineering/privacy |
| F-07 P1 AI and inferred-data purposes absent from current disclosure | Observed OpenAI translation/naming, Anthropic operational advice; hosted embeddings and optional Vision. No verified provider zero-retention/no-training arrangement.<br>FL-creation, FL-seed, FL-observer, FL-embedding, FL-aicost, FL-aesthetic; E-runtime, E-planner, E-provider, E-observer, E-openai, E-embed | Verify applicable provider account/contract settings and naming input eligibility (view/query lacks visibility filters, F-20); assess disclosures.<br>privacy/vendor review |
| F-08 P2 Assent evidence can fail or overwrite history | Completion catches acceptance persistence failure; accept endpoint stamps current server versions, and latest settings overwrite prior accepted versions/times.<br>FL-signup, FL-oauth, FL-age; E-signup, E-consent, E-versions | Durable acceptance failure behavior/version hash/history and rollout/reacceptance tests.<br>engineering/policy process |
| F-09 P2 Policy manual-deletion description and broader rights tools differ | Self-service hold/force/blocker exists; policy says beta manual. General personal-data export, DOB correction UI and rights-request SLA/verification procedure not found.<br>FL-deletion, FL-support, FL-age; E-privacy, E-delete, E-birthdayservice, E-feedback | Describe actual capabilities; separate account deletion from broader data-request process.<br>privacy/process/engineering |
| F-10 P2 Signup browser drafts retain tokens and verification codes | Current draft includes signupToken/verificationCode and identity/backer data in local/session storage;6h check only local fallback, not returned session draft.<br>FL-signup, FL-oauth; E-register, E-oauthui | Minimize sensitive fields; align expiry/scope/success/restart/logout cleanup.<br>engineering/cookies |
| F-11 P2 Creation images public independently of Verse privacy | Creation visual resource is always visibility public for hero/background/search.<br>FL-creation, FL-media, FL-ownership; E-translation, E-resourceservice, E-db | Confirm public identity/discovery intent and upload notice, or change access behavior later.<br>product notice/engineering |
| F-12 P2 No universal original metadata stripping | Server writes file.buffer unchanged; crop/dimension parsing does not strip every original.<br>FL-media, FL-mainmsg, FL-creation; E-upload, E-resource, E-multer | Decide per-route sanitation/original retention; avoid universal EXIF-removal claim.<br>privacy/engineering decision |
| F-13 P2 Email capability differs from observed sender selection | Live DB email_sender_mode log; local Resend key absent. Actual deployed email account and tracking/digest schedule unverified.<br>FL-signup, FL-session, FL-presence, FL-waitlist; E-runtime, E-email, E-synthetic, E-digest | Read-only deployed selection/provider check; confirm delivery, bounce/open/click and optional marketing practices.<br>operations/privacy |
| F-14 P2 Configured retention is not proof of operating purge | Standalone auth/account/persona/inbox scripts lack verified schedule; retain_until does not run itself. Selected in-process retention successes were observed.<br>FL-infrastructure, FL-observer, FL-aicost, FL-deletion; E-server, E-runtime, E-authcleanup, E-accountcron, E-observerretention, E-aimigration | Assign owner, schedule, metric and exception handling per category before lifetime promises.<br>operations/privacy |
| F-15 P2 Owner/member/staff relationships need distinct Terms treatment | Community administration, scoped support and operator DB access differ. Owner authority does not transfer member copyrights or all personal data.<br>FL-ownership, FL-publishing, FL-support, FL-admin, FL-moderation; E-verse, E-supportreads, E-controlplane, E-terms | Research publication licenses, owner duties, transfer/removal/continuity and member expectations.<br>terms/operator decisions |
| F-16 P2 Policy/contact sources have different release states | Working Privacy Sep5/business contact versus production March12/historical personal-domain contact; local landing differs from production.<br>FL-visitor, FL-signup, FL-age; E-browser, E-privacy, E-terms, E-versions, E-legalreport, E-landingreport | Approved effective date/version/notice/changelog/link rollout coordinated with concurrent work.<br>release/legal maintenance |
| F-17 P3 Optional and legacy systems cannot be described uniformly active | Retained old recipe instances/tables; local Spotify/LiveKit/Vision/Giphy unconfigured does not establish deployed disablement; Openverse adapter is capability only.<br>FL-signals, FL-connectors, FL-calls, FL-seed, FL-external; E-db, E-runtime, E-synthetic, E-calls, E-spotify | Verify deployment-specific flags/providers and distinguish availability from historical retention.<br>policy inventory/operations |
| F-18 P2 Operational redaction does not universally exclude personal information | Credential pattern/key redaction leaves arbitrary strings/route/error context and identifiers potentially identifying; AI ledgers link runs to actors/Verses.<br>FL-observer, FL-aicost; E-observer, E-observerredact, E-ledger | Allowlist provider payload fields and test synthetic personal-text cases; retention/vendor disclosure.<br>engineering/privacy |
| F-20 P1 Aesthetic naming lacks a public-post eligibility boundary | Live source-view post branch has no post visibility/moderation filter and labels moderation approved; builder candidate query also lacks a visibility predicate. Eligible embedded post images/captions can reach naming. Actual private transfer was not observed.<br>FL-seed, FL-aicost, FL-embedding; E-views, E-builder, E-naming, E-runtime | Define source eligibility; isolate restricted-post fixture through features/view/selection/provider mock; assess retained sample captions/URLs and opt-out/deletion effects.<br>engineering/privacy/AI input notice |
| F-19 P2 Deployed landing’s no-algorithm claim conflicts with ranking | Ranked Verse recommendations and aesthetic feed/taste mechanisms exist. Broad no-algorithm wording is materially overstated. Local replacement describes scoped Main feed differently.<br>FL-hubsignals, FL-aesthetic, FL-visitor; E-browser, E-events, E-verse | Align public landing and all recommendation/settings claims with actual scope and opt-out semantics; coordinate with concurrent landing work.<br>landing release + representations review |

## Bounded owner questions and research inputs

These questions were deferred until useful recon was complete. No legal entity, region, applicable law, transfer mechanism, content-license choice, refund promise, arbitration provision or liability suitability was guessed. Legal researchers should map verified facts to applicable law and evaluate the existing provisions; accepting a policy is not itself the legal basis for each flow.

| Priority/question | Why and existing evidence | What it blocks / narrow verification |
| --- | --- | --- |
| Q-01 P1 Who operates Rora legally, from what business location, and which public legal/privacy contact should be used? | Identifies responsible operator and notice/contact details. Current local business mailbox differs from deployed historical personal contact; no entity verified. | Accurate drafting and publication<br>Supply registered/person operator name, public business/service address where appropriate, and monitored mailbox owner; no personal location inferred. |
| Q-02 P1 Which markets are targeted/available, what audience/age is intended, and why retain exact DOB? | Determines applicability research, eligibility/children handling and collection scope. Terms16 and guardian wording; exact-DOB schema/local gate, pending/pre-account collection, no guardian workflow. | Accurate age/rights/market drafting and publication<br>List intended/offered markets and exclusions; choose minimum age/guardian approach and exact-date versus eligibility rationale. |
| Q-03 P1 Which deployed provider accounts, regions, contracts and retention/training/tracking settings actually apply? | Cannot promise regions, processor status, transfer safeguards, no training or short retention from code. Active OpenAI/Anthropic ledger routes; OVH/Railway/Vercel/Cloudflare/Tailscale documented; Resend log mode; optional integrations unresolved. | Accurate vendor/transfer disclosures; some deployment choices<br>Read-only export/screenshot of per-service region and account setting names, applicable DPAs/contracts and options for AI, mail, media/calls/connectors; redact credentials. |
| Q-04 P1 What are the real backup, old-project, mailbox/download and log retention/erasure practices? | Determines actual retention/deletion statements and necessary operational work. 16 migration copies, old managed project, stopped WSL volumes, dated OVH backups; logging risk and no complete copy erasure. | Accurate retention drafting and reliable deletion promises<br>Owner-run inventory of copy category, host, responsible person, rotation period, deletion trigger, access and restore-erasure reconciliation; do not send user contents. |
| Q-05 P1 What is the intended behavior of learning/search/reset controls and private attachments? | Some expectations require engineering changes before notices can truthfully describe them. Independent learning writers/search copies; public Main attachments and creation visuals. | Affected promises/publication if implementation is to be represented as corrected<br>Approve control semantics by collection/calculation/use/display/history dimension and public-vs-private byte policy; later isolated tests implement that decision. |
| Q-06 P1 Who handles data requests, underage reports, incidents, moderation/copyright complaints and staff access? | A notice cannot create an operational capability or confirm actual offline conduct. Contact/case/appeal routes and scoped support exist; broad export/DOB-correction/SLA/manual process absent from evidence. | Accurate procedures/rights disclosures and publication<br>Provide responsible role, identity-check workflow, response tracking, authorized staff/contractors and escalation/deletion/incident steps without case contents. |
| Q-07 P2 What permissions should Rora and Verse owners have over member content, AI inputs/derivatives and community continuation? | Code does not determine license or ownership obligations. Existing broad operating/improving license; owner/member separation, generated scaffold, public works, ownerless dormancy and imported seed assets. | Substantive Terms drafting<br>Decide hosting/display/technical transformation, promotion/republication, AI input eligibility, post-exit license duration and ownership-transfer/shutdown expectations; legal research then reviews choices. |
| Q-08 P2 What are the commercial plans and contractual dispute/risk choices? | Pricing/refunds, promotions and legal clauses must reflect actual plans and applicable law. No checkout found; public currently-free statement, backer permanent ad-toggle/cap and reservations/referrals; existing USD100/12months cap. | Commercial/dispute clauses; optional future features can remain out of scope<br>Confirm paid/donation/ads/subscription plans and backer promises; give counsel/researcher jurisdiction and dispute/liability preferences, without importing another service’s terms. |
| Q-09 P2 Which release should the updated policies describe, and what is the material-change notice/acceptance plan? | Policy content/date/links and actual feature enforcement must agree. Committed HEAD/public pages versus dirty age/legal/landing variants and latest-only consent stamps. | Publication coordination<br>Choose approved feature release and effective date, old-version archive, reacceptance/decline behavior and in-app/email notice responsibility. |

## Coverage reconciliation and precise remaining gaps

| Metric | Count |
| --- | --- |
| database_relations | 261 |
| database_columns | 2977 |
| object_buckets | 3 |
| storage_containers | 273 |
| data_elements | 7760 |
| flows | 32 |
| recipients | 25 |
| browser_families | 22 |
| policy_clause_rows | 127 |
| material_policy_clause_rows | 125 |
| policy_omissions | 22 |
| public_representations | 12 |
| findings | 20 |
| source_payload_shapes | 4753 |
| source_browser_operations | 69 |
| route_use_candidates | 757 |
| literal_table_names | 161 |
| redis_rate_limit_candidates | 103 |
| event_payload_candidates | 1020 |
| source_external_host_candidates | 40 |

| Schema | Relations | Disposition |
| --- | --- | --- |
| _realtime | 4 | Framework/config metadata, active personal row use not universally established |
| auth | 23 | Framework/config metadata, active personal row use not universally established |
| extensions | 2 | Framework/config metadata, active personal row use not universally established |
| migration_backup | 16 | Legacy copies, no active purge linkage |
| net | 2 | Framework/config metadata, active personal row use not universally established |
| public | 190 | Domain flows assigned |
| realtime | 10 | Framework/config metadata, active personal row use not universally established |
| storage | 10 | Framework/config metadata, active personal row use not universally established |
| supabase_functions | 2 | Framework/config metadata, active personal row use not universally established |
| vault | 2 | Framework/config metadata, active personal row use not universally established |

All 190 public relations have a flow classification; no public relation was silently dropped. `sub_accounts` and `subaccounts` are source-literal compatibility aliases absent from the observed public schema; `verse_sub_accounts` is the actual relation. Tables/columns, stored views, FK actions, triggers, RLS metadata and deletion manifest references remain machine-readable. Nonpersonal schema/config/reference families are grouped because their role is service configuration, but names and fields remain individually enumerated. A nullable name/ID/JSON in those families can still be personal when used.

| Gap/scope | Disposition/detail | Next verification |
| --- | --- | --- |
| G-01 Database metadata | fully enumerated; processing partly traced; 261 relations/2977 columns/253FK/162policies/33triggers/293routines/3buckets;190 public,16 migration,55 framework. No actual row bodies. | Resolve per-container partly-traced purposes and deployment writers before asserting every table active. |
| G-02 Structured payloads | partly traced; 1730 JS/TS files parsed; 4753 object shape candidates, zero parse gaps. Fields/spreads enumerated; imports/computed keys/JSON passthrough and Python dicts require flow envelope, not false exhaustive content claims. | Use path/line catalogue for any later specific field-level change; no literal values included. |
| G-03 Runtime and provider enablement | partly traced; Read-only selected DB and public browser verified; no production business action or paid call. Local env booleans cannot prove deployed optional services. | Inspect deployed per-service config/provider account read-only after owner facts. |
| G-04 User records/security exploits | excluded with concrete reason; No private messages, birthdates, raw logs/HAR, tokens, object contents or user account actions needed for factual recon. | Later synthetic fixtures can prove authority/erasure; never probe another person’s files. |
| G-05 Provider contracts/regions/manual conduct | inaccessible/outside repo; DPAs, legal roles, hosting regions, vendor retention/training, staffing/support/offline exports/incidents unknown. | Q-01 through Q-09 bounded owner checklist. |
| G-06 Negative source findings | partly traced within stated scope; No runtime checkout/payment/advert tracker, general user-data export, guardian consent, cookie-choice/GPC/DNT handling, biometric identification, model fine-tuning, IndexedDB/service-worker registration found in searched runtime roots. Plain substring hits in component names/tests do not establish SDK use. | Check provider/hosting injection and offline practices; absence in source is not never collected. |
| G-07 Legacy source/schema mismatch | fully reconciled metadata; lineage partly traced; All live tables assigned; absent literal .from aliases and retained legacy recipes explicitly listed below. Old reports/comments are dated evidence. | Review retired writer reachability only if feature/lifecycle promises depend on it. |
| G-08 Naming source eligibility | partly traced; Resolved boundary: live post-source view and builder candidates lack post visibility/moderation filters. No actual private payload occurrence read. | Define public/restricted input eligibility and test eligible restricted-post synthetic fixture through provider mock; F-20. |
| G-09 Retention/execution/backups | partly traced; Configured intervals distinguished from observed in-process success; standalone schedule/byte deletion/provider/copy purge and restore reconciliation unproved. | R-series and F-04/F-05/F-14 engineering/owner steps. |
| G-10 Browser/public surfaces | fully traced anonymous observation; authenticated behavior source-traced; Fresh sessions, only GET/HEAD/OPTIONS; seven public/local pages. XSRF cookie observed before login; signup/private/provider state not exercised. | Use isolated authenticated fixtures later; hosting tags outside source unverified. |

### All discovered relations and storage boundaries

The per-column inventory is in JSON; this table is the exhaustive relation/bucket/nonrelational-container reconciliation, not a claim every field is an active public collection.

| Container | State / coverage | Linked flows / retention |
| --- | --- | --- |
| ST-db-_realtime.extensions | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-_realtime.feature_flags | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-_realtime.schema_migrations | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-_realtime.tenants | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.audit_log_entries | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.custom_oauth_providers | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.flow_state | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.identities | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.instances | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.mfa_amr_claims | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.mfa_challenges | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.mfa_factors | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.oauth_authorizations | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.oauth_client_states | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.oauth_clients | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.oauth_consents | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.one_time_tokens | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.refresh_tokens | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.saml_providers | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.saml_relay_states | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.schema_migrations | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.sessions | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.sso_domains | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.sso_providers | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.users | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.webauthn_challenges | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-auth.webauthn_credentials | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-extensions.pg_stat_statements | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-extensions.pg_stat_statements_info | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-migration_backup.dm_messages | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.friend_activity_events | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.inbox_events | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.main_messages | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.notifications | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.rora_posts | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.saved_content | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.self_verse_target_feature_jobs | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.session | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.user_profiles | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.verse_activity_events | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.verse_aesthetics_seed | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.verse_boards | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.verse_embedding_jobs | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.verse_sub_accounts | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-migration_backup.verse_user_settings | legacy with retained data; fully enumerated metadata; processing partly traced | FL-infrastructure, FL-deletion; R-backup, R-delete |
| ST-db-net._http_response | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-net.http_request_queue | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-public.account_deactivation_requests | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-deletion; R-backup, R-delete |
| ST-db-public.account_deletion_requests | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-deletion; R-backup, R-delete |
| ST-db-public.agent_docs | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.appeal_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-moderation; R-audit |
| ST-db-public.appeal_submissions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-moderation; R-audit |
| ST-db-public.automation_policies | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.automation_policy_conditions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.automation_policy_decisions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.automation_runtime_state | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.backer_claim_codes | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-commercial; R-unknown |
| ST-db-public.bug_report_comments | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-support; R-audit |
| ST-db-public.bug_report_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-support; R-audit |
| ST-db-public.bug_reports | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-support; R-audit |
| ST-db-public.call_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-calls; R-unknown |
| ST-db-public.call_participants | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-calls; R-unknown |
| ST-db-public.call_sessions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-calls; R-unknown |
| ST-db-public.call_webhook_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-calls; R-unknown |
| ST-db-public.channel_hub_attachment_stages | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-versemsg; R-media |
| ST-db-public.channel_hub_message_attachments | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-versemsg; R-media |
| ST-db-public.channel_hub_send_receipts | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-versemsg; R-media |
| ST-db-public.connector_activity | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-presence, FL-connectors; R-impression, R-inbox |
| ST-db-public.content_reports | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-moderation; R-audit |
| ST-db-public.dm_members | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-versemsg; R-media |
| ST-db-public.dm_messages | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-versemsg, FL-external; R-media, R-unknown |
| ST-db-public.dm_threads | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-versemsg; R-media |
| ST-db-public.email_verification_codes | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signup, FL-session; R-auth, R-browser, R-session |
| ST-db-public.event_consumer_cursors | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.feedback_responses | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-support; R-audit |
| ST-db-public.feedback_submissions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-support, FL-deletion; R-audit, R-backup, R-delete |
| ST-db-public.friend_activity_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-presence; R-impression, R-inbox |
| ST-db-public.friend_content_seen | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-profile; R-unknown |
| ST-db-public.friends | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-profile; R-unknown |
| ST-db-public.inbox_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-presence, FL-mainmsg; R-impression, R-inbox, R-media |
| ST-db-public.intelligence_accounting_gaps | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aicost; R-ledger |
| ST-db-public.intelligence_call_valuations | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-creation, FL-aicost; R-ledger |
| ST-db-public.intelligence_calls | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-creation, FL-seed, FL-aicost; R-ledger |
| ST-db-public.intelligence_pricing_rates | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aicost; R-ledger |
| ST-db-public.intelligence_pricing_revisions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aicost; R-ledger |
| ST-db-public.intelligence_routing_revisions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aicost; R-ledger |
| ST-db-public.intelligence_routing_rules | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aicost; R-ledger |
| ST-db-public.intelligence_runs | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-creation, FL-seed, FL-aicost; R-ledger |
| ST-db-public.main_message_participants | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-mainmsg; R-media |
| ST-db-public.main_message_threads | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-mainmsg; R-media |
| ST-db-public.main_messages | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-mainmsg, FL-external; R-media, R-unknown |
| ST-db-public.message_unread_signals | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-presence, FL-mainmsg; R-impression, R-inbox, R-media |
| ST-db-public.moderation_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-moderation; R-audit |
| ST-db-public.moderation_media_jobs | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-mainmsg, FL-moderation; R-audit, R-media |
| ST-db-public.moderation_policy_versions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-moderation; R-audit |
| ST-db-public.moderation_subject_state | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-mainmsg, FL-embedding, FL-moderation; R-audit, R-media, R-unknown |
| ST-db-public.notifications | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-presence; R-impression, R-inbox |
| ST-db-public.oauth_identities | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signup, FL-oauth; R-auth, R-browser |
| ST-db-public.pending_signups | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signup, FL-oauth; R-auth, R-browser |
| ST-db-public.platform_analyses | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-observer; R-observer |
| ST-db-public.platform_anomalies | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-observer; R-observer |
| ST-db-public.platform_client_errors | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-observer; R-observer |
| ST-db-public.platform_emergency_state | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.platform_heartbeats | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-observer; R-observer |
| ST-db-public.platform_incident_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-observer; R-observer |
| ST-db-public.platform_incidents | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-observer; R-observer |
| ST-db-public.platform_observations | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-observer; R-observer |
| ST-db-public.platform_observer_reports | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-observer; R-observer |
| ST-db-public.platform_observer_runs | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-observer; R-observer |
| ST-db-public.platform_observer_state | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-observer; R-observer |
| ST-db-public.platform_probe_observations | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-observer; R-observer |
| ST-db-public.platform_process_runs | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-embedding, FL-observer; R-observer, R-unknown |
| ST-db-public.platform_recommendations | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-observer; R-observer |
| ST-db-public.privilege_audit_log | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.privileged_accounts | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.privileged_execution_intents | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.privileged_ops_runs | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.privileged_sessions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.profile_verse_comments | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-publishing; R-unknown |
| ST-db-public.profile_verse_likes | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-publishing; R-unknown |
| ST-db-public.profile_verse_publications | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-publishing; R-unknown |
| ST-db-public.profile_verse_shares | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-publishing; R-unknown |
| ST-db-public.rora | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signup, FL-age, FL-session, FL-profile, FL-deletion; R-auth, R-backup, R-browser, R-delete, R-session, R-unknown |
| ST-db-public.rora_comments | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-maincontent; R-unknown |
| ST-db-public.rora_main_settings | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-session, FL-profile; R-auth, R-session, R-unknown |
| ST-db-public.rora_post_likes | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-maincontent; R-unknown |
| ST-db-public.rora_post_shares | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-maincontent; R-unknown |
| ST-db-public.rora_post_views | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-maincontent; R-unknown |
| ST-db-public.rora_posts | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-maincontent, FL-publishing, FL-external, FL-personadelete; R-delete, R-unknown |
| ST-db-public.rora_support_service_policies | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-support; R-audit |
| ST-db-public.saved_content | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-maincontent; R-unknown |
| ST-db-public.self_verse_interest_profiles | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.self_verse_media_clusters | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.self_verse_signal_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.self_verse_target_feature_jobs | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.self_verse_target_features | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.self_verse_target_signal_stats | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.session | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-age, FL-oauth, FL-session, FL-deletion; R-auth, R-backup, R-browser, R-delete, R-session, R-unknown |
| ST-db-public.system_settings | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-public.user_blocks | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-profile; R-unknown |
| ST-db-public.user_case_notes | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-moderation; R-audit |
| ST-db-public.user_connectors | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-oauth, FL-connectors; R-auth, R-browser, R-inbox |
| ST-db-public.user_presence | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-presence; R-impression, R-inbox |
| ST-db-public.user_profiles | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-oauth, FL-profile, FL-connectors; R-auth, R-browser, R-inbox, R-unknown |
| ST-db-public.user_verse_activity_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-presence; R-impression, R-inbox |
| ST-db-public.username_reservation_requests | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-commercial; R-unknown |
| ST-db-public.username_reservations | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-commercial; R-unknown |
| ST-db-public.verse_activity_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-presence; R-impression, R-inbox |
| ST-db-public.verse_aesthetic_builder_runs | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-seed; R-ledger |
| ST-db-public.verse_aesthetics_seed | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-embedding, FL-seed; R-ledger, R-unknown |
| ST-db-public.verse_ambient_state | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.verse_audit_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-ownership; R-unknown |
| ST-db-public.verse_board_items | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-maincontent; R-unknown |
| ST-db-public.verse_boards | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-maincontent; R-unknown |
| ST-db-public.verse_builder_feature_sources | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-seed; R-ledger |
| ST-db-public.verse_cadence_runs | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.verse_cadences | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.verse_canonical_similarity_snapshots | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-seed; R-ledger |
| ST-db-public.verse_channel_access_requests | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-versemsg; R-media |
| ST-db-public.verse_channel_pins | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-versemsg; R-media |
| ST-db-public.verse_chat_channel_reads | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-versemsg; R-media |
| ST-db-public.verse_chat_channels | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-versemsg; R-media |
| ST-db-public.verse_chat_memberships | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-versemsg; R-media |
| ST-db-public.verse_chat_messages | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-versemsg, FL-external; R-media, R-unknown |
| ST-db-public.verse_chat_presence | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-presence; R-impression, R-inbox |
| ST-db-public.verse_chat_room_members | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-versemsg; R-media |
| ST-db-public.verse_chat_rooms | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-versemsg; R-media |
| ST-db-public.verse_classification_tripwire | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aesthetic; R-browser, R-impression, R-taste |
| ST-db-public.verse_config_revisions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-creation; R-ledger |
| ST-db-public.verse_configs | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-creation, FL-infrastructure; R-backup, R-ledger |
| ST-db-public.verse_dismissed_suggestions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-hubsignals; R-taste |
| ST-db-public.verse_dormancy_records | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-ownership, FL-deletion; R-backup, R-delete, R-unknown |
| ST-db-public.verse_embedding_jobs | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-embedding; R-unknown |
| ST-db-public.verse_events | foundation/reference or activity unresolved from safe evidence; fully enumerated metadata; processing partly traced | FL-ownership; R-unknown |
| ST-db-public.verse_explore_engagement_tripwire | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aesthetic; R-browser, R-impression, R-taste |
| ST-db-public.verse_feed_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aesthetic; R-browser, R-impression, R-taste |
| ST-db-public.verse_feed_impressions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aesthetic; R-browser, R-impression, R-taste |
| ST-db-public.verse_feed_post_features | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-embedding; R-unknown |
| ST-db-public.verse_feed_score_tripwire | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aesthetic; R-browser, R-impression, R-taste |
| ST-db-public.verse_feed_user_profiles | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aesthetic; R-browser, R-impression, R-taste |
| ST-db-public.verse_global_stats_daily | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-hubsignals; R-taste |
| ST-db-public.verse_hearth_drops | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.verse_hearth_pins | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.verse_hub_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-hubsignals; R-taste |
| ST-db-public.verse_invites | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-ownership; R-unknown |
| ST-db-public.verse_join_requests | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-ownership; R-unknown |
| ST-db-public.verse_likes | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-hubsignals; R-taste |
| ST-db-public.verse_memberships | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-ownership, FL-personadelete; R-delete, R-unknown |
| ST-db-public.verse_metadata | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-public.verse_moderation_actions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-moderation; R-audit |
| ST-db-public.verse_moderation_reports | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-moderation; R-audit |
| ST-db-public.verse_open_hours_featured_responses | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.verse_open_hours_streaks | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.verse_operational_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-observer; R-observer |
| ST-db-public.verse_operational_rollups | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-observer; R-observer |
| ST-db-public.verse_owner_audit_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-ownership; R-unknown |
| ST-db-public.verse_ownership_transfer_requests | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-ownership; R-unknown |
| ST-db-public.verse_pair_stats_daily | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-hubsignals; R-taste |
| ST-db-public.verse_platform_containment | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.verse_platform_containment_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.verse_presence_traces | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-presence; R-impression, R-inbox |
| ST-db-public.verse_prompt_response_reactions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.verse_prompt_responses | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.verse_prompts | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-signals; R-unknown |
| ST-db-public.verse_recipe_instances | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-creation; R-ledger |
| ST-db-public.verse_referral_conversions | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-ownership, FL-commercial; R-unknown |
| ST-db-public.verse_referrals | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-ownership, FL-commercial; R-unknown |
| ST-db-public.verse_resource_import_runs | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-seed; R-ledger |
| ST-db-public.verse_resource_links | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-creation, FL-media; R-ledger, R-media |
| ST-db-public.verse_resources | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-creation, FL-publishing, FL-media, FL-personadelete; R-delete, R-ledger, R-media, R-unknown |
| ST-db-public.verse_search_history | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aesthetic; R-browser, R-impression, R-taste |
| ST-db-public.verse_seed_asset_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-seed; R-ledger |
| ST-db-public.verse_seed_asset_features | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-embedding, FL-seed; R-ledger, R-unknown |
| ST-db-public.verse_seed_assets | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-embedding, FL-seed; R-ledger, R-unknown |
| ST-db-public.verse_seed_embedding_jobs | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-embedding, FL-seed; R-ledger, R-unknown |
| ST-db-public.verse_seed_fetch_state | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-seed; R-ledger |
| ST-db-public.verse_service_bindings | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.verse_service_results | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.verse_service_taps | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-admin; R-audit, R-observer, R-session |
| ST-db-public.verse_settings | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-public.verse_setup_tasks | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-ownership; R-unknown |
| ST-db-public.verse_sub_accounts | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-profile, FL-creation, FL-aesthetic, FL-personadelete; R-browser, R-delete, R-impression, R-ledger, R-taste, R-unknown |
| ST-db-public.verse_support_access_events | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-support; R-audit |
| ST-db-public.verse_support_grant_capabilities | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-support; R-audit |
| ST-db-public.verse_support_grants | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-support; R-audit |
| ST-db-public.verse_support_request_capabilities | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-support; R-audit |
| ST-db-public.verse_support_requests | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-support; R-audit |
| ST-db-public.verse_taste_update_tripwire | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aesthetic; R-browser, R-impression, R-taste |
| ST-db-public.verse_tracker_snapshots | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aesthetic; R-browser, R-impression, R-taste |
| ST-db-public.verse_tracker_tripwire | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-aesthetic; R-browser, R-impression, R-taste |
| ST-db-public.verse_user_settings | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-profile, FL-aesthetic; R-browser, R-impression, R-taste, R-unknown |
| ST-db-public.verse_user_tag_weights | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-hubsignals; R-taste |
| ST-db-public.verse_user_taste_checkpoints | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-hubsignals; R-taste |
| ST-db-public.verse_user_taste_profiles | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-hubsignals; R-taste |
| ST-db-public.verse_user_verse_stats | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-hubsignals; R-taste |
| ST-db-public.verses | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-creation, FL-ownership, FL-personadelete; R-delete, R-ledger, R-unknown |
| ST-db-public.waitlist_signups | active/exposed relation; current use depends on linked flows; fully enumerated metadata; processing partly traced | FL-waitlist; R-unknown |
| ST-db-realtime.messages | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-realtime.messages_2026_09_03 | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-realtime.messages_2026_09_04 | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-realtime.messages_2026_09_05 | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-realtime.messages_2026_09_06 | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-realtime.messages_2026_09_07 | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-realtime.messages_2026_09_08 | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-realtime.messages_2026_09_09 | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-realtime.schema_migrations | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-realtime.subscription | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-storage.buckets | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-storage.buckets_analytics | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-storage.buckets_vectors | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-storage.iceberg_namespaces | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-storage.iceberg_tables | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-storage.migrations | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-storage.objects | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-storage.s3_multipart_uploads | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-storage.s3_multipart_uploads_parts | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-storage.vector_indexes | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-supabase_functions.hooks | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-supabase_functions.migrations | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-vault.decrypted_secrets | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-db-vault.secrets | platform/foundation relation; active personal-row use not established; fully enumerated metadata; processing partly traced | FL-infrastructure; R-backup |
| ST-bucket-channel-hub-attachments | active/exposed storage configuration; fully traced bucket boundary; individual objects intentionally excluded | FL-media, FL-versemsg; R-media, R-backup |
| ST-bucket-rora-media | active/exposed storage configuration; fully traced bucket boundary; individual objects intentionally excluded | FL-media, FL-mainmsg, FL-creation; R-media, R-backup |
| ST-bucket-rora-resource-private | active/exposed storage configuration; fully traced bucket boundary; individual objects intentionally excluded | FL-media, FL-versemsg; R-media, R-backup |
| ST-redis-rate | active or conditionally active as flow specifies; partly traced; key/field shapes enumerated where safe | FL-session, FL-signup, FL-admin, FL-infrastructure; R-auth |
| ST-redis-bus | active or conditionally active as flow specifies; partly traced; key/field shapes enumerated where safe | FL-presence, FL-mainmsg, FL-versemsg, FL-infrastructure; R-unknown |
| ST-memory | active or conditionally active as flow specifies; partly traced; key/field shapes enumerated where safe | FL-visitor, FL-hubsignals, FL-external, FL-session, FL-infrastructure; R-unknown |
| ST-localfiles | active or conditionally active as flow specifies; partly traced; key/field shapes enumerated where safe | FL-mainmsg, FL-media, FL-infrastructure; R-media |
| ST-logs | active or conditionally active as flow specifies; partly traced; key/field shapes enumerated where safe | FL-session, FL-observer, FL-infrastructure; R-unknown |
| ST-backups | active or conditionally active as flow specifies; partly traced; key/field shapes enumerated where safe | FL-infrastructure, FL-deletion; R-backup |
| ST-provider | active or conditionally active as flow specifies; partly traced; key/field shapes enumerated where safe | FL-aicost, FL-creation, FL-seed, FL-observer, FL-oauth, FL-session, FL-connectors, FL-calls, FL-external; R-unknown |
| ST-browser | active or conditionally active as flow specifies; partly traced; key/field shapes enumerated where safe | FL-visitor, FL-signup, FL-oauth, FL-session, FL-aesthetic; R-browser |
| ST-payload | active or conditionally active as flow specifies; partly traced; key/field shapes enumerated where safe | FL-infrastructure; R-unknown |

### Source destination candidates

Initial literal-host discovery is intentionally broader than active integrations. Added adapter/browser destinations complete the active AI/font boundary. Operational alert candidates, examples and link-only hosts remain distinguished. No arbitrary user URL list can exhaust future uploads.

| Host | Disposition | Recipient |
| --- | --- | --- |
| x.test | Example/placeholder/legacy origin candidate; not an active recipient based only on literal | See condition; no active vendor inference |
| example.com | Example/placeholder/legacy origin candidate; not an active recipient based only on literal | See condition; no active vendor inference |
| accounts.spotify.com | Mapped recipient; activation condition in REC record | REC-spotify |
| api.spotify.com | Mapped recipient; activation condition in REC record | REC-spotify |
| vision.googleapis.com | Mapped recipient; activation condition in REC record | REC-vision |
| rorasocial.com | First-party product host; hosting roles separately mapped | See condition; no active vendor inference |
| tsghh....supabase.co | Example/placeholder/legacy origin candidate; not an active recipient based only on literal | See condition; no active vendor inference |
| api.rora | Example/placeholder/legacy origin candidate; not an active recipient based only on literal | See condition; no active vendor inference |
| api.rorasocial.com | First-party product host; hosting roles separately mapped | See condition; no active vendor inference |
| api.cloudflare.com | Mapped recipient; activation condition in REC record | REC-cloudflare |
| backboard.railway.com | Mapped recipient; activation condition in REC record | REC-railway |
| api.tailscale.com | Mapped recipient; activation condition in REC record | REC-tailscale |
| ntfy.sh | Operational alert/script destination candidate; active use/payload/hosting setting not established, outside source runtime proof | See condition; no active vendor inference |
| join.rorasocial.com | First-party product host; hosting roles separately mapped | See condition; no active vendor inference |
| accounts.google.com | Mapped recipient; activation condition in REC record | REC-googleoauth |
| discord.com | Mapped recipient; activation condition in REC record | REC-discord |
| api.openverse.org | Mapped recipient; activation condition in REC record | REC-openverse |
| api.resend.com | Mapped recipient; activation condition in REC record | REC-resend |
| rora.invalid | Example/placeholder/legacy origin candidate; not an active recipient based only on literal | See condition; no active vendor inference |
| api.giphy.com | Mapped recipient; activation condition in REC record | REC-giphy |
| rora.local | Example/placeholder/legacy origin candidate; not an active recipient based only on literal | See condition; no active vendor inference |
| i.pinimg.com | Mapped recipient; activation condition in REC record | REC-remotecontent |
| cdn.discordapp.com | Mapped recipient; activation condition in REC record | REC-discord |
| rora.app | Example/placeholder/legacy origin candidate; not an active recipient based only on literal | See condition; no active vendor inference |
| ... | Example/placeholder/legacy origin candidate; not an active recipient based only on literal | See condition; no active vendor inference |
| fonts.googleapis.com | Mapped recipient; activation condition in REC record | REC-googlefonts |
| rora.example | Example/placeholder/legacy origin candidate; not an active recipient based only on literal | See condition; no active vendor inference |
| www.w3.org | Namespace/documentation/source link candidate; no active user-data integration established | See condition; no active vendor inference |
| twitter.com | External share/navigation link; not evidence of embedded tracking SDK | See condition; no active vendor inference |
| www.reddit.com | External share/navigation link; not evidence of embedded tracking SDK | See condition; no active vendor inference |
| images.unsplash.com | Mapped recipient; activation condition in REC record | REC-remotecontent |
| reader.local | Example/placeholder/legacy origin candidate; not an active recipient based only on literal | See condition; no active vendor inference |
| example.invalid | Example/placeholder/legacy origin candidate; not an active recipient based only on literal | See condition; no active vendor inference |
| example.org | Example/placeholder/legacy origin candidate; not an active recipient based only on literal | See condition; no active vendor inference |
| db.invalid | Example/placeholder/legacy origin candidate; not an active recipient based only on literal | See condition; no active vendor inference |
| api.pexels.com | Mapped recipient; activation condition in REC record | REC-pexels |
| react.dev | Namespace/documentation/source link candidate; no active user-data integration established | See condition; no active vendor inference |
| reactrouter.com | Namespace/documentation/source link candidate; no active user-data integration established | See condition; no active vendor inference |
| github.com | Namespace/documentation/source link candidate; no active user-data integration established | See condition; no active vendor inference |
| www.pexels.com | Mapped recipient; activation condition in REC record | REC-pexels |
| api.openai.com | Added from traced adapters/browser; absent from initial literal-host discovery | REC-openai |
| api.anthropic.com | Added from traced adapters/browser; absent from initial literal-host discovery | REC-anthropic |
| fonts.gstatic.com | Added from traced adapters/browser; absent from initial literal-host discovery | REC-googlefonts |

## Evidence index and verification

Each evidence entry records source hash, line/locator, environment and strength in the JSON. Line references apply to this checkpoint; refresh after later edits. Read-only database functions/policies are metadata evidence, not proof of perfect authorization. Prior reports are dated secondary evidence. [Synthetic checks](synthetic-verification.json), [final validation](packet-verification.json), [end checkpoint](checkpoint-end.json) and [source payload catalogue](source-payload-shapes.json) preserve what was actually verified.

| ID / source | Locator / strength / environment | Supports |
| --- | --- | --- |
| E-brief [docs/parking.md](../../../docs/parking.md):1 | 1 whole file / metadata collection; traced implementation; current working tree | Scope and read-only boundaries |
| E-db [docs/reports/privacy-tos-recon-2026-09-06/database-metadata.json](../../../docs/reports/privacy-tos-recon-2026-09-06/database-metadata.json):1 | 1 whole file / metadata collection; direct observation; production observation | 261 relations, columns, policies, FKs, triggers, buckets; no user rows |
| E-runtime [docs/reports/privacy-tos-recon-2026-09-06/runtime-facts.json](../../../docs/reports/privacy-tos-recon-2026-09-06/runtime-facts.json):1 | 1 whole file / metadata collection; direct observation; production observation | Selected settings, aggregate execution evidence and lifecycle definitions |
| E-browser [docs/reports/privacy-tos-recon-2026-09-06/browser-observations.json](../../../docs/reports/privacy-tos-recon-2026-09-06/browser-observations.json):1 | 1 whole file / metadata collection; direct observation; production observation and local runtime | Fresh anonymous GET-only pages and destination/storage metadata |
| E-synthetic [docs/reports/privacy-tos-recon-2026-09-06/synthetic-verification.json](../../../docs/reports/privacy-tos-recon-2026-09-06/synthetic-verification.json):1 | 1 whole file / metadata collection; direct observation; isolated local synthetic check | Pure birthday/session, serializer and metadata manifest checks |
| E-platform [docs/reports/product-context/rora-full-platform-truth-packet.md](../../../docs/reports/product-context/rora-full-platform-truth-packet.md):1 | 1 whole file / metadata collection; documented intent; documented checkpoint | Discovery/product context, dated report |
| E-infra [docs/reports/infrastructure/post-cutover-closeout-and-certification.md](../../../docs/reports/infrastructure/post-cutover-closeout-and-certification.md):1 | 1 whole file / metadata collection; documented intent; documented production observation | Sep 3 OVH authority, old managed/WSL copies and backup evidence |
| E-landingreport [docs/reports/rora-landing-refinement-2026-09-06.md](../../../docs/reports/rora-landing-refinement-2026-09-06.md):1 | 1 whole file / metadata collection; documented intent; current working tree | Concurrent landing state |
| E-birthdayreport [docs/reports/signup-birthday-redesign-2026-09-05.md](../../../docs/reports/signup-birthday-redesign-2026-09-05.md):1 | 1 whole file / metadata collection; documented intent; documented checkpoint | DB age migration versus undeployed source changes |
| E-legalreport [docs/reports/legal-reader-navigation-2026-09-05.md](../../../docs/reports/legal-reader-navigation-2026-09-05.md):1 | 1 whole file / metadata collection; documented intent; current working tree | Legal page redesign and navigation |
| E-terms [rora-frontend/src/pages/TermsOfService.jsx](../../../rora-frontend/src/pages/TermsOfService.jsx):1 | 1 whole file / metadata collection; traced implementation; current working tree | Complete current Terms |
| E-privacy [rora-frontend/src/pages/PrivacyPolicy.jsx](../../../rora-frontend/src/pages/PrivacyPolicy.jsx):1 | 1 whole file / metadata collection; traced implementation; current working tree | Complete current Privacy Policy |
| E-versions [backend-logic/roraArch/contracts/legalPolicy.js](../../../backend-logic/roraArch/contracts/legalPolicy.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Canonical version contract |
| E-consent [backend-logic/roraArch/services/legalConsentService.js](../../../backend-logic/roraArch/services/legalConsentService.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Status, timestamps and acceptance persistence |
| E-signup [backend-logic/roraArch/services/authOnboardingService.js](../../../backend-logic/roraArch/services/authOnboardingService.js):375 | 375 signupStart; traced implementation; current working tree | Email and OAuth onboarding, policy persistence, link/unlink |
| E-authmodel [backend-logic/roraArch/models/authOnboardingModel.js](../../../backend-logic/roraArch/models/authOnboardingModel.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Pending signup, verification and DOB writers |
| E-register [rora-frontend/src/pages/Register.jsx](../../../rora-frontend/src/pages/Register.jsx):306 | 306 writeRegisterDraft({; traced implementation; current working tree | Exact draft fields, assent timing and client birthday check |
| E-oauthui [rora-frontend/src/pages/RegisterComplete.jsx](../../../rora-frontend/src/pages/RegisterComplete.jsx):165 | 165 writeRegisterCompleteDraft({; traced implementation; current working tree | OAuth completion draft and checkbox |
| E-birthday [backend-logic/roraArch/contracts/birthdayPolicy.js](../../../backend-logic/roraArch/contracts/birthdayPolicy.js):5 | 5 validateBirthDate; traced implementation; current working tree | Date validation >=16 |
| E-birthdayservice [backend-logic/roraArch/services/birthdayService.js](../../../backend-logic/roraArch/services/birthdayService.js):5 | 5 completeBirthday; traced implementation; current working tree | Authenticated null-only completion |
| E-guard [backend-logic/middlewares/requireAuth.js](../../../backend-logic/middlewares/requireAuth.js):1 | 1 requireAuth; traced implementation; current working tree | Identity/moderation gating, no global birthday/assent denial |
| E-sessionguard [backend-logic/roraArch/contracts/sessionGuard.js](../../../backend-logic/roraArch/contracts/sessionGuard.js):45 | 45 validateSessionUser; traced implementation; current working tree | Existence cache, birthday flag, lookup-failure behavior |
| E-security [backend-logic/roraArch/services/accountSecurityService.js](../../../backend-logic/roraArch/services/accountSecurityService.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Session revocation, password reset/change and email 2FA |
| E-email [backend-logic/roraArch/services/emailSender.js](../../../backend-logic/roraArch/services/emailSender.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | DB-first sender mode; Resend payload and log fallback |
| E-digest [backend-logic/roraArch/services/notificationDigestService.js](../../../backend-logic/roraArch/services/notificationDigestService.js):63 | 63 sendDigestForUser; traced implementation; current working tree | Opt-in, counts-only email digest, external schedule |
| E-server [backend-logic/server.js](../../../backend-logic/server.js):82 | 82 app.use(pinoHttp; traced implementation; current working tree | Sessions/cookies, request logger, static uploads, workers |
| E-logger [backend-logic/shared/logger.js](../../../backend-logic/shared/logger.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Pino configuration has no redaction option |
| E-waitlist [backend-logic/waitlistRoute.js](../../../backend-logic/waitlistRoute.js):95 | 95 router.post; traced implementation; current working tree | Public waitlist writer, IP-memory rate limiting |
| E-landing [rora-landing/src/lib/experienceContent.js](../../../rora-landing/src/lib/experienceContent.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Current destinations and example content |
| E-motion [rora-landing/src/hooks/usePageMotion.js](../../../rora-landing/src/hooks/usePageMotion.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Session-only motion state |
| E-identity [backend-logic/roraArch/services/identityService.js](../../../backend-logic/roraArch/services/identityService.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Main identity/profile/login flows |
| E-settings [backend-logic/roraArch/services/settingsService.js](../../../backend-logic/roraArch/services/settingsService.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Settings writers and controls |
| E-profiles [backend-logic/roraArch/contracts/profileFieldPrivacy.js](../../../backend-logic/roraArch/contracts/profileFieldPrivacy.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Per-field audiences and defaults |
| E-messages [backend-logic/roraArch/services/messagingService.js](../../../backend-logic/roraArch/services/messagingService.js):12 | 12 uploadToBucket; traced implementation; current working tree | Main message auth, raw upload, fallback and object deletion |
| E-verse [backend-logic/verseArch/verseService.js](../../../backend-logic/verseArch/verseService.js):11767 | 11767 export async function logFeedEvent; traced implementation; current working tree | Verse content, chat, DM, aesthetic events/search/taste paths |
| E-versemodel [backend-logic/verseArch/verseModel.js](../../../backend-logic/verseArch/verseModel.js):1669 | 1669 cleanupOldImpressions; traced implementation; current working tree | Read/write queries and retention |
| E-upload [backend-logic/shared/mediaUpload.js](../../../backend-logic/shared/mediaUpload.js):7 | 7 uploadToBucket; traced implementation; current working tree | Default public bucket, raw bytes |
| E-multer [backend-logic/middlewares/multer.js](../../../backend-logic/middlewares/multer.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Permitted file types/size envelopes |
| E-resource [backend-logic/shared/resourceStorage.js](../../../backend-logic/shared/resourceStorage.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Private/public buckets, raw originals, URL lifetime |
| E-resourceservice [backend-logic/verseArch/resources/verseResourceService.js](../../../backend-logic/verseArch/resources/verseResourceService.js):22 | 22 createResource; traced implementation; current working tree | Resource authority, soft deletion and storage metadata |
| E-translation [backend-logic/verseArch/translation/translationRoutes.js](../../../backend-logic/verseArch/translation/translationRoutes.js):120 | 120 applyCreationVisuals; traced implementation; current working tree | Generation entry, gates and public visual resources |
| E-planner [backend-logic/verseArch/translation/core/planner.mjs](../../../backend-logic/verseArch/translation/core/planner.mjs):502 | 502 describeUserBrief; traced implementation; current working tree | Prompt construction; text brief; closed output schema |
| E-provider [backend-logic/verseArch/translation/core/modelProvider.mjs](../../../backend-logic/verseArch/translation/core/modelProvider.mjs):44 | 44 imageUrlPart; traced implementation; current working tree | Invocation facade, naming images and debug conditions |
| E-openai [backend-logic/intelligenceArch/adapters/openaiAdapter.mjs](../../../backend-logic/intelligenceArch/adapters/openaiAdapter.mjs):23 | 23 store; traced implementation; current working tree | OpenAI payload, store=false |
| E-anthropic [backend-logic/intelligenceArch/adapters/anthropicAdapter.mjs](../../../backend-logic/intelligenceArch/adapters/anthropicAdapter.mjs):1 | 1 whole file / metadata collection; traced implementation; current working tree | Anthropic message/schema payload |
| E-intelligence [backend-logic/intelligenceArch/execute.mjs](../../../backend-logic/intelligenceArch/execute.mjs):1 | 1 whole file / metadata collection; traced implementation; current working tree | Provider execution, retries and guards |
| E-ledger [backend-logic/intelligenceArch/accounting/ledger.mjs](../../../backend-logic/intelligenceArch/accounting/ledger.mjs):1 | 1 whole file / metadata collection; traced implementation; current working tree | Per-attempt cost/usage/error ledger |
| E-observer [backend-logic/observerArch/contextBuilder.js](../../../backend-logic/observerArch/contextBuilder.js):13 | 13 buildIntelligenceContext; traced implementation; current working tree | Bounded operational payload categories |
| E-observerredact [backend-logic/observerArch/redaction.js](../../../backend-logic/observerArch/redaction.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Credential patterns; no universal personal-text redaction |
| E-observerai [backend-logic/observerArch/intelligenceAdapter.js](../../../backend-logic/observerArch/intelligenceAdapter.js):42 | 42 analyzeInfrastructure; traced implementation; current working tree | Provider advice without executable output |
| E-observerretention [backend-logic/observerArch/config.js](../../../backend-logic/observerArch/config.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Per-category retention configuration |
| E-moderation [backend-logic/moderationArch/moderation/decisionService.js](../../../backend-logic/moderationArch/moderation/decisionService.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Automated flags/visibility and reason codes |
| E-subjects [backend-logic/moderationArch/moderation/subjectNormalizer.js](../../../backend-logic/moderationArch/moderation/subjectNormalizer.js):95 | 95 normalizeMainDm; traced implementation; current working tree | Private body/media normalization |
| E-mediareview [backend-logic/moderationArch/moderation/asyncMediaReview.js](../../../backend-logic/moderationArch/moderation/asyncMediaReview.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Media review queue and verdict application |
| E-reports [backend-logic/moderationArch/moderation/reportingService.js](../../../backend-logic/moderationArch/moderation/reportingService.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Report/evidence submissions |
| E-appeals [backend-logic/moderationArch/appeals/appealService.js](../../../backend-logic/moderationArch/appeals/appealService.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Appeal eligibility, review and actions |
| E-bugs [backend-logic/moderationArch/bugReport/bugReportService.js](../../../backend-logic/moderationArch/bugReport/bugReportService.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | User supplied diagnostics, severity, comments |
| E-feedback [backend-logic/moderationArch/feedback/feedbackService.js](../../../backend-logic/moderationArch/feedback/feedbackService.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Support/feedback, internal and public responses |
| E-privsession [backend-logic/moderationArch/privilege/privilegeSessionMiddleware.js](../../../backend-logic/moderationArch/privilege/privilegeSessionMiddleware.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Distinct privileged cookie/auth |
| E-privauth [backend-logic/moderationArch/privilege/privilegeAuthService.js](../../../backend-logic/moderationArch/privilege/privilegeAuthService.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Privileged TOTP and step-up |
| E-controlplane [backend-logic/controlPlaneArch/systemRegistry.js](../../../backend-logic/controlPlaneArch/systemRegistry.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Operational sources, capability inventory and scope |
| E-events [backend-logic/roraArch/services/verseEventService.js](../../../backend-logic/roraArch/services/verseEventService.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Hub event writer and personalization condition |
| E-recs [backend-logic/roraArch/models/recommendationV2Model.js](../../../backend-logic/roraArch/models/recommendationV2Model.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Taste profile/checkpoint persistence and cleanup |
| E-daily [backend-logic/scripts/computeDailyStats.js](../../../backend-logic/scripts/computeDailyStats.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Daily event co-occurrence aggregation; no user-setting gate |
| E-embed [embed-worker/rora_embed_worker.py](../../../embed-worker/rora_embed_worker.py):276 | 276 check_image_safety; traced implementation; current working tree | OpenCLIP, remote fetching, Vision SafeSearch and queues |
| E-delete [backend-logic/roraArch/services/accountDeletionService.js](../../../backend-logic/roraArch/services/accountDeletionService.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Hold, force dormancy, eligibility recheck and purge |
| E-deletemodel [backend-logic/roraArch/models/accountDeletionModel.js](../../../backend-logic/roraArch/models/accountDeletionModel.js):102 | 102 purgeUserData; traced implementation; current working tree | Non-transactional manifest iteration and early reference nulling |
| E-manifest [backend-logic/roraArch/contracts/accountDeletion.js](../../../backend-logic/roraArch/contracts/accountDeletion.js):70 | 70 DELETION_MANIFEST; traced implementation; current working tree | Explicit per-column dispositions, comments are not enforcement |
| E-personapurge [backend-logic/scripts/purgeVerseSubaccounts.js](../../../backend-logic/scripts/purgeVerseSubaccounts.js):38 | 38 purgeDependents; traced implementation; current working tree | Persona lifecycle, continuing after per-table errors |
| E-authcleanup [backend-logic/roraArch/services/portalOpsService.js](../../../backend-logic/roraArch/services/portalOpsService.js):154 | 154 cleanupAuthOnboarding; traced implementation; current working tree | Expired auth cleanup optional execution |
| E-accountcron [backend-logic/scripts/runAccountDeletionSweep.mjs](../../../backend-logic/scripts/runAccountDeletionSweep.mjs):1 | 1 whole file / metadata collection; traced implementation; current working tree | Suggested, not proved operating schedule |
| E-inboxcleanup [backend-logic/scripts/cleanupInboxRetention.js](../../../backend-logic/scripts/cleanupInboxRetention.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | 30/90-day inbox cleanup script |
| E-spotify [backend-logic/roraArch/services/spotifyConnectorService.js](../../../backend-logic/roraArch/services/spotifyConnectorService.js):27 | 27 SPOTIFY_SCOPES; traced implementation; current working tree | Optional connector, encrypted tokens and disconnect |
| E-calls [backend-logic/roraArch/services/callService.js](../../../backend-logic/roraArch/services/callService.js):33 | 33 isLiveKitConfigured; traced implementation; current working tree | LiveKit rooms, participants, tokens and readiness gate |
| E-giphy [backend-logic/roraArch/services/gifProxyService.js](../../../backend-logic/roraArch/services/gifProxyService.js):112 | 112 callGiphy; traced implementation; current working tree | Giphy search proxy; provider media remains remote |
| E-ratelimit [backend-logic/shared/rateLimit.js](../../../backend-logic/shared/rateLimit.js):179 | 179 rl:; traced implementation; current working tree | Redis identifier keys and in-memory fallback |
| E-realtime [backend-logic/realtimeArch/realtimeTopics.js](../../../backend-logic/realtimeArch/realtimeTopics.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Semantic topic authorization |
| E-realtimehub [backend-logic/realtimeArch/realtimeHub.js](../../../backend-logic/realtimeArch/realtimeHub.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Connections/fan-out/revalidation |
| E-hubresume [rora-frontend/src/blocks/features/channel-hub/contracts/semanticState.js](../../../rora-frontend/src/blocks/features/channel-hub/contracts/semanticState.js):430 | 430 hubResumeStorageKey; traced implementation; current working tree | Browser resume scope and memory-only composer drafts |
| E-backer [backend-logic/roraArch/services/backerAdsService.js](../../../backend-logic/roraArch/services/backerAdsService.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Backer advertising entitlement |
| E-passport [backend-logic/roraArch/services/passportSetup.js](../../../backend-logic/roraArch/services/passportSetup.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Google/Discord OAuth scopes and profile normalization |
| E-mediaauth [backend-logic/mediaArch/mediaContract.js](../../../backend-logic/mediaArch/mediaContract.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Path-specific processing and retention evidence |
| E-mediarouter [backend-logic/mediaArch/mediaRouter.js](../../../backend-logic/mediaArch/mediaRouter.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Path-specific processing and retention evidence |
| E-supportreads [backend-logic/verseSupportArch/supportReadAdapters.js](../../../backend-logic/verseSupportArch/supportReadAdapters.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Path-specific processing and retention evidence |
| E-selfsignal [backend-logic/verseArch/selfVerseSignals/selfVerseSignalService.js](../../../backend-logic/verseArch/selfVerseSignals/selfVerseSignalService.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Path-specific processing and retention evidence |
| E-selfschema [backend-logic/verseArch/schemas/selfVerseSignalSchema.js](../../../backend-logic/verseArch/schemas/selfVerseSignalSchema.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Path-specific processing and retention evidence |
| E-reader [backend-logic/verseArch/recipes/readerMetadata.js](../../../backend-logic/verseArch/recipes/readerMetadata.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Path-specific processing and retention evidence |
| E-showcase [backend-logic/verseArch/recipes/showcaseMetadata.js](../../../backend-logic/verseArch/recipes/showcaseMetadata.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Path-specific processing and retention evidence |
| E-privateattach [backend-logic/verseArch/channelHub/attachments/privateAttachmentStorage.js](../../../backend-logic/verseArch/channelHub/attachments/privateAttachmentStorage.js):1 | 1 whole file / metadata collection; traced implementation; current working tree | Path-specific processing and retention evidence |
| E-opretention [backend-logic/verseArch/operationalTelemetry/operationalTelemetryService.js](../../../backend-logic/verseArch/operationalTelemetry/operationalTelemetryService.js):1128 | 1128 eventsDays; traced implementation; current working tree | Path-specific processing and retention evidence |
| E-aimigration [backend-logic/scripts/sql/2026-09-04_intelligence_core_ledger.sql](../../../backend-logic/scripts/sql/2026-09-04_intelligence_core_ledger.sql):69 | 69 400 days; traced implementation; current working tree | Path-specific processing and retention evidence |
| E-browser-session [backend-logic/server.js](../../../backend-logic/server.js):181 | 181 session(; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-xsrf [backend-logic/server.js](../../../backend-logic/server.js):1 | 1 XSRF-TOKEN; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-priv [backend-logic/moderationArch/privilege/privilegeSessionMiddleware.js](../../../backend-logic/moderationArch/privilege/privilegeSessionMiddleware.js):14 | 14 COOKIE_NAME; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-lastvisit [rora-frontend/src/pages/Components/welcome.jsx](../../../rora-frontend/src/pages/Components/welcome.jsx):28 | 28 document.cookie =; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-registersession [rora-frontend/src/pages/Register.jsx](../../../rora-frontend/src/pages/Register.jsx):306 | 306 writeRegisterDraft({; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-registerlocal [rora-frontend/src/pages/Register.jsx](../../../rora-frontend/src/pages/Register.jsx):39 | 39 REGISTER_DRAFT_LOCAL_STORAGE_KEY; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-oauthsession [rora-frontend/src/pages/RegisterComplete.jsx](../../../rora-frontend/src/pages/RegisterComplete.jsx):165 | 165 writeRegisterCompleteDraft({; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-oauthlocal [rora-frontend/src/pages/RegisterComplete.jsx](../../../rora-frontend/src/pages/RegisterComplete.jsx):17 | 17 REGISTER_COMPLETE_DRAFT_LOCAL_STORAGE_KEY; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-oauthintent [rora-frontend/src/main/utils/oauthIntent.js](../../../rora-frontend/src/main/utils/oauthIntent.js):3 | 3 OAUTH_PENDING_KEY; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-motion [rora-landing/src/hooks/usePageMotion.js](../../../rora-landing/src/hooks/usePageMotion.js):8 | 8 sessionStorage; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-impression [rora-frontend/src/main/verses/verseEvents.js](../../../rora-frontend/src/main/verses/verseEvents.js):5 | 5 IMPRESSION_STORAGE_KEY; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-return [rora-frontend/src/main/utils/deepLinkReturn.js](../../../rora-frontend/src/main/utils/deepLinkReturn.js):4 | 4 STORAGE_KEY; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-thread [rora-frontend/src/main/messages/MessagesSection.jsx](../../../rora-frontend/src/main/messages/MessagesSection.jsx):914 | 914 main.messages.openThreadId; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-mainsearch [rora-frontend/src/main/MainShell.jsx](../../../rora-frontend/src/main/MainShell.jsx):84 | 84 recentSearchStorageKey; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-likes [rora-frontend/src/main/sections/ProfileSection.jsx](../../../rora-frontend/src/main/sections/ProfileSection.jsx):1232 | 1232 likesStorageKey; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-tracker [rora-frontend/src/verses/aestheticTrackerSignal.js](../../../rora-frontend/src/verses/aestheticTrackerSignal.js):39 | 39 aesthetic:tracker-seen; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-launcher [rora-frontend/src/blocks/features/selfVerseCommandLauncher.jsx](../../../rora-frontend/src/blocks/features/selfVerseCommandLauncher.jsx):28 | 28 POS_KEY; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-postdraft [rora-frontend/src/blocks/features/overlays/postCuration.jsx](../../../rora-frontend/src/blocks/features/overlays/postCuration.jsx):164 | 164 draftKey; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-setup [rora-frontend/src/blocks/features/ownerSetupBlock.jsx](../../../rora-frontend/src/blocks/features/ownerSetupBlock.jsx):21 | 21 localStorageKey; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-versesearch [rora-frontend/src/blocks/features/navBarBlock.jsx](../../../rora-frontend/src/blocks/features/navBarBlock.jsx):88 | 88 userHistoryKey; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-hubresume [rora-frontend/src/blocks/features/channel-hub/contracts/semanticState.js](../../../rora-frontend/src/blocks/features/channel-hub/contracts/semanticState.js):430 | 430 hubResumeStorageKey; traced implementation; current working tree | Browser key read/write semantics |
| E-browser-appearance [rora-admin-portal/src/lib/appearance.js](../../../rora-admin-portal/src/lib/appearance.js):37 | 37 getPortalPfpKey; traced implementation; current working tree | Browser key read/write semantics |
| E-views [docs/reports/privacy-tos-recon-2026-09-06/view-facts.json](../../../docs/reports/privacy-tos-recon-2026-09-06/view-facts.json):1 | 1 whole file / metadata collection; direct observation; production observation | Live builder view and birthday CHECK definition |
| E-builder [aestheticBuilder/discoverEmergentSeeds.js](../../../aestheticBuilder/discoverEmergentSeeds.js):322 | 322 const SQL_CANDIDATES; traced implementation; current working tree | Builder source selection, caption/image payload and sample copies |
| E-naming [backend-logic/verseArch/aestheticNaming/aestheticNamingService.js](../../../backend-logic/verseArch/aestheticNaming/aestheticNamingService.js):184 | 184 captionLines; traced implementation; current working tree | Current neutral image/text provider invocation and local fallback |
| E-exports [rora-admin-portal/src/screens/TransparencyScreen.jsx](../../../rora-admin-portal/src/screens/TransparencyScreen.jsx):58 | 58 handleExport; traced implementation; current working tree | Staff JSON/CSV aggregate report download; not user-data portability export |
| E-shapes [docs/reports/privacy-tos-recon-2026-09-06/source-payload-shapes.json](../../../docs/reports/privacy-tos-recon-2026-09-06/source-payload-shapes.json):1 | 1 whole file / metadata collection; direct static extraction; current working tree | Static nested field catalogue; literal values omitted |
| E-digestcontext [docs/reports/product-context/rora-design-context-digest.md](../../../docs/reports/product-context/rora-design-context-digest.md):1 | 1 whole file / metadata collection; documented intent; documented checkpoint | Dated product context; not proof concurrent changes deployed |


This phase ends at the factual packet and handoff. No policy replacement, product repair, migration or deployment was performed. Remaining uncertainty is explicitly assigned to source-lineage, safe behavioral verification, provider configuration/contracts, manual operations or legal/operator decisions.
