Rora — security, mobile readiness and system maturity recon

Execution brief for Fable · Prepared September 11, 2026

1. Assignment and intended outcome

Walk Rora’s actual repository, accessible deployed services and user journeys. Produce an evidence-based assessment of its present security, the maturity of its systems, and the work required to release a credible Rora app on iOS and Android.

The owner reports that Rora is stable and open for beta. Establish what the evidence supports, what needs attention now, and what becomes necessary when native apps are introduced. This report will be reviewed before a separate implementation brief and revised estimate are prepared.

Answer these questions directly:

How well does the current platform protect accounts, private conversations, Verse boundaries, media and administrative powers?

Which systems are dependable today, which work mainly on the happy path, and which remain unverified?

How much of the existing frontend and backend can be reused for a good phone app?

What would prevent Apple or Google submission, separately, and what evidence supports each conclusion?

What is the smallest credible mobile beta, what would full feature parity add, and what would each route cost in engineering effort and elapsed time?

Which repairs should happen before further web-beta growth, which belong in mobile development, and which can reasonably wait?

This assignment is reconnaissance. Complete the investigation and report; product repairs, migrations, deployments, store submissions and policy amendments belong to the next phase. Preserve Rora’s current design and working functionality.

The assessment should be thorough enough to support implementation without another broad recon. Use concrete findings and bounded follow-ups. A clean scanner report, a successful build or a long list of tests does not establish overall security or guarantee store acceptance.

2. Rora context to preserve and verify

Product and operator

Rora is a social platform organized around Verses: distinct social environments within one platform. Its users can encounter different content structures, community roles, audiences and interaction patterns while retaining a platform account. Inspect the actual implementations of Main/Feed, discovery, profiles/personas, posts, boards, conversations, media, Verse creation/configuration, Resource Core, ChannelHub, moderation and administration.

Inventory every implemented Verse recipe/archetype and its enabled state. Determine how predefined, user-created and legacy Verses differ. Trace the Command Panel, builder/configuration contracts, ownership and membership rules. Check whether creation-time permission choices are immutable and which later configuration changes are permitted. Names in historical reports are discovery leads; current source and runtime determine the inventory.

Settled owner context:

Joshua Nyamori operates Rora personally from Texas, publicly as naym0ri. Contact: rora-contact@rorasocial.com. Rora is a free beta with worldwide intent. Company formation, new commercial features and new providers are outside this assignment.

The current minimum age is 16, based on self-declared birthday eligibility. That is not independent age verification or proof that someone is an adult. Future 13+ access and explicit-content expansion require separate decisions; inventory what is actually enabled today.

Ordinary account deletion is intended to hide the account’s content immediately, allow 30-day recovery, then complete deletion subject to the stated narrow retention exceptions. A transferred Verse continues under its new owner; otherwise it is archived with member notification. Verify the actual behavior, including urgent removal paths and what counts as recovery.

Ordinary user uploads should publish without a manual copyright investigation. Public media should benefit from CDN caching. Private audiences, moderation restrictions, deletion and cache invalidation must remain effective.

There are real accounts, including dormant accounts, and beta onboarding is starting. Treat the deployment as a live service.

The owner has confirmed contact-email delivery. Do not reopen the old email drill or infer a staffed support schedule. Assess the available operating controls and identify any concrete store requirement they do not satisfy.

Infrastructure and evidence history

The intended architecture is a frontend that obtains application data through https://api.rorasocial.com, with privileged database/storage operations behind the backend. Historical reports mention Railway, Vercel, Cloudflare, Redis, Node maintenance tasks, a Python worker and self-hosted Supabase-compatible database/storage. Establish their actual locations, connections and responsibilities now.

Start from the canonical repository, historically /home/iamnaym0ri/projects/rora. Resolve the actual path, branch, HEAD and working-tree state. The separate legal-release checkout was part of earlier integration work; do not create another repository copy or assume that checkout is authoritative.

Use these public entry points where relevant:

Rora application

Rora API

Landing

Privacy, Terms, Contact

Discover the actual admin and worker endpoints from approved configuration; do not guess and scan subdomains.

Read the latest deployment, legal, admin, private-data-plane and media reports selectively. In particular, the September 10 user-media repair reported:

Historical observation

What this recon must establish now

User-owned uploads were already exempt from the independent/operator copyright gate.

