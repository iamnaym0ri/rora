---
doc_key: recursive_closure_report
title: Recursive Security Closure and Overlay Audit
date: 2026-08-21
status: complete
---

# Recursive Security Closure and Overlay Audit

## Disposition

The clause open since 7.1 is closed. A signed-in account with no relationship to
a Verse can no longer read its private channels, enumerate its invites, or read
a post marked private — each proven by attempting it as `authenticated`, not by
reading a catalog. **Five sweeps were run; rounds three, four and five are
structurally identical — the last of them taken after the final repair — which is
the evidence that recursion terminated rather than stopped.**

| Item | Status | Result |
|---|---|---|
| **L22** — eight `USING (true)` policies `TO authenticated` | **CLOSED** | All eight repaired or removed. `verse_invites` first |
| **L21** — `verse_chat_channels` 125 channels | **CLOSED** | 125 → 0 for a stranger; **11/11 and 7/7 still visible to the owner and the member** |
| **L20** — `verse_chat_rooms` ↔ `verse_chat_room_members` `42P17` | **CLOSED** | Recursion broken with two `SECURITY DEFINER` helpers. Both tables work for the first time |
| **L23** — the membership oracle | **CLOSED — the prior acceptance was wrong** | Every one of the five now refuses to answer about anyone but its caller |
| §4 — the overlay audit | **Delivered** | 194 rows verified; **35 still replace the panel on screen**. Nothing migrated, per instruction |

**Two migrations applied to production.** Witness counts identical across both.
`EXPOSED` stays 0, the freeze stays 8676/8676, and `npm run e2e:panel` is green
for all four actors **with the closure in place**.

**The instrument was wrong four times before it was right**, and three of those
were defects in this pass's own new probe. §F2.

---

## A — Recon

### A1. The consumer position, and where the brief is wrong

§3.2 anticipated that these tables have "**real browser consumers**" and that
tightening them could "break the feed, profiles, presence and messaging."
**Measured, it is not so, and the reason is structural.**

`rora-frontend` holds exactly one Supabase client
(`src/main/lib/supabaseClient.js`) with three importers, and **not one of them
issues a PostgREST read.** All three open realtime channels only:

| Consumer | What it binds | Auth it uses |
|---|---|---|
| `realtimeProfileAdapter` | `postgres_changes` on `friend_activity_events`, `connector_activity`, `user_verse_activity_events` | the **anon** key |
| `messages/realtimeAdapter` | `postgres_changes` on `main_messages` / `dm_messages`, filtered by `thread_id` | `supabase.realtime.setAuth(token)` — **authenticated** |
| `verseConfigInvalidationAdapter` | a `broadcast` channel | anon |

**Where an `authenticated` JWT comes from at all** is the fact the brief does not
have and everything else turns on. `auth.users` is **empty** — Supabase Auth has
never issued a token here. The only `authenticated` JWT in this system is minted
by the product itself: `roraArch/services/realtimeTokenService.js` signs a
10-minute HS256 token carrying `role: authenticated` and `app_user_id`, handed to
any logged-in account at `GET /rora/main/realtime/token`. That is the stranger
who signs up, and it is a supported product endpoint.

Supabase Auth **signup is also enabled** on the project (`disable_signup: false`,
email provider on, anonymous sign-in off, confirmation required), so a second
kind of `authenticated` caller is reachable: one holding a stock token with **no
`app_user_id` claim**, for whom `get_app_user_id()` is NULL. Both were swept
separately, because a policy can behave differently against NULL than against a
number — and on `verse_invites` it made no difference at all: **16 of 16 tokens
were readable either way.**

Every backend consumer connects as `service_role` (`shared/db.js`) or `postgres`
(`DATABASE_URL`); both are `BYPASSRLS`. **No table repaired below is in
`supabase_realtime`**, so no live subscription was dropped.

### A2. Per object

| Table | Rows | Browser reach | Realtime | Correct predicate, and how it was chosen |
|---|---:|---|---|---|
| `verse_invites` | 16 | none | no | **Owner of the Verse.** Three owner-scoped policies already existed and were correct; the `USING(true)` one was simply removed |
| `verse_chat_channels` | 125 | none | no | Owner **or** active member, via `is_active_verse_member()` |
| `rora_posts` | 2942 | none | no | `visibility = 'public' OR user_id = me`. **Both literals occur** — public 2928, private 14 |
| `rora_comments` | 62 | none | no | Own row, or a row on a post you can already see |
| `rora_post_likes` / `rora_post_shares` | 102 / 7 | none | no | Same shape |
| `user_presence` | 39 | none | no | Self or friend — see below |
| `verse_chat_presence` | 82 | none | no | **Not expressible.** Policy removed; see §D |
| `user_profiles` | 40 | none | no | Rows stay readable; **`privacy_settings` is revoked at the column** |
| `verse_chat_rooms` / `_room_members` | 94 / 1 | none | no | Recursion broken; owner and active room member |

### A3. The data decided three of these, not the logic

