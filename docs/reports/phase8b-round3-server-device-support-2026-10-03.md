# Phase 8B round 3 — server: remaining proof and device convergence support (2026-10-03)

**Executor:** the server session, on the WSL host.
**Brief:** "Rora Phase 8B, round 3 — Server". The owner's copy is `docs/parking.md` in the original checkout; it stays unmodified and uncommitted.
**Worktree:** `/home/iamnaym0ri/projects/rora-p8b-r3`, branch `server/phase8b-r3-device-support`. The original checkout `/home/iamnaym0ri/projects/rora` was not touched.
**Evidence:** [`phase8b-round3-server-device-support-2026-10-03-evidence/`](phase8b-round3-server-device-support-2026-10-03-evidence/).

This is **not** Phase 8B completion or store readiness.

Statuses used: PASS / FAIL / NOT RUN / DEPENDENCY HOLD / PLATFORM LIMIT.

## 0. First page

**Outcome.**
- S1 was real: production's logout/registration race could re-attach a signed-out phone with a working v2 credential. It is reproduced, fixed, independently reviewed, and deployed.
- S2's byte-authority gaps are closed by a rehearsed migration plus code. Both are live, and no production object changed who can fetch it.
- Both phones' r5 builds are verified against their published source. **v2 is active for accounts 28 and 30** (19:11:45Z, owner: "activate now").
- The live cached-bytes denial proof **passes** for fence, post privacy and removal on a dedicated fixture.
- Owner decisions executed: **a ban now hides the account's existing content**, and **the Verse containment writer is fixed** (both live since 19:34Z).
- Same-account D3 starts with the phones now. The signed builds wait for commit C.

| Item | Status | Proof |
|---|---|---|
| S1 logout/registration race | **PASS**: fixed and deployed (`86c7f502` + `0e5a516e`) | Real-stack race proof **19/19** on the fix vs **5/19** on `origin/main`. Independent review: no blocker; its two should-fix findings are folded in. Live on account 78 after the deploy (§2) |
| S2a Byte-authority rows D1–D9 | **PASS**: dispositioned; 4 gap rows and 2 fence-writer gaps closed | Migration `TRACK_B_2026-10-03_media_byte_authority_closure.sql`. Verse read-rule proof **10/10** (all 13 leak cells fail on the old schema). Restore rehearsal 11/11. Production: 0 of 2,235 authorization cells changed (§3) |
| S2b Live denial of already-cached bytes | **PASS** (all 3 classes, 9 URL variants each) | Fixture on `rora` (54); denied in 2.1–22 s, never re-served, no old-ETag 304 after denial, second purge 74–75 s after the first (§3.4) |
| S3 r5 readiness records | **PASS**: both installed builds meet the eligible-client minimum on code review | `r5-readiness/manual-review.md` (§4) |
| S3 v2 activation for 28,30 | **PASS** (server): executed 19:11:45Z · phone protocol-2 adoption **DEPENDENCY HOLD** (next foreground) | Both services redeployed with the cohort; dispatcher enabled, development, iOS and Android; cohort kept through the 19:34Z deploy (§4.4) |
| Ban hides existing content (owner decision) | **PASS**: live since 19:32:05Z (SQL) and 19:34:43Z (code) | Rehearsal 9/9 with rollback; production 0 bans, every reader-hidden set and byte cell unchanged at apply (§3.6) |
| Verse containment writer (owner decision) | **PASS**: live since 19:34:43Z | Real module over the production-schema clone: preview, quarantine (bytes refused, purge enqueued), Root lift (§3.7) |
| S4 Live realtime logout | **PASS** | `live-checks-after-deploy.jsonl` (§5.1) |
| S4 Same-account D3 | **DEPENDENCY HOLD**: cleared to start at 19:36Z; the phones drive | Plan and correlation script ready (§5.2) |
| S4 No unrelated progress polls on the new code | **PASS** | 116 phone mutations after the deploy, 0 delivery-status polls (§5.3) |
| S4 Revoked sessions before 07:58Z | **PASS** (note prepared) · member message **NOT SENT** | 0 revocation events in retained logs (§5.4) |
| S5 Signed Android candidate | **DEPENDENCY HOLD**: commit C | Version code **4** reserved; toolchain and signing present (§6) |
| Deploys | **PASS** | 18:24Z (S1+S2), 19:12Z (activation), 19:34Z (ban + containment); 0 5xx, 0 error lines (§7) |

**New defects found and fixed this round:**
- logout answered before its detach;
- a raced registration re-attached a signed-out phone and received a working v2 credential;
- a slow logout detached the same phone's new sign-in;
- first registrations after a re-login were never checked against their session;
- a failed session delete still answered "logged out";
- bytes ignored Reader archive, quarantine, persona privacy and predefined audiences;
- two age-fence writer paths could leave an image unfenced;
- a ban hid nothing (no reader consulted the ban state);
- the Verse containment writer read a column that does not exist (quarantine impossible).

