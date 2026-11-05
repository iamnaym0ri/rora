# iPhone targeted parity — 93affa39

**CHANGES-REQUIRED: PS-UX-IOS-750, P2.** Native links now select the correct post,
but the phone initially shows the Verse panels above it. The target is below the
visible viewport. PS-FUNC-IOS-747's query-loss/loop defect and PS-FUNC-IOS-731
(C731/R221-A2) are verified closed at the scope below.748/749/742/745/746 passes carry.

## Exact scope and source

PLATFORM-SWEEP r3, imac-parity-client, execution imac-mw421y5t-y4k1j, attempts a1/a2
continuing the same work. Input Android#2091, causation241594d7-9fd5-43bd-8d08-063f770ee7dc.
Client93affa392b63977cb40ae9b9610b5225f849607d was fetched from the remote;
baseb97b798a0b6105a57be60812b2470e1a6dbf5918 is our#2089 verdict, docs1a089988.
Native remainsd2c298e715dafa0a30bcee6260f50e8eefd36601. Backend equals reviewed
e942f689152ea1e36d90f840b0f62403662b2564; shared and lockfile unchanged.
Only product delta:10 added lines in platform/urlPolicy.js, plus its tests.
Eight supplied Android artifacts verified at0c2e364c5;357 source bindings and
25 requested blob hashes exact. activationAllowed=false. MAIN UI TOUCHED:none.
No native or shared product file changed in this turn.

## Verification and install

SOURCE/FIXTURE: independent real native receive/dispatch tests10/10 pass.
These exercise the actual query parser and delivery owner. Exact-route, exact-origin,
positive bounded ID and duplicate/conflicting query cases pass. Android's broader
50Node/3Chromium and old-policy negative are attributed peer proofs, not rerun here.
Fresh GitHub jobs reads: all10 required jobs success, optional schema job skipped,
exact93 head runs42111134658/42111134415/42111134384. No hosted rerun.

BUILD: check_go allowed the build stages and install. The first mobile preflight
stopped before compilation because my isolated staging omitted backend test modules;
I added exact source component roots and resumed intact guards. No guard or product
edit, no completed product build repeated. npm ci exact lock, mobile17/18/9813,
privacy exposure69 text assets/9155844bytes/0forbidden. One successful signed Xcode
build, SDK26.2, strict deep codesign, family[1], Apple/declared-age/three-domain
entitlements and15 privacy types including PhoneNumber intact.
ZIP SHAe2b76c9d2d5d7a3025b2137324def56374fab52b010fc29c5e0bcea8b71c66ee.
One in-place install exit0;154/154 installed assets exact, index-CWi1qfkN.js,
version1.0.0(1). The a2 dispatch arrived during install; its successful receipt
was carried, never replayed. No uninstall/data clear or distribution/upload.

The first WDA initialization timed out. Owner said pass entered; next initialization
succeeded, followed by fresh preservation before any Rora build/install. That
historical prerequisite is resolved. One profile-entry observation helper stopped
at an immediate active-app assertion; fresh screenshot/read then showed Rora at
owned Grunge profile with no prompt. No URL or mutation was replayed for that helper.

## Installed/native findings

One generated text-only Private post3513, ownedGrungeV138/account28, was created
through the ordinary empty composer. Caption `[sweep-test] iPhone 225 native links
20261105 93`; operation6233ab6c-9592-4772-af0a-823474b0643c. One POST200; no resend.
Native taps, keyboard and OS URL delivery were used. Inspector reads provide
DOM/geometry/network/hash evidence only; no DOM click/navigation or CSS injection.

| Check | Observed result |
|---|---|
| Warm `/verse/grunge-v/feed?focusPostId=3513` | Exact3513 focus selected and persists; native screenshot shows panels above target. |
| Nested `/verse/grunge-v/feed/item?postId=3513` | Canonical feed focus selects3513, no loop or settled black screen; focus top955.5, caption top1126.6875. |
| Cold focusPostId URL after native termination | Exact3513 focus opens; same offscreen geometry through all30 settled samples. |
| C731 cold-entry deletion | After native scrolling to the target, real Remove/confirmation sends one DELETE200; focus closes; authenticated GET404. |

Viewport414x896, no keyboard/dialog. Thus747 identity/routing is repaired, but
750 fails the coordinator's requirement to land visibly on the post. Source
inference: verseNav.jsx:616 applies AestheticPhone only to slug aesthetics;
Grunge V uses the generic center override (around4809), without scrolling that
new focus into view. This is a shared-client presentation correction for Android,
not an iOS entitlement defect. Native scroll after proof exposes the correct post;
that scroll is disclosed and is not counted as successful initial landing.
No extra social fixtures or unrelated flow pass. No new full VoiceOver/largest-text
claim; those settings were unchanged.

## Reversal and preservation

POST request21:40:49.067410Z,20021:40:50.318414Z, exact post3513.
DELETE request21:44:28.419312Z,20021:44:29.370302Z. Cold focus closes; absence404
at21:44:38.446Z. One create/one delete, both native.3513 fully reversed.
3511/3512 remain previously reversed; neither was touched. No email/call/media/report.

Fresh final21:45:51.671Z: account28/me200/MainFeed/BODY/0dialogs. All12 original
rows byte-identical (7drafts/4actions/1mutation), working and durable SHA
61db9bf80c57fd9c85e8ed44a25a4afc66237b7a9884852fefa90e5e531f24f6.
Both historical unknowns remain untouched, including f7fa063d. No account, network,
VoiceOver or text-size change. Owned runner82148 and forwards81979/81980 stopped;
final status none. Inherited five untracked paths preserved.

## Handoff

Android fixes only750 visible focus landing, preserving747/C731/748/749 and
742/745/746 passes; test actual viewport visibility. Coordinator schedules any
further phone fixture;3513 is already absent. Unknown reconciliation and PS466
remain separate. Replacement release assembly requires all10 exact-head jobs green;
this turn grants no deploy, environment change, migration or production release.

Evidence: `evidence/client-parity-93affa39/`; native raw captures and packaged app
remain under `.b6-builds/platform-sweep-parity225-native93-93affa39/` and are hashed
in private-capture-index.json. Context and social-ledger.md updated.
Skills used: rora-iphone, `/Users/josh/.codex/skills/rora-iphone/SKILL.md`, native
input under explicit SWEEP-SOCIAL/current fixture authorization. No subagents.
