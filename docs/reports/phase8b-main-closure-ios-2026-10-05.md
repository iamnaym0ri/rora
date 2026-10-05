# Phase 8B Main closure: iPhone (iMac), 2026-10-05

**Recipient:** the central coordinator, through the owner. **Brief:** `Rora-Main-Closure-iMac-Claude-2026-10-05.md`
(owner folder). **Evidence:** `phase8b-main-closure-ios-2026-10-05-evidence/` (receipt `receipt.json`).
**Owner copy:** `/Users/josh/Downloads/roraDev/2026-10-05-phase8b-main-closure-ios/`. **Status: living report.**
Sections marked *pending* fill in as B arrives and the owner sessions run.

## Checkpoint 1 (07:00Z): orientation, independent work, native fixes published

**Track status: `LOCAL_COMPLETE_DEPENDENCY_PENDING` is not yet claimed.** Independent work is done; device acceptance
waits on the owner (the phone) and on Android's common build B. Not `READY_MAIN`.

| | Value |
| --- | --- |
| Branch head (pushed) | `046d6e5ea36e66845eda176b842b2ac8e2ae621a` (native fixes, below); this report follows as docs |
| App build source, installed | **`046d6e5e`** as clean build **mc2**, installed **06:52:58Z** (phone locked; first launch and binding check pending). Before it: `36adbe98` as clean **mc1**, 06:25:53Z |
| Backend S (live) | `1941fe5ef4d6d41136f347e2a6946315b646930c` (`/health` 06:41:13Z), `SERVER_MAIN_CONTRACT_READY`; docs successor `62adecf9` on `main` |
| Contract | r5, protocol 2, cohort 28,30, APNs development (unchanged) |
| B | not yet proposed by Android (`origin/android/phase8b-device-testing` still `0dc91c97` at 06:45Z) |

