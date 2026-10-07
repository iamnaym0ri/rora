# Media safety: implementation and release package

**Status: MEDIA_SAFETY_IMPLEMENTATION_READY_FOR_RELEASE** (7 October 2026, server lead).

This means the implementation, its local proofs, the C6 client patch and one coherent release/rollback package exist. It does **not** mean:
- deployed;
- verified on a device;
- verified against Google Video Intelligence (the owner deferred that test; only the key is missing);
- applied to production (no migration was applied).

Brief: the coordinator's "corrected media-safety implementation handoff" (revision 2, 6 Oct 2026). Ledger: `roraDev/2026-10-06-media-safety-implementation/LEDGER.md`.

---

## 1. Summary for the coordinator

**What now exists, on branch `server/media-safety-implementation` (pushed; code head `3f37318c464c124936e9a87ae1a38c6193d90fbc`; 21 commits; 214 files):**

1. **Private admission, enforced by the database.** Any media-bearing insert into Main DMs, Look Into, Verse DMs, Verse chat or Channel Hub attachments is held at insert, **whatever code wrote it**, including the old publish-first API. While held, the recipient gets:
   - no bytes, preview or doorbell;
   - no unread count, push or inbox entry;
   - no mention or activity entry.

   Release is a single atomic path (`media_safety_release_v1`) that delivers exactly once through a durable outbox. Delivery order uses a new `visible_at`; **`created_at` is never rewritten**.
2. **Pending slots** for profile pictures, banners and backgrounds, Verse persona pictures, group avatars, board covers, Verse design images and Resource images. The live value stays until the new one is released.
3. **Google adapters, the owner's choice: Vision for images, Video Intelligence for video.**
   - Video Intelligence uses documented service-account OAuth through an explicit loader, persisted and resumable operations, and whole-duration coverage checks. Partial output is never a pass.
   - Vision sends its key in a header and uses bounded renditions. Every frame of an animation is screened, with `framesTotal` read from the decoder.
   - **When the owner installs the service-account key, nothing else is needed.** This is proven end to end with a throwaway key in Google's real format, a fake token server and a fake Video Intelligence API, through the real worker and the real migrations.
4. **Responsive workers.** Prompt dispatch replaces the one-job-per-minute tick. It has bounded lanes, atomic claims, a recovery sweeper, no N² rescans and no incidental re-screening of visible posts.
5. **Typed upload errors and a reliable-send overhaul.**
   - The iPhone QuickTime refusal is reproduced on a real storage-api ("mime type video/quicktime is not supported") and mapped to a definite 400.
   - New operation status and cancel endpoints serialize cancellation against commit.
   - The C6 client patch adds per-submission journal entries, per-conversation queues, "Remove from this phone" and honest labels.
6. **Policy and safety.**
   - A versioned SFW mapping preserves enforcement **without** the "adult ⇒ suspected CSAM" inference. Calibration showed the old rule would have opened child-safety cases on two public-domain paintings.
   - Violence is relabelled `violent_imagery`.
   - Restricted child-safety codes are enforced in SQL and JS.
   - The automated writer is attributable; there is a least-privilege worker role and a held-media review queue.
   - Specialist interfaces (PhotoDNA, CSAI Match, Content Safety API) exist but are inactive.
   - A disabled, review-gated reporting interface exists.
   - Dormant mature rules never publish; mature content stays off.

**Release checkpoint: the decisions that are genuinely the owner's** (§9):
- approve the ★ migrations;
- approve the disclosure update;
- install the video key at release;
- select the release window.

---

## 2. Corrected investigation claims and baselines

**Corrections** (applied to the investigation report and owner copy, correction block 1–9):

| Topic | Correction |
|---|---|
| Video Intelligence lifecycle | Cited from the **page banner** captured verbatim on the official auth, REST and LRO pages (raw HTML plus SHA-256 in `evidence/official-notices/`). The deprecations-page table lists only Celebrity Recognition. Treated as a lifecycle **risk**; the provider is unchanged |
| D1 (Vision frames instead of Video Intelligence) | Withdrawn. Frame sampling is supplementary only, with honest coverage |
| QuickTime cause | Was "strongly supported"; **now observed** in the disposable storage proof |
| Rollback | Never publish-first |
| Vision coverage | Does not cover "every image" |
| Probes | Connectivity only, not accuracy |
| Uploader-age triage | Withdrawn |

**Baselines** (re-read 2026-10-07, read-only):

