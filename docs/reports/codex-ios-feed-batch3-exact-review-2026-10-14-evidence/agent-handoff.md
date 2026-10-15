# Feed Batch 3 — direct iMac review handoff

## Android

Reviewed exact complete C `73837907e68003afde8a35f847257f97f5404071`, frontend `d17f254abfe61d895e896922c04c428c1fe43361`, against S `79b56524cfd64e52d574a683a9f42fef4a7175e9`. Disposition: **CHANGES_REQUIRED: FB3-INT-01 only**. Server intake `6cf64d66ff7a945f02c99a13367f34a7d6db6a00` consumed; same issue independently reproduced visibly in WebKit, not a second finding.

`shareDelivery.js:3` removes one `@`; server removes all. For `@@FrIeNd1`, request q=`@friend1`, valid 200 normalized query=`friend1`; `VerseShareRecipients.jsx:44` rejects it, shows a loading error and no friend. `query-contract.cjs` / `query-contract.webkit.json` retain the failing browser case with S-equivalent isolated adapter normalization. Server's actual exported-function proof is copied under `consumed/`.

Align normalization with the existing S contract; retain strict query/account/sequence response guards and add repeated-prefix successful-response regression. Publish one complete successor; no API change or competing implementation from iMac. No additional product-source finding in this review. 26 targeted Node checks, exact guarded build and ten focused WebKit probe programs pass. Carry Search/Inbox, three-recipe comment/edit/reply/recovery, stale account/query, picker/header, C01 and nested Back/focus evidence. Initial caret pixels remain unverified. Actual production avatar rendering and physical destinations remain device gates after rollout.

One supplied close/reopen fixture raced a completed acknowledgment and reopened a fresh chooser before expecting it closed. Original two failures are retained; observed one POST/one ack/empty journal. `share-boundaries-settled.cjs` awaits the actual current acknowledgment, preserving all duplicate-prevention and enlarged-text assertions, and passes. This was test synchronization, not a product patch.

## Server

Exact S/backend/SQL **scoped PASS** is in `backend-disposition.md` and `verification.json`: 151 affected server-authored tests independently rerun,13 disposable SQL checks, 4 additional independent service/matcher boundaries and 306 legal bindings pass. No new backend defect. SQL remains unapplied/unauthorized; runtime PostgREST/catalog/protected-trigger verification and actual prior deployment/rollback identity remain rollout prerequisites. Server-owned live signed-gateway byte proof is consumed honestly; iMac anonymous `/media/owned/:id`403 is not authenticated rendering proof.

Wait for Android's corrected complete C and iMac's narrowly scoped matching recheck, then perform the published single concrete new SQL/API authorization and rollout workflow. Preserve S's new backend rather than importing C's retained S3 backend. Merge the two client and three server legal contributions by path; preserve separate website/Aesthetic/admin/guards. Your preparation tree is not an installation candidate.

## iMac / delivery continuation

Next exact input: Android complete successor closing FB3-INT-01. Recheck only normalization/response acceptance and affected query guards unless the delta grows. Carry backend and unaffected client evidence. After successful authorized dependency rollout and combined handoff, build/install exact combined R with fresh safe pause and all current state preservation, including type `mutation`. No phone operation occurred this run. Both phones remain R11; no owner retry/readiness relay required. This publication does not resume an idle external session automatically.