**For Android (integrator), through the coordinator:**
1. Please include **`046d6e5e`** (iOS-native only, plus the iOS fixture runner's floor) in B. It merges cleanly: the
   iOS branch already contains Android `0dc91c97`, and a trial merge of server `main` `62adecf9` into it has no conflict.
2. Shared-code findings from code reading, **not yet confirmed on the iPhone** (§7): no Main composer entry on phone
   widths; a recipe-key mismatch that may put Reader, Showcase and Channel Hub Verses behind "Update needed" in the
   app; Block/Report not reachable from a profile on phone widths; `mailto:`/Email share refused in the app. I will
   reproduce each on the iPhone in the I-0 session and send exact evidence; I am not changing shared code.

**For the server:** please correlate the seven recorder pushes of Oct 4 (§4), including whether 06:45:42Z and
06:45:46Z were one event delivered twice. For the I-1 first-alert step, please report the attempt number of that
delivery (a retry goes out quiet).

**For the owner:** three short sessions are written up in `iphone-owner-sessions.md` (owner folder). The next one, I-0,
needs only an unlocked phone with Rora open for about 20 minutes.

## Checkpoint 2 (17:50Z): session I-0 done on mc2 (`046d6e5e`)

Owner unlocked the phone; the iMac drove Rora alone from 17:13Z to 17:47Z (no message sent, no account change; one
iOS system prompt unrelated to Rora appeared and was dismissed by the owner; the screenshot that caught it was deleted).
Results in §13. **Four shared findings are now device-confirmed (S1–S5), plus a new one (S8)**:

| # | Device result (iPhone, mc2) | Severity for Main |
| --- | --- | --- |
| **S2** | **Reader, Showcase and Channel Hub Verses all open on "UPDATE NEEDED ... needs a newer version of the app"** (`/verse/myarchive`, `/verse/caser`, `/verse/chatc`); the built-in Aesthetic Verse renders; Back returns to the Feed. The account's joined list carries `recipeKey` `reader` ×9, `showcase_wall` ×6, `channel_hub` ×15: 30 of 46 joined Verses blocked in the app | **Blocker** for Main's Verse entry and for the Verse phase |
| S1 | "Create on Main" is in the DOM on every Main tab but never visible at 414 pt; the phone menu has no Create | needs a product answer (intended or not) |
| S3 | another person's profile: the phone sheet is "Mutuals · 0 / Unfriend / Cancel"; Block and Report hidden | compliance (blocking reachable in-app) |
| S5 | own profile "Delete posts": the sheet closes, nothing else (no selection, no toolbar, no notice) | dead control |
| S4 | Email share: two notices at once, "Email share opened." and "This link cannot be opened."; no mail composer | broken share option |
| **S8 (new)** | Feed card shows "Oct 5 at 5:27 PM" for a post made 17:27Z (12:27 PM Chicago): `GET /rora/main/feed/joined-verses` sends `createdAt: "2026-10-05T17:27:21.134227"` **without a zone**, which the client parses as local time | every non-UTC user sees wrong times on those cards; fix server serialization (append `Z`) or client parse |

## 1. Source and refs (verified, not copied from reports)

| Item | Value |
| --- | --- |
| Worktree / branch | `/Users/josh/Projects/rora-ios-p8b`, `ios/phase-8b-device-testing`; other worktrees untouched |
| At session start | `cd4021723c9a5b0e8644127f9c3861a5ff88be8c`, clean, equal to origin; app source `36adbe98` (Android `0bfdd776` + iOS `8d23fc8b`) |
| Since | `d09ad079` (docs: D3 correction), `046d6e5e` (native fixes). All pushed, fast-forward, no force |
| Android published | `0dc91c9789c1ae19ef2646efbc5fe5866cf86870`, contained in the iOS branch; shared app source identical |
| Server `main` | `62adecf95a53fdb87aa65c1f46442d877aab3b97` (docs) on `1941fe5e` (deployed). Not merged into the iOS branch: it changes no `rora-frontend` file, only `shared/legal/release.json` fingerprints of server files; B brings it in. Trial merge (`git merge-tree`) of `62adecf9` into `046d6e5e`'s parent: no conflict |
| Machine | iMac18,3, macOS 15.7.9 (24G830), Xcode 26.3 (17C529); SSH agent holds the GitHub key; fetch and push work |
| iPhone | iPhone 11 (iPhone12,1), **iOS 27.0 (24A437)**, wired, paired, Developer Mode on, developer disk image services on |
| Legal bindings | 306, 0 mismatched, none of the changed files bound (checked after each change) |
| Tests at `046d6e5e` | Swift fixtures **131/131** (floor 131), `test:mobile` **146/146**, `test:account-state` **58/58** |

## 2. Builds, install and signing

| Build | Source | Config | Status |
| --- | --- | --- | --- |
| r3g (found installed) | `36adbe98` + debug-only recorder/harness (overlay source lost in the Oct 4 reboot) | Debug | installed 00:36Z Oct 4; **replaced** at 06:25:53Z. Artifact preserved off-repo in case a concrete diagnostic need arises |
| **mc1** | `36adbe98`, clean tree | Debug, Apple Development, team `9W8CN9V8NR` | **installed 06:25:53Z** in place (container `2DE4BB8C`), data kept. Recorder/harness strings 0; `codesign --verify --deep --strict` OK |
| mc1-release | `36adbe98` | **Release archive** (optimized), Apple Development | ARCHIVE SUCCEEDED; 0 debug dylibs; web manifest equal to Debug; entitlements identical; not installed; **not distribution proof** |
| **mc2** | `046d6e5e`, clean tracked tree | Debug, Apple Development | **installed 06:52:58Z** in place (container `18D6137B`), data kept; same web bytes as mc1 (native change only); `codesign` OK; first launch pending (phone locked) |

Hashes, entitlements and profiles: `builds.json`. After the mc1 install: account 28, owner record 28, binding check
`active` (549 ms), server badge 2 (account 28), 0 delivered, permission granted.

**Signing receipt (mc1, no private material printed):** app `com.rorasocial.app` 1.0.0 (1) and extension
`com.rorasocial.app.NotificationService` 1.0.0 (1), both Apple Development, team `9W8CN9V8NR`. App entitlements:
`aps-environment development`; `applinks:app.rorasocial.com` and `applinks:rorasocial.com`; communication
notifications; keychain groups `9W8CN9V8NR.com.rorasocial.app` and `…app.notifications`; `get-task-allow`. Extension:
keychain group `…app.notifications` only. Profiles: iOS Team Provisioning Profiles created 2026-10-02, expiring
2027-10-02, one device; filtering entitlement absent.

**Build commands** (exact scripts in `evidence/tooling/`; the release profile is public build values only):
1. `npm run build:mobile` with `release-profile.env` exported (`RORA_APP_ID=com.rorasocial.app`, version 1.0.0,
   build 1, link host `app.rorasocial.com`, backend `https://api.rorasocial.com`), then `npx cap sync ios`;
2. Debug: `xcodebuild build -project App.xcodeproj -scheme App -configuration Debug -destination id=<device>
   -allowProvisioningUpdates RORA_APP_ID=… RORA_APP_NAME=… RORA_APP_VERSION=… RORA_APP_BUILD=… RORA_LINK_HOST=…`;
3. Release check: the same with `xcodebuild archive -configuration Release -destination generic/platform=iOS`;
4. install: `xcrun devicectl device install app` (in place, data kept).

**Note (review D7):** the identity comes from those overrides. A plain Xcode build of tracked source yields
`com.rorasocial.trial` and an empty link host. There is no tracked iOS archive/export script; the commands above are
the record until one is agreed.

## 3. Debug versus Release (review §8)

| | Debug (all device builds so far) | Release |
| --- | --- | --- |
| `CAPACITOR_DEBUG` | true → WebView inspectable; Capacitor logs every plugin call **with its options** to the WebView console (this includes the display credential passed to `setNotificationCredential`; not native logs) | empty → not inspectable, no logging |
| Swift | `-Onone`, `DEBUG` | `-O`, whole module |
| Binaries | `App.debug.dylib`, extension `.debug.dylib` | none |
| `#if DEBUG` native paths | none | none |
| Entitlements, identity, `aps-environment` | identical (development) | identical (development until exported for distribution) |

**Recommendation (review D6):** candidate C and any distributed build must be **Release** (or set
`webContentsDebuggingEnabled: false` and `loggingBehavior: 'none'`). Debug remains appropriate for device testing on
the controlled phone; the Release archive check repeats for B and M.

## 4. Evidence recovered from the recorder before it was replaced

Read through the recorder's own channel at 06:19Z, before the clean install (`recorder-nselog-r3g-read-2026-10-05T0619Z.json`;
counts and outcomes only):

