Rora — Growth reconciliation, recoverable backups and staged encryption

Execution brief for Codex · September 13, 2026

Implement the changes below in the actual Rora repository. Complete the code, compatible database migrations, available infrastructure configuration, verification and focused commits. Work through the dependencies rather than returning another reconnaissance report. Bundle genuinely owner-only actions into one concrete checklist after completing everything accessible to you.

Rora is an operating beta. Preserve its working features, UI, private data plane and public-media performance. The objective is proportionate protection with recoverable operations—not a new platform architecture or a claim that encryption eliminates legal exposure.

1. Starting context and boundaries

Read the existing reports and current implementation in small, targeted batches:

Platform Growth — a live growth section for the admin portal, supplied as Pasted markdown(20260913-030402).md.

Rora — Data-at-Rest Encryption Audit (read-only, 2026-09-12), supplied as Pasted markdown (2)(20260913-030409).md.

The preceding A01–A10 repair and owner handoff brief, its findings register and any subsequent implementation evidence. These two new reports are not evidence that A01–A10 were completed.

Current legal catalog, relevant approved drafts, privacy processing decisions, migration ledger, deployment configuration and backup implementation.

Locate their repository equivalents by title or specific filenames. Start from actual HEAD, working-tree status and deployed versions. Preserve unrelated work. Reconcile reports with current source and schema; historical counts are observations, not invariants.

The Growth report says its SQL was applied but source was not pushed. The encryption report is an audit, not an implementation. Do not replay already-applied Growth, Hub/Discord, media or legal migrations.

Preserve these decisions

Joshua Nyamori operates Rora personally from Texas, publicly as naym0ri. Contact remains rora-contact@rorasocial.com; worldwide intent and free beta status are settled.

Minimum age remains 16, self-declared and enforced server-side. Preserve underage handling, corrections and safeguards for 16–17-year-olds. No 13+ or adult-content expansion.

Preserve the approved account recovery period, immediate hiding, later deletion, Verse handover/archive rules and bounded retention exceptions.

Preserve normal user uploads, audience enforcement, public-media CDN caching and durable removal/purge behavior. Add no copyright pre-clearance or new universal delivery approval.

Keep browser → Rora backend → private VPS services. No browser database access or client exposure of encryption keys.

Preserve desktop/mobile layout, styling and scaling, Hub ordering/favourites, Discord connection behavior and the current admin Growth design. Limit UI edits to essential accuracy or privacy wording in existing components.

Preserve existing policy approvals and immutable history. New wording is not automatically approved or effective merely because source changes are authorized.

Execution authority

Use existing authorized credentials securely. Apply compatible migrations through the established runner to the verified current VPS. Configure existing authorized infrastructure where the action is reversible and within this task. Commit completed work; do not push or deploy application code unless the owner separately authorizes it.

Production data conversion that needs matching code must follow that code's rollout. Do not run destructive transitions against the old application to make a checklist appear complete. Prepare executable transition and verification commands now, so the owner needs no new implementation brief afterward.

Do not purchase infrastructure, repartition a production disk, invent key custody, send unsolicited real-user messages or manufacture legal approval. If one of those actions is indispensable, prepare its exact requirements and continue independent work before presenting the final owner checklist.

Resource discipline

One heavy job at a time. Use scoped rg, selected files and paginated database queries. Avoid broad parallel reads, duplicate checkouts, whole-repository copies, repeated dependency installations and simultaneous builds. Stream necessary backup data outside Git; use bounded backfill batches with checkpoints. Check disk headroom before large writes. Give short progress updates at least once per minute during sustained work, including the current phase and next verification.

2. Correct the audit's assumptions before implementing

Record a compact threat model and coverage matrix. Distinguish database-read compromise, database writes, offline disk/snapshot theft, backup theft, backend compromise and loss of encryption keys.

