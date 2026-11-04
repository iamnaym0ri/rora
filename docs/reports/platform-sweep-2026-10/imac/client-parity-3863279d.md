# R2.2.5 iPhone parity — changes required

PLATFORM-SWEEP r3 / imac-parity-client / imac-mw1wlvmq-afgf3.a3.
Reviewed client **3863279de129cc8d2064596fd94fad43c4373f7f** (#1996), native
**d2c298e715dafa0a30bcee6260f50e8eefd36601**. Documentation base7136da47f5a05b0d90c51666c9c4cebeda30bc69.
Verdict: **changes-required, client-parity**. No shared or native product edit.

## Required corrections

**PS-FUNC-IOS-722, P1, reopened for text-only create.** One native Post of
`[sweep-test] iPhone 225 cold-focus deletion 20261104`, Only me, account28,
existing Aesthetic Verse1/persona1, sent a487-byte request at
2026-11-04T21:11:14.350054Z host. The composer remained at0%, then showed
`canceled / Retry`. No upload, second create, Retry or deletion was attempted.

The exact hook `useComposerStages.js:125` returns directly to Axios when the
form contains no media File, before its durable freeze/reconcile path.
`AestheticPhoneComposer.jsx:594` constructs a new FormData; its Retry at664
calls submit again. `axios.jsx:175` keys idempotency by FormData identity.
An isolated execution of the actual hook method confirms two simulated unknown
outcomes make two direct transport calls with distinct forms and no freeze.
This fixture uses no HTTP or phone writes. No live duplicate is claimed.
Android must give text-only creates the durable operation/receipt boundary,
retain exact identity/payload after uncertainty, and remove blind Retry.

**PS-UX-IOS-742, P2.** The same text-only Post shows `Uploading post (0%)`
and a percentage button instead of the owner-required immediate normal authored
post. Native frames and screenshot prove the exposed progress UI. Exact source
lines797 and829–846 render it; the author cache/navigation follows the awaited
response at603 onward. This retained source gap was encountered while setting
up required C-731; it is not described as newly introduced by this delta.
Android must apply the owner #286 presentation rule while retaining correct
unknown-outcome recovery. Merely hiding a stalled request is insufficient.

## Outcome and cleanup fence

Own-post reads returned200 with zero exact-caption matches at device times
21:12:25.140,21:13:08.376 and21:14:29.766. These are NOT authoritative noncommit
receipts. No post ID is known and no server cleanup is claimed. At21:13:08.376
UI still said0%; at21:13:22.915 it said canceled/Retry. The transport source
sets a120000ms inactivity bound. Network times use host UTC, DOM uses device
UTC; no exact cross-clock duration is claimed. Initial monotonic observations
cover17.455seconds from the guarded Post routine and show no navigation.

The uncertain new sweep draft is retained at `draft:aesthetic:1:1:new`;
row SHA256b5a5fb885d2aa15cff1382c27a4430d5cfc8c3c257d4714e7a6bd74c6187f87b.
**Server must reconcile account28/persona1/Verse1, exact caption and time window
read-only before any new create or cleanup.** If it exists, obtain its exact ID
and arrange reversal; if absent, record authoritative nonreceipt and then retire
this sweep draft under the coordinator's direction. No owner-data deletion.
The old722 server#1632 conclusion applies to the old attempt only.

The timeout stop ended further phone testing. Rora is left on its failed
composer with the draft intact, BODY focus, no keyboard. Main Feed was not
restored because the explicit Close path discards this un-reconciled draft.
WDA runner9408 and forwards9406/9407 stopped; status confirms none remain.

## Build, installation and preservation

Start check read context/directives/skill/board, inspected actual phone and
local/remote state, and fetched exact3863279d. Prior attempts1/2 had no Rora
build/install; #2006's SpringBoard restriction was clarified by the new owner
directive. Phone was already Rora Main Feed in this attempt. Later Android
4f3e3944/W18 was excluded; server8044e7af/#1995 pass carries unchanged.

C:13 supplied input hashes carry by identity. Scratch composition is exact
client3863279d plus42 native files fromd2c298e7, native tree
258a28115a53d5d4943b8b97312be97325cf438f; all357 bindings match and activation
remains false. Lock SHA2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e.
No managed product files or guards were changed.

I:200 focused tests pass across keyboard, send presentation, provider GIF,
links/associations, sharing, board counts, tracker, room composer, Aesthetic
Back and deletion callbacks. Initial186passes plus one missing-fixture suite;
the exact fixture was copied from3863279d, then that suite passed14/14.
No expectation was changed. This is source/fixture evidence, not phone proof.

I:check_go allowed the ordinary mobile/signing pipeline and installation.
ONE build pipeline:17 isolation,18 operations,9813 freeze,357 legal,
0 private-plane forbidden findings; signed Xcode26.3/iOS26.2 Debug1.0.0(1),
iPhone only. Strict code signature, SIWA, Declared Age Range, all three applinks,
and15 privacy data types including phone number verified. Photos add usage
string is present. No native correction needed.
ZIP SHA256 **9cae86f9ba07c3375a58b3d9337f9cf29c906290802d4cd535c200edcf2121c4**:
`.b6-builds/platform-sweep-parity225-3863279d/Rora-3863279d.app.zip`.
ONE in-place install succeeded; all154 installed public asset hashes match,
entry `index-CxKAcdsm.js`. This is a development artifact, not a store build.

P2/I:before build and immediately before install, account28/me200,10journal
rows and durable/working hash0623dbc7b63fd35efe4f2847fe2f8dd303880b60b15da3f26c8072ba93403c27.
Prior installed154assets matched d90d4f01; no install was repeated.
After install all10rows were identical. Final account28/me200 has11rows:
**all10 originals byte-identical**, plus the new sweep draft. Durable matches
working hashd2c7f638f99300b73c7282a6cb893674529c5bb0feafafeabf74caa645e1dacd;
push hashes unchanged except the installation record excluded by the established
comparison. Retained room operation and Showcase mutation are untouched.

## Physical delta results and limits

| Check | Native/installed result |
|---|---|
| W02/W11 GIF sheet | Height424pt before/after keyboard; bottom896→508, top472→84; search remains48pt; outer scroll0. Empty search closed with native Done then X. No selection/send. |
| W20 jump | Native scroll away creates labelled button; tap returns top8355 + client689 = scrollHeight9044, button gone. Own-send path not reached. |
| W23 Full | Showcase3487 opens native-input real top-layer modal. Labelled48pt X closes; reopen/right swipe closes to same work, restoring focus. No Save/share/content change. |
| W25/27 | Native left-edge right swipe from Aesthetic root remains `/verse/aesthetics`. Internal post swipe not reached. |
| W09/W12 | Main message unread badge renders; labelled plain Back closes Showcase work to its wall. Counts are observations, not server2.2.5 freshness proof. |
| W22 | Signed Photos add description present. On older production, absent Verse policy safely hides Save; unavailable sharing also hides. Export/zoom not certified. |
| C731 | Actual-source deletion fixtures pass; physical cold-link deletion not reached because its one test create timed out. |

W02 other half-sheet variants, W20 own-send, W21 message grey→normal,
W22 native Save/zoom, W08 incoming notification island, W06 cold/warm bare/app
taps, C731 physical deletion, and VoiceOver/largest-standard-text checks remain
unverified. www hosting still awaits release. Accessibility labels and safe
areas were inspected on the exercised screens; VoiceOver/text size were not
changed. No forced server signal/held state, provider GIF send or receipt was
invented. Production is still R2.2.4 per coordinator; no deploy took place.

## Handoff and history

Android: fix722 text-only uncertainty and742 posting presentation, with actual
callback/transport tests; coordinate the exact server reconciliation first.
Carry the completed facets above. Future physical work must inspect this already
installed artifact and residue; do not rebuild/reinstall the same candidate.
No complete client-parity pass or release approval is asserted.

Historical attempts1/2: WDA initialization timeout then explicit SpringBoard
stop; docs eeb84587 and7136da47, handoffs#2001/#2006. Neither performed a Rora
build/install. Those prerequisites are resolved; this is now a product verdict.

MAIN UI TOUCHED: no implementation edits. SWEEP-SOCIAL: one text-only Only-me
create, outcome UNKNOWN, no retry; reconciliation/reversal outstanding.
No calls, video, consent, Apple ID, logout, network change, production deploy,
environment/SQL change, user email, store record or upload. Five inherited
untracked paths preserved. Skills used: rora-iphone; native input versus DOM
inspection labelled separately. Evidence includes hashes for private captures;
raw owner screens remain private except our own test composer proof.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/imac/context.md at containing commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/client-parity-3863279d.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-3863279d/attempt3/
