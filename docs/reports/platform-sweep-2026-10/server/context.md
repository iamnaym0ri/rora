# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — release 2.2.13: RELEASE-SOURCE R on `server/platform-sweep-2213-r` (awaiting the owner's grant)

- **Last task:** `server-assemble` / exec `server-mwa0b9dn-jfxnp`, causation `072c663a-…` (iMac PASS #2380 on
  `17f1aea1`; hosted 10/10). Proposal: `release-proposal-2-2-13.md`. Evidence:
  `evidence/release-2-2-13-assembly/`. Report: `round-2213.md` §6.
- **R = the head of `server/platform-sweep-2213-r`** (the handoff names the SHA) = `17f1aea1` + the r11 flag commit
  (`reviewedFinalDocuments: true`; the owner confirmed the full r11 text 10 Nov) + docs. Fast-forward from live
  `4b679c6d` and from `17f1aea1`.
- **What ships:** the API (NCMEC reporter, catalog r11), the web (Aesthetic, calls, Child Safety page, r11) and both
  phones (native call changes). Worker and portal unchanged; no migration.
- **Grant order:** P0 → API (`rel.mjs deploy R 3a0d981b… 4b679c6d…`; NCMEC variables ABSENT) → A2 (the owner applies
  the 3 NCMEC variables, `production`, redeploying R) → web → L11 (`8087719c`) → smoke → receipt. Rollback removes
  the variables first, then API `3a0d981b`; web `dpl_7zzpcjfq…`; L11 rollback `a8391885`.
- **Live = R2.2.9 `4b679c6d`** (API `3a0d981b`, web `dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e`, worker `8934d6d5`); installed
  on both phones.

## 2. NEXT STEP

1. The owner's one-time grant runs `release-proposal-2-2-13.md`. `rel.mjs ci R` must show 10/10 on exactly R.
2. After Backend live: `server-verify-deploy` (read-only: health on R, the NCMEC variable names, no partial-config
   line, legal upcoming = r10 + r11, `/privacy` and `/child-safety`). Then both phones install R; 782/783 are checked
   on the device. Then `server-verify-release`.
3. **Owner choices:** the 5-minute promoter (default stays). Portal: 3 class-A + 1 class-D held; 2 review-pending
   deletions. Outside the release: the Play FGS microphone declaration.
4. **Backlog:**
   - PS-SAFE-WORKER-775, PS-FUNC-WEB-495, PS-FEAT-CALL-PUSH;
   - the feed page-boundary repeat;
   - the P3 @rora activity log noise.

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

- No server phone action. Both phones installed R2.2.9 in place (#2343, #2345; A16 account 30, iPhone account 28),
  then the owner-direct 2.2.10–2.2.12 client fixes (outside the relay). The iPhone 2.2.12c (camera flip) is blocked
  on UI Automation (#2365).
- No install before android-release / ios-release; the owner tests the phones.
- Historical unknowns stay UNKNOWN, with no replay.
- Photo312/event1917, Video323/event1928 and the closed recovery proof are untouched.
- MAIN UI TOUCHED: none. Server social delta: 0.

## 5. WHAT NOT TO REDO

- The 2.2.9 deploy verification and install reconciliation are done (`release-2-2-9-verification.md`,
  `release-receipt-2-2-9.md`); do not redo them.
- The r11 build and the L11 SQL are generated: re-run `legal-r11-build.mjs` (idempotent) and `legal-r11-notice.gen.mjs`
  only if the catalog changes. `client-build-check` is refused in `server-fix-release`, so don't retry it there.
- The S-01 catalog read is done (`evidence/round-226/catalog-prereq*.json`).
- Do not rewrite S-05, S-06, S-08 or S-02: cherry-pick them.
- No reset, clean or discard of the worktree. No other checkout. No daemon restart. Never use the parking files
  or `.env` secrets.
- No subagents. No time estimates.
- Report: `docs/reports/platform-sweep-2026-10/server/round-226.md`.