Do not treat a raw session ID as a proven replayable login cookie. Express normally signs its session cookie. Check Rora's installed middleware, cookie verification and all alternate session entry points using synthetic accounts. A database-read attacker obtaining an unsigned ID is different from an attacker obtaining the signing secret or a valid cookie. Session payload exposure still matters. Express session documentation.

Guest disk encryption was absent; provider encryption was unverified. Verify available OVH evidence before describing the provider's storage as unencrypted.

Short codes need protection against offline guessing. An email address used as a salt does not supply a secret. Use a separately keyed verification construction, together with expiry, attempt limits and single use. OWASP explains why the small OTP search space limits ordinary hashing. OWASP OTP guidance.

Key recovery and rotation come before production encryption. Do not encrypt data first and leave key lifecycle work for later.

Growth is not entirely anonymous aggregate processing. Its recent-signup account links are identifiable; its session activity measures use account-linked records. Document both accurately.

This is server-side encryption, not end-to-end encryption. An authorized backend can still decrypt data. Encryption does not fix unauthorized API access, excessive retention, unsafe audiences or misleading consent.

The matrix must identify each selected field family, readers/writers, SQL dependencies, duplicate copies, encryption layer, remaining readable metadata and evidence required for completion. Keep public content and queryable indexes usable; blanket application encryption of every column is not the goal.

3. Reconcile Growth before changing its session source

The existing /platform/growth feature is owner-requested. Preserve its graphs, account administration links, view_platform_growth privilege, no-store responses, visible-tab polling and minimal privileged SSE notifications.

Accuracy and continuity

Define total accounts, pending deletion, new registrations, UTC day boundaries and activity windows precisely. Counts derived from surviving account rows are not a complete historical registration ledger.

Ensure future account deletion does not silently rewrite a graph presented as historical gross signups. Use the smallest durable aggregate mechanism that meets this requirement: for example, transactionally maintained daily registration/deletion counts and a clearly dated opening baseline. Use existing lifecycle transactions or durable events; retries must not double-count. Do not create another per-user browsing history.

Do not invent historical deleted registrations. Clearly distinguish pre-baseline reconstruction from reliable future measurements, or start the reliable series at the actual baseline.

Treat “online” and active-account windows derived from retained sessions as estimates with that limitation. Revoked/expired sessions may remove evidence of earlier activity. Do not introduce long-term activity tracking merely to make these figures look more precise.

Preserve correct empty states, unavailable states, deduplication and zero-denominator behavior. Test concurrent registration, account deletion, retries and date boundaries.

Purpose and infrastructure

The old Audience pipeline was intentionally paused, and its separate Railway cron was also missing credentials. Do not remove its legal guard or add credentials simply to make it run. Pause the obsolete failing audience daily service/schedule using available authorized Railway access; preserve its source, records and a rollback note. If access is unavailable, supply the exact remaining action once at the end.

Reconcile the narrow Growth purpose with the current and proposed Privacy text. Distinguish operational account counts, authorized recent-account administration and limited session-derived estimates from paused birthday/demographic or behavioral analytics. A renamed endpoint is not a processing approval. Do not enable the old Audience workload, birthday statistics or additional profiling.

Keep existing access restrictions. Separate identifiable account rows from aggregate metrics in the API contract and authorization checks. No unnecessary identifiers in SSE payloads, logs or exported evidence.

Acceptance: Growth remains functional after session encryption, its labels match its measurements, historical limitations are explicit, and the unused cron no longer fails nightly where you can administer it.

4. Make backups recoverable before converting production data

Reuse and finish the existing recovery implementation, including infra/vps/recovery-backup.py and its timer/configuration where still applicable. The audit found the configured pipeline inactive and its destination absent; investigate actual current state rather than assuming no backup exists anywhere.

Establish the existing approved destination, recipient configuration, retention and access separation. An off-host copy must survive loss of the VPS. A local encrypted copy is useful but must not be reported as off-host recovery.

