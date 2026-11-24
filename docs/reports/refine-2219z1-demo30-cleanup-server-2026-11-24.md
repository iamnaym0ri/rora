# Account 30 becomes the reviewer demo account: the cleanup, plus two monitor follow-ups (server, #2729, 24 Nov 2026)

Request #2729 (owner-approved 23 Nov; manifest revision 3). Plan P1–P15 from
`docs/reports/refine-2219z-18plus-backer-demo30-server-2026-11-23.md` §3. `check_go demo-account-cleanup`: `go`.

**What I touched:**
- **Production:** writes only as account 30, through the app's own routes on the live API (`02bef6e46`).
- **Code:** two follow-ups on `server/refine`, not deployed. They ride the arming release.

No environment variable, deploy, migration or phone was touched. No id appears in this report (as the request asked);
only test accounts 28 and 30 are named.

## How the writes were made

- **The tool:** `demo30.mjs`, run in the live API container over a temporary Railway SSH key. Every request went to
  `127.0.0.1` with the app's session cookie, the CSRF double-submit and the app's request shapes.
- **Sessions:** each of the 17 runs (13 writes or checks, 4 read-only views) minted its own session for 30 and deleted it at the end (`cleanup: 1` all 17 times).
- **Cleanup:** the key was removed afterwards with its local files, and the container's `/tmp/d30` was deleted.
- **Pictures:** four PNGs drawn by a script, `~/rora-release-2219z1/demo30/gen.py` (pure Python and zlib, no source
  images). They contain no third-party content, so there is no license to note:
  - the profile picture: teal-to-violet rings, 512×512;
  - the banner: dusk gradient with soft circles, 1500×500;
  - the post pictures: "hills at dusk" and "warm circles", 1080×1350 each.
- **Pre-checks before any write:** the session is 30; both one-to-one threads have both seats open (so closing 30's
  seat never closes the last one); 30 is a plain member of the empty group.

## P1–P15

