# PhotoDNA switch-on release — 11 November 2026

**Release:** API-only release **2.2.13a** (not 2.2.14, which is reserved for the phone release).
**Release head R′:** `e1b2692e9d918f646bf7556a4de80cdb9f6e73ba` on `server/platform-sweep-2213a-r`.
**Built from:** prod-pin R `c1e0562f607591bb36cc0bd63363f01a8894f86e`.
**Work folder:** `/home/iamnaym0ri/rora-photodna-2213a/` (own sparse clone `wt/`; `docs/parking*` not checked out).

## Status

| Part | State |
|---|---|
| 1. Abstain on images PhotoDNA cannot hash | **Done.** RED on R, GREEN on R′ |
| 1b. Also check the border-removed hash | **Done.** RED on R, GREEN on R′ |
| 2. Public notice | **API side done.** The notice is served only while PhotoDNA is configured. **Showing it on a page is STOPPED**: it needs a phone-website byte (the brief's stop rule). Options and costs are below; the owner decides |
| 3. Release, CI, grant | R′ assembled. **phone:freeze-check PASS, phone:freeze-gate PASS**, legal integrity PASS, secret scans PASS, whole backend vitest 4,889/4,889 locally. **Hosted CI: 10/10 required jobs green on R′** (22:31Z). Grant written below; nothing in it has run |

Nothing was deployed. No variable was set or read. No SDK file was touched. No production write happened. Production reads were only two public GETs: `/health` and `/rora/main/legal/catalog`.

## Release head

| Commit | What |
|---|---|
| `90adfb4c` | Parts 1 and 1b (`matchers/photoDna.js`), plus the per-provider `/health` window (`health.js`, `admissionStage.js`) and their tests |
| `ccb5e74c` | Part 2, API side (`photoDnaNotice.js`, `legalConsentService.js`) and its test |
| `59687014` | `fix(legal)`: re-records the `legalConsentService.js` binding only (`94892aeb…` → `6974cc49…`) |
| `e1b2692e` (R′) | Merge of `main` `a1a0f674` (the live website baseline and the phone-freeze tooling) |

**Why the merge (decided and disclosed).**
- `phone:freeze-check` and `phone:freeze-gate` exist only on `main`, and the frozen web-phone reference is main's parity build, not R's. On a head without the merge they cannot pass.
- `main` changes nothing outside `rora-frontend`, `docs`, `.githooks`, `.github/dependabot.yml` and `AGENTS.md`.
- So the API built from R′ is R plus this work, and nothing else: `git diff c1e0562f R′ -- backend-logic shared infra scripts embed-worker rora-admin-portal` covers exactly the 8 files of the three commits above.
- R is an ancestor of R′, so moving prod-pin is a fast-forward.
- No web deploy is part of this release. The website live today is already `a1a0f674`.

## Parts 1 and 1b: the matcher

**What changed in `backend-logic/mediaArch/knownContent/matchers/photoDna.js`:**

- **Not hashable (Part 1).** When the hasher throws an object whose `code` is exactly `photodna_not_hashable`, that item answers `no_match` with reason `photodna_not_hashable` and `attempts: 0`. Nothing is sent to Microsoft for it, and Arachnid decides.
  - Any other failure stays `error` / `hash_failed`, so the upload holds. That includes a different code, the right words without the code, or a thrown string.
  - The self-check keeps the 2.2.13 path, so a not-hashable self-check image is a failure (`not_ready`, images hold).
- **Border-removed hash (Part 1b).** When `runtime.hasher.edgeHashes` is a function, it is used. Otherwise `edgeHash` is used, as in 2.2.13.
  - Only 1 or 2 valid base64 hashes are accepted. Anything else is `hash_failed`.
- **Batching.** Every hash counts toward the 5-per-request limit. Requests are packed greedily by whole images, so an image's hashes are never split, and a request still only carries one upload's images (unchanged).
- **Each image's answer** (`combinePhotoDnaAnswers`):
  - Any hash `match` → `match`. `matchRef.hash` names the deciding hash (`whole` or `border_removed`), `matchedHashes` lists every hash that matched, and each flag in `matchRef.matches` carries its `hash`, so the sealed evidence records it.
  - A real match outranks the vendor test class, so the image is `test` only when every matching hash is a Test match.
  - Otherwise any `error` → `error`. Otherwise `no_match`.
  - **An image with a single hash answers exactly as in 2.2.13** (no new fields). That is why every existing deep-equality test passes unchanged.
- **Self-check:** still the whole-image hash (`edgeHash`) only.
- **Admission and the clearance cache:** unchanged and verified. Aggregation reads only `status`. A `no_match` with a reason clears like any other `no_match`. The clearance is recorded under the usual matcher set `v1:arachnid_shield,photodna@<generation>` and reused on the next identical upload.
  - So an image PhotoDNA cannot hash is cleared on Arachnid's word alone. The library refuses those bytes deterministically, so re-asking would never add anything.

**One addition beyond the matcher (disclosed): a per-provider window in `/health`.** The brief asks for PhotoDNA's latency next to Arachnid's, plus a `photodna_not_hashable` count. No ledger records either: matcher answers carry `latencyMs`, but nothing stores them, and a `no_match` leaves no trace. So `/health` → `knownContent.providers.<id>` now holds:
- `window`: batches, p50Ms, p95Ms over the last 200 of that provider's per-upload batches;
- `errors`: counts by reason;
- `abstained`: counts of `no_match` answers that carry a reason;
- never a match count.

It changes no admission decision. The heartbeat summary is unchanged.

**RED/GREEN** (`backend-logic/tests/photoDnaSwitchOn.test.mjs`; stand-in hasher and mocked responses only):

| Test | On R | On R′ |
|---|---|---|
| Part 1: one not-hashable image → `no_match` / `photodna_not_hashable`, nothing sent | **RED** (`error` / `hash_failed`) | GREEN |
| Part 1: mixed batch (not hashable + normal) → exactly one hash in one request | **RED** | GREEN |
| Part 1 guard: other coded failures, near-miss codes and strings stay `hash_failed` | green | GREEN |
| Part 1 guard: a not-hashable self-check is `not_ready` | green | GREEN |
| Part 1: real admission + clearance cache accept the reasoned `no_match`; Arachnid's error holds it; Arachnid's match blocks it | **RED** (held) | GREEN |
| Part 1b: two hashes, only the second matches → `match`, `hash: border_removed` | **RED** (`no_match`) | GREEN |
| Part 1b: a hasher without `edgeHashes` keeps one whole hash | green | GREEN |
| Part 1b: 2+2+1 \| 2+2 packing; 2+2+2 → [4, 2]; never split; not-hashable sends nothing | **RED** | GREEN |
| Part 1b: per-image combination (error, match+error, test+real, both test) | **RED** | GREEN |
| Part 1b: malformed `edgeHashes` answers → `hash_failed` | **RED** (it matched) | GREEN |
| Part 1b: self-check stays whole; not-hashable wins first | **RED** | GREEN |
| `/health` per-provider window | **RED** | GREEN |

**Existing suites, unchanged and green on R′:**
- `photoDnaMatcher` 14/14.
- All 54 known-content, child-safety and legal-catalog vitest files: **822/822** (`evidence/green-on-head.txt`).

**Evidence:** `evidence/red-on-R.txt` (9 failed, 3 passed), `evidence/green-on-head.txt`.

**Latency (speed observation): not measurable yet.** PhotoDNA is `off` live, and `/health` shows 0 scans since the API's last restart, so there is no Arachnid median to compare either (`evidence/health-before.json`). After switch-on, grant step 6 reads `providers.photodna.window.p50Ms` next to `providers.arachnid_shield.window.p50Ms`.
- The owner's laptop measured about 2.5–3.5 s per MatchHash request.
- PhotoDNA's window includes decoding and hashing.
- The two providers run in parallel, so an image upload waits for the slower one.

## Part 2: the public notice

**API side (done, in R′).** `backend-logic/mediaArch/knownContent/photoDnaNotice.js` holds the notice:

| Field | Value |
|---|---|
| id | `photodna-hash-check` (kind `privacy`, acceptance `none`) |
| title | "PhotoDNA" (names only the technology) |
| text | the licence sentence, verbatim (below) |
| sha256 | `b92c0fe5b2fff5e0a9a3232f9f238b232fffab282418b6450eddd82e973f6867` |
| appliesTo | the current policy `privacy:2026-09-05:067c5d437baa43d7` and r11 `privacy:2026-11-10.r11:d28d9ff3fd6170fe` |

> "Rora uses PhotoDNA technology licensed by Microsoft at no cost. When an image is uploaded, only a non-reversible hash of it, never the image, is sent to Microsoft to check it against lists of known child sexual abuse material."

- `GET /rora/main/legal/catalog` adds it to `interimNotices` **only when `photoDnaConfig(env)` is `configured`**, meaning all three variables are set and valid.
- Off, partial or malformed → absent. The owner's one apply therefore turns scanning and notice on together, and removing the variables takes both away.
- It never replaces a catalog notice. Documents, hashes, `current` and `upcoming` are untouched.
- `shared/legal/catalog.json` is unchanged and still contains no PhotoDNA or Microsoft wording (asserted).
- Test: `backend-logic/tests/photoDnaNotice.test.mjs` 3/3. It was RED on R because the module was absent.
- The bound `legalConsentService.js` changed by 2 lines, and only its hash was re-recorded. **For legal review.**

**Stopped: showing the notice on any page needs a phone-website byte.** File evidence:
1. The legal pages render interim notices **only from the bundled catalog**: `rora-frontend/src/pages/legal/CurrentPolicy.jsx:22` and `UpcomingPolicy.jsx:33` import `shared/legal/catalog.json`. The only API read, `upcomingLegal.js:23`, keeps `data.upcoming` and nothing else.
2. Those pages are shared by every zone, not desktop-gated. Today's live website build carries the notices in its main entry chunk and in the prerendered `public-legal/privacy.html` and `public-legal/legal/upcoming/d28d9ff3fd6170fe.html` (checked in `~/rora-maintenance/2026-11-11-website-release/dist`). The phone/tablet website is frozen byte for byte at 192 files, and the app at 152 files.
3. `CurrentPolicy.jsx`, `UpcomingPolicy.jsx` and `upcomingLegal.js` are also legally sealed (`release.json` bindings).

So the frozen 2.2.13 clients cannot display it, and any rendering change is a phone-website change. The Child Safety page names no matcher (no "Arachnid" anywhere in `rora-frontend/src`), so the optional mention does not apply. Adding one would also be a phone-website byte.

**Options for the owner** (smallest first):

| Option | What | Cost |
|---|---|---|
| **W1 (recommended)** | Owner-approved web-phone change: `CurrentPolicy.jsx` also renders the API-served `interimNotices` that the bundle lacks. Behind `VITE_MOBILE_BUNDLED !== '1'`, so the app stays byte-identical. One fetch of the catalog the page already reads. Optionally the same 3 lines in `UpcomingPolicy.jsx` for r11 | A phone-web change: owner approval, `phone:freeze-record-web-phone`, a retest in phone browsers. Re-recording sealed bindings (legal review). One web deploy from `main`. The prerendered static `public-legal/privacy.html` can't be conditional, so no-JS readers won't see it. The 2.2.13 apps show it only after the phone release. No API change (R′ already serves it) |
| W2 | Desktop-only reader under `src/desktop/` | No phone byte. But phones, tablets and the apps (most readers) never see it, and two privacy pages differ by device. Not recommended |
| W3 | Ship the renderer with the 2.2.14 phone release (app and all web zones) | No extra web release. The notice is not visible until 2.2.14 |
| W0 | Switch on with the notice only in the API's JSON | No client work. **The notice is visible on no page.** Whether that is acceptable under s.8 and the privacy policy is the owner's (legal) call, not the session's |

**Timing.** Under W1 or W3, the owner can either hold grant step 3 (the variables) until the renderer is live, or switch on first and accept a gap like W0. The release itself (steps 1–2) is safe either way: with no variable set, PhotoDNA stays `off` and the notice stays absent.

**After 2 December** (r11 becomes the policy in force and does not name Microsoft):

| Option | What | Cost |
|---|---|---|
| **(a) Recommended: keep it an interim notice on r11** | Already built: `appliesTo` lists r11, so the API keeps serving it with r11, still only while configured | None beyond the W-option above |
| (b) One provider line in an r11 amendment | In p8 "Service providers and other recipients", after the Arachnid Shield bullet: "• PhotoDNA. Rora uses PhotoDNA technology licensed by Microsoft at no cost. When an image is uploaded, only a non-reversible hash of it, never the image, is sent to Microsoft to check it against lists of known child sexual abuse material.", plus one changelog line | A new document version, release state, a DB notice step, a bundled catalog change (a phone release) and possibly notice to users. It is also unconditional: it stays in the text when PhotoDNA is off. "Only when enabled" wording would go beyond the s.8 sentence |

**The owner approves the final text** (title and sentence) and the after-2-Dec option. No approval is claimed here.

## Part 3: CI, checks and the grant

**Checks on R′** (evidence in `docs/reports/photodna-switch-on-2026-11-11/evidence/`):

| Check | Result |
|---|---|
| `phone:freeze-check` | **PASS** against `release/2.2.13` (`c1e0562f6075`). App byte-identical: 152 files, `cacdad7a943aa6d5`, native shells and locked dependencies unchanged. Web-phone byte-identical: 192 files, `ee650808577419f7` (`freeze-check.txt`) |
| `phone:freeze-gate` | **PASS**: 5 desktop files, none requested at phone or tablet sizes, loaded at desktop size (`freeze-gate.txt`) |
| Legal artifact integrity | **PASS**: 357 bindings, `activationAllowed=false` (`legal-integrity.json`) |
| Secret scan + history scan | **PASS** (8,591 files; 2,868 commits) |
| Targeted vitest | **822/822** in 54 files (`green-on-head.txt`) |
| Whole backend vitest (local, as CI's job, 2 workers) | **315/315 files, 4,889/4,889 tests**, exit 0 (`whole-backend-vitest.txt`) |
| Hosted CI (10 required jobs) | **PASS, 10/10 on exact R′** (`rel.mjs ci`, gate ok, 22:31Z): Rora Baseline Checks run 43111380708 (Frontend Lint And Build, Backend Syntax Gate, Protected Data Codec, Admin Control Plane), Secret Scan run 43111380503 (Tracked Source Secret Guardrail, History Secret Scan), Rora Backend Suites run 43111380429 (Backend Vitest whole suite, Security Node Suites, Embed Worker Proofs, Legal Artifact Integrity) (`ci.json`) |

The store builds stay at 2.2.13. No app or phone-website byte changed.

### The grant (for the owner, in order; nothing here has run)

**Prerequisites:**
- **(a)** The owner loads the SSH key (fetch and push).
- **(b)** Railway CLI login fresh (`railway whoami`).
- **(c) A credential file for the read-only SQL.** The 2.2.13 path `~/projects/rora/backend-logic/.env` no longer exists since the 10 Nov workspace consolidation, so the owner names one. Never printed.
- **(d) The rule "production work never runs on the dev server" (owner, 11 Nov).** It covers the bundle upload. Every earlier release ran its guarded deploy and read-only checks from this session's host (rora-Server). The owner should say whether steps 0–6 may run here or where else they should run.

**P0, read-only:**
- origin `server/platform-sweep-2213a-r` = R′; `origin/prod-pin` = `c1e0562f`.
- `node infra/release/rel.mjs ci R′`: 10/10.
- `RAIL_TOKEN=cli node infra/release/rel.mjs rail`: exactly 1 trigger (prod-pin); the active API deployment on `c1e0562f`, canRollback=true. **That deployment is the code rollback target.** Record its id and the variable fingerprint.
- `rel.mjs envnames PHOTODNA_SUBSCRIPTION_KEY PHOTODNA_ENDPOINT PHOTODNA_RUNTIME_PINS`: all false, and nothing staged.
- `node tools/switch-on-read.mjs health`: deployedSha R, photodna `off`.
- `node tools/switch-on-read.mjs notice`: absent.

**1. Confirm the bucket (read-only, metadata only).**
- The owner uploads the bundle themselves on rora-data-vps, in their own SSH session, with the coordinator's `upload-bundle.sh`. The session does not run it, handle the files or offer to run anything on the VPS.
- After the owner says it's uploaded, run `tools/bucket-metadata.sql` (bucket flag and object names and sizes only; never an object body, eTag or hash).
- Expect: `photodna-runtime` exists with `public = false`, holding exactly `hasher.mjs`, `photoDnaEdgeHash.js`, `photoDnaEdgeHash.wasm` and `selfcheck.jpg`, with their sizes.
- **Empty, public, missing, or any other name: STOP and say so.**

**2. Deploy R′ by the guarded method.**
- `RAIL_TOKEN=cli node infra/release/rel.mjs deploy R′ <P0 active deployment id> c1e0562f607591bb36cc0bd63363f01a8894f86e`
- Wait for SUCCESS on R′. `/health`: deployedSha R′, photodna `off`, workers as before, `holds` flat.
- The notice is absent. The variable fingerprint is unchanged.
- **prod-pin:** after a printed `fast-forward ok`, make one non-forced push `c1e0562f..R′ → prod-pin`. Observe Railway's pin-triggered build (it was SKIPPED in 2.2.13).

**3. The variables (owner).**
- Only while prod-pin = R′ = live, the owner sets `PHOTODNA_SUBSCRIPTION_KEY`, `PHOTODNA_ENDPOINT` and `PHOTODNA_RUNTIME_PINS` in **ONE** apply.
- **Never press Deploy:** the dashboard Deploy builds `main`.
- If only some are set, every image upload holds.
- **`PHOTODNA_RUNTIME_PINS` must name all four files** (`name=sha256` pairs, e.g. from `backend-logic/scripts/photodna-pins.mjs` run by the owner or coordinator). The loader downloads only pinned files, so a missing wrapper or `.wasm` pin breaks the hasher import.
- The session says "Ready for the PhotoDNA variables" and waits. It never applies them.

**4. Check.**
- `envnames`: all three true.
- One new SUCCESS deployment on R′.
- `switch-on-read.mjs health`: photodna `ready` within about a minute; `holds.not_ready` and `holds.matcher_error` not growing.
- `switch-on-read.mjs notice`: served, `textExact` and `sha256Match` true, `documentsDigest` and `current` unchanged.
- **If photodna is not `ready` after about 3 minutes** (e.g. `photodna_bundle_pin_mismatch`, `photodna_hasher_import_failed`, `photodna_self_check_failed`), image uploads are holding: go straight to rollback step 1.

**5. Optional, owner only.** Upload Microsoft's test image from the owner's own account on the website. Expect:
- a block;
- one evidence row with `vendor_test = true` and classification `test`;
- `cases_opened` unchanged (no suspension, no report).

Read with `tools/counts-since.sql`, counts only.

**6. Verification reads, counts only.** Use `since` = the step-4 ready time.
- `tools/counts-since.sql`: matches by provider, classification and vendor_test; matches PhotoDNA took part in; cases opened.
- `switch-on-read.mjs health`: `providers.photodna.errors` (errors by reason), `providers.photodna.abstained.photodna_not_hashable` (the not-hashable count), and the medians `providers.photodna.window.p50Ms` next to `providers.arachnid_shield.window.p50Ms`.
- Repeat at about T+24 h. No user data is read.

**Rollback** (in this order):
1. **Remove the three variables in one apply.** This switches PhotoDNA off and takes the notice away together. The redeploy builds prod-pin = R′. Do this first in every case.
2. **Code (only after 1 has applied):** guarded rollback to the P0 active deployment on `c1e0562f`. **Never with the PhotoDNA variables still set:** R's matcher would hold every image it cannot hash, forever.
3. Reconcile prod-pin under the owner. Never `446995f5`, `79b56524` or `4d2327da`.

No migration, worker, portal or web step exists to roll back.

## Application receipt: owner decisions 11 Nov, grant P0–2, release 2.2.14

**Owner decisions (11 Nov):**
1. Notice text approved as written: title "PhotoDNA" and the licence sentence.
2. The privacy pages show it everywhere, the phone apps included. This is an owner-approved exception to the phone freeze, limited to the renderer in `CurrentPolicy.jsx` and `UpcomingPolicy.jsx`.
3. One web deploy.
4. That commit is phone release 2.2.14.
5. After 2 December: option (a), keep the interim notice on r11.
6. Grant P0–2 run now, with PhotoDNA staying off. Read-only SQL runs on rora-data-vps inside the database container.
7. The variables wait until the notice shows. Item 7 can't happen literally, because the API serves the notice only while the variables are set. **The owner chose to gate on the renderer** (below).

Addendum (owner): the new slogan "Create a world for your world!" ships in 2.2.14. The owner asked for no full visual run.

### API release 2.2.13a: grant P0–2 applied (rora-Server, owner present)

| Step | Result |
|---|---|
| P0 | CI 10/10 on R′. 1 trigger (prod-pin). Active API `5d0efcf5-74b9-48ca-954d-39421ce236a0` on `c1e0562f`, canRollback=true. Variable fingerprint `a755d6576e30c409`. `PHOTODNA_*` names all false. `/health` ok on R, photodna `off`, holds 0. Notice absent |
| 1. Bucket (metadata only) | Read inside `supabase-db` on rora-data-vps over SSH, as a read-only transaction, then rolled back. `photodna-runtime` has `public = f`. Exactly 4 objects: `hasher.mjs` 8,174 B, `photoDnaEdgeHash.js` 16,149 B, `photoDnaEdgeHash.wasm` 29,908 B, `selfcheck.jpg` 8,902 B. No object body, eTag or hash was read |
| 2. Deploy | `rel.mjs deploy` → **`39ffb312-5ac7-4bdf-af20-a1f89f1d8e3f` SUCCESS on R′** (22:52:11 → 22:56:18Z). `/health` ok, deployedSha R′, photodna `off`, new `providers` block present (empty), holds 0. Notice absent; documents digest unchanged. Variables and unrelated services unchanged. Only R′ active |
| 2. prod-pin | `fast-forward ok`, then a non-forced push `c1e0562f..e1b2692e → prod-pin` (22:57:02Z). Railway created no pin-triggered build in 8 minutes of observation. `39ffb312` stays the only active API, fingerprint and trigger unchanged |

**Code rollback target:** `5d0efcf5-74b9-48ca-954d-39421ce236a0` (`c1e0562f`), retired but canRollback=true. **Only after the PhotoDNA variables are removed.**

### Release 2.2.14 (phone release; client)

| Item | Value |
|---|---|
| **Final 2.2.14 commit (build Android and iOS from this)** | **`7a271b77cf3fdc7a81027454c4b3f5e566328237`**, tag `release/2.2.14` |
| Content | `1dc0ed7e`: the renderer of API-served interim notices (`CurrentPolicy.jsx`, `UpcomingPolicy.jsx`) and its tests. `7a271b77`: the slogan (`LoginLayout.jsx`, `LoginShowcase.jsx`, the visual spec) |
| main | `5ea3dced` = `7a271b77` + the freeze re-record only (`phone-freeze.json`). The intermediate `727caec2` recorded `1dc0ed7e` |
| Version | 2.2.14, build 2214. **No repo change is needed:** Android `build.gradle` and iOS `project.pbxproj` read `RORA_APP_VERSION` and `RORA_APP_BUILD` at build time, so the builders set `RORA_APP_VERSION=2.2.14 RORA_APP_BUILD=2214` |
| Sealed bindings re-recorded (**for legal review**) | `CurrentPolicy.jsx` `ef4d35b2…→30165b6b…`; `UpcomingPolicy.jsx` `1a1849da…→25682566…`; `LoginLayout.jsx` `42c25672…→ff6b7284…`; `LoginShowcase.jsx` `be5a74be…→98d59bb4…`. Legal integrity 357/357, `activationAllowed=false` |
| Tests | Legal pages `node:test` 12/12. The 3 new tests were RED on `a1a0f674`; the existing assertions are unchanged, and their harnesses got inert react/axios stand-ins. Lint: 0 errors (2 react-refresh warnings for the hook exported from `CurrentPolicy.jsx`). Login fits: 8/8 desktop and tablet sizes. The 3 phone sizes time out clicking a website control the phone login no longer has (not the slogan); no further visual runs, on the owner's instruction |
| Freeze | Before the record, freeze-check listed only hash-renamed chunks. **Hash-normalised builds** (`freeze-build.mjs`, `freeze-diff.mjs`) against the recorded 2.2.13 reference (combined hashes match) differ only in `assets/index-#.js`. **Unminified** builds show that chunk differs by exactly the renderer (`release-2214/2214-unminified-diff.txt`). No native, dependency or other difference. Re-recorded: app 152 files `0fc8d6ecc29ef6d6`, web-phone 192 files `b8022027a76cfd9c`. The `main` pre-push hook: **PHONE UI FREEZE PASS and PHONE UI GATE PASS** |
| Hosted CI on `7a271b77` | **10/10**: runs 43119667192, 43119667400, 43119667182 |
| Website | **`dpl_CZgL82KVnSjYMSnLJKHDEvDfKbmg` READY** (23:35:23Z) from `7a271b77`, on all three hosts. Entry `index-W0k87Sos.js`. Production env unchanged, CSP unchanged, 6/6 association files unchanged, 6 routes 200. Markers: new slogan present, old one gone, renderer present. Rollback target: `dpl_9s2f8grQcGL1xqZgZb5QBJJjBpai` (`a1a0f674`) |

**One-commit deviation (decided and disclosed).** `phone:freeze-record` records a reference to an existing commit, and the record must name the release commit, so it can't be inside that commit. The precedent is 2.2.13: R `c1e0562f`, then its record `b458e6d1`. So `main` carries each release commit plus a record commit marked `[skip ci]`. The `release/2.2.14` tag was first pushed at `1dc0ed7e`, then moved (forced) to `7a271b77` when the slogan addendum arrived. That was before anyone had built from it.

**The step-3 gate (renderer, owner's choice), passed on the live site.** `renderer-proof.mjs` loads production JavaScript in Chromium. It answers the page's own GET `/rora/main/legal/catalog` with the real live response plus the notice exactly as R′ serves it, and aborts every non-GET request.
- **Before the deploy:** the section is absent everywhere (`renderer-proof-before.json`).
- **After the deploy:** `/privacy#photodna-hash-check` and the r11 reader both show the "PhotoDNA" section with the exact sentence, at desktop 1440×900 and phone 390×844, with no overflow. The control (the real response, PhotoDNA off) shows nothing.

**Live state now:** the API serves no notice because PhotoDNA is off, so no page shows it. When the owner applies the three variables, the API serves it and every reader on 2.2.14 (the website now; the apps once installed) shows it on the next page load. The 2.2.13 apps still show nothing until they update.

**Next (owner): grant step 3,** the three variables in ONE Apply, never Deploy. The session then runs step 4 (ready, holds, notice served) and step 6.

### PhotoDNA switched on (grant steps 3–4, 11–12 Nov)

| Step | Result |
|---|---|
| Staged (owner) | Railway staged changes, read as **names only**: the API service (`rora`) carried exactly `PHOTODNA_ENDPOINT`, `PHOTODNA_RUNTIME_PINS` and `PHOTODNA_SUBSCRIPTION_KEY`, and nothing else (`tools/staged-names.mjs`). Precondition: prod-pin = live = R′ (`39ffb312`), photodna `off`, holds 0 |
| 3. Apply (owner, the staged-changes Apply; no Deploy) | **`f3578104-ed62-4698-834f-7b78ead873d1` SUCCESS on R′** (branch prod-pin). BUILDING from 23:57:33Z, SUCCESS by 00:15:22Z. The build took about 18 min, Railway-side; the same code built in 4 min at step 2. `39ffb312` retired, canRollback=true. 1 trigger. Variable fingerprint `a755d657…` → `ff7a33c7…` (expected) |
| 4. Check | `envnames`: all three true. `/health` ok on R′, **photodna `enabled: true, state: ready`** at the first read after SUCCESS, holds `not_ready 0 / matcher_error 0`, no error. **API notice served:** `textExact` and `sha256Match` true, title "PhotoDNA", documents digest unchanged, `current` unchanged. **Real live site, no interception** (`tools/live-privacy.mjs`): `/privacy#photodna-hash-check` and the r11 reader show the section with the exact sentence at desktop and phone sizes (`switch-on/live-privacy.json`, screenshots) |
| 6. Baseline (counts only, read-only inside `supabase-db` on rora-data-vps; since = 2026-11-12T00:15:22Z) | Matches 0, with PhotoDNA 0, cases opened 0 (`switch-on/counts-baseline.txt`). The per-provider latency window in `/health` is empty until the first image uploads; re-read both medians and `abstained.photodna_not_hashable` at about T+24 h |

**Switch-on time:** 2026-11-12T00:15:22Z. **Now live:** PhotoDNA scanning (image uploads checked by Arachnid AND PhotoDNA); the notice on every 2.2.14 reader (the website now, the apps once updated).

**Rollback, unchanged:**
1. Remove the three variables in one Apply. That takes PhotoDNA and the notice away together.
2. Only after that, if needed, a code rollback to `5d0efcf5` (`c1e0562f`). `39ffb312` (R′ without variables) is also available.

**Optional step 5 (owner only):** upload Microsoft's test image from your own account on the website. Expect a block with the TEST classification, no suspension and no report; I'll read the counts.

## The owner's decisions

1. **Notice text:** the sentence (fixed by s.8) and the title "PhotoDNA". Approve or change.
2. **Part 2 page path:** W1 (recommended), W2, W3 or W0. Also whether the variables (step 3) wait until the notice is visible.
3. **After 2 December:** (a) keep the interim notice on r11 (recommended, already built) or (b) a provider line in an r11 amendment.
4. **Grant prerequisites:** name the credential file, and say whether the grant may run from rora-Server under the 11 Nov rule. The SSH key must still be loaded when the grant runs (prod-pin push).

## Not performed

- No push except the release branch `server/platform-sweep-2213a-r` (R′ first, for CI, then this report commit, marked `[skip ci]`). No deploy, prod-pin move, variable, migration or SQL.
- No production read beyond two public GETs.
- No SDK or bundle file touched.
- No phone, app or web byte changed; no store build; no freeze re-record.
- No user data read; no social action.
- No `docs/parking*` opened.
- `~/projects/rora` was used only as the clone source and for the dependency folders (symlinked).