Preserve this distinction when diagnosing delivery. A missing technical record and a copyright restriction are different conditions.

Durable upload staging, exact server-issued aliases and parent finalization were added.

Confirm the deployed multipart handlers, database contracts and all callers actually use the intended lifecycle.

New public URLs use /media/v1/o/…; local new code reached the deployed CDN successfully.

Validate the current serving build and current upload path; local execution against live infrastructure was not proof that those handlers were deployed.

Durable removal purged tested aliases; browser TTL was reported as zero, edge TTLs as 300/3600 seconds.

Read current policy and configuration, then test bounded representative cases. Do not carry old timings forward without verification.

Five operator-supplied replacements have narrowly scoped unverified-source exceptions expiring in September 2027.

Record any current operational dependency on those exceptions. Do not extend them, infer source rights or generalize them to user uploads.

Aesthetic screens were verified; Tech/Car screens encountered a frontend availability gate.

Determine whether this is intentional availability, stale evidence or a current user-facing defect.

Source was committed, compatible migrations applied, but application deployment remained pending at report time.

Reconcile present source, serving versions and migration ledger. Old pending counts are not current facts.

The Python worker previously crashed. Check its current operation without assuming it remains broken. Likewise, a Supabase library name or stale hosted-project environment variable does not prove production still uses a retired database. Distinguish an active connection, a still-reachable historical media URL and unused configuration.

3. Execution boundaries and resource discipline

Authorized investigation

Read relevant source, schemas, dependency manifests, configuration structure, existing tests and sanitized logs. Inspect accessible deployment metadata and provider settings using existing scoped access. Exercise public read paths gently. Run meaningful, non-destructive tests against isolated/local or established staging fixtures.

Repository additions are limited to the recon packet and small supporting test/reproduction files in its scoped directory. Keep sensitive evidence in a restricted, ignored location and reference a redacted counterpart from the report. No automatic commit or push is requested for this recon.

Production state-changing tests require an already authorized synthetic fixture and an established safe test path. Otherwise reproduce the behavior in isolation and clearly state that production behavior remains unverified. Existing general deployment credentials do not authorize probing real users’ private content.

Leave production code, data, migrations, CDN/DNS rules, origin access, secrets, feature flags and legal selections unchanged. Do not send real emails, notifications or messages, run paid model calls, submit store forms, bulk-download media or manufacture public content. Prevent local test harnesses from accidentally loading production write credentials or contacting real recipients.

If an exploitable high-impact defect appears, provide a prompt, sanitized interim finding with the smallest sufficient reproduction. Stop further probing of that dangerous path and continue unrelated safe work. Avoid collecting someone else’s private data merely to strengthen evidence.

Keep the machine responsive

Heavy disk reads have previously disrupted the owner’s SSH sessions. Apply these limits throughout:

Inspect available memory, disk space and load with lightweight commands. Use existing dependencies and tools where practical.

Work subsystem by subsystem. Start with targeted rg --files and rg searches; read relevant files in manageable slices, generally 100–300 lines. Exclude dependency directories, generated builds, large media, caches, archives and Git objects from ordinary source searches.

Run one expensive operation at a time. Keep test workers and browser concurrency at one by default. Never overlap a build, large database operation, dependency install, filesystem scan and browser suite.

Use bounded requests and command timeouts. Cap console output; save concise results instead of dumping source trees or complete logs into the chat.

Avoid repository copies, recursive whole-tree hashing, full database exports, model downloads, repeated package installations and unnecessary Docker rebuilds. A full native toolchain installation is not needed merely to report that it is absent.

Check resource pressure between phases. Pause the expensive operation or reduce its scope if responsiveness deteriorates. Preserve progress; do not delete shared caches or Docker images to reclaim space automatically.

Maintain progress.md: completed chunk, key findings, next chunk and unresolved access. Give a short progress update at phase boundaries and during long-running work. Explain any unavoidable heavy command before running it.

Use existing evidence to avoid repeating expensive checks whose code and environment are unchanged. Where resource limits prevent a meaningful test, record the specific missing proof and the smallest later test that would resolve it.

4. Establish the real baseline first

Produce a compact architecture and deployment map before judging maturity.

For each application, service, worker and data store, record its purpose, source entry point, deployed version evidence, host, exposure, authentication mechanism, dependencies, sensitive data categories and owner/operator control. Distinguish public configuration identifiers from actual secrets.