| Surface | Value |
|---|---|
| API and dispatcher | `256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1` (deployments `37f238a7…`, `b1503a55…`); unchanged after this work |
| Worker `adorable-analysis` | `1941fe5ef4d6d41136f347e2a6946315b646930c` (`874e9ad4…`, sleeping); unchanged |
| Website | `e913970e…` (`index-u7rCeL4Q.js`) |
| Server base | `5346117b` |
| Installed phones | C5 `be3ba72d…` (published). C6 is unpublished, on the Android laptop |

**Work preserved:**
- The original checkout and the `rora-p8b-main` W-A files are untouched.
- Deployment guards (three Vercel roots) are present at the branch head.
- Railway autodeploy is off.
- The push triggered no deployment; production deployment IDs were re-read unchanged.

---

## 3. Changed paths and branches

| Area | Change |
|---|---|
| `embed-worker/` (42 files) | `google_credentials.py`, `media_policy.py`, `media_rendition.py`, `video_probe.py`, `screening_store.py`, `specialist_providers.py`, `media_assessment.py`, `media_result.py`, `media_dispatch.py`, rewritten `safety_providers.py`, `content_tier.py`; `rora_embed_worker.py` and `legal_release.py` (both legally bound); `tools/verify_video_setup.py`; 14 proof files |
| `backend-logic/scripts/sql/` | `MEDIA_SAFETY_2026-10-06_01…15` plus rollbacks (30 files) |
| API (`roraArch`, `shared`, `middlewares`, `pushArch`, `server.js`) | Admission envelope, typed errors, one MIME table, status/cancel, release drainer, profile/group slots, GIF import, forward re-staging, deletion manifest |
| Moderation, Verse and portal | Reason codes and restricted set, normalizers, Verse surfaces' admission, publication-gate binding, human decisions, held-media queue (API and portal), reporting service (disabled), dormant mature rules |
| `shared/legal/release.json` | 19 bindings re-recorded, with the data-processing changes stated in the commit (`ff7fb46f`) |
| `backend-logic/priv-portal-dist` | Rebuilt |
| Docs | `docs/media-safety/` (contracts, client contract, coverage matrix, release package, device handoff, historical inventory, disclosure draft, worker cost, calibration) and this report |
| C6 client patch | Local branch `server/c6-media-admission-patch`, **not pushed** (C5 base predates the guards). Exported to the owner folder `c6-media-admission-patches/0001–0004.patch` plus `SHA256SUMS` |

---

## 4. Coverage

Full table: `docs/media-safety/COVERAGE-MATRIX.md`.

- **Screened before anyone sees it:**
  - Main DM and forward;
  - Look Into, Verse DM, Verse chat, Channel Hub;
  - profile/banner/background, Verse persona media, group avatar;
  - board covers, Verse design images, Resource and Reader/Showcase images;
  - posts (publication gate, now bound to digests and policy).
- **Deliberately not screened or not accepted:**
  - DM and Verse chat audio/PDF/text are refused (D-010; they never worked).
  - Channel Hub and Resource PDF/text are held for a person.
  - Live calls are not screened.
  - Text bodies use the existing text rules.
- **Historical content** is not swept: 91 profile pictures, 3,225 pre-gate posts and other items are listed in `HISTORICAL-COVERAGE-INVENTORY.md`, with a separate opt-in backfill proposal.

---

## 5. Evidence matrix

| Layer | Evidence |
|---|---|
| Code and tests (local) | **Worker** 14/14 proof files (about 180 tests), including real-migration integration 11/11 and fake-Google end-to-end over all three credential routes. **DB** 68/68 rehearsal checks across 6 files (apply twice, catalog, D-066 runtime reads, two-connection races, reverse rollback to the exact baseline, re-apply). **API** rehearsal 14/14 on migrations 01–15; storage-api QuickTime proof; PostgREST delivery proof; node 198/198; vitest 87/87. **Moderation** Verse proof 13/13; HeldMedia 14, DecisionGuard 20, VerseSend 12, ChildSafetyReporting 11, ReadFilter 10, Normalizer 11, MatureRules 11, PublicationGate 11. **Regression sweep:** 397 backend suites at HEAD vs base, **0 regressions** (332 vs 319 pass; every remaining failure also fails at base). **Client:** C6 tree 12/12 new + suites unchanged + vite build; server-branch frontend contracts 181/181. Legal artifact guard: OK |
| Provider (Google) | Vision: 10 investigation probes + 61 calibration/cross-check units through the new adapter path (all `completed`; RTT 0.2–2.1 s from this server). Video Intelligence: **not exercised live** (owner deferred); API was SERVICE_DISABLED at investigation |
| Deployed | **None.** Production unchanged |
| Real device | **None** (device leads, after release) |

