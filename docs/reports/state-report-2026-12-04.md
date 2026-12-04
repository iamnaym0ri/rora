# Rora state report: production aggregates (read-only), cutoff 2026-12-03 UTC

**Request:** #2952 (owner, 4 Dec). **Data:** production Postgres on the data VPS, read through Tailscale. Every query
ran inside `set default_transaction_read_only = on; begin transaction read only; … rollback;`. There were no writes
or DDL: the database itself refused a `CREATE TEMP TABLE` that I tried while exploring. Also read: the API's
Railway logs (retained window only), the Vercel team record (plan) and the repository.
**Queries:** `docs/reports/state-report-2026-12-04.sql`, with every query and nothing identifying. A shared CTE
classifies accounts.

**Output contains:** counts only. No user ids except test accounts 28 and 30, which appear only in the class rule.
No emails, usernames, names, Verse names or message text.

## Legend

| | |
|---|---|
| **Periods** (UTC, inclusive) | D = Dec 3 (previous: Dp = Dec 2). W0 = Nov 27–Dec 3, Wp = Nov 20–26. M0 = Nov 6–Dec 3, Mp = Oct 9–Nov 5. |
| **Marks** | **M** = measured, **E** = estimated (method given), **U** = unavailable (unknown is not zero). |
| **Tables** | The marks are in the "Mark" column or after a number. A metric with no events in a period is a measured 0. |

## Data starts and resets (read before any trend)

- **Account dates were reset on 2026-03-25.**
  - 22 of the 45 accounts carry `created_at` = 2026-03-25.
  - 2 of those signed in *before* that date (`last_login_at` < `created_at`).
  - So real registration dates before 2026-03-26 are **unknown**. The cohorts in §4 start on 2026-03-26.
- **Content and telemetry are older than the account reset:**
  - posts from 2025-12-07, replies from 2025-12-16, likes from 2025-12-20;
  - follows from 2025-11-23;
  - DMs from 2026-01-15 and channel messages from 2026-01-16;
  - feed events from 2026-01-28, Verse hub events from 2026-03-07, Verse entry events from 2026-03-10.
  - The telemetry "14-day" cleanup is not pruning them: they reach back to March.
- **Registration and deletion ledger** (`platform_account_ledger_daily`): reliable from 2026-09-13 17:45 UTC, with an
  opening total of 40. It counts accounts that were later deleted, which `rora.created_at` cannot.
- **Device sign-ins** (`account_device_links`): only from 2026-11-20, when the feature shipped.
- **`rora.last_login_at`:** keeps only the last sign-in per account.
- **App-open time** (`account_usage_days`): the table exists but is **empty**, so time-in-app is **U**.
- **Logs:** the API's Railway logs keep about **7 days** (none for Nov 26, present from Nov 27). Log-based numbers
  cover **W0 only**; D is inside it. They are **U** for Wp, M0 and Mp.
- **Web platform and user agents:** not stored in the database. Sessions are encrypted at rest, and requests carry no
  account.

## Classes (counts per class only)

The rules run in order; the first match wins.