Trace at least these flows from UI entry to authorization, storage, derived data, delivery and cleanup:

Signup and login, including Google OAuth and birthday/eligibility handling.

Finding, entering, joining and leaving a Verse.

Creating/configuring a Verse, changing roles, transferring ownership and archiving.

Publishing and editing a post with media; changing its audience; removing it.

Sending a private attachment, including Main/Verse conversations and LookInto where enabled.

Resource/ChannelHub creation, attachment access and cross-Verse references.

Search/discovery, personalized results and realtime subscriptions.

Reporting, blocking, moderator action and platform-admin action.

Account closure, recovery, final deletion and controlled-copy cleanup.

Show trust boundaries and privileged actors in a small diagram. Document where identity and permission are checked on the server, where caches intervene, and where jobs can outlive the user action. Frontend visibility rules and private networking are useful controls but are not substitutes for object-level authorization.

Reconcile source versus deployment with actual evidence: serving aliases, build/commit metadata where available, API versions, worker versions and migration identities. Do not label an unapplied migration a defect until its deployment dependency is understood. Do not apply it during recon.

Inventory backend route families, realtime events, upload handlers, scheduled jobs, admin actions and provider integrations. This inventory sets the coverage denominator: identify what you examined, what you sampled and what you could not assess.

5. Security assessment

Use OWASP ASVS, stable v5.0.0, OWASP API Security Top 10, 2023, OWASP MASVS and MASTG as references. Pin the versions and applicable control IDs you actually use. Apply risk-appropriate web/API controls, with particular attention to private social data and privileged actions. Use mobile guidance for native components that exist and for requirements that a future app introduces. This is not a claim of certification or a mandate to implement every resilience control.

A. Threat model and abuse cases

Consider anonymous attackers, malicious normal accounts, a compromised account, a malicious Verse owner/moderator, an abusive uploader, a compromised service credential and untrusted external content. Identify the assets each could reach and the boundaries that should stop them.

Prioritize account takeover, cross-Verse/private-data exposure, unauthorized moderation, durable public exposure after removal, stored content executing code, infrastructure-secret exposure, and cheap requests that trigger expensive work. Review both direct API calls and chained actions across services.

B. Authentication, sessions and eligibility

Trace password and OAuth login, registration completion, email verification/change, password reset, account linking, session refresh, logout and account restriction. Check token signature/issuer/audience validation, expiry, refresh reuse handling where applicable, redirect allowlists, OAuth state/nonce/PKCE, session fixation, cookie settings, CSRF boundaries and CORS.

Test whether an attacker can link someone else’s identity, bypass a partially completed signup, continue after suspension or use a revoked session. Assess rate controls and user-enumeration exposure without brute force. Check reauthentication around account deletion, credential changes and high-impact admin actions.

Trace the 16+ boundary through normal signup, OAuth completion, legacy accounts, correction and underage-review flows. Missing or malformed birthdays must not silently mean eligible. Check whether eligibility and legal-gate states are enforced by the backend. Separate Terms agreement from Privacy acknowledgment and identify which document versions were actually shown and recorded.

C. Verse and resource authorization — highest-priority product boundary

Create a permission matrix for the roles that actually exist: anonymous, outsider, invited/pending member, member, moderator, owner, platform administrator, removed/banned member and restricted/deleted account. Include service identities separately.

For each material resource family, identify read, list/search, create, update, delete, export, share/invite and moderation authorities. Test representative allowed and forbidden combinations in isolated fixtures. Include:

Substituting another Verse’s, account’s, post’s, persona’s, resource’s or attachment’s identifier.

Mass assignment of ownership, audience, role, status and builder/configuration fields.

Direct API access when a feature, action or entire Verse is hidden in the UI.

Private Verse membership changes during an active session or realtime subscription.

Invite leakage, reuse, expiry and attempts to join with the wrong account.

Permission changes introduced through mutable layouts, modules or recipe configuration.

Main/Feed cards, discovery results, counts, previews, notifications and search indexes revealing restricted content.

Cross-Verse Resource/ChannelHub references, copied/shared content and multiple publications referencing the same physical bytes.

Owner handover, archive/recovery, account deletion and surviving members’ rights.

Platform moderation overriding an owner’s choices, and an owner attempting to reverse a platform restriction.

