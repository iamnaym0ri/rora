# Phase 8B Main acceptance: iPhone follow-up (iMac), 2026-10-05

**Recipient:** the central coordinator, through the owner. **Brief:** `Rora-Main-Acceptance-iMac-Claude-2026-10-05.md`
(owner folder, 13:30 Chicago). **Evidence:** `phase8b-main-acceptance-ios-followup-2026-10-05-evidence/`
(`receipt.json`). **Owner copy:** `/Users/josh/Downloads/roraDev/2026-10-05-phase8b-main-closure-ios/`. The earlier
`phase8b-main-closure-ios-2026-10-05.md` stays as written, with the dated corrections in §6 below. **Status: living
report.**

## Checkpoint B-1 (18:5xZ): common B adopted, installed, smoke-tested

| | Value |
| --- | --- |
| iOS branch head | merge `e2cc6ea3714fba6e412d730f370b2050d3ec0382` of Android `7f93d4c0` (= B `6397f654d895604caede416f54693beeedb30b41` + two Android report commits, docs only); pushed |
| Build source | **identical to B** for every non-docs file (`git diff --name-only 6397f654 e2cc6ea3` lists docs only); no iOS or Android native file differs from the iOS branch before the merge (B already carried `046d6e5e`) |
| Installed | **mcb1** = B, Debug, Apple Development, team `9W8CN9V8NR`, **18:33:47Z**, in place (container `BD75D3D6`), data kept. `App` `95de7b7f…68d0`, `App.debug.dylib` `175de5da…cf9c`, NSE `f270e560…c048` / `cca65709…ffd`, `index.html` `ae740996…8088`, web manifest **159 files `a317d67b…88b7`**; recorder/harness strings 0; `codesign --verify --deep --strict` OK |
| Identity/entitlements (checked, not assumed) | app `com.rorasocial.app` 1.0.0 (1), extension `com.rorasocial.app.NotificationService`; `aps-environment development`; applinks for both hosts; communication notifications; keychain groups `…app` + `…app.notifications` (extension: `…app.notifications` only) |
| After install | account 28, binding `active` (1.5 s), server badge 2 (account 28), 0 delivered |
| Release archive of B | ARCHIVE SUCCEEDED; 0 debug dylibs; web manifest `a317d67b` = Debug; entitlements as above; `App` `b393b1d9…901a`, NSE `7d64fe09…544f`. Apple Development: build proof, not distribution |
| Tests at the merge | legal bindings 306/0 mismatched; `test:mobile` 149/149 (Swift fixtures floor 131); `test:account-state` 99/99 |
| Backend | live `1941fe5e` (unchanged) |

### B smoke on the iPhone (mcb1, 18:34–18:50Z, iMac only, no message sent)

| Check | Result |
| --- | --- |
| S2 Reader / Showcase / Channel Hub entry through Main | **PASS**: `myarchive` (Reader archive, curator), `caser` (Showcase wall, bottom nav), `chatc` (Channel Hub Floor, channels) all render; no "Update needed". Return: Command Panel → "Exit Verse" → `/main/feed`. Verse-phase notes: Reader's title draws under the status bar clock; Showcase's featured picture showed its alt text |
| S1 Create on Main | **PASS**: phone menu first item "Create on Main" → composer sheet ("What is happening in Main?", Compose/Edit/Publish); closed with "Close composer", nothing posted |
| S3 Block / Report | **PASS (presence)**: friend `mr.jj` sheet = Mutuals · 0, Unfriend, Block, Report, Cancel; non-friend `rora` = Mutuals · 0, Block, Report, Cancel. Controlled action: W-M |
| S4 mail links | **PASS**: Contact, Delete account, Child safety mail links are let through by the app (no "cannot be opened"); share-sheet Email handed to iOS: **Mail came to the front** 1.8 s after the tap, one notice "Email share opened.", no contradictory notice. **Owner action: discard the unsent "Shared from Rora" compose in Mail.** Note: Capacitor opens external schemes with `UIApplication.open` and no completion, so a phone without a mail handler would get no in-app feedback (iOS offers to restore Mail itself) |
| S5 own profile | **PASS**: sheet = Friends · 4, Account settings, Cancel (no dead Delete posts). Main-post deletion: still Android's open task, not claimed |
| Load older through since/reconnect | **PASS**: 40 → 80 → 120 via "Load older"; app to background and back: 120 kept, button still there, reread with the composite since cursor (`since=<time>|<id>`) |
| **New: Back from a DM's profile after "Load older"** | **FAIL (shared)**: with 80 messages loaded and the view at a reading position (scrollTop 500), header name → profile → "Back from profile" returns to the conversation with **only the latest 40 messages at scrollTop 0**. With only the first page loaded the position is kept exactly (698 → 698). Reproduced twice |
| Full-screen chat | **PASS**: dock hidden while a conversation is open |
| Comments sheet above the dock | **PASS**: sheet 629–896 pt over the dock (top 806), z-index above it; closed with "Close comments" |
| Tabs | **PASS**: Messages, Verse Hub, Overview, Profile, Feed each route correctly |
| Accessibility (new, static + device) | the Verse Command Panel launcher opens only on pointer events or Enter/Space (`selfVerseCommandLauncher.jsx`: no click handler); a plain click does nothing. VoiceOver activation is a click, so VoiceOver users may not be able to open it or reach "Exit Verse": **to confirm in the W-M VoiceOver pass** |