§3.3 says check the live distribution, because L21's whole failure was a
predicate comparing against a value no row carried. Doing it changed three
answers:

- **`verse_memberships.role` is `owner` 56 / `member` 41 / `mod` 0.** The F3
  recon suggested the repaired channel policy might need a `mod` role branch.
  **Writing it would have created a second L21** — a careful-looking test against
  a literal that occurs zero times. There is no `mod` branch anywhere in the
  artifact. (`read_policy IN ('members','mod')` is safe and is used, because that
  is a *channel* attribute and both values do occur: 123 and 2.)
- **`online_status_visibility` is `friends` for 40 of 40 profiles.** Presence
  looked like the open product question §3.5 warns about. It is not: the product
  already made the decision, stored it, and RLS ignored it. Honouring it is
  enforcement, not a new decision.
- **`banner_visibility` and `background_visibility` are `public` for 40 of 40.**
  The same evidence that closes presence says to *leave the profile rows
  readable*. Making `user_profiles` self-only would have broken every profile
  page to fix a leak that lives in one column.

---

## B — Closure, round by round

**Four rounds. The number is a finding: the second repair exists only because
the first one's sweep went looking again.**

### Round 1 — 43 open across 23 relations

The sweep attempts every verb as every actor against **all 144 relations**, not
only those still carrying a grant. Against the brief's known list of nine it
found **fourteen more**, of which **all fourteen turned out to be correct** —
own-row or by-design-public predicates that a reader skimming "OPEN" would have
filed as leaks. Distinguishing them is what §A3 is for.

Confirmed by attempt, exactly as recorded: `verse_invites` 16/16,
`rora_posts` 2942/2942, `user_profiles` 40/40, `rora_comments` 62/62,
`rora_post_likes` 102/102, `rora_post_shares` 7/7, `user_presence` 39/39,
`verse_chat_presence` 82/82, `verse_chat_channels` 125/125 to **all three**
actors including `anon`.

**Round 1 also found a defect in the probe before it found anything else** —
§F2.1.

**Closed:** `2026-08-21_authenticated_side_closure.sql`
(sha256 `463acbd519d8aaea0defaaf77a735b236c054670ccfb5d17a7ea6d401ad46960`),
nine objects, applied with identical witness counts on all eleven tables.

### Round 2 — 36 open across 20 relations, and the instrument refused to report

The first thing round 2 did was **stop**:

```
✗ sees a KNOWN-OPEN object — verse_chat_channels / anon / SELECT — 0/125 rows visible
TOOL FAILED VERIFICATION — results withheld.
```

The probe's known-open anchor was the object round 1 had just closed, so the
probe could no longer prove it was working and declined to produce numbers. The
anchor was moved to something **open by design and expected to stay so** (the
2928 public posts), and the old anchor was kept as a permanent *closed* case, so
the L21 repair is now re-proven on every future run.

### Round 3 — the probe was upgraded twice, and the count went UP

Round 2's own output exposed two blind spots in the instrument (§F2.3, §F2.4).
Fixing them raised the count from 36 to **65 across the same 20 relations** —
entirely new *questions*, not new *holes*. Nothing regressed; the diff is exactly
the new `SELECT*` verb plus own-row writes that the old probe could not see.

### Round 4 — identical to round 3

Not one finding differs. **`GONE since round 2: (none)` and every `NEW` entry is
accounted for by the two probe upgrades.** Every remaining OPEN is a
correctly-scoped own-row read or a by-design-public one.

### Round 5 — after the function repair, still identical

Rounds 1–4 all preceded the oracle closure, so a fifth was required before any
claim of termination could be made. **65 open across the same 20 relations, the
same actors and the same verbs.** The only diff is arithmetic — `rora_posts`
2942 → 2964 and `verse_seed_assets` 2980 → 3000 — ordinary production traffic
while the pass ran. Nothing opened; nothing repaired regressed.

That drift is small and it mattered: it exposed the same defect in **this pass's
own verifier** that §G6 reports in `harden:verify`. `closure:verify` had frozen
"still reads every public post (2928)" into its source, and 2928 stopped being
true within the session. Every expected number now measures the truth as
`postgres` first and compares the attempt against it — `2950 of 2950 live`.

### The round the brief did not ask for — functions

§3.5 says recurse into the same class, and the same class is not only tables:
the hardening pass's worst finding (§H7) was a *function*. So the sweep was
extended to all 243 functions in `public`.

**45 are `SECURITY DEFINER`; only six are reachable by an API role** — the four
the hardening pass retained plus **two this pass had introduced hours earlier**
while breaking L20's recursion. Every one of the six was an oracle, and two of
them were mine.

**Closed:** `2026-08-21_rls_helper_caller_context.sql`
(sha256 `d8c80fc84c58df5955790a55465295aa0cc2bdaf8264b475cd5ceb44988040a3`).

---

## C — Proofs

Every line below is an **attempt as the role in question**, run against
production after the artifact was applied. None is a catalog read.

### C1. The exit test, clause by clause