| Class | Rule | Accounts at cutoff | After cutoff (Dec 4) |
|---|---|---|---|
| team | The official account (username `rora`, `usernamePolicy.OFFICIAL_USERNAME`). Accounts that share a sign-in device or a push installation with it (the founder's phone). The owner's account in the owner-agreed test-DM thread with 28 (release 2.2.19z). | **3** | 0 |
| test | Accounts 28 and 30 (the reviewer demo). Usernames or names matching `e2e/test/fixture/harness/smoke/probe`. | **5** | 0 |
| bot/system | `role` other than `user`. Every account has `role = user`, and no bot accounts exist. | **0** | 0 |
| real | Everyone else | **36** | 1 |
| **Total** | | **44** | 1 |

- **Automated content:** 4,968 of the official account's posts are seed-asset promotions written by the system
  (`metadata.seedAsset`/`seed`). They are never counted as user actions. §5 reports them separately as "automated
  seed".

## Headline

| | D | W0 | M0 | Mark |
|---|---|---|---|---|
| Real accounts (total at cutoff) | | | **36** | M |
| Real registrations | 0 | **2** | **2** | M |
| Real actives (any user-initiated action) | **1** | **3** | **3** | M |
| Real "engaged" actives (posted, replied, liked, saved, messaged, joined, followed, called, created) | 0 | **0** | **0** | M |
| API 5xx responses (retained logs) | 0 | 0 | U | M |
| Real actives with ≥ 2 active days | | 0 of 3 | 0 of 3 | M |
| Closed weekly cohorts with any D1, D7 or week-4 return | | | **0 of 9** | M |
| Verses with any real action | | 0 | 0 | M |
| Waitlist sign-ups | 0 | 0 | 0 | M |
| Revenue (payments, IAP, subscriptions) | | | **0** (no code or tables) | M |

**Reading:** nearly all of Rora's activity comes from the team and test accounts:

- 132 of 149 user-written posts in M0 are the team's;
- 37 of the 66 M0 DMs are test accounts', 29 the team's and 0 real.

Real accounts in M0 are 2 new sign-ups and 1 returning account. Their recorded actions are feed views, Verse opens
and device sign-ins. No real account posted, replied, liked, saved, messaged, joined, followed or called in M0.

## 1. Accounts

**Totals by class:** see Classes above (M).

**Registrations per period** (`rora.created_at`; accounts that still exist):

| Period | Real | Team | Test | Bot | Ledger: all registrations (incl. later deleted) | Ledger: deletions |
|---|---|---|---|---|---|---|
| D | 0 | 0 | 0 | 0 | 0 | 0 |
| Dp | 0 | 0 | 0 | 0 | 0 | 0 |
| W0 | 2 | 0 | 0 | 0 | 2 | 0 |
| Wp | 0 | 0 | 0 | 0 | 0 | 0 |
| M0 | 2 | 2 | 0 | 0 | 7 | 7 |
| Mp | 1 | 0 | 0 | 0 | 1 | 0 |

All M. M0's ledger shows 7 registrations against 4 surviving accounts, so 3 accounts registered in M0 were deleted
by the cutoff. Their class is unknown (the account rows are purged).

**Sign-up method** (`rora.created_via`, real accounts; M):

| Method | Real, all at cutoff | M0 | Mp |
|---|---|---|---|
| password | 25 | 1 | 0 |
| discord | 7 | 0 | 0 |
| apple | 1 | 0 | 1 |
| google | 1 | 1 | 0 |
| unknown (null, before the reset) | 2 | 0 | 0 |

- Linked OAuth identities (M): real accounts have discord 7, google 2 and apple 1. Non-real accounts have google 2
  and apple 1.
- **Country: U.** It is not stored. The region gate reads `cf-ipcountry` per request and never saves it.

**Deleted or pending deletion** (M):

- 7 deletion requests, all **purged**, requested 2026-09-23 to 2026-11-15. 5 were requested in M0 and 0 in W0.
- 7 erasures completed in the erasure ledger (2026-11-06 to 11-15).
- **0 pending**; 0 deactivation requests.

## 2. Active accounts

**Definition:** a real account is active on a UTC day if it did ≥ 1 of the following, recorded server-side:

| Kind | Tables / events counted |
|---|---|
| post | `rora_posts`, excluding automated seed promotions |
| reply | `rora_comments` |
| edit | `edited_at` on `rora_comments`, `dm_messages`, `main_messages`, `verse_chat_messages` (posts have no edit timestamp) |
| like / star | `rora_post_likes`, `profile_verse_likes`, `verse_likes` (the UI has no separate "star" table) |
| share | `rora_post_shares` |
| view | `rora_post_views` (first view of a post) |
| save | `saved_content` |
| DM | `dm_messages` (Verse DMs, sender sub-account → account), `main_messages` (Main DMs) |
| channel message | `verse_chat_messages` |
| prompt response | `verse_prompt_responses` |
| join | `verse_memberships` (non-automatic, see §3), `verse_join_requests` |
| follow | `friends` |
| Verse created | `verses.owner_user_id` + `created_at` |
| call | `call_participants.joined_at`, `call_sessions` (started) |
| login | `account_device_links.linked_at` (sign-in on a device, since Nov 20), `rora.last_login_at` (last only) |
| report / support | `content_reports`, `verse_moderation_reports`, `feedback_submissions`, `bug_reports` |
| open (telemetry) | `user_verse_activity_events` (enter_verse, visit, action); `verse_hub_events` (enter, like, unlike, create, click, dismiss, join, leave) |
| feed (telemetry) | `verse_feed_events` (view, open, explore_pick, like, search_submit, save, hide, comment) |

- **Not counted** (passive or derived):
  - `dwell_ping`, `dwell` and `impression` events;
  - `friend_activity_events`, a fan-out copy of a friend's entries;
  - session heartbeats.
- **"Engaged"** = post, reply, edit, like, share, save, DM, channel message, prompt response, join, follow, Verse
  created or call.

**Unique real actives (M):**

| Period | Active (any) | Engaged | New (registered in period) | Returning | Previous period | Active | Engaged |
|---|---|---|---|---|---|---|---|
| D | **1** | 0 | 0 | 1 | Dp | 0 | 0 |
| W0 | **3** | 0 | 2 | 1 | Wp | 0 | 0 |
| M0 | **3** | 0 | 2 | 1 | Mp | 1 | 1 |

- What the 3 real M0 actives did:
  - 35 feed events (W0, all feed views);
  - 3 device sign-ins;
  - 1 Verse entry and 1 hub event.
- For context, team actives were D 1, W0 2, Wp 3, M0 3 and Mp 1. Test actives were D 1, W0 3, Wp 2, M0 3 and Mp 2.
- **Multi-day share (M):** W0 0 of 3, M0 0 of 3 (Mp 0 of 1). No real account was active on 2 different days.

**Platform** (M for the app signals; web is **U**). The signals are push installations (`ios`/`android`) and store
age signals (Apple Declared Age Range, Google Play Age Signals). User agents are not stored per account.

| Period | Real actives | iOS app seen | Android app seen | No app signal (web or unknown) |
|---|---|---|---|---|
| D | 1 | 0 | 1 | 0 |
| W0 | 3 | 1 | 2 | 0 |
| M0 | 3 | 1 | 2 | 0 |
| Mp | 1 | 0 | 0 | 1 |

**Real activity by month, all time** (M; context for the reset and for §4):

| Month | 2025-11 | 2025-12 | 2026-01 | 2026-02 | 2026-03 | 2026-04 | 2026-05 | 2026-06 | 2026-07 | 2026-08 | 2026-09 | 2026-10 | 2026-11 | 2026-12 (1–3) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Real accounts active | 1 | 1 | 0 | 0 | **17** | 3 | 2 | 6 | 0 | 1 | 2 | 0 | 2 | 2 |
| of which engaged | 1 | 1 | 0 | 0 | 12 | 3 | 2 | 4 | 0 | 1 | 2 | 0 | 1 | 0 |

**Cross-check:** the platform's own rollup, `platform_activity_daily`. It counts all classes, from live sessions plus
telemetry, and records nothing per account.

- Dec 3: 4 active, 7-day 6, 30-day 10, total accounts 44.
- My all-class count for D is 3 (1 real, 1 team, 1 test). The rollup also counts sessions that were merely live.

## 3. Onboarding (real registrations)

**Rules:**

- **Automatic joins exist:**
  - 35 owner memberships are created with their Verse;
  - 28 memberships were made in a predefined Verse less than 2 minutes after sign-up (the default Aesthetics Verse
    at sign-up).
  - Both are excluded. 18 other joins count.
- **Profile completed:** a custom bio or a custom profile picture on the account profile. Custom means not the value
  shared by most accounts: the default bio is shared by 41 of 45, and the default picture is the most common URL
  or one marked default.
- **Meaningful action within 7 days:** a post, reply, save, message (DM or channel) or call within 7 days of
  registration.

| Cohort | Registered | Profile completed | Joined ≥ 1 Verse (non-automatic) | Meaningful action ≤ 7 days | Mark |
|---|---|---|---|---|---|
| M0 | 2 | 1 | 0 | 0 (both 7-day windows still open at the cutoff) | M |
| Mp | 1 | 0 | 0 | 0 | M |

**Biggest drop:** registration → any join or contribution. No real registrant in M0 or Mp joined a Verse beyond the
automatic one, or made a meaningful action. Profile completion is 1 of 3.

## 4. Retention (weekly sign-up cohorts, real accounts)

- **Cohorts:** weeks end on Thursday, like W0. Registrations from 2026-03-26 to 12-03; the reset-dated accounts are
  excluded.
- **Measures:** D1 = active on C+1, D7 = active on C+7, Week-4 = active on any of C+21..C+27, using the §2 active
  definition.

| Cohort week (start) | n | D1 | D7 | Week-4 |
|---|---|---|---|---|
| 2026-03-20 | 1 | 0 (0%) | 0 (0%) | 0 (0%) |
| 2026-03-27 | 3 | 0 (0%) | 0 (0%) | 0 (0%) |
| 2026-04-03 | 3 | 0 (0%) | 0 (0%) | 0 (0%) |
| 2026-04-10 | 3 | 0 (0%) | 0 (0%) | 0 (0%) |
| 2026-04-17 | 1 | 0 (0%) | 0 (0%) | 0 (0%) |
| 2026-05-22 | 1 | 0 (0%) | 0 (0%) | 0 (0%) |
| 2026-06-12 | 2 | 0 (0%) | 0 (0%) | 0 (0%) |
| 2026-09-11 | 1 | 0 (0%) | 0 (0%) | 0 (0%) |
| 2026-10-30 | 1 | 0 (0%) | 0 (0%) | 0 (0%) |
| 2026-11-27 | 2 | pending | pending | pending |

- All rows are M; weeks with no sign-ups are omitted.
- The 2026-11-27 cohort is pending: D1 for a Dec 3 sign-up ends Dec 4, D7 and week-4 later.
- **Small numbers:** 16 people in closed cohorts.
- **Retention by source:** the only source stored is the sign-up method, and every method's closed cohorts are 0%.

## 5. Verses

**Total: 114** (M):

| Status | Count | Team | Test | Real | Predefined (system) | No owner (owner purged or never set) |
|---|---|---|---|---|---|---|
| live (`active`) | 36 | 21 | 5 | 2 | 4 | 4 |
| archived | 71 | 1 | 1 | 0 | 0 | 69 |
| deleted (`discarded`) | 7 | 6 | 1 | 0 | 0 | 0 |

- Created by team: 28. By others: 9 (test 7, real 2). No owner: 73, plus 4 predefined.
- Hard-deleted Verses leave no row, so they are **U**.

**By type** (`builder_config.recipe`; M):

| Type | Live | Archived | Deleted | Total |
|---|---|---|---|---|
| Reader | 11 | 23 | 1 | 35 |
| Channel Hub | 6 | 24 | 1 | 31 |
| Showcase | 10 | 16 | 5 | 31 |
| Aesthetic club (no recipe) | 5 | 1 | 0 | 6 |
| Open Hours | 0 | 4 | 0 | 4 |
| Predefined (Aesthetics, Anime, Car, Tech) | 4 | 0 | 0 | 4 |
| Collection Atlas / Discovery Loop / Hearth | 0 | 1 each | 0 | 3 |

**Reach** (M). Verse-attributed actions are posts, replies, likes and first views via the post's Verse, saves via the
source Verse, channel messages via room or channel, prompt responses, Verse likes and non-automatic joins.

- Verses with ≥ 1 non-team action: W0 **2**, M0 **6**. All of those actions came from test accounts.
- Verses with ≥ 1 real action: W0 **0**, M0 **0**.
- Verses with ≥ 5 real members active in M0: **0**.
  - It is 0 both for members active anywhere and for members active inside that Verse.
  - The largest real membership is 23, in the predefined Aesthetics Verse, through automatic sign-up joins.

**Activity totals per period** (M; the team share in brackets; real accounts shown where non-zero):

| Metric | D | W0 | Wp | M0 | Mp |
|---|---|---|---|---|---|
| Posts (user-written) | 0 | 0 | 0 | 149 (team 132 = 89%) | 0 |
| Posts (automated seed, official account) | 20 | 140 | 145 | 1,940 | 0 |
| Replies | 0 | 0 | 8 (team 6) | 10 (team 7) | 15 (team 0) |
| Saves | 0 | 0 | 2 (team 1) | 4 (team 3) | 1 (team 0) |
| Likes / stars | 0 | 1 (team 1) | 16 (team 13) | 34 (team 21 = 62%) | 8 (team 0, real 1) |
| Views (first post views) | 0 | 2 (team 1) | 44 (team 30) | 98 (team 77 = 79%) | 1 (team 1) |
| Feed views (events) | 0 | 42 (team 0, real 35) | 231 (team 88) | 1,365 (team 191 = 14%, real 35) | 696 (team 0) |
| DMs (Verse + Main) | 0 | 0 | 53 (team 25) | 66 (team 29 = 44%) | 31 (team 2) |
| Channel messages | 0 | 0 | 0 | 13 (team 13 = 100%) | 0 |
| Calls started / answered | 0 / 0 | 2 / 2 (team) | 10 / 5 (team 5) | 40 / 29 (team 8) | 3 / 0 (team 0) |
| Call participant-minutes | 0 | 2.7 (team 1.7) | 8.4 (team 3.6) | 135.1 (team 5.7) | 7.1 (team 0) |

- Every activity not shown as team or real came from the test accounts.

**Top-5 Verses by M0 Verse-attributed actions** (anonymous; seed posts excluded; M):

| Label | Type | Status | Owner class | Real members | M0 actions | Share M0 | Share W0 | Share Mp |
|---|---|---|---|---|---|---|---|---|
| V1 | Showcase | live | team | 0 | 47 | 15.3% | 0% | 0% |
| V2 | Predefined (Aesthetics) | live | system | 23 | 32 | 10.4% | 75.0% | 92.3% |
| V3 | Showcase | live | team | 0 | 32 | 10.4% | 0% | 0% |
| V4 | Showcase | live | team | 0 | 31 | 10.1% | 0% | 0% |
| V5 | Showcase | live | team | 0 | 25 | 8.1% | 0% | 0% |

**Top-5 combined share of Verse-attributed actions:**

| Period | Verse actions | Top-5 share |
|---|---|---|
| D | 1 | 0% |
| W0 | 4 | 75.0% |
| Wp | 70 | 55.7% |
| M0 | 307 | 54.4% |
| Mp | 26 | 92.3% |

## 6. Arrival

| Source | D | W0 | Wp | M0 | Mp | Mark |
|---|---|---|---|---|---|---|
| Waitlist sign-ups (`waitlist_signups`) | 0 | 0 | 0 | 0 | 0 | M (24 all time, 2026-03-17..05-25) |
| Verse invites created | 0 | 0 | 2 | 4 | 0 | M |
| Verse invite uses | | | | | | U per period: one cumulative `use_count` (1 all time) |
| Referral codes / conversions | 0 | 0 | 0 | 0 | 0 | M (0 all time) |
| Short-link previews fetched by link crawlers (API `/s/…`) | in W0 | 2 (1 post, 1 profile) | U | U | U | M from API logs (retained window only) |
| Short-link taps by people (`post.`, `invite.`, `profile.`) | U | U | U | U | U | U. The website redirects them and they never reach the API. Vercel request logs are not retained on Hobby. |
| OAuth sign-ups (real) | 0 | 1 google | 0 | 1 google | 1 apple | M |

- **Attribution: none stored.** There are no utm, referrer, campaign or install-source columns.
- `waitlist_signups.source` is the constant `waitlist`.
- So retention by source is limited to the sign-up method (§4).

## 7. Quality

**From the API's Railway logs** (W0 only, retained from **2026-11-27 01:39 UTC**, so W0's first 1.6 hours are
missing; M for the retained span):

