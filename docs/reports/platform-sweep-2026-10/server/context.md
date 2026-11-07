# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — round 2.2.6 server-fix, work committed LOCALLY, not pushed

- **Task:** `server-fix` / exec `server-mw68xwln-w8qnd`, attempt a3; a2 failed on the runner login with 0 side
  effects. Causation `4218fbc1-8308-452b-8c8f-d98d6aca1953` (owner fix-plan #2123). Brief Part 6 governs
  (`~/.local/state/rora-relay/briefs/PLATFORM-SWEEP-r4.md`).
- **Blocker:** `~/.ssh/rora-agent.sock` answered with NO identity for the whole turn, so every fetch and push
  failed (publickey). The handoff is `blocked`, with the owner's ssh-add step.
- **The base could not be fetched:** `4f7304b8` (origin/android/platform-sweep-225-ui; base `c9f16887` = live
  `868614a3` + receipt). So `server/platform-sweep-226` does not exist yet.
- **Local branch `local/s226-pre` from `c9f16887`** in `/home/iamnaym0ri/projects/rora-main-b4` (the worktree's
  original branch `server/platform-sweep-22-r` @ `6c8e32d7` is unchanged):
  - `49fabda6` S-05 + S-06 + S-08 + 4 legal binding refreshes
  - `d296c69e` S-02 PhotoDNA + migration 43
  - the docs commit with `round-226.md`, `findings.json` (+110, +111, +112) and this file

- **Also blocked (same cause): `server-review-ios` / exec `server-mw69h0k0-z2bv2`** for the iMac ios-source
  `2578550de1b7d0d23561d3fc1eb63a6fcbf629f6` (#2129, base `1a915ab0`, native baseline `d2c298e7`). The commit is not
  local and the raw URL is 404 (private). Review scope on retry (coordinator note): a native delta from `1a915ab0`
  (the last pass). Check that the bridge names and arguments match Android (`setIncomingRing({active,maxMs})`,
  `setCallAudio`); system camera/mic permission first, with WKWebView media capture granted only for Rora's own
  origin; accurate `NSCameraUsageDescription`/`NSMicrophoneUsageDescription`; no new background mode or
  entitlement; iPhone-only family; privacy manifest against actual use. Android A-02 is in `992c462c`
  (android/platform-sweep-226, #2130): compare the method names.

## 2. NEXT STEP (the retry)

1. **Verify access:** run `git fetch origin`; `ssh-add -l` is not the test.
2. **Rebuild on the real base:**
   1. `git switch -c server/platform-sweep-226 4f7304b8` (keep the coordinator's commits as they are).
   2. `git cherry-pick c9f16887..local/s226-pre`.
   3. If `shared/legal/release.json` conflicts, recompute the sha256 of the 4 bound files on the new head.
3. **Re-check on the new head:**
   - the whole vitest: `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=ci-fixture-key npx vitest run`;
   - `node scripts/checkLegalRelease.mjs` (only the 4 expected pre-activation issues);
   - `assertLegalArtifactIntegrity`;
   - `node tests/photoDnaRuntimeBucket.pgproof.mjs` (7/7) and `node tests/canonicalActorErasure.pgproof.mjs` (14/14).
4. **Push** `[skip ci]` to `server/platform-sweep-226` and publish ONE `server-work`. Recipients are android and
   imac.
5. **Then continue, in order:**
   1. S-01: review android's server changes in `4f7304b8` as their owner (`GET /calls/incoming`, `createCall`
      video + `call_media`, the `verseName` card) and add fixtures. The catalog answer is already done: no
      migration.
   2. S-03 NCMEC reporter, OFF.
   3. S-04 Cloudflare intake: research first.
   4. S-07/S-09 legal texts.
   5. S-10 only if found.
   6. server-source with full CI when the server part is complete.

## 3. OPEN ITEMS / REGISTER / DECISIONS

Done on source this turn (all fixed-unverified):

| Item | Register | What |
|---|---|---|
| S-05 | PS-LEGAL-API-110 (supersedes PS-LEGAL-API-DEL-ALERT) | review-waiting deletion keeps `essential.account_deletion` failed (`deletion_review_pending`); no repeat mail; warning log |
| S-06 | PS-DEL-API-112 | outreach draft creator classified as anonymise |
| S-08 | PS-LEGAL-API-111 | a held account is hidden from search, profile, `/pullUser` and friend requests |
| S-02 | (feature) | PhotoDNA matcher OFF by default; migration 43 bucket (sensitive, pre-approved, PG17 7/7) |

- **Whole vitest:** 4717/4717. **Legal:** 357 bindings, `activationAllowed=false`.
- **Release note for S-11:** live has completed 2 / alerted 2 / verified 0, so after deploy health shows
  `account_deletion` failed until the owner verifies both. Expected.
- **S-01 catalog:** `call_events.event_type` is text with no CHECK, enum or trigger, so `'call_media'` needs no
  migration.

Next items:
- **S-03:** reuse `child_safety_report_submissions` (live: 0 rows; states submitted / finished / retracted /
  unknown) and `moderationArch/childSafety/childSafetyReportingService.js`. The variables are
  `NCMEC_CYBERTIP_USERNAME`, `NCMEC_CYBERTIP_PASSWORD`, `NCMEC_CYBERTIP_ENVIRONMENT`. It is OFF when unset, and the
  manual reporter stays as today. Mark it "unverified against NCMEC". Evidence is sealed to the owner's offline
  key; the brief says to decrypt in memory for upload.
- **S-04:** confirm from Cloudflare docs whether the CSAM-tool detections are exposed by webhook or API. If not,
  build a portal action, "Cloudflare CSAM notice".
- **S-07/S-09:** the deletion wording ("beta: manual processing", r9 p10/t16) and the Cloudflare line. The
  PhotoDNA text is staged, not active. Changing noticed r9 changes its hashes; ask the coordinator for the route.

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