```
✓ outsider cannot enumerate a single invite token                     — 0    (was 16)
✓ outsider sees no channel at all                                     — 0    (was 125)
✓ outsider cannot read a post marked private                          — 0    (of 14)
✓ verse_chat_presence is refused to everyone but service_role         — 0    (was 82)
✓ privacy_settings is refused at the column                           — 42501
```

### C2. The product still works — the half that matters more

A policy that refuses everyone is the *other* way to fail, and it is how L20
happened. Every predicate was proven to still **admit** the right person:

```
✓ OWNER 50 still sees every channel of a Verse it owns (verse 233)    — 11 of 11
✓ MEMBER 50 still sees every channel of a Verse it joined (verse 151) — 7 of 7
✓ outsider still reads every public post                              — 2928
✓ a user with friends still sees their friends' presence              — 1
✓ …and NOT a stranger's presence                                      — 0
✓ …while the profile itself still loads                               — 40
✓ verse_chat_rooms ADMITS the room's active member (L20 fixed, not silenced) — 1
✓ verse_sub_accounts still resolves for a real account                — 30
```

### C3. The nested sub-select, tested by making it matter

Three repaired policies rest on one assumption: that a table referenced inside a
policy body is itself RLS-filtered, so `EXISTS (SELECT 1 FROM rora_posts p WHERE
p.id = post_id)` means *a post I am allowed to see*. **Today's data cannot test
it** — zero comments, likes or shares hang off the 14 private posts, so the
counts are unchanged either way and a passing run would have proved nothing.

So the assumption was made to matter, inside a rolled-back transaction:

```
chosen post 63, author 54, 4 likes
  likes visible to outsider 217 while the post is PUBLIC   -> 4
  -- post flipped to visibility='private' --
  the post itself, to outsider 217                         -> 0
  likes visible to outsider 217 while the post is PRIVATE  -> 0
  likes visible to its AUTHOR 54                           -> 4
ROLLED BACK
```

The nesting is real and it bites.

### C4. The oracle, before and after

```
BEFORE, as anon:  is_active_verse_member(234, 28)  -> true
                  is_active_verse_member(234, 217) -> false
AFTER,  as anon:  is_active_verse_member(234, 28)  -> false
                  is_active_chat_room_member(37,28)-> false
                  owns_verse_of_chat_room(37,28)   -> false
                  shares_active_user_created_verse -> false
                  has_active_subaccount_for_versetype -> false
                  get_app_user_id()  — unchanged, reports the CALLER only
```

An anonymous browser could walk the user-id space one call at a time and
reconstruct the membership graph of every private Verse. It cannot now.

### C5. Through the product, with a real session

`npm run e2e:panel` — **62 checks, ALL ACTORS PASSED**, run *after* both
migrations:

```
owner 9 · ordinary-member 10 · outsider 7 · custom-role-member 19
panel-surface 6 · security-regression 2 · setup 9
✓ verse hydration still works after the RLS repair — HTTP 200
✓ the account's own profile still works after the RLS repair — HTTP 200
```

Both production writes it makes (`verses.governance.roles`,
`verse_memberships.metadata.custom_role`) were added and **removed**, byte-verified.

---

## D — Stopped, and why

### D1. Needs a product decision

1. **Anonymous listing of channels in a *public* Verse.** The repaired policy
   admits owner and active member. Seven channels in six active public Verses are
   now invisible to a logged-out visitor. That is a widening, so its absence is
   safe — but whether channel *existence* is public is the owner's call.
2. **`unlisted` (L3).** 6 active `unlisted` Verses. An unlisted Verse is still
   labelled "Public" in Browse. Unchanged.
3. **Whether `user_profiles` rows should be enumerable at all.** They are, to any
   signed-in account. The product's stored preferences say the visible fields are
   public; nothing says the *list* should be.

### D2. Requires surface that does not exist

4. **`verse_chat_presence` cannot express its own correct rule.** The right
   predicate is "an active member of the Verse this presence belongs to", and the
   table has no `verse_id` — its columns are `verse_type, channel_key,
   subaccount_id, last_seen_at`. `verse_type` is the coordinate already recorded
   as ambiguous for self-verses. **The policy was removed rather than written
   wrongly**, leaving the table `service_role`-only. Restoring member-visible
   presence needs a `verse_id` column and a migration.

### D3. Different system

5. **Six messaging tables are mutually recursive** — `dm_members`, `dm_messages`,
   `dm_threads`, `main_message_participants`, `main_message_threads`,
   `main_messages` all return `42P17` to every `authenticated` caller. **L20 is
   three times wider than recorded, and nobody knew.** It fails closed, so it is
   not a leak — but `main_messages` and `dm_messages` are the two tables
   `messages/realtimeAdapter` binds `postgres_changes` to, using an
   `authenticated` token. **The DM and main-message realtime subscriptions are
   evaluating a policy that cannot return.** Repairing them widens access to
   private messages and belongs to the messaging system, not to a closure pass.
