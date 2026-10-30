# Release 1 iPhone receipt — unchanged build, benign upload verified

**iOS release check passes for R 662e3cf2f48468b657189c424bf9c95a12ab5f41.**
The existing ordinary app is identical to this release's client and native
source. One benign private Aesthetic post uploaded, cleared admission, rendered
on the phone, and was removed. No rebuild or installation was needed.

PLATFORM-SWEEP revision 2, task `ios-release`, execution
`imac-mvu1jig4-hdels`, attempt 3. Inputs: release-source #1188,
deploy-verified #1226 / `57a73948-a4c7-4fc3-a131-6d454f452a74`, and standing
phone terms #1145. Local date 29 October; upload and removal UTC 30 October 2026.

## Retry reconciliation and source identity

The start check read the existing context, both earlier attempt reports, and
the combined board updates through #1239. Attempt 2's single failed upload and
cleanup were already committed/pushed as `8b3397e215b60db7a3e0ae6fb45dc4724f827c02`,
but its owed blocked handoff was absent. It was not replayed. Its draft was
absent and all five original recovery rows were still exact. The new owner retry
used a distinct caption and attempt marker. Earlier evidence remains intact.

Fresh remote checks found ios/platform-sweep at 8b3397e2, prod-pin at R, and
server/platform-sweep-r at ddc9724c. The exact validated R was fetched and used;
the newer branch head was not substituted. All three supplied artifact hashes
were rechecked against their exact commits. R's whole frontend tree is
`d41216028d5c9331694ea911e73a62e1c191ccd7`, exactly equal to installed source
`ccee4b3f49c8df3767257d44e2a45bd81913d373`; native equality also checked separately.

I/installed: CoreDevice reports `com.rorasocial.app` 1.0.0 (1). All **152/152**
local installed assets match the ordinary source manifest. Existing ZIP freshly
rehashed: `527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a`.
No Rora build/install, signing change, store action or fixture app was used.
Existing WDA ran test-without-building, with no OS prerequisite this time.

## Upload and reversal

P2/native touch and keyboard: entered the already-joined Aesthetic Verse from
the Verse Hub, opened an empty composer, typed
`[sweep-test] iPhone Release 1 retry3 20261029`, and set **Only me**. Account 28,
Verse 1, native persona 1. No Main post or other-member interaction.

I/setup: the deterministic 128×128 PNG contains two flat colour rectangles only,
403 bytes, SHA256 `e328f29d26bffafa92a58cd9e6fa108128b343857881af70430ad65dc933d307`.
Inspector supplied the file through the existing NativeFileInput boundary and
normal change handler. This proves the ordinary upload path, **not the native
photo picker**. All requests used the installed ordinary client and live API.

| UTC | Evidence |
|---|---|
| 29 Oct 23:58:16 | L initial health on R: holding/not_checked, scans 0, holds 0. This reset alone did not prove the old authentication failure was fixed. |
| 30 Oct 00:00:30.788 | L immediately before this upload: ready, scans 1, successRate 1, both holds 0, no error. Global counters already reflect another scan; it is not attributed to this iPhone. |
| 00:00:32.502 | P2/I **one** native Post → POST /verses/aesthetic/posts/create. No resend. |
| 00:00:34.399 | I HTTP 200, ok=true, **postId 3488**. Composer shows the normal asynchronous review notice. |
| 00:00:36.317 | L health: ready, scans 2, successRate 1, holds not_ready=0/matcher_error=0, lastSuccessAt 00:00:33.559, no error. |
| 00:01:31.769 | I own-profile GET 200: 34 posts including exact tagged post 3488. |
| 00:02:46.399 | I own-post detail GET 200: account 28/persona 1/private, `_moderation.moderationState=visible`, admission state `released`, viewerVisibility `full`. P2 native profile view renders the generated image; I image dimensions confirm 128×128. |
| 00:04:01.675 | P2/I one native Remove confirmation for exact post 3488 → DELETE /verses/aesthetic/posts/3488. |
| 00:04:02.991 | I DELETE 200, ok=true, postId 3488. |
| 00:04:15.765 | I detail GET **404**, own-profile GET 200, 33 posts, zero exact-caption/ID matches. Reversal verified. |