Verify encryption and integrity protection of the actual backup format. Backups containing configuration secrets need especially restricted access. Do not place a usable recovery private key beside its encrypted backup under the same access grant.

Cover PostgreSQL, necessary roles/configuration and storage objects with an explicit consistency strategy. Account for writes during capture, object manifests and missing-file retries. Avoid a database dump that restores references to uncaptured objects without documenting recovery behavior.

Enable and run the actual job when destination and key custody are available. Observe scheduled execution and failure visibility. A timer marked enabled is not proof of a usable backup.

Restore into an isolated environment with outbound jobs, notifications and production credentials disabled. Check accounts, relevant content, private media authority and application compatibility. Reapply deletion/restriction state needed to prevent restored data from becoming publicly accessible again.

Verify that recovery works using the intended recovery key arrangement in a separate process. Keep key versions needed by retained backups. Deleting a shared key is not a substitute for deleting one user's records.

Use previously approved retention where applicable. If backup retention or an off-host destination was never settled, prepare a specific bounded recommendation and configuration; do not invent approval or buy storage. Complete code, local recovery rehearsal and all other independent work in the meantime.

A successful recoverable backup is required before irreversible production plaintext retirement or disk relocation. Backup failures must not disable ordinary deletion, safety or privacy-request processing.

5. Build the encryption and key lifecycle foundation

Use a maintained cryptographic implementation and a small shared abstraction. Select the simplest complete design that meets the threat model. Versioned purpose-specific encryption keys may be sufficient for this MVP; per-record envelope encryption is optional, not a requirement to add complexity.

If using envelope encryption, implement the full wrapped data-key format and recovery path. A ciphertext envelope containing only a key ID, IV, tag and ciphertext does not describe how a separately generated data key is recovered.

Implement:

Authenticated encryption, such as AES-256-GCM through the existing maintained runtime library, with correctly generated nonces and full authentication tags.

A strict versioned format with key ID, bounded lengths and authenticated context binding the ciphertext to its purpose, record and field. Prevent ciphertext copied between rows from being accepted in the wrong context.

Independent purpose keys for encryption, low-entropy lookup protection and token verification. Do not reuse SESSION_SECRET for every new purpose.

An active write key, supported older read keys, restartable rotation and a tested recovery procedure. Include rotation of lookup indexes where applicable.

Backend-only key storage through existing secret infrastructure, separated from the database and ordinary database exports. Installing a database Vault does not by itself protect against the database compromise this design targets.

Explicit failures for missing keys, unknown formats and failed authentication. Never reinterpret damaged ciphertext as plaintext or silently switch back to unencrypted writes.

Logs containing error classes and safe correlation identifiers, not keys, plaintext, cookies, bearer tokens or decrypted payloads.

Use synthetic fixtures to prove tamper rejection, context binding, old-key reads, new-key writes, restart recovery and interrupted rotation. Measure representative latency and CPU before/after; avoid decrypting entire tables for a simple page or counter.

OWASP recommends choosing encryption layers according to the threat model and planning key separation and lifecycle. These are engineering requirements for this implementation, not a claim that every listed field is legally required to use the same cipher. OWASP cryptographic storage guidance.

6. Harden sessions, invitation tokens and short codes

Sessions

Minimize duplicated profile data in sessions, protect the remaining sensitive payload and replace stored reusable raw session identifiers with an appropriate one-way lookup representation. Preserve the signed browser-cookie contract. High-entropy random identifiers and short numeric codes need different treatment.

Inventory every consumer of public.session, not just connect-pg-simple: Growth SQL, device lists, administrative revocation, account deletion, OAuth, cleanup and background workers.

Use minimal explicitly defined metadata outside the encrypted payload where necessary—for example, internal account reference, expiry and last activity. This remains personal operational data; do not label it anonymous. Update metadata and encrypted state consistently. Adapt Growth to this representation instead of giving SQL the encryption key to open JSON.