| API requests | W0 | D (Dec 3) |
|---|---|---|
| Total | 28,713 | 4,539 |
| **5xx** | **0** | **0** |
| 4xx / 3xx | 942 / 652 | (not split by day) |

**Who made the W0 requests:** traffic share, not people, and team and test devices are included:

| Client | W0 requests | Share of W0 |
|---|---|---|
| Uptime monitor | 19,960 | 69.5% |
| iOS app | 3,759 | 13.1% |
| Android app | 3,273 | 11.4% |
| Desktop browser | 1,029 | 3.6% |
| Mobile browser | 160 | |
| Scripts / server | 328 | |
| Link crawlers | 110 | |
| Other | 94 | |

- On D, the non-monitor clients were: Android app 1,451, iOS app 143, mobile browser 27, desktop browser 11, other 23.
- Waitlist POSTs in W0: 2, both rejected as invalid (400). One was release z.16's own invalid-POST check.

**API app log levels, W0:** 151,699 info, 340 warn and **37 error**, in 9 distinct signatures.

**Top 5 error signatures (W0):**

| # | Signature | Count |
|---|---|---|
| 1 | Platform probe observation write failed | 16 |
| 2 | Essential maintenance needs retry | 9 |
| 3 | Platform probe latest-observation read failed | 4 |
| 4 | Failed to read Verses for support counts | 2 |
| 5 | Durable support policy read failed, using the emergency in-memory fallback | 2 |