**Owner decisions (2026-10-03, about 19:00Z), all executed:**
- "activate now";
- "fix the write fix" (the containment writer);
- "yes ban policy should hide existing content";
- "after when ur done the phones will begin": D3 starts after this work.

## 1. Revisions, SHAs and configuration

| | Value |
|---|---|
| `main` at the brief | `2fa5ec78a889b91eea4511b1bc52f5f8caef7742` (docs after the deployed `f41efaf8`) |
| Live before this round | `f41efaf85ab7c414cd220d4b5b36b60b63cdaf1c`: API `451afee7`, dispatcher `f64262ca` |
| `main` now | **`1410cd823eba4f122e25d484f572913b05d0d8d1`**, pushed 19:32:59Z. Earlier this round: `68b6bd6f3a7f88630ce67aac082d7522a98e6cbd` (18:23:51Z) and docs `5fe27cc3bf0ea187cb9a83fc6c2b2efd7e450c08`. All fast-forward, no force |
| Live now | API `rora` deployment `3516256f` (live 19:34:43Z), `push dispatcher` `398d59ca` (started 19:34:05Z); `/health` `deployedSha` `1410cd82…` |
| Migrations | `TRACK_B_2026-10-03_media_byte_authority_closure.sql` (sha256 `bd444299…f2136c`), committed 18:23:02Z. `TRACK_B_2026-10-03_ban_hides_content.sql` (sha256 `9c97061d…ec07904`), committed 19:32:05Z. Each has a verbatim rollback file |
| Environment | **`RORA_PUSH_V2_COHORT=28,30`** on `rora` and `push dispatcher` since 19:11:45Z (owner-approved activation). No other variable changed. APNs development |
| Contract | r5 unchanged: `41dc583d89027331ebcd1c4d12a6bac27ebd1791`, sha256 `041eacaa…e761a`. No r6 was needed |
| Legal source bindings | 306, all matching. Re-recorded `roraArch/mainController.js` (twice, same commits as the code) and `verseArch/verseService.js` (`68b6bd6f`). No data collection change |

**Commits** (base `2fa5ec78`):

| Commit | What |
|---|---|
| `86c7f502ac773e5b571518cb19b6e261354b3a5e` | S1: binding writes name their session; a creating write looks at its session afterwards; logout deletes first, then awaits a session-scoped detach |
| `0e5a516e10b4b0c16180bbc98e034eae8085ce95` | S1 review follow-up: re-labels look before and after; a stale request cannot take a newer sign-in's binding; a failed session delete answers 503 |
| `87bd0097b2d9fad4e444b15ba286938187ea4ca4` | S2: the migration and its verbatim rollback |
| `f19e21c150a84dca10ebb55b7c60264cf8e62c82` | S2: the fence follows the stored classification and every bound object |
| `1c06a22398802d2f19300b5155fe37ff4032b1cd` | S2: the Verse read-rule proof asserts the closed cells |
| `b6d904c13a225f634e9d9d32e0fd5eb9a6a5fc3a` | S2: restore rehearsal of apply, rollback and re-apply |
| `40e2e83dcc864f060078695caffe4c9b2938a3da` | Merge of S2 into the round branch |
| `68b6bd6f3a7f88630ce67aac082d7522a98e6cbd` | Legal re-record for `verseService.js` |
| `5fe27cc3bf0ea187cb9a83fc6c2b2efd7e450c08` | Docs: this report's first version |
| `dc8a7564bcf966a83ad95ae8dd492c486c2cc99f` | A ban hides the account's existing content (migration, rollback, `mainPostAccess.js`, rehearsal) |
| `1410cd823eba4f122e25d484f572913b05d0d8d1` | The Verse containment writer reads `slug`, not the missing `verse_name` |

## 2. S1 — the logout/registration race

### 2.1 What was wrong (reproduced on `origin/main`)

- Logout fired the push detach without awaiting it and destroyed the session concurrently.
- A registration that had already loaded the session could then:
  - read the row after the detach and take the "unattached → `attachAccount`" branch; or
  - renew a binding nothing yet named.
- The server's protected session store (round 2) stops a session being written back, but it never governed installation writes.

`tests/pushLogoutRegistrationRace.pgproof.mjs` drives the real stack with deterministic barriers:
- **Stack:** PostgreSQL 17, PostgREST v14.12, the protected session store on the same database, express-session, `sessionTimeout`, and the real Main router.
- **Barriers:**
  - a request parked in `requireAuth` after it loaded its session;
  - a PostgREST request or response held in the gateway;
  - a session-store DELETE held, or made to fail;
  - the session store's nth read held.

The same file ran on both sources, and every case asserts final bindings and answers. Results on `origin/main`, **5/19**:

