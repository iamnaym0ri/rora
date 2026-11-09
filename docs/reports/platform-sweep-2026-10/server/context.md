# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — round 2.2.8 "Pexels as posts": SERVER-SOURCE with android's final fold on `server/platform-sweep-228`

- **Last task:** `server-contract-request` / exec `server-mw8jsbro-funzj`, causation `eca8097e-…` (android #2310: the
  final client fold, 4 bindings + `/arms/102/bodyHash`; `round-228.md` §8).
- **Before it:** the retried address-review `server-mw8je855-8pzpc` published `e76f4696` (778/779; iMac #2308) as
  server-source #2312; `round-228.md` §7. Contract `contracts/pexels-as-posts-2026-11-09.md` `.2` + `.fixtures.json`.
- **Source = the head of `server/platform-sweep-228`** (also pushed as `-228-r`; the handoff names the SHA) =
  `e76f4696` + ONE fold commit, fast-forward. On this server-only head, Legal Artifact Integrity and Frontend Lint And
  Build are red only on the 4 folded client files and the bodyHash (combined tree with android `b18d4d5e` green:
  `evidence/round-228/combined-check.txt`).
  - 778: `likeSeedAssetAsPost` applies the like route's `resolvePostPrivateAccess` after the reader check, before any
    write.
  - 779: migration 50 `promote_seed_asset_with_likes_v1` (promote + carry in one transaction); the separate carry call
    is removed.
- **Accepted at #2308 and unchanged:** materialization lock/identity, migrations 48 and 49 (byte-identical), comments,
  boards and reports, the nested `curation`, the numeric exclusions. Hosted CI was 10/10 on `7aff4fd2` (iMac).
- **Live is still R2.2.7 `1813399e`** (deploy-verified #2294; installed #2297/#2298). The 2.2.7 receipt and
  verification docs are on `server/platform-sweep-227-r` (`6fccd605`, `e4e6449a`).
- **Key fact:** every eligible Pexels image is already an @rora post (the 5-minute promoter since March; the feed is
  posts only); no backfill.

## 2. NEXT STEP

1. The iMac reviews `e76f4696` (#2312: 778/779) and the fold commit on top. android incorporates the head once and
   publishes ONE all-10-green client-source.
2. The release proposal (at assembly):
   - 48, then 50, before the API deploy, with their verifies;
   - 49 only on the owner's word (sensitive: name the restore point; verify; receipt counts);
   - rollback order 49 → 50 → 48;
   - the API deploy; no env change.
3. Owner choices: migration 49; whether the 5-minute promoter stays (default: stays).
4. Still open from 2.2.7: owner portal items (3 class-A + 1 class-D held; 2 review-pending deletions); backlog
   PS-SAFE-WORKER-775, PS-FUNC-WEB-495, PS-FEAT-CALL-PUSH.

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