6. **Two policies have never worked, in the L21 shape.**
   `verse_chat_channel_reads.p_vccr_select_self` and
   `verse_setup_tasks.p_vst_select_self` compare `user_id` against the JWT's
   **`sub`** cast to `bigint`. A real product `sub` is a **UUIDv5 string**
   (`uuidv5('rora-user-' || id)`), so the policy raises `22P02` before it can
   admit or refuse; with no `sub` it falls back to `'0'` and matches nothing.
   Every sibling policy in the schema reads `app_user_id` via
   `get_app_user_id()`. Fixing them **widens** access, so it is reported.

### D4. Reported, not closed, because they are correct

`verse_seed_assets` (2814 approved+processed rows) and
`verse_seed_asset_features` are externally-licensed curated media with
attribution columns — public by design, and the policy correctly withholds the
105 rows in `review`, `blocked`, `queued` or `error`. `waitlist_signups` keeps
its intentional `anon` INSERT. `verses` shows exactly the 6 active public Verses.
`verse_boards` / `verse_board_items` show public boards. The remaining twelve are
strict own-row predicates.

---

## E — The overlay audit

**Audited, not migrated.** The owner asked whether the old overlays were removed
and whether execution now happens in the panel. **The record's numbers are
correct and the answer is: mostly, but not for 35 of 194 rows — and for those the
panel is not merely covered, it is gone.**

### E1. The structural fact that decides the whole question

**The Command Panel is itself a registered action sheet.** `SHEET_REGISTRY`
contains 21 entries and `commandPanel` is one of them; `actionSheetBlock.jsx`
hosts it and suppresses only its chrome (`componentOwnsChrome = sheet ===
"commandPanel"`) so the panel can draw its own.

So the panel and every other sheet occupy **the same single `overlayOverride`
slot**. Opening a sheet from inside the panel does not layer over it — it
**replaces** it. And the shells differ enough that this is obvious on screen:

| Surface | Shell |
|---|---|
| Command Panel | `min(92vw, 1380px)` × `min(88vh, 920px)`, class `v-overlay-panel--command-panel` |
| A typical sheet | `min(480px, 92vw)` × `fit-content`, generic title bar + `×` |

Closing that sheet calls `close()`, which emits **`CLOSE_OVERLAY`** — the whole
overlay closes. **No sheet returns to the panel.** Phase 8 §C1 already says so in
words that are easy to read past: *"existing destination takes over; **panel
leaves** after the typed result is known."*

**What is on screen, per destination shape:**

| Shape | Rows | On screen |
|---|---:|---|
| `embedded` | 82 | Inside the panel's own frame. Panel stays. **This is "in the panel" in both senses** |
| `sheet` | 35 | **Panel is replaced** by a smaller modal in the same slot. Closing returns to the Verse, not the panel |
| `runtime-dispatch` | 34 | Panel closes; the recipe runtime acts behind it |
| `focus-inline` | 18 | Panel closes; focus lands on a Verse element |
| `focus-inline + runtime-dispatch` | 10 | Both |
| `navigate` | 8 | Panel closes; route changes |
| `client-state` | 4 | Panel closes; another surface opens |
| `direct-api` | 3 | Panel stays; result reported in-panel |

### E2. The full sheet inventory

Twenty-one registered sheets. Seventeen are reached by a command; four are not.

| Sheet | Commands | Reached by | In-panel section covering the same ground |
|---|---:|---|---|
| `commandPanel` | 82 | the panel itself | — it *is* the panel |
| `reportTarget` | 5 | `moderation:report-*`, `reader:report-archive` | none |
| `verseStats` | 5 | `stats:*`, `reader:stats` | none — `analytics` is `supply: commands` |
| `designCustomize` | 4 | `design:customize`, `reader:design` | none — `design` is `supply: commands` |
| `auditHistory` | 3 | `audit:history` ×3 recipes | none |
| `invite` | 3 | `comms:invite` ×3 | Members section exists but does not invite |
| `memberList` | 3 | `comms:view-members` ×3 | **yes — `members` is `supply: embedded`** |
| `recipeDiagnostics` | 3 | `diagnostics:recipe` ×3 | **hosts Phase 7's own `HealthDiagnostics`** — see E4 |
| `moderationQueue` / `restrictedChannels` / `accessRequests` / `createChannel` / `createChatroom` / `editChannel` / `editChatroom` / `requestAccess` / `pinnedPanel` | 1 each | channel_hub owner + moderation rows | none |
| **`acceptSuggested`** | 0 | `CREATE_CHANNEL_FROM_SUGGESTED`, from a suggestion row | none |
| **`deferredFeature`** | 0 | `bottomTabsBlock` "Photos" tab | none |
| **`memberModeration`** | 0 | the account overlay's "Member tools" footer | none |
| **`supportStatus`** | 0 | three providers declare it — but see E3 | — |