Preserve the store methods actually used, rolling expiry, touch behavior, OAuth state, concurrent requests, session regeneration, logout, logout-all, password-change revocation and restart behavior. Prevent a late touch or stale request from resurrecting a revoked session. Reject corrupted authenticated state safely without creating a signed-in fallback.

Preserve existing sessions through a bounded migration path where practical. Do not silently log everyone out to simplify backfill. Narrow the session database role from general superuser access where compatible, with only necessary table/function permissions.

Tokens and codes

Hash high-entropy invitation tokens for validation where recoverability is unnecessary. Preserve existing invite links, expiry, revocation and atomic use limits.

If an authorized owner must retrieve the same invitation link later, preserve that feature using a separately protected recoverable value or another explicit compatible design. Do not break “copy invite” by deleting its only recoverable representation.

For low-entropy verification codes, use a secret-keyed verifier, with purpose and stable record/account binding, outside-database key custody, expiry, rate/attempt limits and atomic single consumption. Handle resend and concurrent attempts correctly.

Keep appropriate existing password hashing and high-entropy claim-token hashing. Do not replace password hashes with reversible encryption.

Eliminate raw session/token leakage from logs and unnecessary tables. Assess existing sensitive logs under their retention rules; do not erase unrelated audit evidence.

Acceptance: password/Discord/Google authentication, callback state, device management, Growth, revocation and lifecycle cleanup work through the real session adapter. Prove that unsigned-ID replay is rejected where expected; report any actual bypass precisely.

7. Encrypt selected private identifiers and birthdays

Implement targeted protection for private email/contact records, birthdays and their necessary duplicate copies. Keep intentionally public profile fields public under their existing audience choices.

Private identifiers and lookup

Map copies across accounts, temporary signup, verification, OAuth identities, sessions, reservations/waitlists and rights/support records. Minimize unnecessary copies before encrypting them.

Where equality lookup is necessary, use a domain-separated keyed blind index with established normalization and uniqueness semantics. An index of an email still permits linkage; it is not anonymization. Preserve concurrent uniqueness checks, account recovery and anti-enumeration behavior.

Trace every SQL function, trigger and application lookup before changing storage. Preserve admin and rights-request search contracts. Do not silently remove substring search, decrypt every row without a bound, or introduce a plaintext shadow column to make the migration look finished. For the small beta, a bounded authorized backend search may be appropriate; measure it and document its limit.

Keep decryption projections narrow: an authorized count endpoint should not decrypt contact details merely because a generic model returns them.

Birthdays and eligibility

Encrypt the birthday while maintaining trusted server-side minimum-age enforcement and appropriate eligibility metadata. Do not accept a client-supplied is_eligible flag as the replacement for existing validation or database safeguards.

Avoid storing a plaintext “18th birthday” or equivalent transition date that reveals the original birthday. Use a bounded authorized recheck mechanism where age transitions matter. Turning 18 must not automatically make previously restricted profile or contact choices public.

Prove signup, OAuth completion, missing/invalid dates, 15/16/17/18 boundaries, leap-day/calendar handling, birthday corrections, underage restrictions and existing-account gates. Migrate database constraints and trusted write paths coherently rather than dropping age protections because SQL can no longer read the original column.

Acceptance: private identifiers and birthday values are protected in the selected active stores, all required lookups work, age enforcement remains effective and legacy plaintext is explicitly tracked until retired.

8. Protect private conversation content and operational records

Apply the same staged approach to private messages and sensitive previews/case text identified in the audit. Include Main DMs, Verse messages and conversation surfaces according to their actual audience; do not describe deliberately public posts as secret.

Inventory message creation, edits, forwards, replies, notification previews, inbox previews, moderation reports, exports and realtime delivery. Encrypting only the principal message column leaves meaningful plaintext copies behind.

Review SQL send/guard functions before changing bodies to ciphertext. Preserve authorization, membership, blocking, safety restrictions, size limits, idempotency and transaction behavior. Keep trusted content validation and the necessary database checks; do not bypass them to accept an opaque value.