### Inbox baseline on B (§2A, read-only)

The overlay (All / Unread / Requests / Content / Mentions / Social) shows each DM as "You have a new message." from
"Someone". The live API explains it: `GET /rora/main/inbox?limit=30&filter=all` (account 28, 18:4xZ) returns 30
events, **all `direct_message_received`, one per incoming message**; `actor_id` present on 30/30 but
`actor_username`, `actor_display_name` and `actor_pfp` **null on 30/30**; `group_key` null on 30/30; 30 distinct
`target_id`. The shared row renders `actor_display_name || actor_username || "Someone"`
(`rora-frontend/src/main/inbox/inboxEventRegistry.js` `getInboxActorName`). So identity is lost before the client:
server item (authorized identity and grouped data), then Android's shared rows and swipes; the iMac verifies on B-next.
A larger read at 18:56:55Z (`limit=50`): **all 50 newest inbox events are single `direct_message_received` rows from
one conversation**, none named, none with a picture, while `/inbox/unread-count` says 2. That is the duplication §2A
asks to remove (one row per conversation). The read-only probe used for this (`inbox-snap`, no read or acknowledgement
call) is reused in W-I to collect grouping evidence from the same message traffic without opening the conversation.

## iOS-native change for B-next: text follows the iOS text size (`04ffe41f`)

**Published:** `04ffe41f0274487fa8f3829746c8bdc9b32edff5` on `ios/phase-8b-device-testing` (on top of the B merge
`e2cc6ea3`). **For Android to integrate into B-next.** iOS-native only (`ios/App/App/SceneDelegate.swift`), no shared
JS, no Android change.

- **Why native:** WKWebView does not apply the system text size to web text; Android's WebView follows the system
  font scale by itself. There is no text-size support in Rora's code and `@capacitor/text-zoom` is not a dependency;
  adding it would mean shared JS wiring and a second scaler on Android (double scaling). The adapter uses the same
  mechanism that plugin uses on iOS (WebKit `text-size-adjust`), from the bridge view controller.
- **Behaviour:** percent = iOS body size / 17 pt, held to 85–200 % (Android's font-scale range; 200 % is the WCAG
  resize target). At the default size **nothing is injected** (inline value empty, computed `auto`), so the agreed
  design renders exactly as before. A user script applies the size before the first paint of each document; a
  content-size-category change updates the live page.
- **Device evidence** (test build `mcb2t` = B + this change, tree identical to `04ffe41f`; 18:48–18:53Z):

| Condition | Result |
| --- | --- |
| Default (Large) | inline `''`, computed `auto` (untouched) |
| XXXL, changed while running | inline `135%` at once; median text on the profile 12.3 → 16.6 px |
| AX3 | `200%` (clamped from 235 %) |
| Cold launch at XXXL | `135%` from the first load; first contentful paint 260 ms |
| Back to default | inline `''` again |
| Horizontal page overflow at 135 % and 200 % | none on Feed, Messages, Verse Hub, Overview, Profile, Settings (controls past the edge are all inside horizontal rails) |