Map authorization at both the API and database/storage layers where applicable. Determine whether privileged database clients bypass row-level policies and which server checks then become essential. Identify divergent implementations that are meant to enforce the same rule.

D. Uploads, delivery, CDN and removal

Trace the complete lifecycle for every upload family: uploader identity, intended parent and audience, reserved object, bytes, size/type/hash checks, exact URL/alias registration, publication finalization, retries and abandoned-stage cleanup.

Use innocuous fixtures to examine interrupted uploads, duplicate retries, parent-save failure, ownership mismatch, missing registration, replaced images, orphan cleanup and user-visible errors. In particular, verify that a failed attachment cannot appear to have been successfully sent.

Audit current public caching and private delivery separately. Check cache keys, authorization-sensitive responses, raw-origin routes, canonical/legacy aliases, query variants, transformed media, redirects and relevant GET/HEAD/Range/conditional behavior. Establish whether the CDN can serve a previously public copy after its current use becomes restricted. Test revocation from a warmed cache only through safe fixtures.

Follow audience changes, post removal, moderator restrictions, account closure and expiry through durable purge jobs and storage cleanup. Verify retries, leases, completion criteria, exhausted failures and operator visibility. Check that removing one challenged publication does not improperly expose or erase another legitimate use of shared bytes.

Assess file handling: type validation, active SVG/HTML, rich previews, path traversal, unsafe filenames, image metadata exposure, size/dimension limits and costly processing. Inspect URL import/preview fetches for SSRF, unsafe redirects and internal-address access using controlled local targets.

Preserve the intended delivery model: technical integrity and audience checks protect uploads; ordinary user media does not require invented licensing approval. Operator/seed source review is a separate concern. Recommendations should repair a demonstrated cache or authorization flaw without automatically disabling all public CDN caching.

E. Content rendering and configurable experiences

Inspect rich text, Markdown, profiles, messages, embeds, links and Verse configuration for stored/reflected/DOM injection. Follow sanitization through storage and every renderer, including admin views. Review HTML, script, CSS and iframe capabilities that user or owner configuration can actually supply.

Check database/command/template injection and unsafe parsing where input crosses those boundaries. For a possible WebView-based app, identify content that could reach a privileged native bridge, navigate the main WebView to an untrusted origin or invoke unrestricted plugins. An existing browser XSS may have greater consequences inside a native shell.

F. Realtime, queues, AI and resource abuse

Inspect subscription and publication authorization, private channel naming, reconnects, session expiry and revocation after membership changes. Check whether presence, typing indicators and event payloads reveal private activity.

For the Python worker and Node/background jobs, inspect job provenance, credentials, queue acknowledgement, idempotency, leases, retries, dead-letter/error handling and actual recent completion evidence. Diagnose any present health issue from evidence rather than repeating the old crash report.

Assess limits on signup, messages, invites, search, uploads, media transforms and any model/embedding workload. Examine user-controlled work amplification, expensive queries, queue starvation and missing pagination. Use source, bounded samples and existing metrics; conduct no production load attack.

Where AI features actually exist, identify data sent to providers, tool permissions and prompt-injection exposure. A text recommendation must not become an unrestricted administrative command. Keep disabled or unreviewed workloads classified as disabled; this recon does not enable them.

G. Administration, infrastructure and supply chain

Check server-enforced admin roles, privileged sessions, sensitive exports, moderation commands, impersonation if present, audit integrity and high-impact action confirmation. Verify what a Verse moderator can see compared with a platform administrator. Assess administrative MFA and scoped credentials in proportion to their power.

Review secrets handling in source, ignored local configuration, CI, logs, public bundles and source maps. Report secret class, exposure and affected component without reproducing values. Classify public client IDs accurately. Verify relevant ingress/firewall/private-network rules, TLS, container permissions, service-role reach, storage exposure and provider token scope where access permits.

Check dependency advisories against actual pinned versions and runtime reachability. Separate development-only findings from exploitable shipped dependencies. Record evidence and a candidate fix; run no automatic dependency upgrade.

Inspect release packaging, migration ordering, deploy/rollback compatibility, scheduled maintenance, environment drift and the relationship between source and built artifacts. Identify whether mobile clients that remain installed for months can safely coexist with future backend changes.

Review backup schedules, restore evidence, retention and restricted copies. A configured backup is not evidence of a successful restore. Use existing restore proofs or a small isolated fixture; do not restore production or export its private database.

