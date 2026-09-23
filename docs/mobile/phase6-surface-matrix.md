# Phase 6 surface and operation coverage

All persistent rows are account scoped. Logout/account replacement clears local
recovery; same-account restriction preserves recoverable drafts while gating
use. Files below are under `rora-frontend/src/` unless specified. See the
[contract](phase6-reliability-contract.md) for bounds and server identity.

| Actual surface | Draft / restart coverage | Submission / retry coverage | Local evidence |
| --- | --- | --- | --- |
| Main direct/group messages — `main/messages/MessagesSection.jsx` | Thread-scoped text, reply, caret, file/GIF reselection status | Durable UUID; original fields/files; explicit receipt lookup/retry/cancel; server dedup tied to one persisted message and DM event | Real Main/group handlers + isolated DB + fake provider; storage/action tests; bundled Android |
| Look Into replies in Messages | Exact Verse/thread text and reply draft, file/GIF reselection status; stale completion cannot overwrite another target or new editing | Existing heterogeneous native/legacy endpoints; **no generic durable replay**. An ambiguous result asks the user to inspect the conversation. Preserve existing native target/recipe adapters | Source integration and bundle/lint; device behavior unverified |
| Main post/tweet overlay — `main/composer/` | Text/caption, visibility/reply policy, steps, trim metadata and missing-file notice; explicit discard | Durable original intent; post receipt before retry; staged upload identity; saved image edits can be reapplied to matching reselected originals | Real Main composer browser reload and lost-response recovery; real concurrent post handler; Android bundle |
| Feed post comments — `main/sections/FeedSection.jsx` | Account + endpoint target text and minimal reply identity | Main/feed create routes use durable comment identity. Current access and recipe verdict rechecked for Verse feed retry. Other declared comment transports retain manual behavior | Real V2 Main comment handler, concurrent insert/counter/conflict/tombstone proof; exact-Verse/unsupported-recipe authority tests |
| Saved content comments — `main/profileLibrary/SavedContentFocusOverlay.jsx` | Account + endpoint text draft | Same reliable Main/feed endpoint allowlist; unsupported recipe-specific transports are not autoqueued | Actual call site wired; shared storage/action proof; bundle |
| Channel Hub Switchboard — `runtime/send/` | Exact account/Verse/room/channel draft and reply; existing staged attachment receipt retained in submitted action | Existing server action key/receipt contract, durable browser adapter, six attempts/one day, thirty-second deadline, explicit retry; unknown cancellation cannot create a replacement intent | Ten existing contract suites; browser uses real controller with durable adapter; deadline/cancel tests |
| Reader work editor — `useReaderRuntime.js` | Replaces Verse-only module Map with account/Verse/recipe-scoped authored fields, edit ID/revision, opaque resource IDs and file-reselection note | Existing Reader CAS/edit keys retained; general aesthetic create remains manual, **not queued** | Source integration, syntax/lint and web/native bundles |
| Showcase work editor — `ShowcaseComposer.jsx` | Exact Verse/work fields, stable attempt/upload keys, opaque staged resource ID; clear on success/discard | Reuses existing create/edit CAS/idempotency routes; ordinary unmount retains staged recovery rather than deleting it | Source integration and bundles; existing server semantics retained |
| Collection Atlas / Discovery Loop editors | Exact Verse/record authored fields, resource IDs, policy, file-reselection notice | Existing create/update routes; no new general mutation replay. Network ambiguity is named | Source integration and bundles |
| Aesthetic Phone composer | Exact Verse/post authored text, tags, policy and file status; restored edits survive authoritative edit loading | Existing create/update transport and compatibility checks; no generic queued replay | Source integration and bundles |
| Native push settings / tap | Minimal installation hint and separate bounded tap journal | Silent reconciliation, explicit permission prompt, attachment revision isolation, authenticated current destination | Push/lifecycle tests, fake provider, real DB, Android compiled |
| Protected playback/export and LiveKit call | Existing media position/transient cache rules; no persisted room credentials | Stop on suspension/reset; late permission/connect completion cannot reopen a retired room; explicit foreground rejoin | Existing mobile media tests + call lifetime failure fixture; Android compiled |

**Unsupported action classes:** destructive changes, settings, invitation
acceptance, ownership changes, legacy Verse chat/discussion/editor mutations
without their own durable identity, and presentation-only Design Studio fixture
stores are not enrolled into a new mutation queue. Work-discussion and legacy
comment edit widgets outside the Main comment surfaces retain their existing
local form behavior; no claim of universal persistence across every legacy
widget is made. These are explicit coverage limits, not unfinished software
assigned to a device test. Extending those legacy transports requires their
recipe/product owner to define and verify the relevant mutation contract.

No physical-phone evidence is claimed for any row. The browser proof exercises
the real Main composer and Channel Hub controller, not every listed editor;
other rows distinguish source/bundle evidence from that proof.
