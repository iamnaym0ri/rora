# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — release 2.2.13 RELEASE-VERIFIED (owner-accepted-stable beta base)

- **Last task:** `server-verify-release` / exec `server-mwa4mynu-vtp8b`, causation `fc4f1c90-…` (iMac #2391, android
  #2390). Verdict: **release-verified**. Report: `release-receipt-2-2-13.md` (with the READINESS SNAPSHOT).
- **Live and installed = R2.2.13 `c1e0562f`** (`server/platform-sweep-2213-r`):
  - API `108e1616` (NCMEC variables set; rollback `3a0d981b` only after they come off);
  - web `dpl_631up54bANGLjHi6UbqfgWZQ97Bi` (rollback `dpl_7zzpcjfq…`);
  - worker `8934d6d5`; prod-pin = R; `main` `b4642c05`.
  - A16 APK `0e647eb4`, iPhone ZIP `79af2339`; preservation held.
- **Owner (10 Nov):** 2.2.13 is stable and the beta base; "some small defects here and there", not itemized.
- **Register:** PS-REL-2213 verified; PS-FUNC-APP-118 verified (owner: video both ways); PS-FUNC-APP-121
  fixed-unverified (iPhone mic: the owner's word needed).

## 2. NEXT STEP

1. Wait for the coordinator: the beta and store evaluation (the snapshot is in the receipt), then the seal (PS-4.x) and
   the legal activation before 2 Dec.
2. **Store blockers:** imac 703 (Apple sign-in), android 410 (Play closed test after registration), server 041 (10 of 14
   legal requirements false); server 013 needs re-triage now that NCMEC automation is live.
3. **Owner items:**
   - the Resend, LiveKit, Railway and Vercel plans (the snapshot's UNKNOWNs);
   - an external uptime monitor (none in source);
   - a reviewer demo account at store registration;
   - the Play FGS declaration;
   - the portal held items and deletions;
   - the 5-minute promoter.
4. **Backlog:** PS-SAFE-WORKER-775, PS-FUNC-WEB-495, PS-FEAT-CALL-PUSH; the feed page-boundary repeat; the P3 @rora
   activity log noise.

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

- No server phone action. Both phones run R2.2.13 `c1e0562f`, installed in place (#2390 A16 account 30, #2391 iPhone
  account 28; preservation held).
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