6. Mobile conversion and phone experience

Architecture options and actual reuse

Inventory the frontend framework, routing, build output, browser APIs, DOM-heavy components, service worker/PWA support and any existing native projects. Examine the lockfiles and configuration rather than assuming a framework from old reports.

Compare these routes against Rora’s actual implementation:

Route

Required analysis

Capacitor with the existing web UI

Identify reusable screens and logic, required plugins, mobile performance constraints, authentication/storage changes and native integration work. Inspect how bundled UI and remote content would be separated. Capacitor documentation.

React Native / Expo

Identify reusable API clients, models and logic separately from screens that rely on the DOM/CSS and need reconstruction. Estimate that reconstruction explicitly. React Native core components.

Existing web/PWA install path

Establish whether an installable web experience is already available and useful while store apps are built. Explain its limitations for the requested iOS/Android store outcome; it is not a substitute verdict for both stores.

Recommend one route, explain the decisive evidence, and state what would change the recommendation. Include fully native Swift/Kotlin only if a concrete Rora requirement justifies investigating that larger route. Do not begin a framework migration or scaffold a new app during recon.

Assess one Rora app containing its Verse experiences. Determine whether those experiences are configured content/components or actually downloaded executable mini-apps. Do not equate a separate social environment with a separate executable app.

Native integration work

For every item below, mark reusable, adaptation needed, new component, not needed for first mobile beta, or unverified, with source evidence and an effort dependency:

Authentication using the appropriate native SDK/system authentication session, callback routing, account linking and logout. Google OAuth disallows embedded user-agent authorization; assess current integration against its native-app guidance. Completing web branding verification does not validate native OAuth clients.

Token and credential storage, Keychain/Keystore integration, WebView storage/cookie behavior, logs, backups and removal on logout/account change. Document any proposed plugin’s maintenance and security implications.

Deep links, Universal Links/App Links, invitation links, email confirmation/reset links and notification destinations. Validate destinations and permissions after opening the app.

Photos, camera, files, sharing and download flows. Identify the smallest permissions needed, denied-permission behavior, unsupported formats and interrupted upload handling.

Push delivery through APNs/FCM or a justified existing provider: token registration, multiple devices, logout/revocation, audience changes, payload privacy and foreground/background behavior. Distinguish current web notifications from native push readiness.

Sleep/resume, process termination, network loss, reconnect, retries, draft recovery and background execution limits. Persist only what is needed; assess draft/media privacy on shared devices.

API version compatibility, minimum supported client behavior, safe forced-update handling when genuinely needed, and release rollback with old apps still installed.

App identity, signing, entitlements, package/bundle IDs, build configuration, secrets, release channels and crash reporting. List available macOS/Xcode, Android and physical-device resources. Record missing tooling without downloading it automatically. Capacitor environment guidance.

Certificate pinning, device attestation and root/jailbreak detection require a specific threat and maintenance justification; they are not automatic MVP prerequisites. Backend authorization must remain sound when a caller uses an unofficial client.

Usability, accessibility and performance

Walk the actual mobile web experience and any existing native build. Evaluate navigation, Android back behavior, iOS gestures, safe areas, keyboard/composer interaction, focus, internal scrolling, image viewers, menus, sheets and empty/error/loading states. Inspect long content, long Verse names, large text and reduced motion.

Check accessible labels, focus order, contrast, touch targets and screen-reader behavior with available tools. Use physical devices where available for real keyboard, screen-reader and lifecycle observations; label browser emulation precisely.

Measure a small representative set of page loads, image-heavy feeds, conversations and editors. Record device/browser, network profile, dataset, cold/warm state and measurement method. Explain startup, rendering, memory and bandwidth findings. A desktop Lighthouse run or resized browser is not native performance evidence. If no native binary exists, native cold start, battery use and OS lifecycle remain future validation work.

Define two concrete scopes: first credible mobile beta and full current-web parity. Preserve essential account, Verse, posting, messaging, report/block and deletion journeys. Explain whether complex configuration/admin tools can remain on the web initially without leaving misleading or broken app controls. UI recommendations must be tied to observed phone behavior, not a wholesale Rora redesign.

7. Apple and Google requirement assessment

