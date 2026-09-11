# Rora legal completion pass — 6 September 2026

> Updated refinement: [7 September report](refinement/report.md), [verification](refinement/verification.md) and [release runbook](refinement/release-runbook.md) supersede conflicting status/age handling below. Earlier results remain historical evidence.

**Both legal documents have been substantially revised and prepared as complete local candidates. The supporting implementation is applied in the working tree, with eight prepared migrations and synthetic verification. They are not published or in force. Several implementation/operational findings remain explicitly partial; this report does not claim every backend gap or production compliance is complete.**

The current public-route catalog still renders the earlier captured Terms/Privacy bodies while publication details and release dependencies remain unresolved. The new documents are available in the development review entry and as exact canonical replacement bodies. Do not describe the deployed legal documents as updated on the basis of this work.

## Review the result

- [Privacy Policy: P1–P14](../legal-update-2026-09-06/drafts/privacy.md)
- [Terms of Service: T1–T21](../legal-update-2026-09-06/drafts/terms.md)
- [Exact canonical replacement bodies and hashes](canonical-candidate.json) and [current-reader-to-candidate text diff](legal-text.patch)
- [Completion implementation diff](completion-implementation.patch), [file-by-file hashes/provenance](source-changes.json), [fresh task-start manifest](task-start.json)
- [Confirmed owner decisions and the specific T19 comparison](owner-decisions.md)
- [Individual F-01–F-20/L-01 dispositions](remediation-register.md), with [machine-readable evidence/actions](finding-dispositions.json)
- [All 32 flow mappings](../legal-update-2026-09-06/flow-coverage.md), [all downstream IDs](../legal-update-2026-09-06/flow-coverage.json), [127 old claims](../legal-update-2026-09-06/old-to-new-claims.json), [411 sentence mappings](../legal-update-2026-09-06/sentence-evidence-map.json)
- [One-person operating pack](operating-pack.md), [release plan and retention schedule](release-plan.md), [current official-source checks](official-source-checks.md)
- [Verification record](verification.md) and [package checks](package-checks.json)