| # | What | Result |
|---|---|---|
| P1 | Name, bio, picture, banner | **Done.** See below |
| P2 | Delete 30's three old posts | **Done, 3 of 3.** See below |
| P3 | Aesthetic membership | **Kept** |
| P4 | Leave the empty Verse | **Done.** `POST /rora/main/verses/leave` 200, rejoin possible for 30 days. The membership is `inactive` |
| P5 | Close the DM with 28, as 30 only | **Done.** `POST …/threads/:id/close` 200 as 30. Afterwards 30's seat is closed and **28's seat is still open** (checked after the call). It was never closed as 28 |
| P6 | Close the DM with the other account, as 30 only | **Done**, with the same check: their seat is still open |
| P7 | Leave the empty group | **Done.** `POST …/threads/:id/leave` 200 ("You left the group"); 2 seats remain (30 was a plain member, so ownership didn't move) |
| P8 | Mute the group 30 owns | **Done.** `POST …/threads/:id/mute {duration: "forever"}` 200 |
| P9 | Look Into (2 Aesthetic Verse DMs) | **Kept** (no close route; both read, 0 unread) |
| P10 | Dismiss the test notices, then mark everything read | **Done.** See below |
| P11 | The pending friend request from another account | **Kept**: still `actionable` in the data. The inbox list shows it as `unavailable` (see "Still odd") |
| P12 | Friends (28 and one other) | **Kept** |
| P13 | 30's comments and likes on others' posts | **Kept** |
| P14 | Backer flag | **No action.** The row stays and the API still returns the flag, but no client on `main` renders a backer badge (`git grep` of `rora-frontend/src` finds none) |
| P15 | Settings, password | **Kept**. The owner sets the password |

**P1 in detail:**
- **Name:** `PATCH /rora/main/settings {section: "account", updates: {name: "Alex"}}` (the Settings path), 200.
- **Bio, picture, banner:** `POST /rora/main/updateProfile` multipart (bio "Exploring Verses on Rora.", `pfp`,
  `banner`), 200, `pendingMedia: pfp, banner`. Screening released both pictures 6 s later (02:56:01Z, jobs `done`).
- **Screening result:** **user profile `visible` / `clean`, no reason codes, nothing held.**
- **The username stays.**
- **The plan's assumption was wrong.** It said the Verse profiles would follow the main profile; they don't (no
  automatic sync exists). 30's **active Aesthetic persona** still showed the old name, bio and pictures, and a reviewer
  tapping 30's new posts lands on that persona.
- **So it was given the same name, bio and pictures, through the app's Verse profile editor routes:**
  - `PATCH /verses/settings {patch: {profile: {displayName, bio}}}`: 200, not held;
  - `POST /verses/settings/profile-media` for the picture and the banner: 200 each;
  - released 03:00:53Z, **Verse profile `visible` / `clean`**.
- The persona of the Verse 30 left is inactive and wasn't changed.

**P2 in detail:**
- **The two main posts:** `DELETE /rora/main/content/:id`, 200 each.
- **The Aesthetic post:** the first try without its Verse id answered 404. It carries the legacy Verse id that the app
  sends as `verseId`, and the delete function matches it. With it, `DELETE /verses/aesthetic/posts/:id` returned 200.
  It was confirmed first as 30's own active Aesthetic persona's post.
- **28's engagement on them (owner-approved):** 7 comments and 3 likes are gone.
- **The rest went with them:** 3 comments and 5 likes. Of those, 2 comments and 2 likes were 30's own, and 1 comment
  and 3 likes came from other accounts, as the plan's inventory said.
- **Left on the three posts:** 0 comments, 0 likes.

**P10 in detail:**
- **Dismissed 90** with `POST /rora/main/inbox/dismiss-batch`:
  - 15 "A Verse you joined has closed";
  - 7 "invitation request accepted";
  - 68 direct-message events from 28 that weren't dismissed yet (the other 58 already were).
- **Then** `POST /rora/main/inbox/v2/read-all` with the list's snapshot token: 200.
- **Unread after: 0 account, 0 activity, 0 messages.**
- **Inbox totals now:** 149 dismissed, 9 read, 2 resolved, 1 actionable.
- **The legacy `notifications` table** (8 unseen rows) was left alone: the app's inbox reads `inbox_events`.

**Quiet-account touches:**
- **Joining the public Tech and Car Verses: refused, not done.** `POST /rora/main/verses/join` answered **403 "This
  Verse requires an invite"** for both. In production both built-in Verses are `invite_only`. I didn't work around the
  app's rule. This needs a decision (see Unresolved).
- **Two posts in Aesthetic** (30's joined Verse), through `POST /verses/aesthetic/posts/create`. That's the composer's
  multipart contract `{meta, media}` with the phone composer's meta: public, comments on, likes shown.
  - "**Evening hills.**" (the hills picture): 200; `visible` / `clean` 3 s later; embedding job `done`;
  - "**Warm circles on a cool blue.**" (the circles picture): 200; `visible` / `clean` 2 s later.

## What a reviewer sees, signed in as 30

Read through the app's own GET routes as 30 (02:59–03:01Z):

| Surface | What it shows |
|---|---|
| **Profile** | Name **Alex**, bio "Exploring Verses on Rora.", the ring picture and the dusk banner, public. 1 joined Verse. The main profile's own Posts list is **empty**: the two pictures are Aesthetic posts. The account keeps its old username |
| **Feed (Joined)** | The top two items are 30's own new posts ("Warm circles on a cool blue.", "Evening hills."), then 8 Aesthetic picture posts by other members from today. All 10 are `visible` |
| **Aesthetic persona** (tapping 30's posts) | Alex, the same bio, picture and banner, `visible` / `clean` |
| **Messages** | **1 conversation**: the group 30 owns (3 members), **muted**, 0 unread, last message 7 Nov. The two DMs are closed for 30, and the empty group was left |
| **Look Into** | 2 Aesthetic Verse DMs, 0 unread (kept, P9) |
| **Notifications** | **0 unread.** 5 older items: 2 read (a reply and a share from 28), 2 resolved friend requests, 1 shown as unavailable |
| **Verses** | Joined: **Aesthetic** only |
| **Settings** | Account name Alex; profile public; DMs and friend requests from everyone; online status shown; activity visible to friends |

**Profile screening:** user profile `visible` / `clean`; Aesthetic persona `visible` / `clean`; the two posts `visible`
/ `clean`. Nothing is held.

**Still odd (for the coordinator):**
1. **Only one Verse** is joined (Tech and Car need an invite).
2. **The muted group** is old test traffic (8 messages, last 7 Nov) with 28 and one other account. If 30 left it,
   ownership would pass to a member who is told, which is why P8 kept it.
3. **The friend request shows as "unavailable".** The pending request from another account (P11) is `actionable` in
   the data, but the inbox list shows it as unavailable. It has nothing to act on, so it is likely the sender's side
   no longer allows it.
4. **The two old Look Into DMs:** one with 28 (smoke leftovers, 7 by 30) and one with another account.
5. **The username is the old handle.** It was kept on purpose: changing it starts a 7-day cooldown. Say if it should
   change.
6. **Thread rule for smokes:** while a review runs, **no DM or call smoke may use the 28 ↔ 30 DM**. Any new message
   reopens it for 30 with its whole history.

## Follow-ups (code only, on `server/refine`; not deployed)

**1. `dd37557dd`: an idle embed worker with empty queues counts as healthy.**
- **Where the change went:** `backend-logic/observerArch/collectors/closureCollector.js`, not `automationEvidence.js`,
  on purpose. While the worker sleeps, the heartbeat collector marks `worker.embed` stale, and the anomaly engine files
  a moderate "worker.embed stale" anomaly (20 of them in the last 7 days, all resolved).
- **Why not `automationEvidence.js`:** changing only the evidence floor there would let incident promotion run again
  while that anomaly stands. `shouldPromote` (`incidentArch`) promotes any confirmed anomaly that outlasts the
  persistence floor, so every quiet night would open a worker.embed incident.
- **The change:** the verdict changes where it's made. Past the 5-minute window, the collector reads both of the
  worker's queues: embedding `pending`/`locked`, media `pending`/`claimed`.
  - **both empty:** healthy, **observed now**, with `idleWithEmptyQueues: true`;
  - **any waiting job, or a queue that can't be read:** stale, as before.
- **The effect:** the evidence floor stays fresh, so promotion is no longer skipped, and no stale anomaly is filed for
  an idle worker. `automationEvidence.js` is unchanged.
- **Tests:**
  - `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x node --test tests/embedHeartbeatIdle.test.mjs`:
    **6/6**. It covers a recent batch, asleep with empty queues, asleep with a job waiting, an unreadable queue, never
    ran, and the probe's statuses and errors, through `buildHealthSnapshot`;
  - `node tests/controlPlaneObservability.contract.mjs`: **20/20**.

**2. `add4631d8`: the uptime checker's `media-queue` target.**
- **What it checks:** `infra/vps/uptime-check.py` reads one SELECT through its `psql` helper: the oldest due time among
  media jobs `pending` (by `available_at`, so a backed-off retry isn't late) or `claimed` (by `claimed_at`), and
  embedding jobs `pending` (by `created_at`) or `locked` (by `locked_at`).
- **How it fails:**
  - **`backlog_stale`** past 600 s;
  - `database_unreachable` / `database_error` when the queue can't be read.
- **How it alerts:** it is recorded and alerted like the HTTP targets: the incident opens on the 2nd failure, and the
  same email goes out. Its email label is "Media screening queue (embed worker)".
- **Portal label:** "Media queue", in `roraArch/services/uptimeService.js`. The Uptime page renders the API's labels,
  so no portal rebuild is needed.
- **No migration:** the key fits migration 68's target pattern.
- **Proof on the live schema:** the query ran read-only and returned `0` (nothing waiting).
- **Tests:**
  - `python3 -I infra/vps/test_uptime_check.py`: **17/17**, 4 of them new. The file's `unittest.main()` guard moved to
    the end so the new class runs;
  - `npx vitest run tests/uptimeAdminRoute2219z.test.mjs`: **5/5** (the target list now has five entries).
- **Ships with** the next API release plus a `vps-uptime-install`.

## Unresolved

- **Tech and Car are invite-only.** Joining them needs one of three:
  - an invite to 30;
  - the owner making them public;
  - or another public Verse for 30 to join.

  The coordinator asks the owner.
- **The two old Look Into DMs and the muted group remain** (P8, P9, as planned).
- **The legacy `notifications` table:** 8 unseen rows are left. The app's inbox doesn't read it.
- **The friend request reads "unavailable"** (P11, see "Still odd" 3). Not investigated further.
- **Shipping the follow-ups:** they need the next API release plus `vps-uptime-install`.