Build separate platform matrices. For every requirement record the official source, section/title, checked date, any effective date, applicability to Rora, current evidence, gap, release stage, responsible party and closure proof. Distinguish platform policy from law, engineering judgment and optional best practice.

The references below were checked while preparing this brief. Recheck them when executing and before eventual submission. Store approval remains a reviewer decision. “Apple is stricter” is not an adequate comparative assessment.

Apple

Area

Assessment direction and primary source

User-generated content

Assess objectionable-content filtering, reports, user blocking and contact under 1.2; review creator-content treatment where relevant. Review Guidelines.

Substance and completeness

Assess 4.2 minimum functionality and 2.1 completeness against the actual proposed app and reviewer journey. A wrapper technology alone does not decide acceptance. Review Guidelines.

Login

Determine applicability of 4.8 and an equivalent privacy-preserving login option where required. Explain the practical Sign in with Apple work and any genuine exception. Review Guidelines.

Dynamic Verse experiences

Assess 2.5.2/4.7 only against actual code-loading capabilities; identify review-sensitive behavior. Review Guidelines.

Content scope

Assess current content and discovery against 1.1/1.2. NSFW labels do not independently establish eligibility. Separate future expansion. Review Guidelines.

Account deletion

Trace an accessible in-app initiation flow and actual deletion, including shared content and any Sign in with Apple token revocation. Evaluate Rora’s recovery period and completion messaging. A deactivation-only or ordinary email-only substitute is insufficient. Account deletion guidance.

Privacy declarations

Map actual mobile data and SDK collection to App Privacy disclosures; identify tracking/permission implications only where applicable. App Privacy details.

SDK manifests

Check required privacy manifests, required-reason APIs and relevant SDK signatures. Capacitor is explicitly on Apple’s listed SDK page; a hybrid app still needs this review. SDK requirements.

Build and rating requirements

At preparation, uploads require Xcode 26+ with the applicable 26 SDK, effective April 28, 2026. Check current requirements, updated age-rating questions and store-region disclosures for the intended submission. The build SDK is distinct from the oldest supported iOS version. Requirements.

Enrollment and review access

Identify actual developer-account status, seller identity, signing access and reviewer access arrangements. Use a reviewer fixture, not a production backdoor. Record genuine owner actions. Enrollment.

Google Play

Area

Assessment direction and primary source

User-generated content

Assess accepted user rules, ongoing moderation, in-app reporting and blocking across public content and direct interactions. Inspect incidental-content controls only if relevant. UGC policy.

Social-app child safety

Assess published standards, in-app feedback, action on known abuse material, applicable reporting processes and an actual child-safety contact. Google states its Social/Dating policy applies even when minors are excluded; a 16+ gate does not settle this assessment. Child Safety Standards.

Data Safety

Map actual app/SDK collection, sharing, purposes and security practices to declarations. Reconcile statements with source and enabled provider settings. Data Safety guidance.

Account deletion

Assess the in-app deletion path and required external web request route, including discoverability and actual processing. Reuse existing Rora capabilities where they satisfy the requirement. Account deletion guidance.

Target API

At preparation, new phone apps/updates must target Android 16/API 36+, effective August 31, 2026. Recheck the applicable deadline and platform exceptions; target API and minimum supported Android version are different. Target API requirements.

Native-library compatibility

Inventory packaged native libraries, including transitive SDKs, and assess relevant 16 KB page-size compatibility. Mark absent packages as prospective work. Android guidance.

Testing and production access

Establish developer-account type/date. The cited policy requires affected new personal accounts to complete a closed test with 12 continuously opted-in testers for 14 days before applying for production access. Separate testing/review calendar time from coding. Testing requirements.

Enrollment and device verification

Record actual account/enrollment status, identity verification, signing and any required physical-device verification. Play Console registration.

Also inspect current official requirements for the actual permissions, photo/file access, content ratings, app access, SDKs and distribution choices discovered. Obtain the specific policy source for any additional claimed blocker. Free beta does not require adding a billing system; billing, ads, subscriptions or creator payments belong in the matrix only if enabled or part of the proposed first app scope.

Moderation and document-to-behavior fit

Trace a report from each relevant content/user surface through operator intake, evidence, action and review. Verify that blocking and bans affect the corresponding feed, conversation, mention, invitation and notification paths according to their defined semantics. Distinguish platform enforcement from Verse-level moderation.