Establish the record identity before context-bound encryption using existing identity allocation. Avoid unrelated key or schema redesign.

Decrypt only after audience and role authorization. Preserve administrative access only where already justified and logged. Do not expose decrypted content in broad event streams, debug traces or generic errors.

Preserve search, exports and reporting with an explicit compatible implementation. Do not adopt searchable-encryption machinery or a new search provider merely to avoid explaining a bounded MVP tradeoff.

Keep edits, deletion, recovery, legal holds and queued purges coherent across previews and derivative copies. An encrypted backup is still a retained copy.

For IP addresses and diagnostic records, minimize by purpose. Use truncation or keyed representation where exact recovery is unnecessary, and restricted encrypted storage where exact values remain needed. Preserve IPv4/IPv6 correctness, rate limiting, allowlists and abuse controls. Do not replace an IP with an irreversible value where an existing security decision requires the original.

File bytes and attachment metadata require their own coverage statement. Message encryption alone does not encrypt a stored attachment. Keep public image caching intact and restricted media behind its existing gateway; use backup/storage-layer protection for file-at-rest coverage unless a separate compatible file-encryption design is justified within this task.

9. Assess and prepare storage-layer protection without an unsafe disk move

Use available provider evidence to determine OVH volume/snapshot protection and relevant Redis persistence protection. Record unavailable facts as unverified, not as confirmed exposure.

Disk encryption protects a different threat from application encryption: a mounted filesystem remains readable to an authorized live system. Likewise, queryable vectors can be protected by disk and backup encryption even when an ANN index cannot operate directly on opaque application ciphertext. PostgreSQL encryption options.

If additional guest-volume encryption is warranted:

Prefer an existing suitable approved volume and a planned transfer over in-place repartitioning of the only production disk. Do not create a huge loopback file or risk exhausting root storage.

Prepare the mount layout, ownership, PostgreSQL/storage/WAL/config coverage, unlock method, recovery, reboot behavior and rollback commands.

Verify recovery and available capacity before moving anything. A key stored openly in the same captured disk weakens protection against that capture.

Perform a production move only with an authorized maintenance window and adequate storage. If this needs a new purchase or owner-held unlock arrangement, finish the executable plan and include that exact action at the end.

Do not block independent session, token, backup or field-encryption implementation on a new disk purchase. Do not report “all data encrypted at rest” while file bytes, logs, snapshots or old copies remain outside verified coverage.

10. Migration, retained copies and rollout

Use one migration ledger and the existing deployment path. Each change needs target verification, preflight, compatibility classification, resumability and a recovery path. Preserve applied migration identities and hashes.

Implement additive schema changes first. Apply those compatible with running code using existing authorization and credentials. Batch backfills by stable identifiers, with checkpoints, bounded locks, timeouts and checks against concurrent edits. Do not capture real plaintext in verification logs or repository fixtures.

Introduce new writes and compatible reads in a deliberate deployment sequence. A dual-write period still leaves plaintext; record it as transitional, with an explicit retirement condition. Remove plaintext only after all application instances, workers, SQL readers and operational tools use the new representation and recovery is proven.

Do not let failed decryption trigger plaintext fallback. Do not roll back to an old binary that cannot read newly encrypted records. Provide a compatible rollback version or explicit recovery procedure; preserve keys, restrictions, deletion state and migration receipts.

Inventory old migration_backup tables, exports, snapshots and logs by purpose, not merely age or schema name. Remove unneeded plaintext copies through approved retention/hold decisions after recovery verification. Do not mass-drop an entire backup schema because it contains old data. State when database/WAL/snapshot remnants remain subject to storage retention rather than claiming SQL updates instantly erase physical history.

Check the deployed scheduler and cleanup behavior, not just local function calls. Keep essential deletion, retention and safety work independent of unrelated future policy selection or optional analytics approval. This preserves the A02 requirement.

11. Policy reconciliation and focused regression