**Why sheets exist at all is architectural, not accidental.** The panel contract
gives each section a `supply`: `embedded` sections are built in the panel body,
`commands` sections can only emit rows that hand off. Five of eleven sections are
`supply: 'commands'` — `analytics`, `support`, `moderation`, `design`,
`diagnostics` — so **every row in them must leave the panel by construction.**
That accounts for 22 of the 35; the other 13 are `members`, `recipe` and
`overview` rows in `channel_hub`.

### E3. What is dead, and one thing that is not

- **`supportStatus` is unreachable in every recipe today, by declaration.** All
  seven recipes set `support: false` with `sectionStates: { support:
  'not_applicable' }`, and the contract default is `false`. The three provider
  commands are gated on `capabilities.support !== false`, so `support:status`
  appears in no recipe and in none of the 194 frozen rows. This is the
  three-state rule working — **declared absent, not orphaned** — and it is why
  the freeze is right to omit it.
- **`deferredFeature` is NOT dead, and Phase 0a is wrong about it.** Phase 0a
  recorded it as "registered with an opener intent no command emits." True for
  commands — but `bottomTabsBlock.jsx` emits `OPEN_DEFERRED_FEATURE` from its
  "Photos" tab, `bottomTabs` is a registered block type in `blockPayload.js`, and
  `compiler.cjs:2978` emits a `bottomTabs` feature block. It is live UI.
- `acceptSuggested` and `memberModeration` are likewise reached from non-command
  UI, not from the catalogue.

**Nothing was deleted.** 7.2 §H6 established that a branch with no producer may
still be certified by frozen cases, and counting what depends on something comes
before removing it.

### E4. What was genuinely replaced

- **The member account overlay.** `OPEN_CHANNEL_HUB_ACCOUNT` no longer renders
  the account-card body inside the shared action sheet: *"the retired
  account-card body inside the shared action sheet is replaced, unconditionally
  and with no flag, by the canonical recipe-owned overlay."* It deliberately does
  **not** go through `overlayOverride`, precisely because that host stamps a
  second `role="dialog"`. The intent is the contract, so every historical entry
  point still works.
- **The member moderation placeholder.** `OPEN_MEMBER_MODERATION_SHEET` used to
  be a deferred-feature placeholder and is now a real surface backed by
  `POST /verses/:id/members/:subAccId/moderate`.
- **`members:moderate` / `members:open-directory` / `members:report`** now carry
  `destinationSheets: ["commandPanel"]` — they resolve **in** the panel. The
  `memberModeration` sheet survives only for the non-command account-overlay path.
- **Diagnostics was rebuilt but did not move.** Phase 7's `HealthDiagnostics`
  lives in `commandPanelDiagnostics.jsx` — and its only production importer is
  `actionSheetBlock.jsx:45`, rendering it inside **`RecipeDiagnosticsSheet`**
  (line 1955). The Diagnostics work is new; the surface it happens on is still a
  sheet that replaces the panel.

### E5. The honest recommendation, costed

**Do not move all 35.** Move six; leave the rest.

- **Trivial (6 rows, ~1 section).** `memberList` (3 rows) is pure read and the
  `members` section is already `supply: embedded` and already renders a roster —
  this is the clearest duplicate surface in the inventory. `pinnedPanel` (1) and
  `requestAccess` (1) are small and read-mostly. `accessRequests` (1) is a list
  with two actions.
- **Needs a section that does not exist (22 rows).** Everything in `analytics`,
  `support`, `moderation`, `design` and `diagnostics` is `supply: 'commands'` by
  contract. Moving them in-panel is not a UI change — it is changing five
  sections from `commands` to `embedded`, which means new embedded builders, new
  contract validation, and new frozen cases for all seven recipes. This is the
  bulk of the cost and it is a Phase-sized job, not a cleanup.
- **Carries its own state (7 rows).** `createChannel`, `editChannel`,
  `createChatroom`, `editChatroom` and `invite` are forms with drafts, validation
  and follow-up intents (`completeSetupTask`). In-panel they would need the panel
  to hold unsaved state across section changes, which it does not today.
- **Would fight the panel's own modality (all 35).** The panel is already
  `role="dialog"`, and the confirmation work is the precedent: it took a
  `role="alertdialog"` with **no** `aria-modal`, modality synthesised by marking
  siblings `inert`, and a **document-capture** Escape listener with
  `stopImmediatePropagation()` to beat three competing handlers — one of them
  `Verse.jsx`'s own window keydown. A sheet nested inside the panel inherits all
  of that.

**The cheapest honest improvement is not migration at all.** Closing a sheet
emits `CLOSE_OVERLAY`, so a member who opens "View members" from the panel is
returned to the Verse rather than to the panel they were working in. Restoring
the panel on sheet close would make 35 rows *feel* in-panel for a fraction of the
cost of making them so.

---

## F — Verification

