# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — round 2.2.6 server-fix; branch server/platform-sweep-226 pushed

- **Task:** `server-fix` / exec `server-mw68xwln-w8qnd`, attempt a4 (the owner reloaded the SSH agent).
  Causation `4218fbc1-8308-452b-8c8f-d98d6aca1953` (owner fix-plan #2123). Brief Part 6 governs
  (`~/.local/state/rora-relay/briefs/PLATFORM-SWEEP-r4.md`).
- **Branch:** `server/platform-sweep-226`, from `4f7304b8` (android's owner-passed UI round; base `c9f16887` =
  live `868614a3` + receipt). The worktree is on it. `local/s226-pre` is the old local branch, now superseded:
  never push it.
- **Commits:**
  - `442a255d` S-05 + S-06 + S-08 + 4 binding refreshes
  - `bb148f0e` S-02 PhotoDNA + migration 43
  - `22db486b` / `a6a1b3de` docs
  - the S-01 commit, then this docs commit (the handoff names the head)
- **Last handoffs:**
  - #2132 `blocked` (a3; SSH)
  - #2134 `blocked` for the ios review (`server-mw69h0k0-z2bv2`, ios-source `2578550d`)
  - this turn: `server-work`
- **The ios review is still owed:** its retry runs as its own task. Scope: the native delta
  `1a915ab0..2578550d`. Check bridge-name parity with android `992c462c` (`setIncomingRing({active,maxMs})`,
  `setCallAudio`); system permission first; WKWebView capture granted only for Rora's origin; usage strings;
  no new background mode or entitlement; iPhone only; the privacy manifest.

## 2. NEXT STEP

1. **S-03** is done on source (`round-226.md` section 5b; migration 44, PG17 11/11; 12 reporter tests).
2. **S-04:** the research is done (`round-226.md` section 5d: no detection API or webhook, email only). Next,
   BUILD the owner portal action "Cloudflare CSAM notice":
   - resolve URL/path → object;
   - migration 45 `withhold_media_object_v1` (withholds + events + `enqueue_media_invalidation_v1`; "already
     withheld" on a re-paste);
   - service-authority download, then `handleKnownContentMatch` with provider `cloudflare_csam_scanning` and
     `publiclyAvailable` true;
   - a root step-up audited route, plus the Safety-screen form.
   The coordinator review of 5b140fbb is done: the migration 43 behavioural verify is added (proof 9/9).
3. **S-07/S-09** legal (route decided: an r10 correction revision, see `round-226.md` section 8).
4. **S-10** only if found.
5. **server-source** with full CI once the server part is complete.
6. Fold android's cumulative `legal-binding-request.json` (android/platform-sweep-226) at the server-source.

## 3. OPEN ITEMS / REGISTER / DECISIONS

Done on source this turn (all fixed-unverified):

| Item | Register | What |
|---|---|---|
| S-05 | PS-LEGAL-API-110 (supersedes PS-LEGAL-API-DEL-ALERT) | review-waiting deletion keeps `essential.account_deletion` failed (`deletion_review_pending`); no repeat mail; warning log |
| S-06 | PS-DEL-API-112 | outreach draft creator classified as anonymise |
| S-08 | PS-LEGAL-API-111 | a held account is hidden from search, profile, `/pullUser` and friend requests |
| S-02 | (feature) | PhotoDNA matcher OFF by default; migration 43 bucket (sensitive, pre-approved, PG17 7/7) |
| S-03 | PS-3.23 (implemented, OFF, unverified against NCMEC) | automated CyberTipline reporter: one report per case (migration 44), in-memory bytes, manual fallback, portal state |
| S-01 | (accepted as owner) | `GET /calls/incoming`, `createCall` `video` (`call_media`) and the `verseName` card; contract `call-incoming-226.json` + 6 route tests |

- **Whole vitest:** 4735/4735 (after S-03). **Legal:** 357 bindings, `activationAllowed=false`.
- **Release note for S-11:** live has completed 2 / alerted 2 / verified 0, so after deploy health shows
  `account_deletion` failed until the owner verifies both. Expected.
- **S-01 catalog:** `call_events.event_type` is text with no CHECK, enum or trigger, so `'call_media'` needs no
  migration.

Next items:
- **S-03 (done on source):** a new per-case state on `child_safety_cases` (migration 44), not the human-review
  outbox `child_safety_report_submissions` (left unchanged). The upload uses the in-memory original (the API can't
  open the sealed copy). S-04 passes `publiclyAvailable: true` in the match context for Cloudflare-found public
  items.
- **S-04:** confirm from Cloudflare docs whether the CSAM-tool detections are exposed by webhook or API. If not,
  build a portal action, "Cloudflare CSAM notice".
- **S-07/S-09:** route decided: never edit the noticed r9 bytes; a new r10 = r9 plus only the deletion
  correction, with a changelog line; correct non-noticed copy now. Also the Cloudflare line now, and the PhotoDNA
  text staged, not active.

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
