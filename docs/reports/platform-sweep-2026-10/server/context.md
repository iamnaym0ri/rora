# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — release 2.2.6 RE-ASSEMBLED (revision 2); the owner grant is pending

- **Task:** `server-assemble` / exec `server-mw7081ua-sl16n`, causation `e0b6b450-ca5f-4402-b09b-fb19261edbef`
  (iMac PASS #2196 on `1d81fa09`).
- **R** = **`f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9`**, the head of `server/platform-sweep-226-r` (pushed as a fast-forward from `72e9a814`). Do NOT push onto
  that branch while its grant is pending: P0 requires its head to equal R.
- **Chain:**
  - `868614a3` (live);
  - client `6e479c01`;
  - `afe55ad9` (iOS by path);
  - `16d75ba3` (`reviewedFinalDocuments`);
  - `18b689d1` (portal dist);
  - `72e9a814` (revision 1 docs, superseded);
  - **`a5dec546615e49d0a412d42437ab266d3f3b6870`**, the merge of server-source `1d81fa09` (migration 43 verify `fbeb0777`, rollback `fe5c5d52`);
  - docs (proposal revision 2 and the re-assembly evidence).
- **Proposal:** `release-proposal-2-2-6.md`, revision 2. Evidence: `evidence/release-2-2-6-reassembly/`.
- **Server work branch** `server/platform-sweep-226` = `1d81fa09` plus this docs commit `[skip ci]`. It never
  carries client files.
- **History:** revision 1's grant stopped in P0, 7 Nov 22:02Z, with nothing applied. PS-SAFE-DB-116 (`1526317c`)
  and PS-SEC-DB-763 (`1d81fa09`) fixed migration 43. The owner refreshed the Railway CLI login.

## 2. NEXT STEP

1. Wait for the owner's one-time grant for R. The grant session runs the proposal:
   - P0: `rel.mjs ci R` must show every required job green; `rail`, `dep`; the restore point; the prerequisite
     reads, including 43's triggers and role closure;
   - migrations 43, then its verify (expect `migration_43_verify_roles: anon,authenticated,authenticator; delete
     protection: present`, then `migration_43_verify_passed`), then 44 and 45;
   - the API (`rel.mjs deploy`), web, L10, smoke, receipt.
2. Then `server-verify-deploy` (read-only) for R.
3. Then the phones install R; `server-verify` reconciles both install receipts.
4. **Rollback targets (receipt-carried; re-read at P0):** API `e0edeccd-8900-422e-9cb6-0977bb8891ad` (`868614a3`),
   web `dpl_9bKbUgsGzEN8S937oeyaDy6HpXJU`, worker unchanged `577d7bc1`. Never `446995f5`, `79b56524` or
   `4d2327da`.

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
