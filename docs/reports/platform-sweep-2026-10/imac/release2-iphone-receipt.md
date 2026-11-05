# Release 2 iPhone installation and benign-image receipt

**INSTALLED** exact combined release `85b10e22ccc7936024b58d116487b95e304f324a`.
One ordinary signed development build, one in-place installation, one generated
image upload and one reversal. Account28, every original recovery row and push
state survived unchanged. This is not an App Store distribution receipt or owner
acceptance. Server owns the combined release reconciliation.

PLATFORM-SWEEP r3 / `ios-release` / execution `imac-mvwxfo94-wy7u4`.
Inputs: release-source #1582, deploy-verified #1585, phones-available #1395.
Causation `df4a1c71-a1ff-4c9d-b59e-6a5166d349af`.
Documentation base `502f931fa7fea91adf512772f42b1358999defb6`.
P2 = physical native input; I = controlled setup/inspection; C = source/artifact;
D = carried disposable proofs only; O = owner terms, not acceptance.

## Build and installation (C/P2)

Fetched the exact R from origin; its native tree equals reviewed
`2f5ea072a27f21cf2c1786af13b683bcd01112d2` (42 files, server pass #1442).
All349 legal bindings match, activationAllowed=false. Three Vercel guards false.
The preceding development client was cfb9e32d with the same native contribution;
R includes a legal-page/catalog delta, so the previous app was not reused.
No native, shared-client or backend product file was edited.

| Check | Result |
| --- | --- |
| Gates | check_go ios-build approved before build stages; ios-install approved before the one install |
| Frontend lock | `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`; npm ci passed |
| Ordinary mobile build | operation18/18, freeze9813/9813, zero forbidden bundle findings |
| Toolchain | Xcode26.3 17C529 / iOS SDK26.2 |
| Native build | signed Debug1.0.0(1), normal site origin https://rorasocial.com, iPhone family[1] |
| Signing | deep/strict codesign pass; Apple sign-in and Declared Age Range entitlements present; development profile |
| App ZIP SHA256 | `1c7189f43a6145a02d335abd4cb291f18fa1a2d658b003a964374d364c8cee9f` |
| Executable SHA256 | `b96b96aa91b44199d0ca6161002f942cc0324026f2e4a80b6450ede10a5cac5b` |
| Debug dylib SHA256 | `ab2cb16c18bb05d359aea2d0c036845653a2a4d4f8b34e55c334e384c74cf5a5` |
| Device | iPhone11 / iOS27.0, com.rorasocial.app |
| Install | devicectl success; installed read 31Oct21:46:59.720Z |
| Installed assets | all154 SHA256 match; entry assets/index-OvvtaXrf.js |

Build snapshot and artifact live under `.b6-builds/platform-sweep-release2-85b10e22/`.
The initial snapshot guard was too broad and rejected the harmless filename
`parking-repairs.spec.ts` before copying files; narrowed to the actual forbidden
`docs/parking*` paths. The consequent npm attempt had no working directory and
ran nothing. Snapshot and npm ci then passed. No build guard bypass. Existing
chunk-size warnings carry. No archive validation, store record creation or upload.

## Preservation and fixed-flow smoke (P2/I)

Initial21:43:33Z and immediate preinstall21:46:34.220Z: account28/me200, idle Feed,
BODY focus, no modal or keyboard; standing owner phone terms and fresh screen
provide the safe stopping point. After launch the app showed its own profile;
no consent prompt appeared and none was tapped. The route change did not change
account or recovery state.

Preinstall, installed and final snapshots have identical rows, working/durable
journal and push hashes: **1 draft + 3 failed actions + 1 original717 mutation**.
Journal SHA256 `241c05b48461d8a186eb8ec477ea528a647cdaa22f441384960384dad3360e9f`.
The old ca58256e upload/draft was neither retried nor discarded.

Settings → Account Lifecycle → deletion dialog → empty feedback field was
walked with native input, then closed without submission. At21:48:20.795Z,
outer scroll0; visual viewport508; dialog bottom474; feedback bottom465.05;
Close48×48 remains reachable and native Close succeeds. No birthday, password,
code, feedback text, deletion or deactivation submitted. Native Settings Back and
Feed return pass. The prior default/largest text, accessibility and opt-out
physical facets (#1548/#1580) carry only after exact source equality of
SettingsDangerZone/main.css/verseNav/commandPanelBlock and the42 native files.
No response probe, fixture bundle or retired iframe harness was used this turn.

**Proposed register close:** PS-UX-IOS-704 and719 verified on the installed R,
with largest-text evidence carried on identical code;720 verified by accepted
physical candidate evidence + exact installed release composition. No new claim
that a live recipe was changed to opt-out. Server reconciles these scoped states.

VoiceOver, text size and network settings were untouched. Final21:54:30.798Z:
account28/me200, `/main/feed`, BODY focus, no dialog, all original rows and push
hashes intact. WDA, runner and both USB forwards stopped; device lock free.

## One benign upload and reversal (P2/I/live)

Only account28, existing Aesthetic Verse1/persona1, **Only me** visibility.
Caption `[sweep-test] iPhone Release 2 20261031`. Newly generated 144×144 PNG,
422bytes, two flat colour rectangles; no people or imported imagery. Fixture SHA
`1fa14bb7f032cf93caa6308db652cc3c6b9182946f3e145d1e1460189341a994`.

| UTC, 31 October 2026 | Observation |
| --- | --- |
| 21:51:20.647 | Ordinary file-input setup completed; one image. Native caption and private visibility selected. |
| 21:51:34.112 | ONE native Post → POST /verses/aesthetic/posts/create |
| 21:51:36.171 | HTTP200, receipt postId3491; initially in review |
| 21:51:36.674 | Current admission's recorded `since` timestamp; later GET confirms released |
| 21:52:06.612 | Own post GET200: account28/persona1/private, moderation visible, viewer full, admission released |
| 21:52:54.835 | Native own-profile image open: correct caption, image decoded144×144 and rendered414×414 |
| 21:53:42.112 | ONE native Remove confirmation → DELETE /verses/aesthetic/posts/3491 |
| 21:53:58.743 | Readback GET404; own posts GET200,33rows, zero matching ID/caption |

Identifiers remain distinct: **post3491**; media entry
`7cb3b02f-c5bc-4220-8e83-ac5a433cb7c2`; media object
`bd4f242a-0eaa-4735-8a14-62c4275e47e2`. The create endpoint exposed **no separate
uploadId**. The media registry's digest is
`9a6944efb313497047db54e0229ec1ee4951db68ab075dc14ad48b4a3a5ec5f3`;
it is recorded separately from the local input hash. Do not substitute any of
these IDs or digests for another.

The historical metadata gate still says hold=true; the current moderation
projection says admission released and viewer full, and the image rendered.
No resend, duplicate image, artificial scanner failure or block-path test.
Private owner-only evidence does not measure recipient delivery or general scan
latency. Initial review cleared; it did not remain stuck.

**Reversal proof limit:** the native removal helper ended its Inspector session
before the DELETE response arrived, so no DELETE HTTP status was captured.
The one send, automatic return to feed, GET404 and own-list absence establish
reversal. The earlier commentary's “returned success” means that observed
outcome, not a recorded HTTP200. No second DELETE was sent.

File placement used Inspector through the existing NativeFileInput boundary;
it is not native picker proof. Entry into the exact owned cleanup detail used
same-origin Inspector route setup; publish, image open and removal were native.
The Done helper did not recognize this keyboard's accessible label `selected`;
a fresh native tree/screenshot located the actual checkmark and native input
closed it. No retyping/resend. An initial Aesthetic Enter selector did not resolve
and stopped without input; the actual card's Enter was freshly located next.

## Limits and follow-up

PS-3.11 stays in_progress until server reconciles both phone receipts. This proves
this iPhone install and one image's normal release path; it does not certify
PDF/audio/video scanning, provider sign-in/revocation, real minor/parent behavior,
or a live matcher/error path. Source/mock/disposable proofs carry separately.
No Apple consent, call/video, user email, other-user interaction, production SQL,
deploy or environment change. Social ledger has this single upload and reversal.

717 remains preserved for its separately assigned status-first cleanup.
703/O15/O16, store registration/archive validation, CS4/NCMEC and remaining CS6
work are separate. F1/F2 (video cover/re-upload) remain the server's release2.1
findings; no video was uploaded. Server#1582's PhoneNumber privacy-manifest P3 is
a **store-build prerequisite**, deliberately not folded into the exact R install.
No owner acceptance, seal completion, final store-build or legal activation claim.

MAIN UI TOUCHED: none authored; approved Settings fixes observed only.
SKILLS USED: rora-iphone, `/Users/josh/.codex/skills/rora-iphone/SKILL.md`.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/release2-iphone-receipt.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/release2-85b10e22/receipt.json
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/social-ledger.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