Review actual selected policy wording and relevant drafts against the delivered behavior. Make only necessary changes concerning operational Growth, protected storage, authorized access, provider/backup copies and retention. Do not reopen Terms liability decisions or rewrite the whole legal package.

Avoid absolute claims such as “all information is encrypted,” “only you can read your messages,” or “deleting your account immediately removes every copy.” Describe verified coverage and limitations plainly. Preserve immutable versions and create a new reviewed identity if a body changes. Assess the existing notice plan against the actual redline; neither silently reset every date nor pretend prior wording approval covers new text.

Produce the exact minimal redline and implementation bindings. Stage any required unapproved publication change for the single owner checklist. Technical protection and necessary lifecycle work should not depend on fabricating a policy approval flag.

Run focused tests that address the actual migration risk:

Area

Required evidence

Growth

Account creation/deletion, baseline accuracy, activity limitations, privileges, polling/SSE and operation with encrypted sessions

Backup

Actual capture, scheduled execution where available, isolated restore, key recovery and deletion/restriction reconciliation

Cryptography

Authentication failure, context binding, rotation, missing keys, interrupted backfill and independent recovery

Authentication

Password and OAuth flows, old/new sessions, concurrent touch/revocation, invites, verification codes and device controls

Eligibility/contact

Age boundaries and corrections, private defaults, uniqueness, recovery, disconnect and authorized search

Conversations

Authorized reads/writes, outsider denial, blocks, previews, notifications, edits, export, removal and holds

Media

Ordinary public upload/cache HIT, private audience denial and deletion/purge behavior remain unchanged

Operations

No plaintext secrets in evidence, working retention jobs, bounded resource use and compatible rollout/rollback

Recheck applicable A01–A10 repairs: private previews, lifecycle jobs, cross-Verse blocks, teen defaults, AI/reset controls, Discord sharing, session logging, backups, case handling and upload validation. Reuse valid evidence for untouched areas; do not run a new broad audit or claim unrelated findings closed merely because encryption passed.

Use synthetic accounts and fixtures. Real provider authentication, production multipart routes or production schedules not exercised must be identified precisely. Builds and mocked tests are not live deployment proof. Stop repeating broad tests once the concrete remaining risk is resolved.

12. Deliver, commit and leave one owner handoff

Create one concise report folder with:

A status table for Growth, backup/recovery, keys, sessions/tokens, private identifiers, birthdays, conversations/previews, diagnostics and storage-layer coverage. Separate implemented, migration applied, backfill complete, live verified and owner-dependent.

Migration receipts and remaining ordered transitions, safe checkpoint/rollback instructions and exact source commit IDs. Include actual schema/data verification; no secret values or private content.

The field/copy coverage matrix, restore/rotation proof and residual limitations. State exactly where plaintext still exists and why.

Any minimal policy redline with its version/approval status.

One executable deployment handoff using the real service names and existing runner. Include post-deployment checks and expected outcomes. It must not require another agent to invent missing implementation.

One final owner-only actions table: exact action, reason it cannot be completed with available authority/access, recommended choice, prepared command or destination, and the verification that follows.

Appropriate owner-only items include a missing off-host destination or key-recovery custody, a paid volume/maintenance window, unavailable provider evidence, an actual new policy wording approval, and owner-controlled push/application rollout. Existing authorizations must not be asked again. Available code fixes, tests, compatible migrations and accessible configuration are your work, not owner tasks.

Commit the completed scoped source, migrations and concise evidence. Keep secrets, database dumps, decrypted fixtures and bulky recovery artifacts out of Git. Preserve unrelated edits and do not create another full Rora checkout.

Finish condition: all implementation work possible with current access is completed and committed; applied changes are verified within their actual environment; owner-controlled cutover has a ready-to-run sequence; and any remaining owner action is specific and unavoidable. Report the actual state without promising that encryption makes Rora immune to breaches, complaints or lawsuits.