---

## 6. Latency and cost

**Measured before this change.**

| Measurement | Value | n |
|---|---|---|
| Queue wait | 6–106 s | 8 |
| Worker processing per image | ≈1.1 s | 8 |
| Wake-to-claim | ≈2.8 s | 1 |
| `scan-media` request including wake | 3.2–4.1 s | 4 |
| Vision round trip from this server | 0.1–0.9 s (investigation); 0.2–2.1 s (calibration) | 10; 61 |

**After this change:**
- Dispatch is immediate, plus one cold start if the worker sleeps.
- Every result records `timings` (enqueue, claim, fetch, normalize, provider submit/wait, apply), so post-release percentiles come from real Railway and device runs.
- No latency guarantee is stated.
- Projections (images about 1.5–5 s warm) are not measurements.

**Worker sleep (measured):**
- Awake about 52% of the time, at about 73 MB and near-zero CPU.
- Always-on would cost about $1/month at that footprint ($10–20 if CLIP stays resident).
- The setting change is prepared, not applied.

**Provider price** (list prices, read 2026-10-06/07):

| Provider | Free tier | After the free tier |
|---|---|---|
| Vision | 1,000 units/month | $1.50 per 1,000 |
| Video Intelligence | 1,000 minutes/month | $0.10 per started minute |

Retries no longer re-bill video operations.

---

## 7. C6 (Android/shared) and iMac requirements

See `docs/media-safety/CLIENT-CONTRACT-C6.md` and `DEVICE-HANDOFF.md`.

**Android**
1. Rebase the 4-patch series onto actual C6. It overlaps the local F-WA1 fix in `MessagesSection.jsx`; settle by operation id, never by text.
2. `ProtectedVideo` must read `_moderation.admission`.
3. Run the listed tests.

**iMac:** no native work is required (option A, verified re-pick). Measure the picker's video codec and rotation and cross-platform MOV playback in the rerun.

**Compatibility, both directions:**
- C5 against the new server is safe: a held send still returns 201 with a numeric id.
- C6 against the old server is safe.

**The iPhone's stuck operation `779e7900…`** is recovered with C6 by cancelling it and restoring the caption. Never clear data or resend under a new key.

---

## 8. Release package

See `docs/media-safety/RELEASE-PACKAGE.md`.

**Migrations 01–15.** Rehearsed; none applied. The ★ items in §9 need owner approval. Ordering constraints:
- 01, 10 and 11 must precede the API;
- 12 (QuickTime) refuses to run without 04.

**Services**

| Service | Action |
|---|---|
| API `rora` | Release |
| Dispatcher | Same source as the API |
| Worker `adorable-analysis` | Release |
| Website | Only with the C6 client |
| Landing, waitlist | **Not** released |
| APNs | Unchanged (development) |

**Configuration names**

| Name | Where | Action |
|---|---|---|
| `RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON` | Worker only | Add at release |
| `GOOGLE_VIDEO_INTELLIGENCE_API_KEY` | — | Must stay unset |
| `RORA_MEDIA_ADMISSION_MODE` | API | Unset (`enforce`); rollback values `hold_all` / `refuse_new` |
| `RORA_MEDIA_RELEASE_DRAINER` | API | Optional |
| `RORA_MATURE_VERSES_ENABLED` | — | Stays off |

**Order:** confirm no measurement window → migrations → worker → API (+ dispatcher) → worker key → smoke test by the device leads → website only with C6.

**Rollback is admission-preserving:**
- `hold_all` / `refuse_new` modes;
- the database hold survives a code rollback to the old API;
- rolling back migration 04 is allowed only after `refuse_new`;
- no rollback ever releases a held item.

**Acceptance matrix:** A1–A9 in `DEVICE-HANDOFF.md` §4 (stuck-send recovery, photo/video send, review/refusal, playback/ranges/outsider denial, text while pending, notification timing, message 278 through the held-media queue, newly covered surfaces).

---

## 9. Owner-only steps (one list)

1. **Approve the ★ migrations at the release checkpoint.** These are stop-and-ask under AGENTS.md:
   - **03** `visible_at` backfill (rewrites one new column on existing rows; the API also works without it);
   - **04** database-enforced holds and new clear semantics;
   - **09** human decision semantics;
   - **13** child-safety columns, CHECK, one-open-case index and sessions;
   - **14** worker role and grants;
   - **15** stage-lifetime change to an existing cleanup function.
   - Also: the account-deletion manifest change (new tables purged or anonymised), and the **12** storage allowlist (QuickTime).