**Notable warnings (W0):**

| Warning | Count | Note |
|---|---|---|
| Media cleanup retry required | 299 | the known 2.2.19z.14 false alarm, now at warn level |
| Link preview capture failed | 15 | |
| OAuth callback failed | 6 | |
| Variant Layer drift scan tick failed | 9 | |
| Call lifecycle maintenance pending retry | 3 | |

**Before W0:** error and 5xx counts are **U**. No older API logs are retained, and no error table in the database
holds them.

**Database signals:**

| Signal | D | W0 | Wp | M0 | Mp | Mark |
|---|---|---|---|---|---|---|
| Client error table (`platform_client_errors`) | 0 | 0 | 0 | 0 | 0 | M (empty: the collector has never recorded a row) |
| Push failures (failed / all deliveries) | 1 / 2 | 1 / 2 | 1 / 28 | 2 / 41 | 0 / 0 | M |
| User reports (`content_reports` + `verse_moderation_reports`) | 0 | 0 | 0 | 0 | 2 (spam) | M (3 all time, all spam) |
| Verse Logs post problems (`verse.post.refused`/`removed`/`failed`) | 0 | 0 | 0 | 0 | 0 | M (log exists since Nov 8) |
| Support submissions | 0 | 0 | 0 | 0 | 0 | M (6 all time, Mar–Apr) |
| Platform incidents declared | 0 | 0 | 1 high | 1 high | 1 critical | M |