Inspect filtering mechanisms and their actual coverage, not merely a Terms prohibition. Determine the smallest effective set of controls needed for the current content and store scope. This is separate from copyright pre-clearance; avoid recommending a manual ownership investigation for every ordinary upload.

Read the currently selected Terms/Privacy/Contact material and their version evidence. Identify concrete inconsistencies with actual collection, audiences, deletion, media handling and new mobile SDKs. Prepared or approved documents are not necessarily live. Recommend targeted changes only where a material mismatch exists; do not restart the historical legal project or invent operator facts.

List operational requirements that code cannot prove, with their exact applicability and missing evidence. Do not assume a promised response schedule, legal appointment or future support team. Store-specific identity/contact requirements should be surfaced early, separately from backend defects.

8. System maturity and ability to operate the beta

Assess each discovered major subsystem, including auth, Verse lifecycle/permissions, posts/feed/search, messaging/realtime, media/CDN, resources, moderation/admin, legal/account lifecycle, worker jobs, deployment and recovery.

For each, describe:

Completeness of the intended user journey and consistency of its data contracts.

Authorization and abuse controls, with the strongest available evidence.

Failure handling, retry behavior, idempotency and recovery from partial work.

Observability: actionable errors, bounded logs, current metrics, failed queues and operator commands.

Test quality and reproducibility, including important negative cases.

Deployment/version compatibility, rollback and dependence on undocumented manual steps.

Performance limits and operating costs supported by actual measurements or configuration.

Remaining single points of failure and consequences for users.

Use this maturity rubric per subsystem, with confidence stated separately:

Level

Meaning

0 — Absent

Required capability is not implemented.

1 — Fragile

Some paths exist; material success or failure behavior is incomplete or inconsistent.

2 — Functional

Core behavior works, but important recovery, security or operational proof is limited.

3 — Repeatable

Relevant behavior and failures are tested, deployment is reproducible, and operator actions are documented and usable.

4 — Operationally demonstrated

Current operating evidence demonstrates the assessed controls and recovery paths in a representative environment. This is not a scale certification.

Not assessed

Evidence is insufficient; do not score this as an established failure.

Explain the weakest consequential dimension rather than averaging it away. Keep security severity separate from maturity. One proven private-data leak outweighs many polished screens.

For growth, use explicitly labeled scenarios such as the first 100, 1,000 and 10,000 active users only if useful. State assumed concurrency, posting/media behavior, storage and egress. Identify likely bottlenecks from evidence; do not claim capacity from account counts or conduct production stress tests. Record unknown recovery time/data-loss limits rather than inventing RTO/RPO promises.

9. Bounded validation plan

Use existing fixtures/harnesses where safe. Record which changes would invalidate historical evidence. Inventory coverage across all systems, then concentrate new execution on important boundaries and unresolved risks.

At minimum, attempt these representative journeys in an appropriate test environment:

Eligible signup/login and return login; ineligible/missing birthday; expired/revoked session.

Public Verse access versus outsider/private Verse denial; join/invite and later removal.

Owner/member/moderator/admin attempts at the same sensitive action, including direct API requests.

Public post with a fresh upload; retry/interruption; replacement; warm-cache access; restriction/removal and denied former URLs.

Private attachment access by sender/recipient versus outsider, including its raw-origin route where safely testable.

Cross-Verse resource access and two legitimate references to shared bytes; restriction of one use.

Realtime reconnect after a role, membership or session change.

Report/block/enforcement and their user-visible effects, using synthetic targets and captured notification transport.

Account deletion/recovery/final-cleanup behavior through isolated lifecycle fixtures; no production clock acceleration.

Phone navigation, keyboard/media handling and available offline/resume paths; native-only portions marked untested if no app exists.

For each test record environment, fixture, inputs, expected/actual result, relevant code version, minimal evidence and cleanup outcome. A mocked provider, accelerated clock or browser-only run must be labeled. Avoid using numerical test totals as the headline conclusion.

If an existing test fails because the harness is obsolete, distinguish that from a product defect. If you add a small reproduction harness, isolate its environment and keep it useful for the later repair agent. Stop expanding testing once the concrete question is resolved.

10. Findings and estimation contract

Give each finding a stable ID and these fields:

Field

Required content

Classification

Confirmed defect, missing capability, design risk, operational unknown, store requirement, or optional improvement.

Scope

