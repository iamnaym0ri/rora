# 2.2.19z (server, #2668): three states go 18+, backer badges, account 30 as the demo account

Owner decisions of 23 Nov, server part. Branch `server/refine`. Item 1 is a data change that ships with 2.2.19z.
Items 2 and 3 are read-only: nothing in production was written. All production reads ran on the data VPS as
`docker exec supabase-db psql` with `default_transaction_read_only=on`. They returned aggregates only, and no
identity other than test accounts 28 and 30.

| Item | State |
|---|---|
| 1. TX, UT, LA: sign-up 18+ | **Fixed** (data + tests): `f1adfff94`. Store forms: `coord/assess-2219y@0abe3d642`. Legal text: **a diff for the owner** (below), to be folded into #2662 |
| 2. Backer badges | **Reported** (read-only) |
| 3. Account 30 inventory + plan | **Reported** (read-only). Nothing changed; the plan waits for the owner |

## 1. Texas, Utah and Louisiana: sign-up 18+

**What changed** (`f1adfff94`, data only; no code, no rows):
- `backend-logic/roraArch/contracts/signupRegions.json`:
  - `version` is now `signup-regions-2026-11-23.1`.
  - `gatedUsStates` = `["MS", "TN", "TX", "UT", "LA"]`, with a basis line for each state: TX SB 2420 from 4 Jun 2026,
    UT from 6 May, LA from 1 Jul, per Apple's developer news. Rora doesn't use the stores' consent tools yet.
  - `notGated` no longer lists UT and LA as merely "enjoined". Their social-media laws are enjoined; their app-store
    laws now gate them.
  - The `source` line records the owner's decision.
- Tests that pin the list:
  - `tests/signupCountryGate.test.mjs:74`: the list, plus every gated state has a basis line;
  - `tests/signupStateGate.test.mjs:93`: TX, UT and LA (also lower-case) refuse a 16–17 person, and admit an adult.
    The "allowed" set no longer contains them; AR, GA, OH and VA were added to it.
- `docs/reports/platform-sweep-2026-10/server/contracts/signup-gates-contract.json`: its list line follows the data.
  The contract version is unchanged because its shape didn't change.

**parentLinkRegions `US-TX`: kept.** Gating doesn't make it wrong:
- no new 16–17 account can be created in TX;
- a 16–17 account that already has a live session keeps the invite tools;
- a link that is already invited or active doesn't depend on region: only the invite checks it
  (`parentLinkService.js:305`), so accepting and ending a link stay possible.

Production has **0** parent links, so nothing in use changes. The basis line now says this.

**The sign-in side (for the owner to confirm):** the same list also gates sign-in (`regionGateService.js:36-48`).
As in MS and TN, an existing 16–17 account that starts a new sign-in from TX, UT or LA is refused. Its live sessions
continue. No row is touched, but this is a behaviour change for existing teen accounts:
- Production holds **1** account recorded as 16–17, a real user. Its state is never stored, so nobody can say whether
  it is in one of the three states.
- r18 p19 and r11 t22 already describe this rule ("an existing 16–17 account can't sign in from them"), so the data
  change keeps the code and the legal text consistent.
- If the owner wants existing teen accounts in TX, UT and LA to keep signing in, that takes a small code change: a
  separate sign-in list, or a "sign-up only" flag per state. Not done; it needs the owner's word.

**Tests:** `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/signupStateGate.test.mjs
tests/signupCountryGate.test.mjs` (in `backend-logic/`): **2 files, 30 passed**.

