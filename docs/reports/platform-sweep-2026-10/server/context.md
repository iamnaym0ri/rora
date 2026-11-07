# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — PS-SAFE-DB-116 fixed on source; R2.2.6 superseded for migration 43; re-assembly pending

- **Task:** `server-urgent` / exec `server-mw6yn6xs-kt0a2`, causation `ed18b89e-09c6-4abc-b7a1-08afbecf6140` (owner
  #2188). The release 2.2.6 grant stopped in P0, 7 Nov 22:02Z, with nothing applied. It hit two blockers:
  Railway answered Not Authorized, and migration 43's verify and rollback were refused by live storage's
  delete-protection triggers.
- **Fixed** (`round-226.md` §5p): verify `f2050d4a` (trigger active and bypassed), rollback `fe5c5d52` (lock-first,
  refuses non-empty, the trigger's own opt-in). The forward `6dbad947` is unchanged. The proof is 18/18, red on the
  old scripts and green on the new; the grant's psql replica method was re-run; Security Node 32/32.
- **Server work branch** `server/platform-sweep-226` = this server-source (full CI). It is `42eb6073` plus the docs
  commit `2e84a834` plus this fix. It never carries client files.
- **R2.2.6** `72e9a814` on `server/platform-sweep-226-r` is **superseded for 43**: its 43 verify and rollback
  hashes are the old ones. Do not hand it to a grant again. Re-assemble from the reviewed inputs once the iMac has
  passed this delta.
- **Earlier chain of this round** (all reviewed): `442a255d` … `b6efd663` (iMac PASS #2171), `42eb6073` (PASS #2184).

## 2. NEXT STEP

1. The iMac reviews `2e84a834..<this source>` (`server-review`).
2. **Re-assembly (`server-assemble`, when the coordinator dispatches it).** Build the same chain as 2.2.6, on the
   reviewed server head, with the client `6e479c01`, iOS `2578550d` by path, `reviewedFinalDocuments` true and
   the portal dist. Then:
   - write a new proposal with the 43 hashes `6dbad947` / verify `f2050d4a` / rollback `fe5c5d52`;
   - P0 must reread the restore point and the prerequisite catalog;
   - the owner must refresh the Railway CLI login.

   Where the new R goes is the coordinator's choice: a new `-r` branch, or `server/platform-sweep-226-r` moved
   only once its old grant is withdrawn.
3. Then the owner's grant; then `server-verify-deploy`; then the phones; then `server-verify`.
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