| Extension received (UTC, Oct 4) | Level from server | Category | Badge | Result |
| --- | --- | --- | --- | --- |
| 00:40:36.3 / 00:41:16.2 / 00:41:56.1 | active, then passive ×2 | n1, n2, n3 | 3, 4, 5 | already reported (events 1814–1816, correlated by the server) |
| **04:40:12.2** | **active, sound** | n3 | 5 | details + picture: **alert after a ~4 h quiet gap** |
| 04:40:50.3 | passive | n4 | 6 | details + picture |
| **06:44:21.4** | **active, sound** | n5 | 7 | details + picture, 1 s after the server's 06:44:20Z first-attempt send (**stale-connection repair reached the extension**) |
| 06:44:51.3 | passive | n6 | 8 | details + picture |
| 06:45:42.0 | passive | n9 | 11 | details + picture |
| 06:45:46.5 | passive | n9 | 11 | details + picture, **same counts 4 s later: possible duplicate delivery** |
| **06:45:56.2** | passive | **n9plus** | **12** | details + picture: **real 9+ category with a real badge** |

Tier: recorder (diagnostic build), real APNs pushes. These cover the 10-minute re-alert, the transport repair and the
9+ category at the extension. They do **not** cover lock-screen presentation or sound (night, not observed); those
stay owner rows on the clean build (§8).

## 5. Corrections taken (D3)

D3's same-account scope **passed**. D3-b (214/1812) reached the iPhone's extension (display 00:22:08.3Z, avatar
00:22:09.6Z); Apple's HTTP reply timed out, so the delivery row read as undelivered. 215/1813 was lost. My Oct 4
"never reached the iPhone" reading is withdrawn in both earlier reports (`d09ad079`, pushed 06:4xZ). No D3 redo is
planned; the new logout code gets its targeted regression in I-2.

## 6. Native review and fixes

A read-only reviewer checked the brief's retain list against current source (`native-review.md`, file:line evidence).

