# MAIN-B5 final report: Rora Main Refinement Batch 5

**R:** `28f1646a64f980bfbb9711d3cdc1727168102e94` on `server/main-batch5-r` (combined-source #388). It is deployed, verified (#391) and installed on both phones (#394 Android, #395 iPhone).
**Written by** the server agent (`server-verify`, execution `server-mve8fikl-onfpq`), 2026-10-18, read-only. This is a documentation commit after R; R itself is unchanged.

Five states are kept separate throughout:
- **Implemented**;
- **Independently reviewed**;
- **Installed and observed** on each phone;
- **Owner accepted**: no agent claims it, so it stays outstanding;
- **Unverified or limits**.

## 1. Outcome

**Batch verified, with no blocking installed defect.**
- Both phones run exactly R, with their data preserved.
- Production runs exactly R, with all seven migrations applied, D4, D5 and D6 under the owner's grant.
- The remaining items are limits and owner-pending checks (§5), not defects.

## 2. What R is

| Input | Commit | Review |
|---|---|---|
| Server | `9eea9318f00346b9be91948c2ade088aab3550ae` | iMac reviews #332, #359, #367, then the pass #374; server-complete #377 |
| Client | `3a2c4c5351943f94bf9ce0d60541ce6c08c7e766` | iMac client review #379 (C1/C2), then the pass #385 (bounded delta) |
| iOS native | `ec19d603937fae926b34d98ffd03e721540610bd` | server ios-review pass #358; ios-complete #352 |

**Assembly:** merges `0ba4abd9`, `cab12810`, `b286d46c`; checkpoint `8dacbb31`; A1 portal build `3123dbcf`; proposal `28f1646a`. No feature code was added at assembly.

**Trees:**
- `rora-frontend/src` `985f658f` = client;
- `rora-frontend/ios` `6c7be40e` = native;
- `backend-logic` `1c1e8484` = server plus only `priv-portal-dist`;
- `infra` `05c948f4` = R2;
- `shared/legal/release.json`: a by-path merge (349 bindings), `activationAllowed=false`.

Details: [server/assembly/assembly-log.md](server/assembly/assembly-log.md) and [server/release-proposal.md](server/release-proposal.md).

## 3. Production (owner's grant, direct session, 2026-10-18 19:00–19:15Z)

Receipt: [server/evidence/release-application-b5.md](server/evidence/release-application-b5.md).

| Step | Result |
|---|---|
| D1 report reasons, D2 comment receipts, D3 bug-report dedup, D7 Look Into 5 files | Applied before B1; each file's sha256 matched the reviewed list |
| **D5 dormant Deactivate** | **Applied: owner-approved sensitive** |
| **D6 CSAM option A preservation** | **Applied: owner-approved sensitive.** RLS on; the service role cannot read the tables |
| **D4 Aesthetic public, plus auto-join** | **Applied after B1: owner-approved sensitive.** One guarded row |
| B1 API | Railway `8877da0d` from R; R2 `19ff295a` `REMOVED` and kept as the rollback target |
| W1 website | Vercel `dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz` from R on `rorasocial.com` and `app.rorasocial.com`; deploy guard `git.deploymentEnabled:false` kept |
| No environment, worker or secret change; `main` not pushed | Confirmed in the receipt and by #391 (`origin/main` still `b4642c05`) |

**Deploy verification #391** (read-only, server): [server/evidence/deploy-verify/deploy-verification-r.md](server/evidence/deploy-verify/deploy-verification-r.md).
- `/health` `deployedSha` = R, with 14/14 workers ok.
- The verify script reads every D1–D7 row `t`.
- The association files are byte-identical to R on both hosts.
- Link cards work; the `rora_web` loop is closed.

## 4. Install receipts, reconciled independently

Both handoff artifacts were re-hashed from their commits and match.

| | Android (#394) | iPhone (#395) |
|---|---|---|
| Source | `28f1646a…` (receipt `source`, `build.source`, `deploymentVerification.source`) | `28f1646a…` (receipt `source`), client `3a2c4c53`, native `ec19d603` |
| Artifact | APK sha256 `d206008942179a344d98d15c71a821e2110a432ab312650d03ef8b211f695f09`; the pulled `base.apk` equals the built one; 159/159 assets | Signed app ZIP sha256 `324dab3c8661637b3d8b3edc18be2de29bffaac47bca95ae7808d5f4ed3689b7`; 159/159 installed assets |
| Signer / certificate | `2883ac87…1556`, kept; it is the fingerprint in the deployed `assetlinks.json` | Original R3 certificate `f71de1df…edc4`, kept; two-domain entitlements; appID `9W8CN9V8NR.com.rorasocial.app` = AASA |
| Install | Once, in place (`adb install -r`), replacing the expected `acff4c34…` | Once, in place; container `C7F56E01…` replaces `1F9F3CBA…` |
| Preservation | Account 30: **16/16 draft rows identical**, 0 added or removed; journal `50788435…` unchanged; session and push storage identical | Account 28: **32 drafts + 3 failed actions = all 35 rows identical**; journal `d250a52e…` unchanged; cookie values and push hashes unchanged |
| Links | `pm get-app-links`: both hosts `verified` for signer 2883ac87, with no re-verify | Signed entitlements verified; external taps owner-pending |
| Real actions | 0 | 0 |

**Ledger:** android's [ledger.md](ledger.md) at `783c646b` records the Android install; its per-ID columns are reconciled below.

## 5. Owner-pending natural rechecks

1. **Cold and warm external link taps** (B5-09.16/09.17, B5-10.1) on both phones, for a post link and a Profile link. Apple's CDN can take up to a day to pick up the new AASA, so an early iPhone tap may still open Safari. Android's App Links are already `verified`.
2. **Admin portal look** (B5-06.5, B5-06.7): under `/p/<token>`, the reason chips and an empty CSAM section (0 CSAM reports live). The deployed bundle contains the screens (#391); only the owner holds a portal session.
3. A natural pass of edits, replies, retries, shares, saves, five-file sends and Deactivate/Reactivate in normal use. Agents created none of these, by rule (U3).

## 6. Results by ID

Android observations are #394 on R; iPhone observations are #395 on R. "Dev evidence" means an earlier development build, not R.

| ID | Requirement | Implemented | Independently reviewed | Installed and observed: Android (R) | Installed and observed: iPhone (R) | Unverified or limits |
|---|---|---|---|---|---|---|
| B5-01.1 | Remove the status banner at the top of the comment overlay that announces pending checks … | Yes — checkpoint 1 | No (source and fixture checks only) | Yes: Reader discussion: no checking banner; no mutation submitted — … | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-01.2 | Sending an edit shows the edited text in place at once, greyed while delivery runs. On … | Partial: Main/Profile keyed edits; native Reader/Showcase edit receipts not (Verse-lane) | No (source and fixture checks only) | Not observed on R | Not observed on R | Native Reader/Showcase discussion edits have no keyed receipt (Verse-lane recipe API); greyed/white/red not observed live on R (no real edits). |
| B5-01.3 | The same pending, success and failure presentation applies to replies (the owner asked to … | Client implemented — checkpoint 4 | No (source and fixture checks only) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-01.4 | "Retry" re-runs the same operation through the reliable-action path: same operation ID … | Partial: Main/Profile same-ID retry; native Reader/Showcase edit receipts not (Verse-lane) | server part: yes (iMac server reviews #332→#374) | Not observed on R | Not observed on R | Same native gap; retry outcomes not manufactured on R. |
| B5-01.5 | "Report bug" files one bug report to the admin portal's Bug Reports, with the failure … | Client implemented — checkpoint 4 | server part: yes (iMac server reviews #332→#374) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. Client metadata adapter and Reported wired. Server atomic-dedup review correction/deployment still … |
| B5-01.6 | The "edited" marker moves from the timestamp to the end of the message text: small, grey, … | Yes — checkpoint 1 | No (source and fixture checks only) | Yes: Reader existing edited comment: small grey marker at text end — … | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-02.1 | Remove the metadata message "This view may not include every comment…" (and its variants) … | Yes — checkpoint 1 | No (source and fixture checks only) | Yes: Reader discussion: old coverage metadata absent — receipt | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-02.2 | Remove the "Refresh comments" control everywhere. Comments refresh automatically in the … | Yes — checkpoint 1 | server part: yes (iMac server reviews #332→#374) | Yes: Reader discussion: manual Refresh absent; live reconciliation not … | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-02.3 | Remove "Only replies in this view are counted" (and its variants) from every comment … | Yes — checkpoint 1 | No (source and fixture checks only) | Yes: Reader discussion: reply-count disclaimer absent; replies remain … | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-03.1 | Comment, reply and discussion timestamps use Instagram-style ages, which update while … | Yes — checkpoint 1 | No (source and fixture checks only) | Yes: Reader comments:6d/3w ages visible; ticking boundaries not retested … | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-03.2 | One shared formatter is used everywhere comment-like timestamps appear in Main and … | Yes — checkpoint 1 | No (source and fixture checks only) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-04.1 | Page and platform zoom stay disabled throughout Rora on both phones, with no … | Yes — checkpoint 3 | client: bounded iMac device review (#379/#385) | Yes: Packaged zoomEnabled=false; inspected page scale1/outer0; no release … | Yes: page scale 1 in gestures and keyboard | Not every surface exhaustively tested. |
| B5-04.2 | Pinching an image in the Joined Verse feed zooms it Instagram-style: • the image lifts … | Yes — checkpoint 3 | client: bounded iMac device review (#379/#385) | Not on R (dev evidence: bfe7c4bc0: native image pinch3.55x; exact bounds and fee…) | Yes: Joined image 376→1385→376 pt, return 244 ms | A pinch held completely still for 4 s returns by itself (watchdog, by design). |
| B5-04.3 | Videos zoom the same way, keeping their play or pause state | C1 corrected: two-contact ownership, cancellation/watchdog, … | client: bounded iMac device review (#379/#385) | Yes: Installed R28f1646a; Android physical video pinch unverified | Yes: paused stays paused, playing persists; controls restored | 4 s motionless-pinch reset applies; live video delivery not exercised. |
| B5-04.4 | Zoom works on the posts of every Verse type in the Joined feed. On iPhone it must not … | C1 corrected in Main hook a39edec94; nativeec19d603 … | client: bounded iMac device review (#379/#385); native: server ios-review #358 | Partial: Aesthetic image at cc070e225 | Partly: Aesthetic image and video wrapper; outer hold 0 | Not every Verse family sampled physically; 4 s motionless-pinch reset. |
| B5-05.1 | Every post in the Joined Verse feed, of every Verse type (Aesthetic, Reader, Showcase, … | Yes — checkpoint 2 | No (source and fixture checks only) | Yes: Reader Joined cards: vertical ellipsis visible; other families not … | Not observed on R | Observed on Android R only; iPhone not exercised on R. Fixture chrome checked for seven type keys; full feed and both phones pending. |
| B5-05.2 | The ellipsis opens a small menu with Report and Save for every post. Save uses the … | Yes — checkpoint 2 | server part: yes (iMac server reviews #332→#374) | Yes: Reader menu Report/Save opens; neither submitted — receipt | Not observed on R | Observed on Android R (#394): menu shows Report and Save. No save submitted. |
| B5-06.1 | Find and fix the app freeze when Report is tapped. Name what runs and why, with file … | Yes — checkpoint 2 | No (source and fixture checks only) | Yes: Reader Report opens/closes responsively; no freeze in smoke — receipt | Not observed on R | Observed on Android R (#394): Report opens and closes responsively (freeze fixed). No report submitted. |
| B5-06.2 | Report opens a centered overlay: 80% of the screen height, spread equally from the … | Yes — checkpoint 2 | No (source and fixture checks only) | Yes: Report black/centered; height665.6 of832px, margins83.2px — receipt | Not observed on R | Observed on Android R only; iPhone not exercised on R. Android R geometry observed; shared overlay fixture widths retained. No new iPhone release … |
| B5-06.3 | Contents, in order: • a title; • single-choice reasons: Spam · Harassment or bullying · … | Client implemented — checkpoint 4 | server part: yes (iMac server reviews #332→#374) | Yes: Ten reasons; Other requires information, disables Report and shows … | Not observed on R | Observed on Android R only; iPhone not exercised on R. Android R reasons/Other validation observed; no submission or backend report created. Other scope … |
| B5-06.4 | On success, the Rora toast "Report sent" appears with an animated checkmark and the … | Yes — checkpoint 2 | server part: yes (iMac server reviews #332→#374) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. Persisted receipt, retained failure form, user-safe red-X toast, close/focus and session isolation … |
| B5-06.5 | The report is stored with its reason category and lands in the admin portal's Reports, … | Yes (server C5-6.3; portal A1) | Yes (server; iMac #332→#374) | Not observed on R | Not observed on R | Production portal: owner to look at the reason chips under /p/<token>; deployed bundle verified (#391). |
| B5-06.6 | Every Main item that already has a Report action uses this same overlay | Yes — checkpoint 2 | No (source and fixture checks only) | Yes: Reader post action uses shared Report overlay; other actions not … | Not observed on R | Observed on Android R only; iPhone not exercised on R. Single global provider used by existing Main report callers; nested comments fixture proven. … |
| B5-06.7 | CSAM path, option A (owner decision 2026-10-18): pinned, blurred, root-only reveal, … | Yes (server C5-6.7, D6, portal A1) | Yes (server + portal; iMac #359, #367, #374) | Not observed (portal) | Not observed on R | Production portal look owner-pending; 0 CSAM reports live; D6 applied; reveal/remove not exercised (no real reports). |
| B5-07.1 | Refine Rora's internal toast in look and motion: • success = an animated checkmark with a … | Partial — checkpoint 4 | No (source and fixture checks only) | Not on R (dev evidence: bfe7c4bc0: Copied checkmark toast observed; failure moti…) | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. Share/copy/report outcomes wired; whole-batch caller/polish audit remains. |
| B5-07.2 | Joining a Verse from a share prompt or a Verse preview shows a celebratory toast | Client implemented — checkpoint 4 | No (source and fixture checks only) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-08.1 | Each Verse bundle title in the Joined Verse feed (for example the Aesthetic or Reader … | Client implemented — checkpoint5 | server part: yes (iMac server reviews #332→#374) | Yes: Reader bundle native serif title visible; other bundles not retested … | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-08.2 | Each Profile Verse post shows its Verse title in the Verse's native title font. Only the … | Client implemented — checkpoint5 | No (source and fixture checks only) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-09.1 | The overall share overlay title is a little bigger and lighter in weight | Client implemented — checkpoint 4 | server part: yes (iMac server reviews #332→#374) | Yes: Post share heading visible in settled sheet — receipt | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-09.2 | Internal sharing comes first and external below it (they swap places) | Client implemented — checkpoint 4 | server part: yes (iMac server reviews #332→#374) | Yes: Reader share internal section before external — receipt | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-09.3 | The internal section is titled "Share with friends" (was "Share in Rora"), a little … | Client implemented — checkpoint 4 | No (source and fixture checks only) | Yes: Share with friends label; old metadata absent — receipt | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-09.4 | The share overlay shows the native post preview for every Verse type, as Aesthetic does … | Client implemented — checkpoint 4 | server part: yes (iMac server reviews #332→#374) | Yes: Reader native card renders in share sheet — receipt | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-09.5 | Internal sharing works for posts of every Verse type. Today only Aesthetic works; find … | Client implemented — checkpoint5 | server part: yes (iMac server reviews #332→#374) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-09.6 | Friends are multi-select by default. A Send button sits in a button island, centered … | Client implemented — checkpoint 4 | server part: yes (iMac server reviews #332→#374) | Yes: Two unselected friends and centered disabled Send island; no … | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-09.7 | The recipient sees the shared post in DMs as the post itself (a post card, as Aesthetic … | Client implemented — checkpoint 4 | server part: yes (iMac server reviews #332→#374) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-09.8 | If the recipient is a member of that Verse and taps the card, the post opens in a … | Client implemented — checkpoint5 | server part: yes (iMac server reviews #332→#374) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-09.9 | If the recipient is not a member of a public Verse, tapping shows a prompt with Join, … | Client implemented — checkpoint 4 | server part: yes (iMac server reviews #332→#374) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-09.10 | If the Verse is invite-only or first generation and the recipient is not a member, the DM … | Client implemented — checkpoint 4 | server part: yes (iMac server reviews #332→#374) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-09.11 | External sharing is one row of six circular icon buttons, each with its name below: Copy … | Client implemented — checkpoint 4 | No (source and fixture checks only) | Yes: Six external controls present; no external action performed — receipt | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-09.12 | Copy link copies the post link and shows the Rora toast "Copied" | Client implemented — checkpoint 4 | No (source and fixture checks only) | Not on R (dev evidence: bfe7c4bc0: native tap Copied/checkmark observed…) | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-09.13 | Share to replaces the broken "share with app" and opens the phone's own native share … | Client implemented — checkpoint 4 | native: server ios-review #358 | Not on R (dev evidence: bfe7c4bc0: Android chooser correct link, then cancelled…) | Installed; native share sheet not invoked | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-09.14 | Instagram, TikTok, X and Discord open the installed app, or that service's website if the … | Client implemented — checkpoint 4 | native: server ios-review #358 | Not observed: none of four social apps installed; no real share | Installed; social-app matrix not observed | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-09.15 | Shared links unfurl as a rich preview card, as a YouTube link does: the post image or … | Yes (server C5-9.15, website W1) | Yes (server + website files; iMac #359, #374) | Not observed on R | Not observed on R | Verified live (#391): API card og:title, Discordbot rewrite, no rora_web loop. |
| B5-09.16 | A Rora post link opens the Rora app directly on that post when the app is installed … | C2 typed authorized Main-post source implemented — report | server part: yes (iMac server reviews #332→#374); client: bounded iMac device review (#379/#385); native: server ios-review #358 | Yes: Both App Links domains verified for signer2883ac87; owner tap proof … | Signed two-domain entitlements; external taps owner-pending | Owner-pending: cold and warm external link taps on both phones (AASA can lag up to a day). Android App Links verified (pm get-app-links, both hosts). |
| B5-09.17 | A deep-link tap lands directly on its destination, cold or warm, following the owner's … | C2 typed Main-post lookup and rendered-card readiness … | client: bounded iMac device review (#379/#385) | Yes: Installed R with verified domains; no external intent/tap or frame … | Yes (in-app): Main post 72 focused, 366 clean samples | External cold/warm landing owner-pending; in-app landing observed. |
| B5-10.1 | The profile share overlay gets everything in §9 for the profile link: the six-button … | Client source integrated — checkpoint6 | server part: yes (iMac server reviews #332→#374); client: bounded iMac device review (#379/#385); native: server ios-review #358 | Yes: Own-profile share opens/closes; six-button row and search visible; … | Yes (in-app): Profile link lands exactly | Bounded observation on both phones; not exhaustive. In-app Profile evidence carried with prior dev assembly; C2 Main-post correction is separate. … |
| B5-10.2 | The order is the reverse of Verse posts: external first, internal second | Client implemented — checkpoint 4 | No (source and fixture checks only) | Yes: Profile share external first, internal second — receipt | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-10.3 | The internal section is titled "Share profile within Rora". It has a search bar that … | Client implemented — checkpoint 4 | server part: yes (iMac server reviews #332→#374) | Yes: Share profile within Rora and username search visible; no typing or … | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-10.4 | Keep the profile banner background in this overlay, and apply the §9 title refinements | Client implemented — checkpoint 4 | No (source and fixture checks only) | Yes: Profile banner retained and refined heading visible — receipt | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-11.1 | Image previews before sending show no file name. Each image fills its square preview … | Yes — checkpoint 3 | client: bounded iMac device review (#379/#385) | Not on R (dev evidence: bfe7c4bc0: four images104px cover-fit, no filenames…) | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-11.2 | The remove (X) control is smaller, a subtle red, and sits at the bottom right of each … | Yes — checkpoint 3 | client: bounded iMac device review (#379/#385) | Not on R (dev evidence: bfe7c4bc0: subtle-red bottom-right X removes previews…) | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-11.3 | Drag a preview to reorder it (first becomes second and vice versa) | Yes — checkpoint 3 | client: bounded iMac device review (#379/#385) | Not on R (dev evidence: bfe7c4bc0: native five-item image swap and video reorder…) | Not repeated on R; five-item physical reorder carried (#379) | Not observed on installed R on either phone; source/fixture evidence only. Physical reorder evidence carried with its dev assembly; no live sends/uploads/retry. Final … |
| B5-11.4 | On Send, the images appear in the chat at once as one Discord-style group (a grid, in the … | Client implemented — checkpoint5 | server part: yes (iMac server reviews #332→#374) | Yes: Installed; grouped send/retry/report only isolated fixtures; no real Send | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-11.5 | Videos behave the same: no file name, fill, X, reorder and grouped send | Client implemented — checkpoint5 | client: bounded iMac device review (#379/#385) | Not on R (dev evidence: bfe7c4bc0: video cover-fit and reorder in five-item sele…) | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-11.6 | Five attachments per message, each at most 50,000,000 bytes (owner directive31) | Client matches C5-11.6 at server c27eca4c — checkpoint6 | server part: yes (iMac server reviews #332→#374); client: bounded iMac device review (#379/#385) | Not on R (dev evidence: bfe7c4bc0: four images plus video selected and reordered…) | Not observed on R | D7 applied; five-file send not exercised on R (no real sends); worker margin 0.1–0.3 GiB is a watch item. |
| B5-12.1 | Remove the "Refresh library" button at the top. The Library refreshes automatically in … | Yes — checkpoint 3 | server part: yes (iMac server reviews #332→#374) | Yes: Library opens/loads without Refresh button — receipt | Not observed on R | Observed on Android R only; iPhone not exercised on R. Library opens/loads automatically on Android R; periodic change reconciliation not manufactured. |
| B5-12.2 | Aesthetic Verse leaves First generation and becomes Public, not invite-only, because … | Yes (server C5-12; D4 applied) | Yes (server + D4; iMac #332→#374) | Yes: Aesthetics appears under Public; no join action — receipt | Not observed on R | D4 applied under the owner grant; Aesthetic under Public on Android R; new-user auto-join not exercised (no sign-up made). |
| B5-12.3 | The Car, Tech and Anime Verses move into a new Predefined section | Client implemented — checkpoint5 | server part: yes (iMac server reviews #332→#374) | Yes: Predefined contains Anime, Car, Tech — receipt | Not observed on R | Observed on Android R only; iPhone not exercised on R. Live Predefined catalog observed on Android R; other phone release receipt remains separate. |
| B5-12.4 | Sections appear in this order: Predefined → Public → Invite-only → First generation, with … | Client implemented — checkpoint5 | server part: yes (iMac server reviews #332→#374) | Yes: Predefined then Public observed; first shelf A-Z; remaining shelves … | Not observed on R | Observed on Android R only; iPhone not exercised on R. First two shelves and Predefined A-Z confirmed on R; not a full scroll/sort audit of every shelf. |
| B5-13.1 | Swiping back from Create Verse returns the user to where they were before, on both phones | Client implemented — checkpoint5 | client: bounded iMac device review (#379/#385) | Yes: Native edge swipe from actual Create returns selected Library; … | Not repeated on R; Create swipe carried (#350) | Observed on Android R only; iPhone not exercised on R. Android R edge return observed. Earlier iPhone native Create pass carries with its labelled dev … |
| B5-13.2 | The Assemble Verse button uses the same deep maroon red as the Verse section, not pink | Yes — checkpoint 3 | No (source and fixture checks only) | Yes: Assemble button RGB(92,24,34); no assembly — receipt | Not observed on R | Observed on Android R only; iPhone not exercised on R. Android R computed maroon confirmed; button stayed disabled and was not pressed. |
| B5-14.1 | Find out what Deactivate does today and whether it works, with file and data evidence | Yes (server investigation) | Yes (server investigation; iMac #359) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. Client audit findings consumed; production effects remain subject to release proposal. |
| B5-14.2 | Intended behaviour: Deactivate makes the user's own Verse subaccount dormant, so it no … | Client consumes explicit dormant state and predefined … | server part: yes (iMac server reviews #332→#374) | Yes: Overview/non-owner actions menu loads; no dormancy or reactivation … | Not observed on R | D5 applied under the owner grant; Deactivate listed on Android R; no live persona mutated. |
| B5-14.3 | The option is not offered for Verses the user owns, because deactivating would affect the … | Owner filtering and friendly403/404/409/503 in place — … | server part: yes (iMac server reviews #332→#374) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-15.1 | Covered by B5-08.2 (the Verse title in its native font). Track it there | Yes — checkpoint 2 | No (source and fixture checks only) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-15.2 | The metadata message and Refresh comments are removed here too (§2), to make room | Yes — checkpoint 1 | No (source and fixture checks only) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-15.3 | The expand icon becomes the two-diagonal-arrows icon | Yes — checkpoint 1 | No (source and fixture checks only) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-15.4 | At most three comments show at a time. If there are more, they scroll inside the comment … | Yes — checkpoint 1 | No (source and fixture checks only) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-15.5 | Add a thin but moderate gap between the comment container and the input field, the same … | Yes — checkpoint 1 | No (source and fixture checks only) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-15.6 | A focused input field gets a thin white border instead of blue | Yes — checkpoint 3 | No (source and fixture checks only) | Not on R (dev evidence: f9ff7a004: solid white border physically observed…) | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. Fixed inherited zero border width in checkpoint 3; iPhone and independent review pending. |
| B5-15.7 | When the input is focused and the keyboard opens, the page scrolls automatically so the … | Yes — checkpoint 3 | client: bounded iMac device review (#379/#385) | Not on R (dev evidence: f9ff7a004: native Samsung keyboard; 16.05px gap…) | Yes: keyboard gap 7.5 pt, white border, outer hold | Observed on iPhone R only; Android not exercised on R. Current correction does not change keyboard behavior; physical evidence belongs to prior assembly. … |
| B5-15.8 | Comment rows: • a larger avatar; • the display name in the same font the profile uses for … | Client implemented — checkpoint 4 | server part: yes (iMac server reviews #332→#374) | Not observed on R | Not observed on R | Not observed on installed R on either phone; source/fixture evidence only. |
| B5-16.1 | The blurred container no longer scrolls itself and respects the outer container's … | Yes — checkpoint 3 | No (source and fixture checks only) | Yes: Three Profile tabs open; padded glass with inner content scroll; no … | Not observed on R | Observed on Android R only; iPhone not exercised on R. Removed inherited empty/populated nested scrollbars; physical iPhone and independent review pending. |
| B5-16.2 | The tab titles become "Verse Activity", a connections icon (replacing "Connections") and … | Yes — checkpoint 3 | No (source and fixture checks only) | Yes: Single-line Verse/Friends Activity and Connections icon visible — … | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-16.3 | The activity dot is lime green when active (was teal), with no number | Yes — checkpoint 3 | No (source and fixture checks only) | Yes: Installed; no live presence manufactured | Not observed on R | Observed on Android R only; iPhone not exercised on R. Lime live state fixture/source proven; physical live-state observation pending. |
| B5-16.4 | Verse Activity: • remove the inner "Verse activity" title at the top; • remove the … | Yes — checkpoint 3 | No (source and fixture checks only) | Yes: Verse timeline and last seen fit; redundant title/footer absent — … | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-16.5 | Connections: remove the "Connections" title and the refresh button at the top of the … | Yes — checkpoint 3 | No (source and fixture checks only) | Yes: Connections: old heading/Refresh absent, inner scroller visible — … | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-16.6 | Friends Activity: remove the title and the refresh button. The content scrolls inside the … | Yes — checkpoint 3 | No (source and fixture checks only) | Yes: Friends Activity: old heading/Refresh absent, inner scroller visible … | Not observed on R | Observed on Android R only; iPhone not exercised on R. |
| B5-16.7 | All three tabs refresh automatically (U2) | Yes — checkpoint 3 | server part: yes (iMac server reviews #332→#374) | Yes: Installed; real updates not manufactured | Not observed on R | Observed on Android R only; iPhone not exercised on R. Coalesced background reads implemented; independent review and live reconciliation observation … |
| B5-17.1 | Fix any clipping, or rough or jumpy animation, found in the areas above or seen along the … | C1 stranded-zoom/control ownership and C2 wrong-source … | client: bounded iMac device review (#379/#385) | Yes: Bounded release smoke has no stuck overlay/navigation; full motion … | Yes (bounded): no clipping or stuck zoom in smoke | Bounded observation on both phones; not exhaustive. C1/C2 closed#385. Release smoke has no stuck UI; not comprehensive animation/clipping evidence. |
| B5-P.1 | Add no new jank: • background refreshes are throttled and cheap; • zoom, drag-reorder and … | C1 one-shot active-gesture watchdog; C2 … | client: bounded iMac device review (#379/#385) | Yes: Bounded smoke responsive; no frame-time/optimistic-send … | Yes (bounded): returns 244–276 ms, no jumps | Bounded observation on both phones; not exhaustive. No physical frame-time certification or live optimistic-send test; four-second idle pinch recovery … |
| B5-R.1 | Reviews bind to exact commits. iMac reviews the client candidate and every server-source. … | Reviewed inputs assembled into exact R28f1646a (#388) | Yes: client #385, server #374, native #358, all exact | No independent review claimed | Not observed on R | — |
| B5-R.2 | The server assembles one combined R on `server/main-batch5-r`, with one release proposal … | Yes: R 28f1646a + one release proposal (#388) | iMac checked proposal hashes (#374); deploy verified #391 | Not observed on R | Not observed on R | — |
| B5-R.3 | Deployment is verified read-only before any phone install | Yes: deploy-verified #391 before both installs | iMac checked proposal hashes (#374); deploy verified #391 | Verification preceded Android build/install gates | Not observed on R | — |
| B5-R.4 | Both phones install the same R in place, under the owner's phones-available terms, with … | Yes: both phones on exact R | Both receipts reconciled independently by the server (§4) | Yes: Installed exact R/APKd2060089 once in place; account30/all16 … | Yes: exact R in place, archive 324dab3c | — |
| B5-R.5 | Nothing is uninstalled, data-cleared, force-logged-out or account-switched. No real sends … | Partial — checkpoint5 | Both receipts and R checked by the server (§4, §8) | Yes: No uninstall/clear/logout/switch;0 real social actions;0 rows … | Yes: 35 rows, session, push preserved; 0 actions | — |
| B5-R.6 | Coexistence (`coexistence.md`): • B5 sources contain no Verse-lane commits; • every … | Current corrections touch Main-owned runtime and isolated … | Both receipts and R checked by the server (§4, §8) | Yes: Expected prior devacff4c; no Verse-lane contact; documentation-only … | Yes: no Verse-lane contact | — |
| B5-R.7 | The final report gives a result for every ID, kept separate: implemented · independently … | Yes (this report) | Not applicable (the report itself) | Not observed on R | Not observed on R | Owner acceptance outstanding. |

## 7. Limits and unresolved (not defects)

- **B5-01.2/01.4, partial:** native Reader and Showcase discussion edits have no keyed operation receipt. The recipe API is Verse-lane territory, so the greyed/white/red presentation is fully reliable only on Main and Profile comments.
- **Pinch zoom:** a pinch held completely still for **4 seconds** returns by itself. This is the C1 watchdog, by design (`useFeedMediaZoom.js`); movement resets it.
- **Worker margin:** five-file messages don't consume B4's thin 0.1–0.3 GiB margin, but it stays a watch item. No load test was run.
- **Verse-native owner hold reason:** `verseArch/shared/verseMediaAdmission.js` may still show a child-safety hold reason to its owner in Verse-native chat. This is outside the Reports path, and untouched.
- **CSAM root reveal:** viewing suspected CSAM as root is the exception the owner chose. Counsel should confirm the reviewer procedure and what happens to preserved evidence after one year.
- **Scope of observation:** release smokes are bounded. No all-family media, frame-time, optimistic-send or social-app matrix was certified.

## 8. Verse lane (coexistence)

- **No Verse-lane commit, branch or worktree was used in any B5 source or in R.**
- **Contacts: none.**
- **Declared minimal Verse-lane edits:**
  - server:
    - `backend-logic/verseArch/verseService.js` (B5-12.4 shelf allow-list; B5-02.2 catalog ETag);
    - `verseArch/verseModel.js` (B5-12 shelves);
    - `verseArch/shared/legacyVerseCatalog.js` (B5-12.2);
    - `verseArch/shared/firstGenerationAdmission.js` (B5-12.2 fallback, and the B5-14.2 P2 own-dormant restore);
  - client: `rora-frontend/src/blocks/features/reader/ReaderView.jsx` and `…/showcase/ShowcaseDiscussion.jsx` (B5-01.6/03 optional presentation props, 3 lines each).

## 9. Process notes

- **Board pause:** the owner paused the board from 02:31Z to 15:46Z on 2026-10-18.
- **Usage-limit retry:** the server's `server-address-review` turn stopped at a Claude usage limit. The retry inspected the uncommitted work, continued it and published #364. Nothing was lost or duplicated.
- **Assembly finished outside the relay:** `check_go` denied A1 and the client build check inside `server-assemble` (#387). The owner's direct session ran both under the owner's grant, then published R (#388).
- **Production:** every production step ran under the owner's written grant in a direct session. The relay carried none.

## 10. Not claimed

- Owner acceptance, for any ID.
- External Universal Link and App Link taps.
- The portal's rendering.
- Live successful sends, shares, joins, saves, reports and bug reports.