Subsystem, affected roles/data, web/iOS/Android, and current versus proposed capability.

Evidence

File/symbol and relevant lines; commit/working-tree state; environment and UTC time; sanitized runtime result when available.

Failure or gap

Expected behavior, actual behavior, preconditions and minimal reproduction.

Assessment

Impact, exploitability/likelihood, severity rationale, confidence and verification limits.

Release priority

Current beta, mobile internal beta, Apple submission, Google submission, or later growth; explain why.

Remediation

Smallest adequate fix, meaningful alternatives, dependencies and compatibility risks.

Closure

Exact test or external fact that would resolve it.

Estimate

Low/likely/high engineering effort; external waiting time and owner-only action separately.

Use Critical/High/Medium/Low/Informational severity with explanations. Separate a confirmed exploit from a suspicious source pattern. A library advisory must be tied to version and plausible reachability. Missing access is an unknown; an unbuilt native feature is not automatically a defect in the web beta.

Produce bottom-up estimates for the recommended mobile route and the strongest alternative. Identify shared backend work once, then iOS-specific, Android-specific and shared frontend work. Split the estimate into security/reliability repairs, integration, phone UX, moderation/store gaps, testing, packaging and submission preparation.

Report engineer-days and elapsed-time assumptions separately. State assumptions about one owner working with agents, available devices/Mac access and parallel work. Calendar requirements, account enrollment, external review and real device testing do not disappear because code is generated quickly. Distinguish first installable proof, credible tester beta, submission-ready release and full feature parity.

Earlier conversational estimates were preliminary. Re-estimate from findings without anchoring to them. If a major unknown prevents a reliable range, identify the smallest bounded technical experiment that would reduce uncertainty and estimate that experiment separately.

11. Deliverables

Create one dated packet under the canonical repository’s existing report convention, for example docs/reports/mobile-security-recon-YYYY-MM-DD/. Verify that reports are not included in a public application build or static deployment.

Provide:

report.md — a readable main report. Start with a one-page decision summary, followed by architecture, security, system maturity, mobile-route comparison, separate store verdicts, phased work and estimates. Include what is already strong. Put detailed evidence in linked appendices rather than repeating it.

findings.json — the finding records specified above, including positive/closed observations where useful and explicit unknowns.

coverage.md — subsystem/route-family inventory, role/resource permission matrix, inspected versus sampled areas, executed tests and important omissions. Include the Rora-specific lifecycle results.

store-readiness.md — Apple/Google matrices with current primary sources, applicability and exact missing proofs. Include mobile data/SDK disclosure deltas.

estimates.csv — task ID, related findings, phase, architecture route, shared/iOS/Android scope, dependencies, low/likely/high engineer-days, calendar wait, confidence and owner action.

evidence/ and progress.md — small redacted receipts, targeted screenshots/diagrams and execution checkpoints. Include a baseline manifest identifying source/deployments and the environment of each proof. Keep raw secrets, personal data and exploitable credential material out of the packet and Git.

Additional files are appropriate only when they improve review or reproduction. Avoid hundreds of near-duplicate reports, whole-tree snapshots or another codebase copy. Give exact totals where they describe coverage; do not require arbitrary numbers of findings or screenshots.

12. Completion criteria and final response

Finish all useful investigation possible with available access. Resolve contradictions between historical reports, present code and runtime where evidence allows. If something is unavailable, complete the rest and give the smallest precise follow-up; do not end early with a broad questionnaire.

The report must allow the next reviewer to answer, independently:

Is there a demonstrated issue needing attention in the current live beta?

Is the private-data/Verse permission model sound in the examined scope, and what remains untested?

Does the current media lifecycle permit normal public uploads while protecting private/restricted content and completing removals?

Which mobile architecture best fits this codebase and why?

What must be built or adapted for a credible iOS/Android experience?

What specifically prevents Apple submission, Google submission or dependable operation today?

What is the realistic work range, dependency order and irreducible owner/external involvement?

End with a concise owner-facing summary: overall verdict with confidence, strongest existing systems, the few most consequential findings, recommended mobile route, estimated work ranges and links to the packet. State exactly what was examined and what remains unverified.

Complete the recon; leave implementation choices reviewable. The next brief will turn this evidence into a scoped repair and mobile-development plan. Do not call Rora universally secure, legally airtight or guaranteed to pass either store.