Local review: [Privacy](http://127.0.0.1:4173/legal-review.html?document=privacy), [Terms](http://127.0.0.1:4173/legal-review.html?document=terms), [Contact](http://127.0.0.1:4173/contact), [history](http://127.0.0.1:4173/legal/history). Port 4173 was already serving this checkout; the other existing development process was left alone. These localhost links require the local server.

## What the documents now say

The candidates identify the personally operated Texas service using the supplied Joshua/naym0ri identity and confirmed inbox, without inventing incorporation or an address. They retain worldwide intent subject to applicable requirements, the 16+ self-declared floor, broad lawful expression and the owner-confirmed restriction on sexually explicit content during the MVP. They distinguish the shared account, Verse-specific presence, owners/moderators, members, Main, Room Network/Channel Hub, Reader, Showcase Wall and Rora-made Aesthetic experience.

Privacy covers actual collection and inferences, purposes and applicable lawful bases, publication/audiences, private-message distinctions, operational access, browser storage, AI/provider handling, optional integrations, transfers, security, retention, rights, age and changes. Original metadata is not claimed universally stripped. No end-to-end encryption, isolated database per Verse, worldwide age exemption, zero provider retention or complete export tool is invented.

Terms use a limited purpose/audience content license; Verse handover means administrative continuity, not copyright transfer. They explain enforcement/review, distinct copyright and nonconsensual intimate-image routes, safety obligations, availability and feature changes, free-today commercial status, account closure, service termination and dispute protections. T19 visibly distinguishes the prior blanket cap, the earlier uncapped proposal, and the new recommended consumer/business allocation. The owner must decide that concrete clause before activation.

There are **35 sections, 135 paragraphs and 411 mapped sentences**. All 32 flow IDs and downstream element/store/recipient/control/retention identifiers are preserved, as are all 127 old claims, 22 browser families, 13 retention rules and 25 recipients. Zero placeholder fields occur in candidate bodies. That count does not mean external publication facts or operational actions have been verified.

## Implemented lifecycle

The existing account-deletion/dormancy machinery now uses atomic database request, restore, claim and finalization operations. Acceptance creates one server timestamp and a deadline exactly 720 hours later. Replay cannot extend it. Content visibility and normal account activity are restricted, while authenticated recovery and public help/legal reading remain available. Current frontend settings immediately refresh into the recovery view after a successful request and accurately explain the consequences.

Still-owned user-created Verses archive at acceptance with durable deduplicated member-notice intents. System environments are excluded. An explicit authenticated restore before the deadline may reopen only eligible still-owned Verses, respecting prior visibility and independent restrictions. It cannot undo a completed transfer. Expiry and purge claim serialize with restore, so a late background request cannot resurrect the account.

Purge workers claim a leased token and retain `cleanup_user_id` through failures. Prerequisite byte/copy steps precede transactional database cleanup; finalization requires all five steps and actual account removal. New unclassified account foreign keys abort the phase. The manifest includes the nine recon references and additional logical/persona references. The old UUID `verse_settings.user_id` is not treated as the integer shared-account identifier; this audit mismatch was caught in the synthetic schema proof and explicitly classified for separate review.

Other authors' replies and message/conversation structure are detached before deleting the departing author's content. Body previews are cleared where linked to the departing sender. Resource and registered media bytes are removed before pointers disappear. Transferred Verse media references receive null fallback values while structure/address/ownership remain; still-owned archives have content-bearing configuration cleared at finalization. There is no automatic successor or ownerless continuing community.

The worker includes a non-overlap scheduler and retention-run evidence, but is **off by default** and was not activated against production. A copy review must substantiate historical/provider/backup actions before the finalizer can claim success. This guard prevents false completion; it is not itself erasure of those stores. Prepare the review during recovery and resolve overdue cleanup promptly rather than adding an undisclosed extra hold.

## Other targeted safeguards

New upload paths require private origins and a registered owner. Main/Verse DM bytes use fresh membership/lifecycle authority; Resource Core public bytes require an active public resource/Verse, and restricted resource routes recheck access. Known legacy private static paths and public local-write fallbacks are blocked. General-chat/board/design upload paths without a bound byte authority are unavailable. Historical public origins/CDN copies still require the cutover in the release plan.

Request/error logging minimizes credential-bearing request objects, headers, bodies and nested exception payloads. Register and OAuth completion drafts now stay in tab memory and discard old persistent keys without migrating secrets. Legal navigation preserves form state; reload starts over. Existing retained logs and other browser families have separate review requirements.

Assent now binds the actual reader text to immutable IDs and SHA-256 hashes, records an append-only server event, rejects stale pairs and conflicting replay, and keeps failed persistence behind the gate. Legacy settings stamps retain explicitly limited provenance; no historical events are fabricated. Normal authenticated APIs check fresh lifecycle, birthday and legal state before using the existing moderation cache.

Learning/search changes cover database writer guards, search-history suppression, legacy and self-Verse reset stores, pause behavior and fresh profile/settings checks. Pooled co-occurrence derivation/serving is paused. Optional naming/builder/Observer/image-input paths are contained at selection and common provider dispatch; the embedding worker checks current public eligibility and post-feature writes reject hidden sources. The reset/resume race is contained: after reset, the server preserves the pause marker, rejects attempts to clear or immediately re-enable it, and strips late tracker-cache writes. Settings disable restart and the Privacy candidate explains that MVP limitation. A generation-aware restart protocol is future work; historical feature datasets remain separately reviewed.

Contact is public for nonusers, gated and pending-deletion accounts. It distinguishes valid intimate-image removal from other safety reports, supports rights/correction/appeal and copyright intake, and identifies the owner as responder. Log-mode transactional email now reports unavailability instead of pretending delivery. Two narrow landing copy changes align audience/discovery claims while preserving Fable's design and assets.

## Verified locally

- 20 PostgreSQL proofs: eight lifecycle transition/concurrency checks and twelve completion checks, in disposable embedded PostgreSQL with synthetic data and captured schema metadata.
- 44 focused backend unit tests across logging, AI/assent/scheduler, birthday and fresh API gate behavior, plus one isolated Python worker log-sink test.
- Existing Resource Core contracts: 131 core assertions and 29 storage assertions passed with synthetic/injected clients.
- 31 distinct legal browser tests passed: the complete 30-test suite plus the added settings-to-recovery case in a four-test follow-up. Desktop/mobile readers, keyboard navigation, print, accessibility, help/history, signup return, failed assent and explicit recovery are covered.
- Frontend production build, private-data-plane bundle assertion, landing build, targeted frontend lint and changed backend/Python syntax checks. See the verification record for final command results and limits.

No production SQL, real-user deletion, real media retrieval, paid model request, outgoing notice/email, deployment or external registration was performed for this pass. The PostgreSQL fixture does not reproduce every production trigger, foreign key, extension or storage/session adapter; staging and live-release evidence remain separate.

## Still required before publication

The only owner publication decisions are adequate legal operator/contact details, the exact T19 allocation, and an effective version/date after release prerequisites pass. The provided name and inbox have been used; no old 38-field questionnaire remains active.

Technical/operational release gates are concrete: historical object/origin/CDN cutover; full copy actions and restore reconciliation; full-schema lifecycle and remaining delivery-adapter proof; preserving the explicit MVP reset/restart restriction; actual scheduler/notice operation; inbox and transactional delivery checks; enabled provider contracts/settings and source permissions; applicable market/age/representative/copyright/child-reporting arrangements. Each F/L row states its exact remaining action. These are not silently classified as fixed.

## Provenance and preserved work

HEAD at task start was `4fc7df4341654c78a2b336ce7a2770b28d92acd3` with substantial prior work. The completion diff compares against the fresh dirty-tree snapshot, not HEAD, except the two previously clean omitted roots (`embed-worker` and `aestheticBuilder`), whose fallback provenance is explicitly recorded. Only intentionally created files are treated as new. Generated build directories, virtual environments and unrelated edits are excluded.

The [executed legal brief](execution-brief.md) is preserved byte-for-byte from that verified task-start snapshot. During finalization, the shared `docs/parkingLot.md` contained a separate admin-portal brief. That replacement remains untouched; this report covers the legal task requested and started here.

The original first-pass patch was not regenerated or applied. The initial snapshot omitted `.patch` files, so [its separate checkpoint](original-patch-checkpoint.json) is explicitly a late preservation checkpoint, not a claimed task-start hash. Four original legal archive source hashes remain verified. Earlier narrative reports carry a supersession banner; the recon and history remain historical evidence. The existing joined-Aesthetic deep-link fix and unrelated work were preserved.