- **Push failures:** `UNREGISTERED`, a stale token, on Dec 3; `BadEnvironmentKeyInToken` on Nov 24.
- **Platform incidents:**
  - Nov 2 (critical): 4 correlated anomalies across 4 systems.
  - Nov 26 (high): the storage health check was unavailable.
  - **Both are still in the `declared` state.**
- **Automated moderation** (`moderation_events`, M):
  - M0: 329 system clears, 9 auto-quarantines, 1 auto-removal, 1 manual clear and 1 manual removal;
  - W0: 3 system clears;
  - Mp: 60 system clears, 9 auto-quarantines, 1 auto-removal, 3 manual clears, 2 hides, 2 restores, and 2 user
    reports logged.
- **Support themes**, all time; all of it predates Mp:
  - feedback (2): ratings of Rora Main, one low and one high;
  - bugs (4): Main Overview broken (2), Main Messages broken (1), Main Messages slow (1).

## 8. Usage cost drivers

| Driver | D | W0 | Wp | M0 | Mp | Mark |
|---|---|---|---|---|---|---|
| Verse AI assemblies (recipe/structure/framing/overrides/name workloads) | 0 | 0 | 0 | 0 | 0 | M. The intelligence ledger records every workload since 2026-09-04, and no assembly has run. |
| AI runs (all workloads; all translation) | 0 | 0 | 1 | 55 (45 accepted, 4 rejected, 6 abandoned) | 4 | M |
| AI provider calls / retries | 0 / 0 | 0 / 0 | 4 / 0 | 153 / 0 | 7 / 0 | M (every call is attempt 1, so no retries are recorded) |
| AI tokens in / out | 0 | 0 | 8,260 / 1,138 | 265,674 / 52,326 | 4,991 / 912 | M |
| AI cost, priced (USD) | $0 | $0 | $0.17 | **$4.59** | $0.05 | M (0 calls left unpriced in these periods) |
| Call participant-minutes | 0 | 2.7 | 8.4 | 135.1 | 7.1 | M |
| SafeSearch image checks (Google Vision) | 0 | 3 | 16 | 280 | 38 | M |
| Video checks (Google Video Intelligence) | 0 | 0 | 2 | 2 | 2 | M |
| PhotoDNA + Arachnid Shield known-content checks | 0 | 393 | 0 | 393 | 0 | M (live from 2026-11-29; 393 of them are the first sweep over existing media) |
| Transactional emails | U | U | U | U | U | U. Sender mode is `resend`. Successful sends are not logged or stored on our side, so the Resend dashboard holds the count. |
| Push sends accepted by APNs/FCM | 1 | 1 | 12 | 19 | 0 | M (`push_deliveries` starts 2026-11-06) |
| Media stored (Supabase storage on the data VPS) | | +0.0004 GB | +0.0027 GB | +0.1025 GB | +0.0029 GB | M; **total now 0.234 GB** (rora-media 0.203 GB / 598 objects; resource-private 0.031; channel-hub 0.0005; photodna-runtime 0.0001) |