Nothing else reads the state list:
- `rora-frontend/src/pages/auth/signupGates.js` is only the state picker (all states; "never decide an age/state rule
  here").
- The parent-link pgproofs read `parentLinkRegions`, which didn't change.

**Store forms** (`coord/assess-2219y@0abe3d642`, `docs/store/store-forms-2219y.md`):
- §5 review notes now read "in Mississippi, Tennessee, Texas, Utah and Louisiana only from age 18";
- the same fact is updated in the Play target audience (§2.3), the Apple rating row (§4.1) and the listing text (§9);
- the §5 demo-account lines and the §7 screenshot rule now follow the owner's decision: account 30, after its cleanup,
  and never account 28.

### Legal text: a diff for the owner, to be folded into #2662 (2 Dec)

r18 and r11 name the 18+ states in **5 paragraphs**. Today's live documents (privacy 2026-09-05, terms 2026-03-12) name
no state, so nothing live contradicts the change. However, `/legal/upcoming` (r18/r11) names only MS and TN until this
diff lands. The owner has approved the substance. In each paragraph below, only the bold words change:

1. **Privacy r18 p1 ¶6** (In brief): "You must be at least 16 to use Rora, and at least 18 in Mississippi
   **, Tennessee, Texas, Utah and Louisiana**." (before: "in Mississippi and Tennessee.")
2. **Privacy r18 p13 ¶0**: "…and at least 18 in Mississippi**, Tennessee, Texas, Utah and Louisiana** (see "Where Rora
   is available")…" (before: "in Mississippi and Tennessee")
3. **Privacy r18 p19 ¶1**: "US states. In Mississippi**, Tennessee, Texas, Utah and Louisiana**, state law requires
   parental consent for under-18 accounts **or app use**, so Rora is available there only to people aged 18 or older.
   …" The rest of the paragraph is unchanged and stays true. "or app use" is added because the TX, UT and LA laws are
   app-store laws.
4. **Terms r11 t2 ¶0**: "In Mississippi**, Tennessee, Texas, Utah and Louisiana**, where state law requires parental
   consent for under-18 accounts **or app use**, you must be at least 18."
5. **Terms r11 t22 ¶1**: "In Mississippi**, Tennessee, Texas, Utah and Louisiana**, Rora is available only to people
   aged 18 or older: …" The rest is unchanged.

Recommended unchanged: privacy p18 ¶9 and terms t23 ¶6, "Parent tools (Texas)". They stay true for an existing Texas
teen account, and the parent link is kept (above). Before 2 Dec, #2662 decides how the wording lands: an edit to r18
and r11 before activation, or new records.

## 2. Backer badges (read-only)

| | Test accounts (28, 30) | Real users |
|---|---|---|
| Accounts holding the badge (`rora.is_backer`) | **1** (account 30, tier `kickstarter_gradient`, source `kickstarter_code_v1`) | **0** |
| Redeemed codes (`backer_claim_codes.status = redeemed`) | 1 (account 30) | 1 code, redeemed by an account that **no longer exists** (deleted): it can't be classified, and no badge remains |

Other figures:
- 2 more codes are `active` (never redeemed). There are 4 codes in all.
- No badge holder has a pending deletion. No badge holder is a minor.
- Removing the badge from the apps (android, 2.2.19z) hides it from nobody real: the only holder is test account 30.

## 3. Account 30 as the reviewer demo account: inventory and plan

**Change nothing yet.** Every action below is a proposal. "App route" means the app's own route as 30: in-container,
with a session for 30 (the release kit's pattern), or on a phone signed in as 30. Either way, the coordinator must
send it as an explicit request, because it is a production write.

### What a reviewer sees as 30

| Area | Inventory (production, 23 Nov) |
|---|---|
| Profile | Username `mr.jj`, name "hack3r". Bio: "I reallllly love hacking, anime and power stuff😎✨🩷, im gonna build an island😎". The profile picture and banner were uploaded during development and are stored on the legacy media host; their origin is unknown. Public profile, adult (18–24), email verified, password sign-in, no second factor. Backer badge set (see item 2). Two Verse profiles (Aesthetic, and the Verse below) copy the name, bio and banner |
| Joined Verses | 2: **Aesthetic** (built-in, public, 28 members) and **Verse 216** (public, owned by a real user, 4 members, **0 posts**) |
| Own posts | 3: post 12 (profile picture post, Dec 2025); post 13 (text: "I wanna rewatch chainsaww sooo bad😭"); post 57 (Aesthetic, "goll gothicccccccccccc", 3 pictures). Post pictures are on the legacy host and of unknown origin (likely saved from the web, anime style). Engagement on them: 28 left 7 comments and 3 likes; other accounts left 1 comment and 3 likes. A fourth post (3479) is soft-hidden and not shown |
| 30's activity on others | 20 comments (8 on 28's posts, 10 on other users' posts, 2 on its own); 23 likes (13 on 28's posts, 8 on others', 2 on its own); 2 shares |
| Messages: thread 2 | DM with **28**. 216 messages, 23 Mar to today (08:03Z, 19:51Z): 177 texts, 5 GIFs, 7 pictures, 11 videos and 16 shared posts. Message 365 is 30's shared post of 8 Nov. **29 calls** (3–23 Nov, all ended, all in this thread). Everything in it is test traffic |
| Messages: thread 210 | DM with one other account (not 28). 23 messages: 20 by 30 (test pictures and videos, 7–9 Oct) and 3 by them (a picture, a video, a shared post on 15 Nov) |
| Messages: group 209 | **30 is the owner**; 28 and one other account are members. 8 messages, last on 7 Nov (test traffic) |
| Messages: group 66 | 30 is a member; 28 and one other account. 0 messages (27 Aug) |
| Look Into | 2 Aesthetic Verse DMs: with **28** (35 messages, 7 by 30, last 8 Nov: smoke leftovers) and with another account (1 message from them, 13 Mar) |
| Notifications (Inbox) | 161 events, mostly unread test leftovers: 126 "direct message" from 28; **15 unread "A Verse you joined has closed"** (12 Nov, closed test Verses); **7 unread "invitation request accepted"** (test Verses, Oct); 4 "direct message" from another account; 2 resolved friend requests; **1 actionable friend request from another account** (26 Mar); 4 likes or comments from other accounts (March); 1 reply and 1 share from 28. The legacy notifications table also holds 8 unseen rows |
| Saved | 0 |
| Friends / followers | 2 friends: **28** and one other account. No follow rows. Blocks: 0 both ways |
| Settings | Profile public. DMs: everyone. Friend requests: everyone. Online status shown. Terms/privacy acceptance on record for the current documents (12 Mar). Favourites empty |
| Held content (moderation tests) | Quarantined: 1 DM message (6 Oct), 4 Aesthetic chat messages (2–3 Nov), 2 old Verse profiles. Soft-hidden: 1 post. Others don't see these; whether the author sees a "held" marker is a phone check |

### Plan (keep / remove / hide, and how)

| # | Item | Proposal | How |
|---|---|---|---|
| P1 | Name, bio, picture, banner | **Change**: a neutral name and a plain bio. The current bio says "hacking", which a reviewer may misread. Use generated pictures for the profile picture and banner | Profile editor (app route). The uploads pass the normal screening. `autoSyncSubaccounts` is on, so the Verse profiles follow. The username can stay: it's only a handle, and changing it starts a cooldown |
| P2 | Own posts 12, 13, 57 | **Remove**: pictures of unknown origin are an IP risk in store screenshots | `DELETE /content/:postId` as 30. 28's 7 comments and 3 likes on them go too: this is 28's engagement, not a thread, but **the owner confirms** |
| P3 | Aesthetic membership | **Keep**: the smokes need it (below), and it is a good public Verse | — |
| P4 | Verse 216 (empty) | **Leave**: an empty Verse looks dead | Verse menu → Leave (one-sided; 30's seat only) |
| P5 | Thread 2 (with 28) | **Hide**: close it as 30. One-sided; 28 keeps the thread and every message. The calls go with it (the call history is per thread) | `POST /messages/threads/2/close` as 30. **Never close it as 28 too**: when both seats are closed, the thread and its media are destroyed (`messagingService.js:1661-1687`) |
| P6 | Thread 210 | **Hide**: close it as 30 (one-sided) | `POST /messages/threads/210/close` |
| P7 | Group 66 (empty) | **Remove**: leave it as 30 (member, so ownership doesn't change) | `POST /messages/threads/66/leave` |
| P8 | Group 209 (30 owns it) | **Keep**, muted. If 30 leaves, the ownership passes to 28 or the other member, who is told; that changes 28's side | Mute only (`POST /messages/threads/209/mute`), or the owner says otherwise |
| P9 | Look Into (2 Verse DMs) | **Keep**: the app has no close route for Verse DMs; a reviewer rarely opens them | Removing them would take an owner-approved migration. Not recommended |
| P10 | Inbox | **Remove** the test notices: the 15 Verse-closed notices, the 7 invitation-accepted notices and the 126 direct-message events from 28. Then mark everything read | `POST /inbox/dismiss-batch`, then `POST /inbox/v2/read-all` |
| P11 | Pending friend request (another account) | **Keep pending**: accepting or declining touches their side | The owner decides |
| P12 | Friends (28 and one other) | **Keep**. Unfriending touches the other side; the 28 friendship is used by the smokes | — |
| P13 | 30's comments and likes on others' posts | **Keep**: low visibility, and they sit on other people's posts | — |
| P14 | Backer badge | **No action**: 2.2.19z removes it from the apps. The row stays | — |
| P15 | Settings | **Keep**. The owner sets a fresh password for the consoles only | Settings → password (the owner) |

No step needs a migration. Nothing blocks 28 or touches 28's side of a thread (P5 and P6 close only 30's own seat).
P2 and P8 involve 28's engagement or role and need the owner's word.

### What our smokes still need, and how it stays out of the reviewer's way

- **30's seat in Aesthetic (Verse 1).** The live-count smokes use 28's posts: 55 (alternatives 54, 52, 51, 1417) and
  Verse 340's 5274/5275. Post 365 is a curated Aesthetic post, and message 365 is 30's shared post in thread 2. 30's
  likes or stars appear to the reviewer only as counts on 28's posts.
- **Thread 2** (DM, call, GIF, picture and share smokes). Once it is closed as 30 (P5), **any new message in it
  reopens it for 30 with the whole history** (`messagingModel.js:1268-1304`). So while a review runs, no DM or call
  smoke goes through thread 2.
- **The 28 ↔ 30 friendship** (minor-mode and DM-policy checks).
- **While a store review runs** (owner): no agent uses 30 for tests. Live-count events then come from 28 alone, or the
  smoke waits. After the review, 30 can reopen thread 2 (`POST /messages/threads/2/open`) to resume.

### To look like a real, quiet account (a proposal only)

After P1–P10, 30 would have 1 joined Verse and 0 posts. Proposed:
- join 1–2 more public built-in Verses (Tech, Car);
- one or two posts with **generated** pictures (for example, one in Aesthetic and one on the profile), with plain
  captions.

The same pictures can serve the store screenshots. Each of these is a phone or app-route write. The coordinator sends
them as a request once the owner approves the pictures.

## Verification

- `git show f1adfff94 --stat`: 4 files (signupRegions.json, 2 tests, the contract doc).
- The vitest run above: 30 of 30 passed.
- Store forms: `git diff 069309304 0abe3d642 --stat`: 1 file, +9/−8. No "MS and TN" remains (asserted).
- Production reads: aggregates over `rora`, `backer_claim_codes`, `parent_links`, `main_message_*`, `call_*`,
  `inbox_events`, `notifications`, `friends`, `user_blocks`, `verse_*`, `dm_*`, `rora_posts`, `rora_comments`,
  `rora_post_likes`, `saved_content` and `moderation_subject_state`. Read-only sessions only; no ids or names except
  test accounts 28 and 30.

## Unresolved

- **Sign-in in TX, UT and LA** for existing 16–17 accounts (1 real account exists; its state is unknown). Accept the
  rule as in MS and TN, or ask for a sign-up-only change. The owner decides.
- **The legal diff** (5 paragraphs) is for #2662. Until it lands, `/legal/upcoming` names only MS and TN.
- **Account 30 cleanup:** P1–P15 wait for the owner, and P2 and P8 need the owner's explicit word. Running them is a
  production write: an explicit request, plus prod container access (a new Railway SSH key, removed afterwards).
- Group titles and the legacy notifications table weren't examined further (low visibility).