| §6 requirement | Status |
|---|---|
| Every closed object proven by attempting, as the role in question | **Done** — §C1, §C2, §C4 |
| The product still works, per table, through a real path with a real session | **Done** — `e2e:panel` 62 checks green **after** both migrations |
| Witness counts before and after, per table | **Done** — 11 tables + 5 tables, all identical |
| The sweep repeated until clean, each round recorded | **Done** — §B. Rounds 3, 4 and 5 identical; round 5 taken after the final repair |
| `auditPublicSchemaExposure.mjs` re-run, CI gate still passing | **Done** — `EXPOSED 0`, exit 0. `POLICY_GATED` 67→66, `SERVICE_ONLY` 76→77 (`verse_chat_presence` moved) |
| Freeze diffs, justified | **None needed — 8676/8676 green** |
| Prior-phase suites run and reported | **Done** — §F1 |

### F1. Suites

| Suite | Result |
|---|---|
| Phase 0a freeze | **8676/8676** |
| Phase 2 / 3 / 4 | 11/11 · pass · 130/130 |
| Phase 5a / 5b / 5b.1 / 5c / 5d | 16 / 15 / 15 / 21 / 36 |
| Phase 6 + authority parity + matrix | 51/51 · pass |
| Phase 7.1 / 7.2 / 8 | 39/39 · 43/43 · **407/407** |
| Confirmation boundary | pass |
| `harden:verify` | **31 of 32** — the one ✗ is a witness baseline, not the repair. §G6 |
| `npm run e2e:panel` | **62 checks, ALL ACTORS PASSED** |

**Pre-existing red, re-measured and unchanged:** `showcaseCommandsContract`
46/49, `designStudioProductionIsolation` 10+2, `designStudioR4AuthorityApply`
11+1, `showcaseCatalogCompilerContract` 62/63.

### F2. The instrument was wrong four times — three of them in this pass's own probe

§0.3 said the tool has produced a wrong answer in both directions within two
sessions. It did so four more times here, and **every one was caught by making
the probe explain itself rather than by reading it.**

1. **The probe poisoned its own next question.** It reset
   `request.jwt.claims` to `''` between actors, and `''::json` raises `22P02`
   *before* any policy runs. Tables were being reported "privilege check never
   ran" because they were being asked an invalid question. Fixed by giving `anon`
   **real** claims — which is also more faithful, since PostgREST sets
   `request.jwt.claims` from whatever JWT was presented, and the public browser
   key *is* a JWT.
2. **A throwing policy was reported as an open door.** `verse_setup_tasks` and
   `verse_chat_channel_reads` raise `22P02` from inside the policy body (§D3.6).
   The classifier saw a non-refusal SQLSTATE on INSERT and concluded "RLS
   admitted the row, payload invalid" — the §H2 misreading in the other
   direction. Now, if `SELECT` for a (relation, actor) raises a code that is
   neither a refusal nor a known pre-check error, **every** verb for that pair is
   reported `BROKEN`.
3. **The write probes tested the wrong row.** They used
   `where ctid = (select ctid from t limit 1)` — whichever row the planner
   returned first, i.e. *"can I write the first row I can SEE"*, not *"can I
   write ANY row"*. It reported `user_presence` UPDATE as refused in round 1 only
   because the first of 39 visible rows was not the actor's, and it would miss a
   hole on any table whose first visible row is the one the policy protects. The
   probes are now unrestricted and the row count **is** the blast radius.
4. **`count(*)` is blind to a column grant.** `count(*)` needs privilege on any
   one column, so `user_profiles` answered it in full after the repair and read
   as wide open. `SELECT*` is now a separate verb: both open means the whole row;
   `SELECT` open with `SELECT*` refused means the rows are readable and some
   column is not. **That signature is how the `privacy_settings` repair is
   visible in the sweep at all.**

Two further things the instrument does right, both learned from prior passes: it
measures each table's **true row count as `postgres` first**, so a zero-row read
of an empty table is `UNKNOWN` rather than `REFUSED`; and it **verifies itself on
every run** against a known-open and a known-closed object, refusing to print
numbers if either verdict is wrong — which is exactly what saved round 2.

**And one measured fact makes INSERT decidable at all:** PostgreSQL evaluates the
RLS `WITH CHECK` policy **before** the NOT NULL and CHECK constraints. On
`rora_posts`, a failing policy gives `42501` while a passing policy gives `23502`
on the same statement. So a constraint code is positive evidence the write **was**
authorised.

### F3. What remains unproven

- **The six recursive messaging tables were not repaired**, so their `42P17` is
  recorded, not resolved. Whether Supabase Realtime surfaces it as a silent
  empty subscription or an error needs the deployed stack.
- **No browser-level run.** `e2e:panel` is real HTTP with a real session and the
  real modules; the browser evidence remains the fixture harness. A full app-level
  Playwright pass still needs the Command Panel V2 backend deployed (L9).
- **Write-side policy bodies of the 64 refusing policy-gated tables** are now
  *exercised* by the sweep for `anon` and `authenticated` — but not read.
- **Column-level grants elsewhere were not surveyed.** `user_profiles` is the only
  table given column treatment; other tables may hold columns that deserve it.

---

## G — Findings

### G1. `verse_invites` was a live bypass, and every token in it is already dead

