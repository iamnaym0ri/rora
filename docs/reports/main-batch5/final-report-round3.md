# MAIN-B5 round 3 final report: R `1805fe28` (batch verified)

**Status: BATCH VERIFIED** for R `1805fe28588588fc8b744c73ba0c0ca0f8d701da`.
- **Production runs R:** API Railway `9df352ba`, website Vercel `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs`. D11 and D12 are applied and verified 7/7.
- **Both phones run R,** each installed once, in place, with every legitimate draft and failed action preserved.
- **What is not verified** is listed per ID (§3) and in §5. It includes:
  - motion that needs real writes: the star, "Sent", and join/refusal toasts on a real account;
  - every recipe family and context;
  - a physical tablet;
  - the owner's own checks.

**No agent claims owner acceptance.** The server agent wrote this at `server-verify` (execution `server-mvgt8wth-b7lu5`, 2026-10-20), after merging the docs-only receipts Android `3314e2bd` (#543) and iOS `22a11b38` (#544) into `server/main-batch5-r`. Both merges keep every section of the index and the ledger.

## 1. Production and installs, bound to R

| Layer | Evidence (read-only; re-read 2026-10-20T15:02:47Z) | Bound to R |
|---|---|---|
| **Combined R** | `server/main-batch5-r` `1805fe28`, on `353dd5bf`: server `703aa118` (iMac pass #528, complete #527), iOS `795bfbe4` (#489, #483), client `5bee7b25` (iMac pass #535). Code tree = client root tree `326878a2`. [Proposal](server/release-proposal-round3.md), #537. Commits after R are docs only (receipts, verification, this report). | — |
| **Database** | D11 (`4d1aecd2…`) and D12 (`09213bbe…`) applied 2026-10-20 13:54Z under the owner's grant ([receipt](server/evidence/release-application-round3.md), `ada47d35`). The verify script reads **7/7 `t`**. D12's runtime-identity call answers `missing` as `service_role` and `42501` as `authenticated` (re-proved in READ ONLY transactions at #540). | yes |
| **API** | Railway **`9df352ba-4d71-475d-8643-c57ab0c10e2e`**, `commitHash` = R, the only active deployment. `/health`: `deployedSha` = R, ok, 14/14 workers. `446995f5` (`52412cee`) is `REMOVED`, the rollback target. | yes |
| **Website** | Vercel **`dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs`** on `rorasocial.com` and `app.rorasocial.com`, `gitSource.sha` = R. §4: 24/24 checks with profile and Verse links only. The served entry `index-DPjhId0a.js` carries five round-3-only strings. [Deploy verification](server/deploy-verification-round3.md), #540. | yes |
| **Android** | One in-place install at 14:40:36Z after #540 and both GO gates (#543). APK **`8ca3c6ad…`** equals the pulled installed APK; original signer `2883ac87…`; `com.rorasocial.app` 1.0.0/2. 160/160 public assets and 158 dist files match R; loaded entry `index-C3Kocl4u.js` (the mobile build). [Receipt](android/release-r3-1805fe28.md) | yes |
| **iPhone** | One in-place install after #540 and both GO gates (#544). ZIP **`0ff94a66…`**; original certificate `f71de1df…`; bundle `DAB59A06-…`; 160/160 installed web assets match R. Built from the exact fetched R in a clean checkout. [Report](ios/release-1805fe28/report.md) | yes |

**The receipt artifacts re-hash as published:**

| Receipt file | sha256 |
|---|---|
| Android report | `f4d876c0…` |
| Android receipt | `b2b70dc1…` |
| Android manifest | `9beb4f11…` |
| iPhone report | `2557922a…` |
| iPhone receipt | `9214f184…` |
| iPhone evidence manifest | `73342f33…` |

**Preservation (both unchanged across four snapshots):**

| Phone | Account | Before and after | Other |
|---|---|---|---|
| Android | 30 | **12** identical drafts, 0 actions | Journal `6bbde245…`; session and push unchanged; final Library, keyboard closed |
| iPhone | 28 | **30 drafts + 3 failed actions** (33 rows), every row equal | Working, durable and push hashes equal; final Feed, 0 dialogs, 0 calls; diagnostics removed |

These are the actual baselines. The brief's 15 and 31+3 were superseded by the 7-day draft lifetime (expiry proven on both phones: #485, #489) and by the empty DM draft from incident #531 (§4).

## 2. What round 3 delivered (contracts)

- **Server** ([contracts.md](contracts.md), round 3):
  - **C5-3.04 join requests:**
    - Accept makes a member at once, as one reconcilable operation, with the membership committed atomically per attempt by D12;
    - silent Decline with a 24-hour cool-down;
    - idempotent Cancel;
    - `joinState`;
    - the `verse_join_accepted` notice, presented as the Verse in v1 and v2.
  - **C5-3.04.2:** every Verse can be previewed (a card-only preview for signed-in viewers the full preview refuses).
  - **C5-3.01:** card `identity` (the own-description rule, the display name, the native font) and `verse_identity` on Verse notifications.
  - **C5-3.06:** profile share and the 10 cap (no server change).
  - **C5-3.L1:** the legal binding.
  - **Data:** D11 and D12.
- **Client** (android, [ledger](ledger.md) round 3): every shared round-3 section, plus the C1 native-font correction.
- **iOS:** no native change; findings only (`795bfbe4`).

## 3. Result for every B5-3 ID

**Columns:**
- **Result:** `fixed` (implemented, reviewed and observed on both installed phones); `fixed (proof)` (implemented and reviewed, proven by isolated fixtures or production probes, and not exercised live on a phone because of U3); `partially verified`.
- **Evidence:** I = implemented; Rv = independently reviewed; A = installed and observed on Android (R); P = installed and observed on iPhone (R).

Reviews for every row: client `5bee7b25` PASS #535 (C1 closed), server `703aa118` PASS #528 / complete #527, iOS `795bfbe4` PASS #489 / complete #483.

| ID | Result | Evidence and limits |
|---|---|---|
| B5-3.01.1 | **fixed** | I client. A: 4 Joined + 113 Library rows within 0.712 CSS px of the card bottom (Owned is empty on account 30). P: 159 measured rows across Joined, Library and Owned end one border pixel above the bottom. |
| B5-3.01.2 | **fixed** | A and P: no row ellipsis on the visible cards. |
| B5-3.01.3 | **fixed** | A and P: fixed-width Enter/Preview at the left. |
| B5-3.01.4 | **fixed** | A and P: larger stats at the right. |
| B5-3.01.5 | **fixed** | I client + server (C5-3.01 `identity`, the own-description rule; the recommendation placeholder removed). A and P: one-line real or built-in descriptions; Aesthetic detail shows the full text. #540 probe: Verse 303 identity has its own description (184 characters). |
| B5-3.01.6 | **fixed** | P: the existing Aesthetic liked heart is `#FF2400`. A: no like toggled (U3); source inventory and scarlet fixtures. Includes the declared `aestheticPhone` scarlet. |
| B5-3.02.1 | **fixed** | A and P: resting borderless star at the top right on joined cards. |
| B5-3.02.2 | **partially verified** | Implemented and reviewed. Forward/reverse and reduced-motion fixtures pass. **Native animation not exercised** on either phone: a real favourite is forbidden (U3) and no isolated native mutation fixture is packaged. |
| B5-3.02.3 | **partially verified** | `Favourited` only on favourite and a silent unfavourite: exact source and fixtures only. Not triggered on a phone. |
| B5-3.03.1 | **fixed** | I client (C1 correction `6fb1e880`) + server (`identity`, `verse_identity`). A and P: Playwrite IS on the Aesthetic card, comments title, detail and preview; Anime in Sora; the Reader title in its own font. Other surfaces (notifications, Tech and Car, larger layouts) rest on the reviewed fixtures and the #540 probe (`verse_identity` on 3/3 Verse events). |
| B5-3.03.2 | **fixed** | A and P: plain "Aesthetic" on card, comments and detail; sparkles only on the preview title. |
| B5-3.03.3 | **fixed** | A and P: the detail overlay shows the full description and its actions, without counts. Aesthetic is representative. |
| B5-3.04.1 | **fixed** | A and P: Enter for members, Preview for non-members. P: development members' (account 28) Enter is greyed; #540 probe: Tech member `joinState: member`, `inDevelopment: true`. The refusal toast is fixture-only. |
| B5-3.04.2 | **fixed** | I server (C5-3.04.2, after #513) + client. A: Anime preview loads from the deployed backend with a grey Join (`aria-disabled`), no stats; Aesthetic member shows Enter. #540 probe: Anime `access: catalog`, `in_development`. CTAs not tapped (U3); the toasts are fixture-only. |
| B5-3.04.3 | **fixed (proof)** | I server + client. API fixtures cover request, idempotent re-ask, cancel, silent cool-down masking and in-progress refusal: 25/25. Not exercised on a phone (U3). |
| B5-3.04.4 | **fixed (proof)** | I server. Accept = member at once via D12, one transaction, attempt-guarded; silent Decline; owner-only authority. Proof: 25/25 API, D12 9/9 on disposable PostgreSQL with a real lock race; the iMac's takeover case passes verbatim. D12 is applied and verified in production. No real Accept/Decline (U3). |
| B5-3.04.5 | **fixed (proof)** | I server. `verse_join_accepted` is actor-less and carries `verse_identity` in v1 and v2 (serialized v2 regression). Not generated on a phone (U3). |
| B5-3.04.6 | **fixed (proof)** | D11 8/8, D12 9/9, verify script 5/5. **Applied in production and verified 7/7**, plus D12's runtime-identity call. No new table. |
| B5-3.05.1 | **fixed** | A: the Friends Activity dot is green. P: by source review; no separate colour certification. |
| B5-3.05.2 | **fixed** | The airplane icon is declared in 16 recipe files (Verse lane, owner answer C4). A: Saved Reader and its open view. P: the Saved Reader Share on R (and the Feed Reader on the reviewed dev install). Representative; not every recipe surface was re-observed. |
| B5-3.06.1 | **fixed** | A (Samsung): profile Share, nested Reader Share and comments keep full-height sheets; only the field rises above the keyboard. P: the comment sheet stays at bottom 896; nested post-share is unchanged through the keyboard opening. Empty fields; nothing sent. |
| B5-3.06.2 | **partially verified** | Server C5-10.3/C5-3.06 proven with fixtures, including a non-friend allowed and refused. A and P: the profile overlay opens, with no recipient selected or sent. **O1** (most accounts store friends-only) is an owner decision (§5). |
| B5-3.06.3 | **fixed (proof)** | Client cap and refusal fixtures. Server: no multi-recipient path (strict one-destination schema, tested). No selection on a phone. |
| B5-3.06.4 | **partially verified** | "Sent" is fixture-only; live sends are forbidden. |
| B5-3.07.1 | **fixed** | A: Saved Reader opens the Feed renderer with its footer actions. P: Saved Reader "Drafts" opens in the Feed's Reader viewer, closing the earlier API-timeout gap. Other families and contexts rest on the fixture matrix. |
| B5-3.07.2 | **fixed** | A: Back closes only the child Share; an outside tap closes the post. P: closing the child leaves one Reader; outside-dismiss leaves 0 dialogs. |
| B5-3.07.3 | **fixed** | A: the Share child is above its parent (z 2147483030 > 2147483001). P: the child opens above the parent and the parent stays interactive. Minimal declared recipe edits. |
| B5-3.08.1 | **fixed** | A: preview gutter drag springs back, a flick returns, Settings returns. P: preview edge follows the finger and returns; a non-edge swipe stays. The DM priority and other pages carry the earlier native evidence (dev installs), not repeated on R. |
| B5-3.08.2 | **partially verified** | A and P: outside tap closes the centred post. Dirty-form and destructive exceptions are fixture-only (11 checks). P: an inherited off-screen destructive-dialog host prevents physical proof. |
| B5-3.09.1 | **partially verified** | Larger-layout browser fixtures (106 + 46 + catalog/preview). **No physical tablet.** |
| B5-3.P.1 | **partially verified (qualitative)** | A: 30 s keyboard and 25 s preview-edge recordings. P: 227 native frames (42 published). Visual assessment only; **no frame-time certification**; star and "Sent" motion unverified. Server: join-request and identity paths add no per-row queries (one card read per page). |
| B5-3.R.1 | **verified** | Every input reviewed at its exact commit: client `5bee7b25` #535; server `703aa118` #528 (after #496, #502, #510 and #520 on its predecessors); iOS `795bfbe4` #489. |
| B5-3.R.2 | **verified** | One R and one proposal (#537). Applied once under the owner's grant ([receipt](server/evidence/release-application-round3.md)). No admin-portal build was needed. |
| B5-3.R.3 | **verified** | `deploy-verified` #540 ([report](server/deploy-verification-round3.md)) before either install. |
| B5-3.R.4 | **verified** | Both phones installed exactly R once in place (#543, #544), preserving the actual baselines (§1). |
| B5-3.R.5 | **partially verified** | The release turns pass on both phones: no uninstall, clear, logout, account switch or social write. **Incident #531** (iMac client review of `3c540600`, a dev install, not R): a reused tap joined a real call, left at 10:00:05Z, and left one empty DM draft. Notification and history effects are not established. It is disclosed, not certified away; owner item 74. |
| B5-3.R.6 | **verified** | No Verse-lane commit in any B5 source. Every Verse-lane file is declared and reviewed (§4). |
| B5-3.R.7 | **verified** | This report. |

## 4. Audit mismatches and Verse-lane contacts

**Audit mismatches:**
1. **`deploy-verified` #540 artifact hash.** Its `artifacts[].sha256` was a zero placeholder, and its body wrongly said the hash was in the evidence directory. The real sha256 of `docs/reports/main-batch5/server/deploy-verification-round3.md` at `92d98eb3` is **`fed9381f77d18ecac4dcc29e01686ddd94ded796b0558d94da1951797df559ad`**. It was recomputed by the server from the exact blob and matches android's independent figure. Recorded at `f69c5c38`; the verification itself is unaffected.
2. **Preservation baselines in the brief** (15; 31+3) differ from the installed reality (12; 30+3). Both differences are explained: the 7-day draft lifetime, and the #531 empty draft. Neither came from an install.
3. **The ledger's iPhone column** still cites the dev-install review (#531, `3c540600`). The exact-R iPhone observations are in the [iPhone release report](ios/release-1805fe28/report.md); §3 uses them.

**Verse-lane contacts:**
- **Files touched, all declared and reviewed:**
  - client: 16 recipe share-icon imports (B5-3.05.2, B5-3.07.3), the `postBlock` liked prop, the Aesthetic phone scarlet (B5-3.01.6);
  - server: `backend-logic/verseArch/verseService.js`, 8 lines in `getVersePreview`'s refused branch (B5-3.04.2).
- **No Verse-lane commit, branch or worktree** was used; `origin` has no `verse/*` branch.
- **Production schema:** D11 widened the `inbox_events` CHECK (extended in place, preserving every other track's value), and D12 added one function. Neither touches a table with an open Verse-lane migration.
- No Verse-lane deployment was observed during the release (`/health` and Railway showed only B5's deployments).

## 5. Owner checks still due (natural recheck), and carried items

**Round-3 natural recheck** on both phones, with your own accounts:
- the card row and star look;
- descriptions and fonts;
- preview buttons for Aesthetic (Join), Tech/Anime/Car (grey) and an invite-only Verse (Request to join);
- a real request, Accept and Decline between two accounts;
- the "invitation request accepted" notice;
- profile share to a non-friend;
- the 10-recipient refusal;
- the "Sent" flash and the star animation;
- keyboard on share and comment sheets;
- Saved/DM post views with nested Share;
- swipe-back on a DM chat and settings;
- tap-outside closing;
- desktop or tablet if available.

**Carried from round 2, still due:**
- chat-app link taps, cold and warm, on both phones;
- each chat app's unfurl;
- the signed-out web sign-up landing on the content;
- the admin portal look;
- **H1** (the historical Android draft drift).

**Carried, unclaimed:**
- **iPhone intermittent "Can't reach Rora — connection timed out" dialog**, seen after the successful Saved checks at the R install. It was closed without retry. The request was not identified and the cause was not diagnosed.
- **Incident #531** (owner item 74): an unintended call join, effects not established.
- **O1:** profile share vs the DM policy. 36 of 43 accounts store friends-only, so most strangers show "Can't receive". C1 is kept; nothing is built. Owner decision.
- **The four inherited legal readiness issues:** `release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`. `activationAllowed=false`.

## 6. Rollback position

| Layer | Rollback | Notes |
|---|---|---|
| **API** | Railway `446995f5` (`52412cee`) by the guarded method | Never `79b56524` or `4d2327da`. |
| **Website** | `vercel rollback dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W` | The round-3 web client reverts with it. |
| **Database** | D12, then D11, **only on the owner's request**, after an API rollback | D12's rollback drops the function (the memberships it made stay). D11's refuses while any `verse_join_accepted` notice exists; it never deletes. |
| **Phones** | Not rolled back | — |
