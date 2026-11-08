# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — round 2.2.7: RE-ASSEMBLED RELEASE-SOURCE R on `server/platform-sweep-227-r` (awaiting the owner's grant)

- **Last task:** `server-assemble` / exec `server-mw89jfaz-bp8me`, causation `45dd4de1-…` (iMac PASS #2277 on
  `a40fa619`; coordinator lean review PASS). Proposal: `release-proposal-2-2-7.md` (re-assembly). Evidence:
  `evidence/release-2-2-7-assembly/`. Report: `round-227.md` §13.5, §14.
- **R = the head of `server/platform-sweep-227-r`** (the handoff names the SHA) = product `a40fa619` + one docs commit.
  It supersedes the first 2.2.7 release-source `54b3f268` (#2264).
  - `a40fa619` = `54b3f268` + `2785748f` (mapping `.2`, 125) + `4e4d2c90` (one-line island, 126; owner-directed write in
    android's territory) + `4aeb6b01` docs + `8358469a` (770/771) + `a40fa619` (770 residual/772).
  - `54b3f268` = product `7adcd67c` = android `5a061584` + iOS 766 by path from `ba8ca5ca`; server-source `4204a891`.
- **Checks on the product export:** vitest 4825/4825; vite build PASS (freeze 9813/9813); island 18 + 1; worker CI 8/8
  and the iMac probes; legal 357 OK; lockfiles equal live; `backend-logic` identical to `54b3f268` (33 PG17 carry).
- **Production steps:** P0 (`rel.mjs ci R`), M-1 read; migrations 46 then 47 (+ verifies, D-066 reads); the worker
  (mapping `.2`, rollback `577d7bc1`); the M-1 follow-up (one guarded UPDATE to `.2` only if `10-06.1` or `11-08.1` is
  pinned); the API (rollback `bb003461`); the web (rollback `dpl_Bsm1i7YR6HSZgJjpsj6QE7oktNJy`); M-2 class counts (the
  owner releases in the portal); smoke. No variable; no legal document step.
- **Live:** still R2.2.6 `f8b758bf`.
- **The working branch `server/platform-sweep-227`** stays at `60f2b916` (superseded, unused). This worktree has the
  local branch `server/platform-sweep-227-r` checked out (tracks origin).

## 2. NEXT STEP

1. The owner's one-time grant for the server's direct session runs `release-proposal-2-2-7.md` (P0: `rel.mjs ci R`, all 10
   required jobs on R).
2. After Backend live: `server-verify-deploy` (read-only), then both phones install R, then `server-verify-release`.
3. Backlog: PS-SAFE-WORKER-773 (video sampler partial answers), PS-FEAT-CALL-PUSH, 495. Owner choice open: Vision setup
   failures and video hold under `.2`.

## 3. OPEN ITEMS / REGISTER / DECISIONS

Done on source this turn (all fixed-unverified):

| Item | Register | What |
|---|---|---|
| S-05 | PS-LEGAL-API-110 (supersedes PS-LEGAL-API-DEL-ALERT) | review-waiting deletion keeps `essential.account_deletion` failed (`deletion_review_pending`); no repeat mail; warning log |
| S-06 | PS-DEL-API-112 | outreach draft creator classified as anonymise |
| S-08 | PS-LEGAL-API-111 | a held account is hidden from search, profile, `/pullUser` and friend requests |
| S-02 | (feature) | PhotoDNA matcher OFF by default; migration 43 bucket (sensitive, pre-approved; proof now 18/18) |
| urgent | PS-SAFE-DB-116 (P1) | 43 verify/rollback vs live storage delete-protection triggers (§5p) |
| iMac #2192 | PS-SEC-DB-763 (P2, iMac's ID) | 43 verify enumerates the full SET-enabled role closure (§5q) |
| S-04 | (feature) | Cloudflare CSAM notice: withhold first (migration 45), then the normal match handling, root portal action |
| S-03 | PS-3.23 (implemented, OFF, unverified against NCMEC) | automated CyberTipline reporter: one report per case (migration 44), in-memory bytes, manual fallback, portal state |
| S-01 | (accepted as owner) | `GET /calls/incoming`, `createCall` `video` (`call_media`) and the `verseName` card; contract `call-incoming-226.json` + 6 route tests |

- **S-07 (PS-LEGAL-WEB-113), S-09 (PS-LEGAL-WEB-114 deferred to the NCMEC switch-on) and S-10 (no server cause;
  PS-FUNC-API-115 P3, fixed on source in 5i):** `round-226.md` 5f–5h; texts in `legal-226.md`.
- **PS-FUNC-API-115:** fixed on source (5i).
- **iMac #2152 R1–R7 (756–762):** fixed on source (5j): the Cloudflare intake (migration 45 corrected), strict NCMEC
  answers, claim hand-off and a truthful alert, readiness- and generation-bound reuse, incoming calls by membership,
  deletion alerts not starved, a 503 on an unreadable hold. All 8 iMac fixtures no longer reproduce.
- **Whole vitest:** 4793/4793. **Legal:** 357 bindings, `activationAllowed=false`, the r10 selection, 7 interim
  notices.
- **Release note for S-11:** live has completed 2 / alerted 2 / verified 0, so after deploy health shows
  `account_deletion` failed until the owner verifies both. Expected.
- **S-01 catalog:** `call_events.event_type` is text with no CHECK, enum or trigger, so `'call_media'` needs no
  migration.

Next items:
- **S-03 (done on source):** a new per-case state on `child_safety_cases` (migration 44), not the human-review
  outbox `child_safety_report_submissions` (left unchanged). The upload uses the in-memory original (the API can't
  open the sealed copy). S-04 passes `publiclyAvailable: true` in the match context for Cloudflare-found public
  items.
- **S-04 (done on source):** the owner portal action; Cloudflare has no detection API (cited in `round-226.md` 5d).
- **S-07/S-09:** done on source: r10 + `deletion-interim` + `cloudflare-edge-check`, grant step L10 (PG17 10/10).

Standing rules:
- No production write, deploy, variable or user email. Read-only catalog reads use the audit role
  (`docs/reports/platform-sweep-2026-10/server/evidence/catalog/ro-client.mjs`, `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`).
- PhotoDNA licence rules (Part 6 S-02) are binding.
- `[skip ci]` on intermediate pushes; full CI only on source and release heads.

## 4. PHONE / PRESERVATION STATE

- No server phone action. The phones are as at #2118/#2119: release 2.2.5 is installed in place; A16 account 30,
  iPhone account 28.
- No install before android-release / ios-release; the owner tests the phones.
- Historical unknowns stay UNKNOWN, with no replay.
- Photo312/event1917, Video323/event1928 and the closed recovery proof are untouched.
- MAIN UI TOUCHED: none. Server social delta: 0.

## 5. WHAT NOT TO REDO

- The S-01 catalog read is done (`evidence/round-226/catalog-prereq*.json`).
- Do not rewrite S-05, S-06, S-08 or S-02: cherry-pick them.
- No reset, clean or discard of the worktree. No other checkout. No daemon restart. Never use the parking files
  or `.env` secrets.
- No subagents. No time estimates.
- Report: `docs/reports/platform-sweep-2026-10/server/round-226.md`.