**Retained:** validated binding path and pinned display routes; bounded binding check (one GET, ephemeral, no cookies
or cache, 4 s) with complete revoked clearing; tag checks before and after enrichment (tag rather than generation in the
extension, equivalent since every server revision changes the tag); the eleven `rora.conversation.n*` categories;
communication-notification donation; badge from the details answer; foreground/open-thread suppression; read cleanup;
warm-tap durability; stale reconciliation at every activation; account-safe badge ordering; 401/440 calling the binding
check, never clearing. No diagnostic, mailbox, fixture or credential in tracked source. No iOS-forked copy of the shared
contract in JS. Live server changes (201 replacement, transactional revoke, unconfirmed bindings) need nothing native.

| # | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| D1 | Medium-low | The binding check followed HTTP redirects (no delegate); a 3xx could decide clear/keep and might carry the bearer off the pinned route | **FIXED `046d6e5e`**: shared `RoraNoRedirects`; a redirect reads `unknown`. Fixtures: redirect refused; 302/307 → unknown |
| D2 | Low | After a tag-change clear + adoption, the +5/+30 s sweeps never ran (a late enriched push for the old account could keep its name/picture until the next activation, and its donation indefinitely) | **FIXED `046d6e5e`**: sweeps always run; only the previous binding's donations are deleted (donations now grouped by binding tag) |
| D3 | Low | The native "open conversation" key could outlive the page (web content process ended; session-end navigation), silencing that conversation in the foreground | **FIXED `046d6e5e`**: forgotten when the binding check runs (only after a session end) and on entering the background; the page already re-announces on becoming visible (`MessagesSection.jsx:1280-1281, 1324-1328`) |
| D4a | Low | An adoption while the boundary said `revoked` skipped the full clear | **FIXED `046d6e5e`**: treated like a tag change |
| D4b/c | Low | Cross-process races between the extension's forget and an adoption; `forget` keyed by tag only | **Deferred** (narrow; needs a credential digest in the keychain item). Recorded for C |
| D5 | Low | The 2 MB avatar cap is checked after the full download | **Deferred** (worst case: the extension is killed and iOS shows the account's own generic text) |
| D6 | Low, Debug only | Debug builds are inspectable and log plugin options | C must be Release (§3) |
| D7 | Info | Identity only from command-line overrides | Documented (§2) |
| U1 | Unclear | Cold-tap hand-off: the notification delegate is set at scene connection, after launch | **Device test I-1 step 7** (v1 cold taps passed in round 1 with the same native wiring) |

Verification: Swift fixtures 131/131; `test:mobile` 146/146; `test:account-state` 58/58; app + extension Debug build
for iphoneos (no warnings in the changed files). Device behaviour of D2/D3/D4a is exercised by I-1 (background/foreground
suppression) and I-2 (account switch, revoked binding) on mc2 or B.

## 7. Shared-code findings for the coordinator (static tier; device confirmation pending in I-0)

From the coverage inventory (`main-coverage-inventory.md` §B16; spot-checked in code). Shared code is Android's; these
are evidence, not iOS changes.

| # | Finding | Evidence | Expected user-visible effect |
| --- | --- | --- | --- |
| S1 | **No "Create on Main" entry on phone widths** | the only composer openers are the top-chrome button hidden below 600 px (`MainShell.jsx:2490-2505`, `main.css:1125, 1157`) and two tablet-only pills | a phone user cannot create a Main post. Product intent unknown: needs an owner/coordinator answer |
| S2 | **Recipe-key mismatch** (verified in code by the lead, 07:0xZ) | app declares families `editorial_journal,gallery_showcase,chat_community` (`rora-frontend/src/main/contracts/installedClient.js:27-31, 98`) and checks `manifest.recipe.key` against them locally (`:59-78`); the server gate reads the same persisted key (`backend-logic/verseArch/shared/recipeCompatibilityGate.js` `persistedRecipeKey`, whose comment expects `editorial_journal.reader`) and matches it or its part before a dot (`backend-logic/roraArch/contracts/installedClient.js:120-132`). But the compiler stores `builderConfig.recipe` as the key (`backend-logic/verseArch/templateCompiler/compiler.cjs:150-152, 1308-1309`), and recipes are short ids: `reader` (`:755, 799`), `showcase_wall` (`:853`), `channel_hub` (`:2884-2987`). `supportsRecipe(client, 'reader')` is false for those caps | Reader, Showcase and Channel Hub Verses entered from Main may show "Update needed"; Look Into channel replies may be refused (409). **Highest priority to confirm**: it gates the Verse phase too |
| S3 | Block / Report not reachable from a profile on phone widths | corner menu hidden (`main.css:30022-30026`); phone sheet lacks them (`ProfileSection.jsx:7336-7384`); only a DM's details sheet has them | App Store 1.2 expects blocking reachable in-app; product/compliance answer |
| S4 | `mailto:` links and Email share refused in the app | in-app links are https-only (`NativePlatformBridge.jsx:278-291`, `platform/native.js:34-40`) | "This link cannot be opened." on Contact, Delete account, Child safety, Email share |
| S5 | "Delete posts" on the own profile likely a no-op | profile always rendered as the Verse library (`mainController.js:693, 2314`; toolbar suppressed `ProfileSection.jsx:5698`) | selection mode with nothing deletable |
| S6 | Main post edit does not exist; Verse composers lack `in_review`/`content_refused` handling | rg; server edit-gate report | the brief's edit-feedback rows apply to Verse composers reached from Main; Android's B fix covers the message |
| S7 | "Load older messages" disappears after a since load | server finding | Android's B fix |

## 8. iPhone acceptance rows

Legend: PASS / FAIL / NOT RUN / DEPENDENCY HOLD / PLATFORM LIMIT. Older passes keep their build and tier.

| Row | Status | Evidence / dependency |
| --- | --- | --- |
| Clean build installed and identified | **PASS** | mc1 receipt (§2) |
| Optimized Release archive builds with expected extension/entitlements | **PASS** (mc1-release) | repeat for B and M |
| Binding active on the clean build; permission; badge source | **PASS** | 06:26Z |
| Real NSE path on the clean build (real APNs send, display/avatar lookups, delivered content, category, badge, tap) | NOT RUN | owner I-1 (sender: A16 by hand); server correlation |
| First-alert sound and screen wake | NOT RUN | owner I-1; Focus indicator seen in the status bar at 06:24Z (likely cause of the earlier silent alerts); server confirms attempt 1 |
| 9+ with the real badge | recorder tier **PASS** (06:45:56Z Oct 4, extension only) | lock-screen wording on the clean build: I-1 step 8 |
| 10-minute re-alert | recorder tier **PASS** (04:40:12Z, extension only) | sound on the clean build: I-1 step 11 |
| Multiple conversations | NOT RUN | needs a second sender conversation; fold into I-1 if the owner can send from the website as 28 to another friend, else hold |
| Read here | PASS (recorder, 03:07Z Oct 4) | repeat smoke on B |
| Read elsewhere (clears at next push or foreground) | NOT RUN | I-1 step 9 |
| Foreground / open-thread suppression | NOT RUN (v2) | I-1 steps 5–6; mc2 adds D3 |
| Warm / cold v2 taps | NOT RUN | I-1 steps 4 and 7 (settles U1) |
| Delayed enrichment / fallback | NOT RUN | **Method corrected in I-0:** the developer "Network Link" condition (DVT) reports active but did **not** shape this iPhone's traffic (API XHRs answered in 0.4–0.6 s under "100% loss"), so it cannot be used. Next method: the phone's own Settings > Developer > Network Link Conditioner with a high-latency profile, set by the owner in I-1; the extension logs its outcome publicly (`notification: generic: details unanswered`). If that also fails to delay only enrichment, the row stays fixture tier with the limit stated. Airplane mode before receipt is a different scenario and is not used |
| Expired vs revoked binding | revoked: NOT RUN (I-2 step 1); expired: **fixture tier only** (30-day credential; no live way to age one without a server change) | |
| Account replacement on this phone | NOT RUN | I-2 step 3 (server 201 path) |
| Logout: no pushes, credential cleared, badge 0 | NOT RUN (v2) | I-2 step 2 |
| Stale cleanup | NOT RUN (v2 device) | I-1 steps 9 and 13 |
| Group with two senders | **DEPENDENCY HOLD** | no third adult account that is a friend of the creator (54 has none; 78 is a minor) |
| Preview hidden vs visible | recorder tier PASS (placeholder with real pushes) | clean build: I-1 step 12 |
| Main journeys (Feed, tabs, profiles, Saved, Verse Hub, search, inbox, Verse entry/return, drafts, startup/resume) | **PASS** on mc2 except S1–S5, S8 (I-0, §13) | repeat the critical subset on B |
| Offline browse / reconnect | NOT RUN | the induced condition had no effect (above); owner Airplane Mode in I-1 after step 11 |
| Conversation opens with loading, never "No messages yet." first | **PASS** 5/5 (3 warm, 2 after cold start; the thread was already in memory each time, so the nothing-remembered path was not reached) | B |
| Lost-answer duplicate, "Load older", edit feedback | DEPENDENCY HOLD | Android B |
| Media pickers, camera permission, attachment send/retry, playback/export | NOT RUN | owner I-3 |
| Calls (shipped in Main DMs and groups) | NOT RUN | owner I-3 with the A16 |
| VoiceOver (real operation) | NOT RUN | owner I-3. Accessibility tree read in I-0: Feed 422 elements, Messages list 17, no unnamed element; Apple's audit (contrast, hit region, description, clipping, trait, dynamic text) finds only one item per screen, the page title (`Rora.JoinedFeed`, `Rora.Messages`) without a Header trait (classification 1002) |
| Reduce Motion | **PASS with an observation** | page sees `prefers-reduced-motion: reduce`; 95 reduced-motion CSS rules; but the phone bottom sheets still rise/slide (0.28–0.32 s). Restored |
| Larger Text | **OBSERVATION (accessibility)** | at AX3 the system body font is 40 px but Rora's text is unchanged (root 16 px; many labels 9–12 px): the web content does not follow iOS text size. A native option exists (map the content-size category to `WKWebView.pageZoom`), but it changes the agreed design: coordinator/owner decision. Restored |

## 9. Tooling (supported, nothing added to the app)

The harness overlay source is still lost and was not rebuilt. A clean Debug build is driven with:
- JavaScript in the app's WebView through the device's Web Inspector service (`wi.py`, pymobiledevice3 in an isolated
  venv under `~/.cache`; no system change);
- screenshots through the developer services (no root);
- the live device log filtered to Rora's extension and lines naming the app (`devlog.sh`);
- the developer "Network Link" conditions (Xcode's Device Conditions) and accessibility settings/audit.

Screenshots that showed personal (non-Rora) content were deleted at once; device-log extracts are scanned before
anything is saved.

## 10. B and M (*pending*)

Waiting for Android's B (with S `1941fe5e`/`62adecf9` and iOS `046d6e5e`). On arrival: fetch, compare, merge, verify
legal bindings and tests, build and install a clean B, Release archive check, then the critical installed-path smoke
and the affected rows.

## 11. Verse: next-phase inventory (not exercised in Main closure)

From `main-coverage-inventory.md` §D: Verse Hub (Joined/Library/Owned/Create), creation flow (Reader, Showcase,
Channel Hub only), preview and invites, entry (`POST /verses/enter/:id`, subaccount creation), "Update needed",
Reader (archive, works, references, curator, notes), Showcase Wall (wall, works, series, materials, public wall),
Channel Hub (rooms/channels, pins, access requests, moderation, profiles), the built-in Aesthetic Verse (Feed,
Explore, Compose, Messages, You, Tracker, Boards), older recipe-less self-Verses, retired recipes (Hearth, Open
Hours, Collection Atlas, Discovery Loop: "Update needed" by design), per-Verse identities, the Command Panel (members,
resources, moderation, design, setup, diagnostics), Design Studio, action sheets, owner setup, exits (no swipe-back
inside a Verse on iOS), `/verse-settings`, roles (owner/mod/member/guest + 8 custom). Risks to settle first: S2, exits,
landscape layout, Verse-specific push taps.

## 12. Privacy and fixtures

No credential, cookie, token, device identifier or member text recorded. No message sent, no account or session
changed, no install on any phone but the iPhone. Fixture ledger for this session: none created yet. Restoration: the
iPhone's app data, settings and account are as found (only the app binary changed, mc1).

## 13. Session I-0 (17:13–17:47Z Oct 5, mc2 `046d6e5e`, account 28, iMac only)

Method: JavaScript in the WebView through Web Inspector (DOM reads and clicks only; no message sent), screenshots
(private, deleted after the session), the Rora-only device log, the developer accessibility service. Start and end
state equal: `/profile/iamnaym0ri`, owner 28, binding `active` (1.3 s / 1.1 s), server badge 2, 0 delivered, text size
default, Reduce Motion off, no network condition. No crash; no extension activity (no pushes in the window).

| Check | Result |
| --- | --- |
| Control re-established | wired, tunnel connected, unlocked; inspectable page `Rora(14310)` in container `18D6137B` (mc2) |
| S1 composer entry | `.main-top-create-btn` "Create on Main" present, not visible, on `/main/feed`, `/main/messages`, `/main/verses`, `/main/overview`, `/profile`; visible "Create" controls are only "Create a group chat" and the Verse Hub "Create" tab; menu sheet: Settings, Verse Settings, Take the tour, Send feedback, Report a bug, Log out |
| S3 Block/Report | `/profile/mr.jj`: "Block"/"Report" in the DOM, hidden; "More profile actions" = Mutuals · 0, Unfriend, Cancel |
| S5 Delete posts | own "More profile actions" = Friends · 4, Account settings, Delete posts, Cancel; Delete posts → sheet closes, 0 selectable items, no toolbar, no notice |
| S4 Email share | share sheet = Copy Link, Share with another app, Email, X, Reddit, Copy for Discord; Email → "Email share opened." + "This link cannot be opened." |
| S2 Verse entry | Reader `myarchive`, Showcase `caser`, Channel Hub `chatc`: "UPDATE NEEDED"; Back → `/main/feed`; control `aesthetics` renders. (Entering recorded "Entered caser/chatC" in the account's own Verse activity; no membership created: all were joined) |
| S8 timestamps | device zone America/Chicago (offset 300); card "Oct 5 at 5:27 PM" for `createdAt "2026-10-05T17:27:21.134227"` (no zone) |
| Conversation opening | 5/5 with no "No messages yet." (3 warm, 2 after a cold start); 40 rows within 3–4 ms of the tap |
| Draft through process death | typed (not sent) 17:35:45Z → killed 17:35:51Z → relaunched → restored in the same conversation; cleared, and the clear survived another restart. **PASS** |
| Tabs | Feed, Messages, Verse Hub, Overview, Profile, Settings render; no error text; no horizontal overflow |
| Feed paging | 92 → 122 → 152 → 182 → 212 items over four scrolls (30 per page). **PASS** |
| Saved, Verse Hub | Saved tab selected with its items; Hub tabs Joined/Library/Owned/Create, each renders |
| Search sheet | opens, focus in the field, closes |
| Inbox | opens (All / Unread 2 / Requests / Content / Mentions / Social; Mark all read, Select items, Refresh, Close; Load more); closes with "Close inbox"; nothing marked read. Observation: DM items read "You have a new message." from "Someone" (no sender name) |
| Cold launch (n=3) | launch command → WebView navigation start 1175–1271 ms (devicectl itself ~860 ms); first contentful paint 242–249 ms; profile data ~3.3 s after navigation start behind four sequential requests: `/me` (0.81 s) → settings + consent (0.77 s) → onboarding (0.59 s) → profile batch (0.81 s). Round 3 measured 2.37 s by a different (native) method; the API answers the iMac in 0.2–0.5 s, so the request chain is the lever (shared startup sequencing) |
| Warm resume (n=2) | launch command → page visible 760–904 ms (mostly devicectl overhead) |
| Reduce Motion | on → page media query true; 95 reduced-motion rules; bottom sheets still animate 0.28–0.32 s. Off again |
| Larger Text (AX3) | system body 40 px; Rora unchanged (16 px root; frequent 9–12 px text). Default again |
| Accessibility tree / audit | Feed 422 elements, Messages list 17; no unnamed element; images described; `aria-haspopup` buttons ("Open menu", "More post actions") listed without the Button word (pop-up buttons; confirm with real VoiceOver); audit: one issue per screen, the title without a Header trait |
| Offline | **not achieved**: the developer network condition reported active but traffic flowed (XHR `/me` 200 in 384 ms, `/inbox/unread-count` 200 in 558 ms during "100% loss"). Cleared and verified inactive. Moves to the owner (Airplane Mode) |

Evidence: `phase8b-main-closure-ios-2026-10-05-evidence/i0-results.md` (no member content, no screenshots).
