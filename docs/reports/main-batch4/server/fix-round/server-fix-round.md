# MAIN-B4 fix round: server items

Answers the server's items in release findings #242 on R `2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49`, plus owner directive 16 (2026-10-17 05:30Z). Task `server-fix-release`, execution `server-mvbygvd1-33fm2`.

**No agent changed production.** There was no deploy, environment change or production SQL, and no row was rewritten. Production reads were `READ ONLY` transactions. Every capacity and SQL proof ran on loopback fakes or disposable PostgreSQL.

| Item | Outcome |
| --- | --- |
| B4-S-T1 | **Fixed** in [`d1843f0dcdf105627a62622654d502049bb799d1`](https://github.com/iamnaym0ri/rora/commit/d1843f0dcdf105627a62622654d502049bb799d1). The only `backend-logic` difference from deployed R is this test file; runtime is identical. |
| B4-08.5-ACT | **Capacity proof and owner checklist ready** (below). The server needs no runtime change: R's 50 MB routes and schema are already live. Activation needs owner configuration plus Android's gate in a new R. [C-8.3](../../contracts.md#c-83--50-mb-activation-b4-085-act) |
| Directive 16, My Library | **Traced: an explicit per-work value, not the access rule.** An owner-applied SQL with rollback is proposed. No row was changed. |

## B4-S-T1: JoinedFeed fixture

Production persona facts always select `purged_at` (B4-S18-R1). The test's fake database returns raw rows without projecting columns, so its persona helper needed the field the real projection always returns. The helper now includes `purged_at: null`.

[Results](evidence/backend-tests.txt):
- Vitest: **697/697 across 32 files**. This is every server-changed `*.test.mjs` plus the Main post-access consumers; it was 690/697 at assembly.
- `node:test`: **51/51**.

## B4-08.5-ACT: 50 MB capacity proof

**The contract stays as published.** Server routes are already live at R:
- 50,000,000 bytes per file, inclusive;
- whole multipart body 51,048,576 bytes and a 240,000 ms body deadline;
- Main and Look Into: 3 files and 150,000,000 selected bytes; Hub: 1 file;
- Hub CHECK constraints and allocator at 50,000,000 (verified in production, #235).

What stops a larger file today is the worker's screening read cap of 12 MiB. Above it a file is held for review, never released.

**Isolated worker probe:** [output](evidence/capacity-probe.txt), [probe](evidence/capacity-probe.py), [loopback fakes](evidence/capacity-fake-server.py). It ran the real `embed-worker/safety_providers.py` code (`_fetch_bytes` and `VideoIntelligenceAdapter.submit`) at the proposed values against fake storage and a fake Video Intelligence endpoint.

| Check | Result |
| --- | --- |
| Current default (12 MiB) | A 50,000,000-byte object is refused by the read cap, so the item is held. This is today's behaviour. |
| Proposed `RORA_SCAN_MAX_INLINE_BYTES=50000000` | Exactly **50,000,000** bytes is read. **50,000,001** is refused before the download completes, so it is held. |
| Proposed `RORA_VIDEO_INLINE_MAX_BYTES=50000000` | Accepted inside the code clamp of 1,024 to 67,108,864 bytes. |
| Inline request | `submit()` sends a **66,666,813-byte** JSON body. Its base64 content is 66,666,668 characters and decodes to exactly 50,000,000 bytes. |
| Provider refuses the size (HTTP 413) | Classified `failed / coverage / request_too_large`: the item stays held for review and is never released. |
| Memory, video lane | Baseline 27 MiB. **One job peaks at 266 MiB** (about 240 MiB per job). **Four concurrent jobs peaked at 486 MiB** on loopback, where they overlapped only partly. Fully aligned worst case: about **0.96 GiB above baseline** with the default 4 video slots. |
| Memory, image lane | Decode memory is bounded by the 64 MP pixel cap, as today. The larger byte cap adds only the fetched copy, about 2 × 50 MB per job, for 4 image slots. Vision requests stay at 8 MiB. |
| Timeouts | Storage read: 20 s per socket read. Google submit: 60 s connect/read. Operation window: 600 s. The worker clock is unchanged. |

### Limits this proof cannot close in isolation, for the owner

1. **Google's inline limit is undocumented.** Google documents a 50 GB video limit but no cap on inline `inputContent` or request payload ([quotas](https://docs.cloud.google.com/video-intelligence/quotas), [annotate](https://docs.cloud.google.com/video-intelligence/docs/reference/rest/v1/videos/annotate)). If Google rejects a 66.7 MB request, that clip is held for human review: fail-closed, but not automatically delivered. Only a real provider call can settle this, and agents must not make one.
2. **Storage path speed.** The worker reaches storage through the private bridge and the `/storage/v1/` proxy route, whose timeout is **30 s**. A 50,000,000-byte read must finish within it, which needs at least **13.3 Mbit/s (1.67 MB/s)** sustained. Today's 12 MiB cap needs only 3.4 Mbit/s. A slower read fails and the item is held.
3. **Worker memory headroom.** Compare the about +0.96 GiB worst case with the worker service's memory limit and its normal use, which includes the embedding models.

## Owner checklist for 50 MB

You apply every step; agents never do. Apply steps 1–3 before installing the new R that opens the client gate. They are safe now: current clients never send more than 12 MiB.

1. **Cloudflare:** read the zone's maximum upload size for `api.rorasocial.com` and confirm it is at least **51,048,576 bytes**. Free and Pro plans allow 100 MB. Post the reading in the relay (`owner: Cloudflare upload limit = …`).
2. **Storage path:** time a read of one existing object of at least 40 MB from the worker's network path, or use the bridge's existing recon measurement. If it is under 13.3 Mbit/s, raise the Envoy `/storage/v1/` route timeout from `30s` to `120s` (same margin as today) and restart only the proxy.
3. **Worker service environment** (Railway worker, not the API):
   - `RORA_SCAN_MAX_INLINE_BYTES=50000000`
   - `RORA_VIDEO_INLINE_MAX_BYTES=50000000`
   - If the worker has less than 1 GiB of headroom, also set `RORA_MEDIA_VIDEO_CONCURRENCY=2`. That halves the worst-case extra to about 0.5 GiB.

   Leave every other limit unchanged: the Vision 8 MiB budget, video probe, operation window, and pixel and frame bounds.
4. **Verify** the worker's health after it restarts, then confirm in the relay with the values applied and the Cloudflare reading.
5. **Rollback:** remove the two variables (defaults return to 12 MiB) and any concurrency override. Files above 12 MiB then stay held for review. No data is lost and nothing is released.

The new R (with Android's gate open) is then installed on both phones. Deploying it is optional for the backend, because its runtime equals the deployed R; the server's verification will check that the backend difference is test-only.

## Directive 16: My Library (Verse 303) works for members

Trace: [read-only production rows and proof](evidence/reader-303-trace.txt).

| Fact | Value |
| --- | --- |
| Verse | 303 `my-liblary`. Owner: account 28. Public; Reader recipe. |
| Members | Account 28 (owner, persona 392) and account 30 (member, persona 408, active since 2026-10-15). |
| Works | **3449, 3450, 3451, 3452**: `rora_posts.visibility = 'private'`, author account 28, created 2026-09-13 01:35:28Z within 0.6 s of each other. Empty body, no media or resources, titles only, not archived. 3449 has 1 comment and 1 like; 3452 has 6 comments, all from account 28. |
| What hides them | That stored **per-work value**. Verse birth wrote it: Reader scaffolding (`verseArch/translation/recipes/reader/index.mjs`) creates empty topic containers as `private`. These rows predate the `readerScaffold` marker, so the field is null on all four. |
| The rule | Unchanged and correct for drafts. In the Reader collection a non-owner sees `public`, `followers` and `members`; `private` is owner-only. Main's Verse post rule is the same: `followers`, `members` and `verse_only` need active membership. Changing the rule would expose every author's real private drafts on the platform, so it stays. |

**Proposal (owner-applied, not run):** [`reader-303-members-visibility.sql`](reader-303-members-visibility.sql), sha256 `1267fd38…`, and [rollback](reader-303-members-visibility-rollback.sql), sha256 `745282f3…`.
- It sets `visibility='followers'` (Reader's members-only value) on exactly those four rows.
- It is guarded by ID, Verse, author, Reader work kind, not-archived and current `private`, in one bounded transaction.
- It changes 4 rows the first time and 0 on replay. Any drift aborts the transaction.
- A visibility-only update fires no moderation hold, since the hold triggers react only to insert or a `moderationGate` change.
- Results on disposable PostgreSQL: 4 rows changed, then 0 on replay; another Verse's work and another private post untouched; rollback restores 4; a drifted row refuses the whole run.
- R's access rule on the exact facts:

  | Value | Account 30 (member) | Account 28 (owner) | Non-member | Anonymous |
  | --- | --- | --- | --- | --- |
  | `private` | no | yes | no | no |
  | `followers` | **yes** | yes | no | no |

The same pattern applies elsewhere: all 32 private Reader works on the platform are empty owner scaffolds, in Verses 227, 228, 237, 238, 291, 296, 303, 307 and 310.
- Only **228** (Quiet Machines, owner **account 50**, works 2932–2934) also has another member: account 28 is that member and so sees none of them.
- Because those are another account's works, they are **not** included. Tell the server if you want the same change for 228 or for every scaffold Verse.
- The other seven Verses have no other members, so they show no member-visible effect today.

No client change is needed. After the SQL, the Reader list and Joined Feed show the works to account 30 on the next safe read.

## Verification summary

- Backend tests: 697/697 Vitest and 51/51 `node:test`. The legal bindings are unaffected, because test files are not bound.
- Worker capacity probe: 5 runs, all as listed above.
- Owner SQL proof on disposable PostgreSQL 17.6: 6 checks; the container was removed.
- Read-only production trace, plus the asserted access matrix.