The policy is exactly as described — any account could enumerate all 16 tokens
and join any invite-only Verse. But measured: **16 invites across 7 Verses, and
`live` = 0.** Every one is revoked or expired. The bypass was real and is closed;
the specific tokens that leaked would not have admitted anyone. New invites are
created continuously, so this is a reprieve, not a mitigation.

### G2. L23's acceptance was wrong, and the measurement that decides it is small

The hardening pass recorded the membership oracle as *"Cannot be revoked — 125
policies depend on `get_app_user_id`"*. That is true of `get_app_user_id`, and
`get_app_user_id` was never the oracle — it takes no argument and can only report
the caller's own id. The other five take a user id **as a parameter**, and:

- **every policy call site passes `get_app_user_id()`** — all six, without
  exception; and
- **there are zero application call sites** — nothing in `backend-logic` or
  `rora-frontend` calls any of them.

So a caller-context guard can never fire on the RLS path and breaks nothing that
exists. The oracle was closable the whole time.

### G3. The `fetch` caution in §H4 is not stale — it is intermittent, and §H4 was a lucky window

Hardening §H4 re-measured plain `fetch` at **129–654 ms** and concluded *"The
constraint does not reproduce."* Re-measured today from the same environment:

```
fetch 0  FAILED 10598ms   UND_ERR_CONNECT_TIMEOUT
fetch 1  FAILED 10533ms
fetch 2  FAILED 10167ms
fetch 3  FAILED 10518ms
fetch 4  200    5366ms
dns.lookup                4970ms
node:https  200           4874ms   (explicit 30s timeout)
```

**DNS takes ~5 s and undici's non-configurable 10 s connect budget is marginal
against it.** Four of five attempts fail; the fifth succeeds once the cache is
warm — which is what §H4 measured. The backend served `503` on `/health` for
minutes on this basis. §H4's *advice* was right and should stand: re-measure,
never assume. Its *conclusion* should be replaced with "intermittent, DNS-bound,
and `node:https` remains the correct choice."

### G4. A false outage was written to production again — and removed

Running the backend locally armed the probe, which has no env gate. It recorded:

```
platform_probe_observations · storage.private · outcome=unavailable
reason=probe_timeout · latency_ms=5004 · writer_id=local.396752
```

**Production storage was healthy; this environment's DNS was not.** This is
caution 6 recurring, and it is caused by G3. The row was removed and the table is
back to 0. **The probe still needs an env gate** — the hardening pass avoided the
false outage by luck of timing, not by a guard.

### G5. The brief's §3.2 premise does not hold

§3.2 says these tables "have **real browser consumers**" and tightening them "can
break the feed, profiles, presence and messaging." **No browser reads any of them
over PostgREST**, because the frontend never issues a PostgREST read at all —
its one Supabase client opens realtime channels only. This did not change what
was repaired, but it is why the repairs cost nothing, and it should be corrected
before it is inherited.

### G6. A witness baseline pinned to a session store guarantees a false failure

`harden:verify` reports one ✗: `session: 0→1`. The repair is intact — all 31
other checks pass, including the impersonation attempt. `session` is the Express
store; the row is the **owner's own live login** (`user.id = 28`, expiring
2026-08-23T05:08). Pinning a witness baseline to a live, high-churn session table
means the verifier reports red for ordinary use forever. Either exclude `session`
from the baseline or store a predicate rather than a count.

### G7. What the deployment needs

1. **`verse_invites` is closed** — the item the hardening pass listed first is
   done, along with the rest of L22, L21, L20 and L23.
2. **Set the `DATABASE_URL` secret in GitHub Actions.** Still unset; the exposure
   gate skips with a warning and reads as passing. Unchanged from §H8.2.
3. **Deploy, then re-run `closure:verify`, `harden:verify` and `e2e:panel`.** Both
   repairs are on the database and therefore already live for anything speaking
   to Supabase directly; the deployed backend is still pre-Phase-0.
4. **`user_profiles` no longer answers `SELECT *` for `anon`/`authenticated`.**
   PostgREST defaults to `select=*`, so any *future* browser read of that table
   must name its columns. No consumer exists today.
5. **Gate the platform probe and heartbeat on an env var** before anyone else runs
   the backend locally (G4).
6. **The six recursive messaging tables (D3.5) are the largest thing left.** They
   fail closed, so nothing leaks — but DM and main-message realtime is bound to
   two of them and the policy cannot return.

---

## H — The ledger