The create endpoint exposes **no separate uploadId**. Correlation identifiers are
post 3488; media-entry ID `4a574914-7e1f-4995-9848-b9cb6fea0d41`; canonical media
object ID `8b2ec316-9d51-4ba5-bf81-571552876a5f`. These identities are not
interchangeable. Source bytes, stored-media digest, endpoint and timestamps are
retained in sanitized evidence for server correlation.

The saved metadata still contains the initial moderationGate hold record;
the later authoritative `_moderation.admission` is released. The receipt does
not mistake the original asynchronous hold notice for a failed upload or claim
that a private post was publicly distributed.

Cleanup limits: the native profile viewer lacks removal controls, so Inspector
set the same-origin route for this exact owned post to its existing Post Focus
screen. That entry is **I/setup, not native-navigation proof**. The actions sheet,
Remove post and final Remove were native, with fresh target inspection before
each tap. After DELETE200, the focus retained a cached view until native Close;
independent GET404 and list absence were verified before closing. No second
delete was sent. This cached-view behavior is a nonblocking client follow-up,
not an implemented fix or a failed server reversal.

## Preservation and shutdown

Before 29 Oct 23:58:49.113Z; after 30 Oct 00:05:08.625Z. Account 28 remained
signed in, with **2 drafts, 3 existing failed actions, 0 pending mutations**.
All five row hashes/values, journal, durable journal, entry script and origin
match exactly. Journal SHA256:
`a29f619e919663ba6da52fccd528d20407bd87722d1845cc7911efed90f3210b`.
Original Showcase 717 draft and old failed rows were untouched. No draft or
failed action was resent; no account, network, permission or device setting changed.

The `rora.push.installation.v1` hint hash changed across normal app activation
and the cleanup route reload; its shape is `{v,id}`. Bytewise equality of this
push registration hint is **not claimed**. C/source pushReconciler.js resets this
hint at a session boundary and saves the server-returned registration ID; the
ordinary app's registration POST200 is recorded. The notification-owner and
other push hashes are unchanged. No direct storage edit, logout, account switch,
push toggle or detach occurred. No push-delivery parity claim is made here.

P2/I final: `/main/feed`, BODY focus, zero dialogs; WDA runner and both owned
USB forwards stopped, exclusive lock free. Raw screenshots stay private under
`.b6-builds/platform-sweep-release1-attempt3/private`; their hashes are retained.

## States and validation

**Implemented:** exact reviewed L1 server source carried into R; no product
change this turn. **Independently reviewed:** #1103/#1162/#1181 source passes
carry, as does deploy verification #1226. **Installed and observed:** identical
ordinary iPhone build retained; one successful benign upload/reversal as above.
**Owner accepted:** not claimed. **Remaining:** server reconciles both phone
receipts and publishes release-verified; no store, final release or seal claim.

PS-3.11, PS-3.12 and PS-U.04 stay in_progress with the iPhone proof completed.
PS-SAFE-API-709–714 gain this successful release evidence; their fixed-unverified
states remain pending server reconciliation. The earlier iPhone 401 is historical
and no longer blocks this receipt; credential changes were not inspected.
Match, hold, suspension, evidence recovery and alert paths remain mock/disposable
proofs carried from review, never live tests. Old 717 residue remains separate.

Validation: compile-evidence.py passes one create/one removal, HTTP200 receipts,
released/rendered result, GET404/list absence, seven exact preservation fields,
152 installed assets, all three input hashes, source equality, ready/zero-hold
health and stopped automation. JSON/Python parsing and git diff --check pass.
Three Vercel guards remain false; activationAllowed=false. Five inherited
untracked entries retained. No production SQL, environment edit or deployment.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md) and its
device README, under the owner's SWEEP-SOCIAL override. MAIN UI TOUCHED: none.
CONTEXT FILE: docs/reports/platform-sweep-2026-10/imac/context.md at publication commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/release1-iphone-receipt.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/release1-attempt3/receipt.json
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/social-ledger.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
