# MAIN-B4 fix round: server items

Answers the server's items in release findings #242 on R `2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49`, owner directive 16 (05:30Z), and iMac review #255 of `aee2b9a5`:
- **B4-S21-R1:** Reader SQL hardening.
- **B4-S21-R2:** 50 MB prerequisites.
- The owner's decision to include Verse 228.

Tasks: `server-fix-release` (`server-mvbygvd1-33fm2`) and `server-address-review` (`server-mvbz4pan-6sso6`).

**No agent changed production.** There was no deploy, environment change, production SQL, row change or provider request. Production reads were `READ ONLY` transactions. Every capacity and SQL proof ran on loopback fakes or disposable PostgreSQL.

| Item | Outcome |
| --- | --- |
| B4-S-T1 | **Fixed** in [`d1843f0d`](https://github.com/iamnaym0ri/rora/commit/d1843f0dcdf105627a62622654d502049bb799d1), which iMac #255 accepted. The only `backend-logic` difference from deployed R is this test file; runtime is identical. |
| B4-08.5-ACT and B4-S21-R2 | **Prerequisites P1–P5 are now hard gates** in [C-8.3](../../contracts.md#c-83--50-mb-activation-b4-085-act). P1 (Cloudflare) is **satisfied** by the owner's receipt. P2 (provider acceptance), P3 (memory budget), P4 (storage path) and P5 (worker values) are **open, and are owner actions**. The server needs no runtime change. |
| Directive 16 and B4-S21-R1 | Verses **303 and 228**: each work is hidden by an explicit per-work value, not by the access rule. **Hardened** owner-applied SQL and rollback pin each row's inspected empty state. 23/23 disposable-PostgreSQL cases pass. No row was changed. |

## B4-S-T1: JoinedFeed fixture

Production persona facts always select `purged_at` (B4-S18-R1). The test's fake database returns raw rows without projecting columns, so its persona helper needed the field the real projection always returns. The helper now includes `purged_at: null`.

[Results](evidence/backend-tests.txt):
- Vitest: **697/697 across 32 files**. This is every server-changed `*.test.mjs` plus the Main post-access consumers; it was 690/697 at assembly.
- `node:test`: **51/51**.

## B4-08.5-ACT: 50 MB capacity proof and prerequisites

**The contract stays as published.** Server routes are already live at R:
- 50,000,000 bytes per file, inclusive;
- whole multipart body 51,048,576 bytes and a 240,000 ms body deadline;
- Main and Look Into: 3 files and 150,000,000 selected bytes; Hub: 1 file;
- Hub CHECK constraints and allocator at 50,000,000 (verified in production, #235).

Today's worker read cap is 12 MiB. Above it a file is held for review and never released.

### Isolated worker probe

Runs the real `embed-worker/safety_providers.py` code on loopback, using these files: [first runs](evidence/capacity-probe.txt), [aligned runs](evidence/capacity-aligned.txt), [probe](evidence/capacity-probe.py), [fakes](evidence/capacity-fake-server.py).

| Check | Result |
| --- | --- |
| Current default (12 MiB) | A 50,000,000-byte object is refused, so the item is held. |
| Proposed values | Exactly **50,000,000** bytes is read. **50,000,001** is refused (held). |
| Inline request | **66,666,813** bytes of JSON; the base64 decodes to exactly 50,000,000 bytes. |
| Provider 413 | Classified `failed / coverage`, so the item is held. This shows only that the worker fails safely. It is **not** delivered support (B4-S21-R2). |
| Memory, all jobs aligned (barrier, with the fake provider holding every request open; baseline 27 MiB) | Video lane: 1 job **266**, 2 jobs **505**, 4 jobs **855** MiB. Image fetch: 1 job **123**, 4 jobs **266** MiB. Mixed: 2 video + 2 image **600**, 4 video + 4 image **983** MiB. |
| Image decode | Not measured here (Pillow is absent). It is bounded by `RORA_RENDITION_MAX_PIXELS` = 64,000,000, so at most **244 MiB per image job** (RGBA). This bound exists today too, but it counts toward the budget. |

### Prerequisites (C-8.3)

All must be met before the R that opens the gate is installed. If any fails, **stop**: the phones keep the closed gate and the worker values stay unset.

| # | Prerequisite | Status and exact owner action |
| --- | --- | --- |
| P1 | Cloudflare body limit of at least 51,048,576 bytes | **Satisfied.** Owner receipt 2026-10-17: Free plan, Maximum Upload Size 104,857,600 bytes. No further action. |
| P2 | Google accepts and completes a 50,000,000-byte **inline** clip | **Open, needs a real call.** See below. |
| P3 | Worker memory headroom for the chosen concurrency | **Open.** Read the worker service's memory limit and its 24-hour peak from Railway metrics; headroom = limit − peak. Pick the largest row that fits from the table below, set `RORA_MEDIA_VIDEO_CONCURRENCY` and `RORA_MEDIA_IMAGE_CONCURRENCY` to it, and **stop if headroom is under 0.75 GiB**. |
| P4 | Storage path | **Open.** Measure at least 13.3 Mbit/s (1.67 MB/s) from the worker's network path to `/storage/v1/`, or set the Envoy `/storage/v1/` route timeout from `30s` to `120s`. |
| P5 | Worker values | **Open.** Only after P2–P4: `RORA_SCAN_MAX_INLINE_BYTES=50000000`, `RORA_VIDEO_INLINE_MAX_BYTES=50000000`, plus the P3 concurrency values. Rollback: remove them; files above 12 MiB are held again. |

**What P2 needs you to authorize:** one real Google Video Intelligence request that **you or an operator under an interactive grant** runs, never the relay.
- **Command:** [`provider-acceptance-check.py`](provider-acceptance-check.py). It submits **one synthetic, non-user clip** of at most 50,000,000 bytes (the file shows an `ffmpeg testsrc2` command for making one, about 48.8 MB). It uses the worker's own adapter, inline base64, `EXPLICIT_CONTENT_DETECTION`, and the worker's existing Video Intelligence service account. It polls that one operation for up to 10 minutes and prints a JSON receipt.
- **Pass bar:** the worker's own (one result, no video error, explicit frames present).
- **What it touches:** no storage, database, user content or worker state.
- **Cost:** about one minute of explicit-content analysis.
- **If it fails:** keep `RORA_VIDEO_INLINE_MAX_BYTES` at its current value. Videos above it then upload but stay held for human review, so 50 MB **video** delivery is not supported, and you decide whether to ship images and files at 50 MB with video held.

**Minimum worker headroom** above the worker's normal peak: measured aligned fetch and submit, plus the decode bound per image slot, plus a 25% margin.

| Video / image slots | Measured fetch+submit | + decode bound | Required headroom |
| --- | --- | --- | --- |
| 4 / 4 (defaults) | 956 MiB | 976 MiB | **2.4 GiB** |
| 2 / 2 | 573 MiB | 488 MiB | **1.3 GiB** |
| 1 / 1 | 335 MiB (1+1, measured separately) | 244 MiB | **0.75 GiB** |

These were measured on loopback with Python 3.12.3. The deployed worker also holds its embedding models, which is why the budget sits on top of its measured normal peak.

### Order

1. Run P2 and P3, and P4 if you choose the measurement. Post the receipts in the relay.
2. Apply P5, and P4's timeout if you chose it. Check the worker's health after restart.
3. Install the new combined R, which has the gate open.

## Directive 16: Reader works for members (303 and 228)

[Original read-only trace](evidence/reader-303-trace.txt).

| | Verse 303 My Library | Verse 228 Quiet Machines |
| --- | --- | --- |
| Owner, Verse visibility | Account 28 (persona 392), public | Account 50 (persona 304), unlisted |
| Other active member | Account 30 (persona 408) | Account 28 (persona 314) |
| Works | 3449, 3450, 3451, 3452 | 2932, 2933, 2934 |
| Stored state | `visibility='private'`. Empty legacy Reader scaffolds: no text, media `[]`, no resources, not archived, `updated_at = created_at`. | Same |

What hides them is that **per-work value**: Verse-birth scaffolding writes `private`. The access rule is unchanged and correct for drafts. `followers` is Reader's members-only value; Verse 228 is also unlisted, so non-members are refused even before the tier check. The owner decided both Verses get the change.

### B4-S21-R1: hardened owner SQL

Generated by [`reader-members-visibility.mjs`](reader-members-visibility.mjs) from pinned values that were inspected read-only at 2026-10-17T05:47:43Z.

| File | sha256 |
| --- | --- |
| [`reader-303-members-visibility.sql`](reader-303-members-visibility.sql) | `a0a345b1c33eb692d807db42273fd341f308a75db38b00f1afbea8f28e075b77` |
| [`reader-303-members-visibility-rollback.sql`](reader-303-members-visibility-rollback.sql) | `92e94a7f7a02f28587299b7cd31252d18a9bf5439912ed8acfa86a3e2f71996a` |
| [`reader-228-members-visibility.sql`](reader-228-members-visibility.sql) | `98a5488c264bd931dbbb53934aa7735ffc14d12f827cd5eef1bdebbf43cbfc4a` |
| [`reader-228-members-visibility-rollback.sql`](reader-228-members-visibility-rollback.sql) | `60534ef26bb0cac5df9c767efe745140dccf28f4605b2b74b2b8b6c171b9c5bc` |

How each file works:
- It locks the exact rows (`FOR UPDATE`, in ID order).
- It validates **every** row against its pinned state: Verse, author, persona, type, empty text, media `[]`, Reader work, not archived, no resources, the **exact `updated_at`** and the **exact metadata sha256**.
- Then it does one of three things:
  - **all rows pinned and in the starting state:** changes all of them and prints `RECEIPT: APPLIED, N rows`;
  - **all rows pinned and already in the target state:** prints `RECEIPT: REPLAY … verified, 0 changed`;
  - **anything else:** aborts with a precise reason and changes nothing. That covers a missing, archived, edited, re-dated, reassigned or otherwise-visible row, and a mixed state.
- The rollback runs the same checks in the opposite direction, so an edit made while the works were members-only is preserved.
- The final `SELECT` together with the NOTICE line is the application receipt.

**Live check:** a `READ ONLY` predicate check at 05:49:20Z matched **3/3 (228) and 4/4 (303)** rows. All are still `private`, so applying today would take the APPLIED path.

**Disposable PostgreSQL 17.6 proof:** [script](evidence/reader-visibility-pgproof.mjs), [output](evidence/reader-visibility-pgproof.txt), [first harness attempt](evidence/reader-visibility-pgproof-first-attempt.txt). **23/23 PASS:**
- The four committed files are byte-identical to the generator's output.
- For both 4-row and 3-row shapes: apply, genuine replay, rollback and rollback replay.
- Refused with no row changed:
  - an intervening private text edit, media edit or metadata edit;
  - a moved `updated_at`;
  - all rows archived, or all rows public (a zero match is not a replay);
  - a missing row;
  - a reassigned author;
  - a mixed state;
  - rollback after an edit made while members-only;
  - rollback after the owner made one row public.
- Decoy rows (another private draft and another Verse's work) stayed untouched in every case.

The first harness attempt crashed before any assertion, because `execFileSync` discards psql's NOTICE on success; it was fixed with `spawnSync`.

After you apply the SQL, the Reader list and Joined Feed show the works to each Verse's members on their next safe read. No client change is needed. The other seven scaffold Verses have no other members and are not included.

## Verification summary

- Backend tests: 697/697 Vitest and 51/51 `node:test`. Unchanged since `d1843f0d`, and the runtime is untouched this round.
- Owner SQL: 23/23 disposable-PostgreSQL cases, plus the live `READ ONLY` predicate match.
- Worker capacity: 5 first runs and 8 aligned runs on loopback. `provider-acceptance-check.py` compiles and was checked against the adapter API; it was not run.
- No agent took a production, provider or configuration action.