| # | Finding | Status | Recommendation |
|---|---|---|---|
| **L1** | 35 public tables browser-writable | **CLOSED** | Re-verified this pass: `EXPOSED` 0, 37 objects still refuse `anon` on all four verbs |
| **L2** | 68 `POLICY_GATED` tables never audited | **CLOSED** | All 144 relations now swept for `anon` **and** `authenticated`, read **and** write, four rounds. Bodies read wherever the sweep found anything |
| **L3** | `unlisted` is half-implemented | **OPEN — owner's decision** | Unchanged. 6 active `unlisted` Verses |
| **L6** | Config Core `requiresStaged` unenforced | **OPEN** | Unchanged — different system |
| **L9** | Nothing is deployed | **OPEN; still gates operational evidence** | Both DB repairs are live; the backend is not |
| **L10–L15** | health/fold/threshold items | **OPEN** | Unchanged |
| **L16** | authenticated E2E | **CLOSED** | Re-run green **after** this pass's migrations |
| **L17** | Four legacy contracts red | **OPEN AUDIT MISMATCH** | Re-measured identical: 46/49, 10+2, 11+1, 62/63 |
| **L18** | Frontend lint 23 errors / 85 warnings | **OPEN, unchanged** | This pass adds no frontend code |
| **L19** | Freeze blind to the Insights render tree | **OPEN TEST BLIND SPOT** | Unchanged |
| **L20** | `verse_chat_rooms` ↔ `_room_members` recursion | **CLOSED — and three times wider than recorded** | Repaired with two definer helpers, both directions proven. **Six messaging tables have the same defect and are NOT repaired** — L24 |
| **L21** | `verse_chat_channels` exposes 125 channels | **CLOSED** | Owner-or-member predicate; 0 to a stranger, 11/11 and 7/7 to the right people |
| **L22** | Eight `USING (true)` policies `TO authenticated` | **CLOSED** | Seven repaired, one (`verse_chat_presence`) removed pending a `verse_id` column — L25 |
| **L23** | Four RLS helpers are a membership oracle | **CLOSED — the acceptance was wrong** | Five functions guarded, including **two this pass had itself introduced** |
| **L24** | **Six messaging tables are mutually recursive** | **NEW — OPEN** | `dm_members`, `dm_messages`, `dm_threads`, `main_message_participants`, `main_message_threads`, `main_messages`. Fails closed. **`main_messages`/`dm_messages` are the realtime bindings** |
| **L25** | **`verse_chat_presence` cannot express its own rule** | **NEW — OPEN, design task** | No `verse_id` column; `verse_type` is the ambiguous self-verse coordinate. Currently `service_role`-only |
| **L26** | **Two policies compare `user_id` to the JWT's `sub` cast to bigint** | **NEW — OPEN** | `verse_chat_channel_reads`, `verse_setup_tasks`. A real `sub` is a UUID, so they raise `22P02` or match nothing. **Have never worked** |
| **L27** | **The platform probe has no env gate** | **NEW — OPEN** | It wrote a false `unavailable` for `storage.private` from this environment. Removed; the guard is still missing |
| **L28** | **`harden:verify`'s witness baseline includes `session`** | **NEW — OPEN** | A live session store guarantees a permanent false red. The same defect was found and fixed in this pass's own `closure:verify`, which now measures every expected number at run time |
| **L29** | **The `fetch`/WSL2 constraint is intermittent, not resolved** | **NEW — OPEN** | §H4 declared it stale on a warm-cache window. DNS ~5 s vs undici's fixed 10 s: 4 of 5 fail |

---

## Files

### Database (both applied to production)
- `backend-logic/scripts/sql/2026-08-21_authenticated_side_closure.sql`
- `backend-logic/scripts/sql/2026-08-21_rls_helper_caller_context.sql`
- `backend-logic/scripts/applyAuthenticatedSideClosure.mjs` (`preflight|apply|verify`)

### Instrument
- `backend-logic/scripts/recursiveClosureSweep.mjs` — the sweep, self-verifying
- `docs/reports/recursive-closure-evidence/sweep-round1.json`, `-round2.json`, `-round4.json`, `-round5.json`

---

## Exit test

> A signed-in account with no relationship to a Verse cannot read its private
> channels, enumerate its invites, or read a post marked private; a full sweep as
> both `anon` and `authenticated`, across read and write, finds nothing further;
> and the owner has a plain answer to whether the panel's work happens in the
> panel.

**Met.**

The first clause is proven by attempting it: 0 channels, 0 invite tokens, 0
private posts — while the owner still sees 11 of 11 channels, the member 7 of 7,
and the stranger all 2928 public posts.

The middle clause is the one that decides the pass, and it is met with its
evidence stated: **rounds three, four and five are structurally identical, and
the fifth was taken after the last repair**; every remaining OPEN is
a correctly-scoped own-row or by-design-public read, and the sweep that produced
them verifies itself against a known-open and a known-closed object on every run
— a check that fired for real in round 2 and withheld the results. What the sweep
still declines to call closed is listed in §D rather than absorbed into a number:
six recursive messaging tables, one table that cannot express its own rule, and
two policies that have never worked.

The third clause: **82 of 194 rows do their work inside the panel, and 35 replace
it.** That is deliberate — Phase 8 §C1 chose it — and five of the eleven panel
sections can only hand off, by contract. The cheapest honest improvement is not
migrating 35 surfaces but returning the operator to the panel when one closes.

**And the finding the brief did not ask for**: the pass that closed the oracle
had, four hours earlier, introduced two new ones while fixing a different bug.
The only reason they are closed is that §3.5 says to sweep again after repairing,
and the second sweep looked at functions.