| Case | `origin/main` |
|---|---|
| Registration in flight across a whole logout | **re-attached (201)** with a v2 credential the binding route answered `active` |
| Attach in flight, installation unattached at start | **re-attached (201)**, credential `active` |
| Attach whose write and session look both land before the logout's delete | **attached after logout** |
| "End this session" from another device, registration in flight | **re-attached (201)**, credential `active` |
| First registration of a new session racing that session's logout (E, E′) | **left attached (200)** |
| "End this session" racing a first registration (R) | **left attached (200)** |
| Logout answers only after its detach | **answered 200 while attached** |
| Stale logout vs the same phone's new sign-in | **detached the new sign-in** |
| Read before detach, write after | detached, but answered 200 with a dead tag |
| Account switch | binding correct; stale request answered 500 |
| Failed session delete | answered 200 "logged out"; session survived |
| Label on the row before the look-after | cannot complete (no look after the write) |

All 19 cases pass on the fix; the full records are in `s1-race-proof.json`.

### 2.2 The fix (write-time ordering, not a read-before-write check)

- **Every binding write names its session.** Create, attach, rotate and renew all write `session_ref` (the session store's row key, a one-way digest) in the same statement.
- **A creating or re-labelling write looks at the session store before and after.** This applies to a create, an attach of an unattached row, or a re-label of a binding another session wrote.
  - **Before:** an ended session writes nothing. If the binding is this account's under another label, the phone it came from has signed out, so it is released. The exception is when its label names a session that is still live: then a newer sign-in holds it. The store answers that by row key (`ProtectedSessionStore.hasLiveKey`).
  - **After:** a session gone by then undoes exactly its own write (revision and label scoped) and answers 401 `{code: unauthenticated, reason: session_ended}`. An unreadable store answers 503.
  - The hot path is unchanged: renewing a binding this session already names needs no session read.
- **Logout deletes its session row first**, then runs the session-scoped detach (session field, session-bound cookie, `session_ref`).
  - It awaits the detach, bounded at 4 s, and never fails the sign-out because the detach is slow.
  - A failed delete is retried once. If it still fails, the answer is 503 `logout_incomplete` (retryable) and nothing is detached.
- **Every logout detach is scoped** to the signing-out session's label, or to an unlabelled row. A slow logout cannot take a newer sign-in's binding.
- **A conditional write that matched nothing is decided again** once, from a fresh read. It no longer answers 200 with a stale tag.
- **A token still live on another account's binding answers 409.** It used to be a 500, which may also explain the unexplained 2026-10-02 23:56:25Z registration 500.

**Why it holds.** The registration writes, then reads the session; the logout deletes the session, then reads the bindings. Both stores are the same PostgreSQL primary, so at least one of them sees the other.
- The revocation routes (end session, revoke others, password change and reset) already deleted before detaching.
- Ordinary session expiry still detaches nothing (r5 retained enrollment).
- v1 and v2 answers are unchanged except in the race outcomes above.

### 2.3 Independent review

A separate reviewer took `86c7f502` adversarially. It found no blocker, and five extra cases that the follow-up now covers:
1. **(regression, case F):** a stale renewal could re-label the next sign-in's binding to its dead session, so that session's logout missed it. Fixed by the look-before.
2. **(pre-existing, cases E/E′/R):** first registrations after a re-login were never checked. Fixed by the before/after looks on re-labels.
3. **Nits fixed:** a failed session delete answered 200; the missing-column fallback tripped on any 42703.
4. **Noted, not fixed:** if both attempts to undo a write fail, the binding lasts until attachment expiry (90 days), logged at error level.

### 2.4 Tests

| Suite | Result |
|---|---|
| `pushLogoutRegistrationRace.pgproof.mjs` | 19/19 (base 5/19) |
| `npm run test:push` | 144/144 (13 new registration cases) |
| `test:push:v2-stack` | 16/16 |
| `protectedSessionStore.pgproof` | 16/16 |
| `realtimeSessionRevocation` | 12/12 |
| `pushAccountBoundaries` + `sessionlessRoutes` | 8/8 |
| `revokeSessionPushDetach` | 4/4 |

## 3. S2 — media authority

### 3.1 Disposition of D1–D9 (round 2 spec `verse-read-rule-spec.md`)

Classes:
- **(1)** the bytes are deliberately stricter and the consumer handles it;
- **(2)** a legitimate recipe-specific difference;
- **(3)** a leak, or a missing fence or invalidation path.

| Row | Bytes vs metadata | Class | Now |
|---|---|---|---|
| D1 private author | Mutual followers get metadata but no bytes (stricter). Bytes read privacy only for `public` posts and from the wrong place for a self-Verse persona (wider) | 1 + **3** | Privacy is read where the product stores it, for every tier |
| D2 `private` post: owner reads metadata, bytes author-only | Stricter | 1 | Unchanged (matches "Only me") |
| D3 Reader archive | Bytes stayed public | **3** | Archived work's bytes go to its author only |
| D4 quarantine | Bytes ignored it, and nothing purged the edge | **3** | Availability refuses quarantined Verses; the containment table purges on change |
| D5 availability | Stricter than the Verse runtime | 1 | Unchanged |
| D6 one moderated parent denies the object | Stricter | 1 | Unchanged (only the owner's own posts count) |
| D7 age via fence rows | Agree, except two writer gaps | 1 + **3** | Atlas/Discovery Loop updates fence from the stored mark; `/media/owned/<id>`, key fields and `metadata.media`/`attachments` are fenced |
| D8 `visible` + `pending_review` | Unreachable (every writer pairs it with a hidden state) | 2 | A defensive deny was added |
| D9 predefined `followers`/`verse_only` | Bytes went to every predefined member | **3** | Author only, as Main and the Verse product serve it |

**Consumer on denial.** The web replaces a refused image with an "Image unavailable" placeholder. A refused video has no designed state on the web; it shows an empty box. The native app has a "Video could not play" panel. This is noted for the device owners and was not changed.

### 3.2 The closure

- **Migration** (functions and one trigger; no table, column or grant changes on existing tables):
  - `media_verse_is_available_v1` (called only by the five media authority functions) refuses `quarantined`;
  - `authorize_owned_media_v4`'s `rora_posts` branch handles archive, author privacy, predefined tiers and `pending_review`, and every other branch is unchanged;
  - `verse_platform_containment` gets the authority trigger (INSERT counts);
  - readiness covers 33 tables;
  - the new helper `media_jsonb_truthy_v1` is EXECUTE for `service_role` only.
- **Code:** `mediaRestrictions.js` (`objectsForPost` plus `/media/owned/<id>` resolution) and the `verseService.js` update path.
- **Proof:**
  - `verseReadRule.pgproof.mjs` passes 10/10 on the post-migration schema (270 read cells, the route matrix and the bytes cells). Pre-migration it is 7/10, and all 13 leak cells fail.
  - `r3MediaAuthorityClosure.restore.mjs` passes 11/11 on a fresh current-schema clone: production md5s before; apply twice; catalog; PostgREST as `service_role`; behaviour (archive, quarantine incl. resources and lift, private author, predefined, D8, four controls); containment INSERT/UPDATE/DELETE purge; rollback restores production's md5s and 32 tables; re-apply.
  - vitest `mediaFenceCoverage`, `mediaRestrictionStrongest`, `versePostReadRule`: 21/21.
  - `test:containment` 13/14 (the known baseline gate-order check, unchanged).

### 3.3 Production apply (S2 migration)

- **Recovery point:** `media-closure-production-backup.json` holds the four live definitions, md5-equal to the rollback file. There was no containment trigger and no helper.
- **Preflight:** primary, no long transactions, queue idle at generation 2575, readiness true.
- **Applied** 18:23:02Z in one transaction, 187 ms. The file refuses to commit unless media readiness holds.
- **After:**
  - md5s as rehearsed; trigger enabled; helper grants `service_role` only;
  - readiness true, missing `[]`;
  - PostgREST as `service_role`: ready, and a public control object is still served.
- **Behaviour:** `authorize_owned_media_v4` over all **447** live objects × {anonymous, 28, 30, 54, 78}: **0 of 2,235 cells changed** (anonymous 132 allowed before and after). Production counts for every changed state were 0 (`s2-authority-review/production-counts.json`).

### 3.4 Live denial of already-cached bytes: PASS

**Fixture:** a dedicated `[8B test]` image post on `rora` (54).
- 54 is public, adult and owner-controlled, with no mutual friends, push off and no Main posts, so the post reached nobody.
- 30 and 28 are mutual friends, so a post on either would have sent a doorbell to the other test phone.
- The run sequence:
  - created 19:14:16Z (post 3469, a gradient PNG);
  - held for screening (anonymous answer 404 `no-store`, never cached);
  - released by Vision after 22 s.
- **Production worker and normal gateway only.** The probe never called a purge or a media RPC itself.

**Before each change**, all 9 URL variants were real edge HITs on the served fixture bytes: four Origins (site, none, Android, iOS), `?v=` (s-maxage 3,600), a query variant, `?dl=1`, an alternate suffix and no suffix. Remaining TTL was 265–3,593 s, and the old ETag was answered 304 HIT.

| Class | Change | Refused after (9 variants) | Before TTL expiry | Re-served | Old ETag 304 after denial | 1st / 2nd purge (gap) |
|---|---|---|---|---|---|---|
| A fence | `media_content_restrictions` row (`mature`) | 7.6–13.1 s | yes | never | none | +6.3 s / +81.3 s (75 s) |
| B privacy | the post's own visibility public → private | 14.9–22.0 s | yes | never | none | +13.6 s / +88.5 s (74.9 s) |
| C removal | `DELETE /rora/main/content/:id` | 2.1–7.1 s | yes | never | none | +0.8 s / +74.9 s (74.1 s) |

In every class:
- every denial was `404`, `BYPASS`, `no-store` (not cacheable);
- a fill attempted during the stale window was refused at the origin;
- after the second pass, two more reads per variant were still refused.

For A and B, the author kept the bytes privately (`200 private, no-store`, `Vary: Cookie`, never cached), and the next anonymous request right after was 404. Releasing the fence and undoing the privacy flip re-published to a public HIT.

**Clean-up and end state, verified:**
- no post, no fence rows;
- the object is deleted and its storage removed;
- the queue is drained (2591/2591);
- the session is dropped;
- account 54's posts, objects, settings, profile, friends, push, inbox and activity are unchanged.

**Run 1 failed on a probe bug, not the system.** It compared served bytes with the uploaded PNG, but uploads are re-encoded (39,222 bytes served vs 38,763 uploaded), so no warm-up ever matched. The fix takes the digest from the origin's first served copy (`s2-live-cached-denial/probe-fix-after-run1.diff`). Run 1 cleaned up completely. Both logs are in `s2-live-cached-denial/`.

**Outage bound.** In normal operation an edge copy is refused within about 2–22 s of an authority change, and the deliberate second pass lands about 75 s later. During a purge outage the origin still refuses at once, and exposure is bounded by `s-maxage` (300 s, or 3,600 s for versioned URLs). No cache lifetime was changed.

### 3.5 Found and not changed (owner/product)

1. **Containment writer:** found broken. Fixed on the owner's decision (§3.7).
2. **Bans:** found to hide nothing. Fixed on the owner's decision (§3.6). The byte authority's `subject_type='verse'` / `'resource'` checks also can never match the column's CHECK; they stay as dead clauses, harmless.
3. **Moderators and quarantine.** Moderators now get 404 on a quarantined Verse's media through the gateway, as they already do for moderated posts. No privileged media route exists.
4. **Other gaps.** Post edits never run the publication gate (create does). Moderator-enforced `contentClassification` has no writer. The client shows the server's age placeholders as "Sensitive content" / "Untitled work".

### 3.6 A ban hides existing content (owner decision, live)

**Before:** a ban or suspension wrote `moderation_subject_state(user_profile, removed)` and revoked sessions, and no content reader consulted it.

**Migration `TRACK_B_2026-10-03_ban_hides_content.sql`:**
- `account_is_banned_v1(user)` mirrors sign-in (`identityService`): a `removed` profile state is a ban in force, except a suspension whose `suspended_until` has passed. A suspension with no readable end stays in force, as at sign-in.
- `account_content_hidden_v1(user)` is `account_is_hidden(user) OR account_is_banned_v1(user)`. `account_is_hidden` itself is **unchanged** (md5 `cf7e8f77…`), because it also drives the deletion purge, the content-write guards, AI-learning consent and the restore-privacy contract.
- Every `account_is_hidden(` call in three functions becomes `account_content_hidden_v1(`. The new definitions were generated from production's own text:
  - `lifecycle_hidden_existing_subjects`: 9 calls. This covers every reader that filters through `lifecycle_hidden_subjects`: the moderation read filter on Main lists, details and feed packets; the Verse feed; Verse resources.
  - `media_account_unavailable_v1` (bytes).
  - `media_verse_is_available_v1` (a banned owner's own Verse).
- Both predicates are EXECUTE for `service_role` only.

**Code:** `mainPostAccess.js` asks `account_content_hidden_v1` for self-Verse owners (Main's Verse read rule), falling back to `account_is_hidden` if the function is absent.

**What a ban now hides, for every viewer:** the account's posts, comments and the comments on its posts, Main and Verse DMs, Verse chat, profile, personas, resources, media bytes (including already-cached copies, through the ban write's purge), and its own Verse.
- Lifting a ban restores everything at once. A suspension ends at its time with no write needed.
- A non-ban profile state (`soft_hidden`) hides no content.

**Rehearsal (`tests/r3BanContentAndContainment.restore.mjs`), 9/9.** Fresh current-schema clone brought to production's state.
- **Before the migration:** a permanent ban hid nothing, and the ban write did enqueue the edge purge.
- **After the apply (twice, idempotent):** all 13 banned surfaces are hidden or refused; the 9 controls are unchanged.
- **Suspension table:**

  | State | Content |
  |---|---|
  | Future end | hidden |
  | Past end | shown |
  | Unreadable end | hidden |
  | No end | hidden |
  | Lazily lifted (`expired`) | shown |
  | Control-plane timed restriction | hidden |
  | Lifted restriction | shown |
  | `soft_hidden` profile | posts shown |

- **Lifted ban:** everything shown.
- **PostgREST:** as `service_role`, the predicates answer; anon gets 401.
- **Rollback** restores production's md5s and the gap returns; re-applying closes it again.
- **Other suites:** `verseReadRule.pgproof` 10/10 on the new schema; `versePostReadRule` 15/15.

**Production apply** (`ban-content-production-receipt.json`):
- Recovery point equals the rollback file. Preflight: 0 removed profile states.
- Committed 19:32:05Z, in 94 ms; md5s as rehearsed.
- Every reader-hidden set across the 8 subject types is identical before and after (14 posts, 2 profiles and 5 personas, for their existing lifecycle reasons). 0 of 2,235 byte cells changed; 0 of 63 Verses changed availability.

**Live after the code deploy, on account 78:** a visible Verse post answers 200; the quarantined and private-work posts answer 404, as before.

### 3.7 The Verse containment writer (owner decision, live)

`verseContainmentService` selected `verses.verse_name`, which does not exist in production, so every preview and apply answered 503 and no Verse could be restricted or quarantined. It now reads `verse_id, slug`, and the preview names the Verse by its slug. The display name lives in owner configuration, which §52 keeps out of reach.

**Proof:** the real module over the production-schema clone's PostgREST.
- Preview succeeds and names the slug.
- Quarantine as Root:
  - enqueues the edge purge (the closure's new trigger);
  - the Verse's post bytes are refused while it lasts;
  - one containment event is written.
- A Root lift restores the bytes.
- Production has 0 containment rows. The admin portal's quarantine now works and is honoured by the bytes.

## 4. S3 — r5 readiness and activation

### 4.1 Records verified

| | Android | iOS |
|---|---|---|
| Record | `8B-R3-ANDROID-R5-READY`, `docs/reports/phase8b-round3-android-convergence-and-device-tests-2026-10-03-evidence/r5-ready.json` (`36597619`) | `8B-R3-IOS-R5-READY`, `…/phase8b-round3-ios-convergence-and-device-tests-2026-10-03-evidence/r5-ready.json` (`080eba18`) |
| Installed build | `2e8545e50f8a38d5760f6be5c3d4591e3bbe90e4`, debug APK sha256 `15b863cb…559bfd`, 17:32:52Z | `9e133280c465f044d506bde97414992471d9c2d6`, development Debug, 18:18:29Z |
| Rule 0 shared JS | PASS (code) | PASS (code; same `src/platform`) |
| `notificationBindingStatus()`, path pinned, revoked clears first, stale guard | PASS (`ConversationNotifications.java` `bindingStatus`) | PASS (`RoraNotifications.swift:84`) |
| Tag-change clear | PASS | PASS (`RoraNotifications.swift:54`) |
| Badge account check | PASS (Android makes no badge call) | PASS (device-tested drop of an answer for account 30) |
| Minimal fallback, post-fetch re-checks | n/a (Android discards) | PASS (`NotificationService.swift:111`, 7 call sites) |
| Categories | n/a | `rora.conversation.n1…n9`, `n9plus` (read back on the phone) |
| Real `active`/`expired`/`revoked`, real v2 delivery | DEPENDENCY HOLD (activation) | DEPENDENCY HOLD (activation) |

The static verifier (`r5-readiness/verify-r5-readiness.mjs`) reported 11 FAIL and 4 REVIEW items at the heads. All of them are false negatives or confirmations: the phones implemented the rules under other names (`createBindingCheck`, `ConversationNotifications.bindingStatus`, `clearEverything`, `RoraNotificationStore.forget`). Each one was reviewed by hand, with file and line (`r5-readiness/manual-review.md`).

### 4.2 Android's 401/440 question

- Only the 30-day idle timeout answers 440.
- An ordinary lapse usually arrives as 401, because the row has already expired. Revocation, deletion, restriction and password changes also arrive as 401.
- So the status code cannot separate them. r5's signal is the binding route, which `2e8545e5` uses.
- No new server signal was added.

### 4.3 Cohort inventory (read-only, about 18:45Z)

| Installation | Account | Platform | Protocol | Revision | Labelled | Last seen |
|---|---|---|---|---|---|---|
| `b4a82301` | 28 | ios | 2 | 13 | yes | 18:42:25Z |
| `65115cdb` | 30 | android | 2 | 13 | yes | 18:41:25Z |
| `8100b7df` | none (detached) | android | 2 | 2 | yes | the server's synthetic live-check row (78) |

No other installation would be enrolled by `28,30`. Re-check immediately before activating.

### 4.4 Activation: EXECUTED (owner: "activate now")

- **Order.** The cached-bytes probe (run 1) was allowed to finish first, because an API restart mid-probe would have corrupted its evidence.
- **Re-check.** Immediately before (19:11Z) the cohort was still exactly the iPhone `b4a82301` (28) and the A16 `65115cdb` (30), both protocol 2.
- **19:11:45Z.** `RORA_PUSH_V2_COHORT=28,30` set on `rora` and `push dispatcher` (`s3-activation.py apply`). Railway redeployed both: API `b86fc47c` and dispatcher `4bfbce91`, SUCCESS at 19:12:40Z, code `5fe27cc3` (= `68b6bd6f` plus docs).
- **Dispatcher startup** 19:12:29Z: `enabled=true`, `environment=development`, `providers {ios:true, android:true}`. APNs stays development. RPC loop: one pass per 5 s.
- **Code deploy 19:34Z.** The cohort survived it (`28,30` on both services).
- **Phones (DEPENDENCY HOLD).** As of 19:17Z neither had re-registered since activation; they were idle. At the next foreground each registration answers `protocol: 2` with a display credential.
  - The phones record the protocol and the adoption (never the credential).
  - The first v2 pushes are correlated per delivery: sender/message, installation and revision, `n`/`b`, the provider result. For the iPhone, the matching display and avatar requests show that the extension ran.
- **Rollback.** Unset the variable on both services (`s3-activation.py rollback`). Registrations then answer protocol 1, and existing credentials read only their own account's details until a revision change or 30 days. This is not an account revocation.

## 5. S4

### 5.1 Live realtime logout (account 78, minted sessions): PASS

- The signed-out session's stream closed about 116 ms before the logout answer.
- Three requests in flight across the sign-out answered 200, but the session row stayed deleted (0 at +2 s and at the end).
- The old cookie gets 401 on `/me`, on a new stream and on a registration.
- The other session's stream stayed open past a heartbeat (1 → 2 frames), and its `/me` answered 200.
- Production runs **one** API replica (`us-west2`), so the cross-instance bus matters only during deploy overlaps. The local proofs cover it; this is not multi-container evidence.

### 5.2 Same-account D3: DEPENDENCY HOLD (cleared to start 19:36Z, checkpoint 3)

The window plan is `d3-same-account-window.md`:
1. Both phones sign in as mr.jj.
2. The website (28) sends D3-a.
3. The A16 alone logs out.
4. The website sends D3-b.
5. Restore both phones.

`d3-same-account-correlate.mjs` (round 2 evidence) reads it afterwards. It should run on the deployed code, which changes logout to delete-then-detach.

### 5.3 Phone support

- **Delivery-status polling:** from 18:24:49Z to 18:38:03Z the phones made 116 mutations (52 realtime subscription updates, 40 heartbeats, 15 registrations, 8 read marks, 1 logout) and **0 delivery-status polls**.
- **Attachments:** 3 × 12 MB has been live since round 2.
- **Reconnect re-registration:** kept, as before.

### 5.4 Sign-outs undone before 07:58Z

- `operator-note-revoked-sessions.md` holds the operator note and a member message for owner review. **Nothing was sent.**
- The retained API logs (2026-10-02 16:11Z onward) hold no revocation events. The query method was validated against a known log line.
- For the owner's accounts, repeat "sign out other devices" only between device test windows.

## 6. S5 — release preparation

- **Android version code `4`** is reserved. Builds b2 and b3 used 2 and 3, set through `RORA_APP_BUILD`.
- **Present on the server:**
  - JDK 21.0.12.1, Android SDK 36 and build-tools 35/36;
  - the upload keystore and signing env (0600);
  - the Firebase client config (0600).
- **Waiting** for commit C, then for the phones to acknowledge C.
- **Unchanged in the release register:**
  - the Play App Signing fingerprint and distribution test;
  - key-backup confirmation;
  - Apple token storage (`TRACK_B_2026-09-22_apple_revocation_token.sql`, unapplied), which still needs its technical and privacy review;
  - the TestFlight/production APNs transition.

## 7. Deploy

Full record: `deployment-receipt.json`.

- **Announced to the owner** about 18:21Z, before both steps.
- **Migration** 18:23:02Z, then the fast-forward push 18:23:51Z.
- **API `5d55e7b0`:** SUCCESS; startup 18:24:44.961Z (protected session store, narrow role, sealed, no legacy reads).
- **Dispatcher `26ea5663`:** SUCCESS; container 18:25:28.8Z, with the old instance stopping at 18:25:37Z.
  - Railway ingested **none** of the new dispatcher's application log lines.
  - The same code logs normally in a local run, with and without `REDIS_URL`.
  - Liveness is proven by `pg_stat_statements`: all four dispatcher RPCs ran +8 in 41 s (18:41:27–18:42:08Z).
  - The first real delivery will also confirm the providers.
- **Workers:** scrapper, verse rec worker and growth daily SUCCESS; `adorable-analysis` and `builder` SKIPPED.
- **Vercel:** Ready; both origins still serve `/assets/index-icbSRWzc.js`.
- **After the deploy:** 18:24:49Z–18:38:03Z, 1,082 requests, **0 5xx**; 0 error log lines on both services.
- **Rollback (first deploy):**
  - code: redeploy API `451afee7` and dispatcher `f64262ca` (`f41efaf8`), or revert;
  - migration: the rollback file;
  - the two are independent.

**Activation redeploy (19:11:45Z–19:12:40Z).** API `b86fc47c` and dispatcher `4bfbce91`, SUCCESS; `/health` ok on `5fe27cc3`. Dispatcher startup was ingested this time (enabled, development, iOS and Android). See §4.4.

**Third deploy: ban policy and containment.**
- Announced in the session about 19:31Z.
- Ban migration committed 19:32:05Z (§3.6).
- `main` `5fe27cc3` → `1410cd82` at 19:32:59Z.
- Dispatcher `398d59ca` SUCCESS 19:34:08Z (startup 19:34:05Z: enabled, development, iOS and Android). API `3516256f` SUCCESS 19:34:43Z.
- `/health` ok on `1410cd82`; 0 error lines on both; dispatcher RPC loop +8/41 s.
- The cohort is kept.
- Live reads on 78 are unchanged.
- **Rollback:** redeploy API `b86fc47c` and dispatcher `4bfbce91` (code `5fe27cc3`, cohort already set), or revert `dc8a7564`/`1410cd82`. The ban rollback file restores the three functions; `mainPostAccess.js` falls back by itself if the predicate is gone.

## 8. Owner and coordinator actions

1. **D3 window:** cleared to start (checkpoint 3). The phones drive; send the server the window's start and end UTC.
2. **Phones:** foreground once each for protocol 2 (activation), then the v2 matrix in the phones' own windows.
3. **Commit C** from Android, acknowledged by the iMac. Then the server builds the signed version-4 APK and AAB.
4. **Optional, owner:** the member message about earlier sign-outs (`operator-note-revoked-sessions.md`). It has not been sent.

## 9. Fixed, partial, deferred, mismatches

- **Fixed and deployed:**
  - S1 (all 19 orderings);
  - S2 (bytes plus fence writers), with live cached-bytes denial proved;
  - the ban policy;
  - the containment writer.
- **Executed:** v2 activation for 28 and 30.
- **Partial:** phone protocol-2 adoption (next foreground).
- **Deferred:** D3 (phones, cleared to start); S5 builds (commit C).
- **Mismatches corrected:**
  - Android asked whether 440 marks revocation. It doesn't, and 401 is ambiguous, so the answer is the binding route.
  - The round 2 bytes proof counted the leak cells as passes ("28/28"); it now asserts them closed.
  - The first S2 probe run failed on its own bug (uploaded vs served bytes). It was fixed and re-run, and the run passed. The probe's evidence states this plainly.
  - The first version of checkpoint 2 gave a full SHA for `68b6bd6f` that I had not resolved from Git. About a minute later, I replaced it with the real one from `git rev-parse` (`68b6bd6f3a7f88630ce67aac082d7522a98e6cbd`) in the same file in the owner folder. Anyone who read it in that minute should use this value.

## 10. No-secret audit

Searched this report and every evidence file for:
- JWTs, private keys, `connect.sid` values and passwords in connection strings: none.

Other identifiers that appear:
- **Installation ids:** 8-character prefixes only.
- **Account ids:** the owner's and test accounts, plus synthetic ids in disposable databases.
- **Function definitions:** `media-closure-production-backup.json` and `ban-content-production-backup.json` hold schema SQL only.
- **Probe logs:** the probe logs contain no URLs, object keys, ETags, cookies or tokens (checked).

The live probes print statuses, timings and booleans only.

## 11. Coordinator block

```
8B-R3-SERVER
date: 2026-10-03 ~19:40Z
main/live: 1410cd823eba4f122e25d484f572913b05d0d8d1; rora 3516256f (19:34:43Z), push dispatcher 398d59ca (19:34:05Z); 0 5xx/error lines
migrations: media_byte_authority_closure 18:23:02Z; ban_hides_content 19:32:05Z; both rehearsed with verbatim rollbacks; 0 production cells changed at apply
S1 race: CLOSED, deployed (86c7f502 + 0e5a516e); real-stack 19/19 (origin/main 5/19); live 78 PASS
S2: D1-D9 dispositioned, gaps closed; LIVE cached-bytes denial PASS (rora 54 fixture; fence/privacy/removal, 9 variants, 2-22 s, no 304, 2nd purge +75 s)
S3: R5-READY records verified on source; v2 ACTIVATED 28,30 at 19:11:45Z (API+dispatcher, APNs development); phones re-register for protocol 2 at next foreground
owner decisions executed: ban hides existing content (live); containment writer fixed (live)
S4: realtime logout live PASS; D3 cleared to start 19:36Z (phones drive); 0 unrelated polls
S5: versionCode 4 reserved; waiting for C
env: RORA_PUSH_V2_COHORT=28,30 on rora and push dispatcher; nothing else changed
not Phase 8B closure, not store readiness
```