- **Vercel:** team plan **Hobby** (M). **Usage: U**, because the token can't read the usage endpoints (400/404).
  The rora project had 47 deployments since Nov 6, 41 of them production (M).
- **Railway API logs:** about 7 days are retained, which suggests the Hobby log window (E).

## 9. Revenue

**0, proven (M).**

- **Code:**
  - No payment or IAP SDK in any `package.json`: no Stripe, RevenueCat, in-app-purchase plugin, PayPal, Braintree,
    Paddle, Lemon Squeezy or Chargebee.
  - No StoreKit or Play Billing in the Android/iOS shells.
  - No server payment, receipt-verification or webhook code. The 6 word matches are false positives: palette
    "stripes", and one AI test prompt.
- **Data:** no payment, purchase, subscription, invoice, Stripe, entitlement, billing, IAP, order or checkout table.
  The only name match is Supabase's internal `realtime.subscription`.
- **Backers:** 1 account has a Kickstarter backer badge, claimed with a code (`backer_claim_mode = codes_only`). That
  pledge is off-platform: no money flows through Rora.

## Method notes

- **Estimates:** none in the headline. The log-retention window (about 7 days) is inferred from where the logs stop.
- **Unavailable:** country, web platform per account, time-in-app, per-period invite uses, short-link taps by people,
  transactional emails, Vercel usage, and logs before Nov 27.
- **Log method:** `railway logs … <deployment> --http/--json`, in 2-hour windows over the 3 API deployments live in
  W0. Counts only: user agents are reduced to a class, and IPs and request ids are never kept. Described at the end of
  the `.sql` file.
- **Ambiguity resolved by rule:** the owner's account was identified by the thread the 2.2.19z test DM went to, not by
  name. All 3 team accounts are listed only as counts.