- **Shared CSS to reflow (Android), observed at 200 %:** Verse Hub tabs (Joined / Library / Owned / Create) clip;
  profile "Edit profile", stat labels ("Subaccounts 50", "Verse posts 36") and the Connections/Friends deck tabs
  clip (already "Edit prof…" and "SUBACCOUNTS" at 135 %); Settings rail labels ("Platform Intelligence", "Connected
  Accounts", "Sessions & Password") clip. Feed, Messages and Overview hold.
- **Reduced motion on B:** the page sees `prefers-reduced-motion: reduce`; the phone bottom sheet (`.main-mobile-sheet`)
  still uses `transition 0.28s, 0.3s transform` and `animation main-mobile-sheet-rise 0.32s` (shared CSS); the inbox
  panel already drops its motion (`0.00001s`, `none`).
- After the test the phone went back to **exact B (mcb1)**, reinstalled 18:53:39Z (container `1192F6F8`); account 28,
  binding active, badge 2. Text size and Reduce Motion are back to their original values.

## Build provenance helper (tracked)

`rora-frontend/ios/rora-build.sh` (`debug <udid>` | `archive [<path>]`): builds the web bundle with the public release
profile, syncs, builds or archives with the identity overrides (a plain Xcode build of tracked source is still
`com.rorasocial.trial`), then **fails unless** the app is `com.rorasocial.app`, the extension is
`com.rorasocial.app.NotificationService`, the team is `9W8CN9V8NR`, `codesign --verify --deep --strict` passes,
`aps-environment` is development, both applinks, communication notifications and the keychain groups are present, the
web-view host is `app.rorasocial.com`, and (archive) no debug dylib is inside; it prints the hashes and web manifest.
Public values only; signing stays automatic for the team; no key or secret is read or written. First run (archive of
`5124908a` = B + `04ffe41f`): ARCHIVE SUCCEEDED, identity OK, `App` `a5530abf…70d1`, NSE `1ecf1764…7e9e`, web manifest
`a317d67b…88b7` (= B). Apple Development: build proof, not distribution. Final C must be Release (no inspectable
WebView, no plugin-option logging).

## Native retain list and the deferred items (assessed, not fixed)

Retained in B (source unchanged since `046d6e5e`, which B carries): redirects refused for the binding check and the
extension; bounded, cookie-free binding check; full clear on `revoked`, including an adoption over a revoked
boundary; tag fences before and after enrichment; delayed sweeps that also run after an account change;
donations grouped per binding; the eleven categories; account-safe badge ordering; open-thread suppression with the
key forgotten on session end and in the background. Swift fixtures 131/131 at the merge.

No run so far (I-0, B smoke) touched the deferred paths, and no new evidence shows a failure. Remaining risk, stated
concretely:

| Item | What can still happen | Privacy? | Pre-C follow-up |
| --- | --- | --- | --- |
| D4b | The extension's "forget A, mark revoked" interleaving with the app adopting B within milliseconds leaves `revoked` next to B's fresh credential; the next sweep or binding check clears B until its next registration (60 s cooldown). The server's 201 replacement makes the precondition possible during an account change with a push for A in flight | No: it clears, never shows A's data | Re-read after delete and mark `revoked` only if no credential remains; W-S step 3 watches for a missing enrichment right after the switch |
| D4c | `forget` matches the tag only: a protocol downgrade then upgrade reissues a credential under the same tag, and a late `credential_revoked` for the old one deletes the new one (enrichment lost until the next registration) | No | Store a credential digest with the item and delete by tag + digest |
| D5 | The 2 MB avatar cap is checked after the whole body is read; a huge avatar on a fast link could exhaust the extension's memory, and iOS then shows the push's own generic content without name or picture | No (the account's own generic text) | Stream with `bytes(for:)` and stop at the cap |
| U1 | Cold tap: the notification delegate is set at scene connection, after launch | — | W-I step 7 settles it |

## What B-next needs to carry, from the iPhone's side

| Item | Owner | Note |
| --- | --- | --- |
| `04ffe41f` (text size) | Android integrates | iOS-native, verified on device |
| Back from a DM's profile after "Load older" keeps only 40 messages at the top | Android (shared) | repro above |
| Shared CSS reflow at 200 % text; bottom sheets under Reduce Motion | Android (shared) | exact elements above |
| Verse Command Panel launcher needs a click/activation path for VoiceOver | Android (shared) | confirm in W-M first |
| Inbox identity/grouping (§2A) | server data, then Android UI | baseline above |
| S8 timestamps without a zone | server | unchanged on B (server-side) |

## 6. Corrections to the Main-closure report (2026-10-05)

- mc2's "first launch pending" is superseded: I-0 launched mc2 at 17:13Z (account 28, binding `active`).
- "No account activity" is superseded: entering the three recipe Verses during I-0 recorded "Entered caser/chatC"
  in the account's own Verse activity. No membership, message or post was created.