2. **Video key:** card steps 1–3 (enable the API, create `rora-media-screening`, create one JSON key), then add it to `adorable-analysis` **in the release window** (card step 5). Optional: run `embed-worker/tools/verify_video_setup.py` beforehand to verify it without printing secrets.
3. **Disclosure:** approve `docs/media-safety/DISCLOSURE-DRAFT.md` with counsel and publish it through the reviewed legal process. This release widens Google Vision screening to more surfaces.
4. **Reviewer identity and backfill:** name the people who work the "Held media" queue, including message 278. Decide whether to run the opt-in historical backfill.
5. **Specialists and reporting** (independent of this release): Google Child Safety Toolkit (one form, "Both"), PhotoDNA vetting, NCMEC ESP registration. Each needs a validated activation afterwards; nothing activates by setting a variable.
6. **Release window:** select a coherent batch outside device measurements, then deliver the C6 patch series to Android.

---

## 10. Specialist interfaces and mature functionality

**Implemented now**
- Capability interfaces for PhotoDNA (known image), CSAI Match (known video) and Content Safety API (prioritisation).
- Normalized results, `unavailable_not_required` vs `unavailable_required`, activation checks requiring credentials plus policy, mock contract tests.
- An asymmetry rule: an optional capability can only make an outcome stricter.
- The restricted-case path.
- A disabled, session-bound, deduplicated reporting outbox and service. No classifier score can trigger a report.

**Pending vendor access:**
- the real protocols, fingerprinter packaging and approved test procedures;
- the restricted review viewer for confirmed matches.

**Mature functionality is confirmed disabled.** `RORA_MATURE_VERSES_ENABLED` is unset; a MATURE relaxation returns `classify_mature`, which is held at launch, in both JS and Python (parity proven); no setting overrides a restricted hold.

---

## 11. Requirement-to-evidence table

Full detail per row is in the ledger.

| ID | Implemented | Verified locally | Verified against provider | Deployed | Verified on device | Note |
|---|---|---|---|---|---|---|
| M01 corrections and source | ✓ | ✓ | — | — | — | C6 unpublished: patch built on C5 (external) |
| M02 MIME and typed errors | ✓ | ✓ (storage proof) | — | ✗ | ✗ | |
| M03 reliable send and recovery | ✓ | ✓ (C5) | — | ✗ | ✗ | Rebase onto C6 plus device: external |
| M04 private admission and coverage | ✓ | ✓ (DB/API/MOD proofs) | — | ✗ | ✗ | Historical backfill: owner decision |
| M05 atomic release and ordering | ✓ | ✓ | — | ✗ | ✗ | |
| M06 responsive workers | ✓ | ✓ | partial (Vision timings) | ✗ | ✗ | Post-release percentiles need the release |
| M07 Vision and Video Intelligence adapters | ✓ | ✓ (fake-Google end to end) | Vision ✓; video deferred by owner | ✗ | ✗ | Key is the only missing input |
| M08 SFW policy and attribution | ✓ | ✓ | ✓ (calibration, 29 fixtures) | ✗ | — | No relaxation adopted |
| M09 specialist, reporting, mature | ✓ | ✓ (mocks) | — (vendor access) | ✗ | — | Activation disabled |
| M10 security and operations | ✓ | ✓ | — | ✗ | — | ★ approvals |
| M11 C6/device and disclosure | ✓ | ✓ (C5) | — | ✗ | ✗ | Disclosure needs owner + counsel |
| M12 release package and report | ✓ | ✓ | — | — | — | This document |

**Defects found and fixed during the work** (ledger D-001…D-018):
- group avatar upload broken;
- Verse DM/profile normalizers dropped media;
- forward bypassed moderation;
- gate fail-open lever;
- Vision 10 MB limit;
- dead fail-open seed path;
- 12 MiB boundary;
- Look Into GIFs;
- stage expiry during review;
- nested slot paths not installing;
- canonical Verse visuals never releasing;
- duplicate Verse DM activity;
- slot restricted codes enforced only in JS.

**Open by design:**
- held post 3479 (owner-approved recovery);
- option B attachment persistence (optional).

---

**Files**
- This report (repo and owner copy).
- Ledger: `/mnt/c/Users/roras/Downloads/roraDev/2026-10-06-media-safety-implementation/LEDGER.md`
- C6 patches: `/mnt/c/Users/roras/Downloads/roraDev/2026-10-06-media-safety-implementation/c6-media-admission-patches/`
- Configuration card: `/mnt/c/Users/roras/Downloads/roraDev/2026-10-06-media-safety-implementation/VIDEO-INTELLIGENCE-CONFIGURATION-CARD.md`
