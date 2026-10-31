# Server cross-check of android's Phase 1 findings (`bdf97cd4`)

**Verdict: changes-required (narrow).** Every finding's severity and criterion pin is supported by its evidence, and the ledger cleanup is proven. The changes asked for are one missing §6 row and one uncited limit (§4). Everything else passes and carries. The re-check will cover only that delta.

- **Input:** android-findings #1109, `bdf97cd4a5df8903d37b65a983d3d501b1e4c605` (`android/platform-sweep`), fetched from the remote. `findings.json` holds 22 records: 1 P0, 5 P1, 13 P2, 3 P3; 16 open, 5 fixed-unverified, 1 verified. Those match android's stated counts.
- **Method:** read-only, as Part 2 §6 directs.
  - Each record was checked against the §4 format and the §3 pins.
  - Every server-side claim was verified in server source at `656d99b1` (each blob equals live `76f721a6`).
  - The web-header claim was re-read passively, and one read-only catalog count was taken for a carried ID.
  - Nothing on a phone, nothing in the portal, no production write.
- **Labels:** C = source; P2/I = passive or isolated; D = disposable or read-only production catalog.

## 1. Findings: evidence vs severity and criterion

All 22 pin a criterion version (ASVS 5.0.0 L2 May 2025, MASVS v2.1.0, WCAG 2.2, Material and Play pinned 28 Oct 2026, or the PLATFORM-SWEEP r1 rows). No record calls a source trace "WORKS": source, isolated, installed and live evidence are labelled separately inside each `evidence` line. §4's schema has no `proof` field, so inline labels meet the register rule.

| ID | Sev | Check | Server-side cause |
|---|---|---|---|
| PS-SEC-WEB-400 | P1 | **Supported, independently re-read** (P2, 29 Oct): `/`, `/login`, `/delete-account` → 200 with HSTS, but no CSP, no `X-Frame-Options`, no `nosniff`. P1 fits ASVS L2 clickjacking and CSP with account flows in the shell. Client/Vercel territory | none |
| PS-SEC-ANDROID-401 | P2 | Supported (manifest and APK; no transfer performed) | none |
| PS-SEC-WEB-402 | P2 | **Supported; server half confirmed** (C): the resource `url` is any trimmed string; link content needs only a non-empty url; the service stores and projects it as-is. Other modules already reject `javascript:`. P2 holds while no execution is demonstrated. If a WebView execution is shown, it rises | **PS-SEC-API-056** (added) |
| PS-UX-ANDROID-403 | P1 | Supported (installed measurements; a gutter workaround isn't a pass). Deletion reachability → P1 | none |
| PS-UX-ANDROID-404 | P2 | Supported (installed; the upper-portion tap works) | none |
| PS-STORE-ANDROID-405 | P1 | Supported (source and APK inventory). The same D3 gap as server **PS-AGE-API-031** (P1): severities agree; the fix is joint | PS-AGE-API-031 (exists) |
| PS-FUNC-ANDROID-406 | P1 | **Supported; server behaviour confirmed correct** (C): `readerCreateReplay.js:52-56` accepts the header OR `meta.idempotencyKey`, and requires the two to agree (`READER_IDEMPOTENCY_KEY_INVALID`). The cause is the client interceptor's second key. P1 is right for a core recipe's publication | none (server contract correct) |
| PS-UX-ANDROID-407 | P2 | Supported (installed 44 and 40 dp samples; correctly not called a WCAG failure) | none |
| PS-SEC-WEB-408 | P2 | Supported; it consumes the server's own `npm-audit-rora-frontend.json` with a per-advisory disposition | none |
| PS-COMPAT-ANDROID-409 | P2 | **Supported; server half confirmed** (C): `installedClient.js:99` parses `appVersion`, and `UPDATE_REQUIRED` is decided by recipe capability only, with no minimum-version policy | **PS-COMPAT-API-057** (added) |
| PS-STORE-ANDROID-410 | P0 | Supported under the P0 definition (it blocks Play production access). It is a seal prerequisite after the owner registers the app, not a code defect; the coordinator should show it that way in the scorecard | none |
| PS-UX-ANDROID-411 | P3 | Supported; the disclosed cleanup exception | none |
| PS-UX-ANDROID-412 | P2 | Supported (F-WA7b reproduced on the installed app) | none |
| PS-UX-ANDROID-413 | P1 | Supported (installed geometry; only the DM entry, no enforcement claim). Block reachability (Apple 1.2 / Play UGC) → P1 | none |
| PS-UX-ANDROID-414 | P2 f-u | Supported; the status is honest (implementation present, transition unproven) | none |
| PS-UX-ANDROID-415 | P3 f-u | Supported | none |
| PS-UX-WEB-416 | P3 f-u | Supported | none |
| PS-SEC-ANDROID-417 | P2 f-u | Supported | none |
| PS-SEC-ANDROID-418 | P2 f-u | Supported | none |
| PS-STORE-STORE-419 | P2 | Supported. It names server **PS-DEL-API-008** for actual completion | PS-DEL-API-008 (exists) |
| PS-MON-ANDROID-420 | P2 | Supported. It names server **PS-MON-API-034** | PS-MON-API-034 (exists) |
| PS-UX-ANDROID-421 | P2 verified | Supported (installed and independent iMac review; narrow scope) | none |

**No severity is contested.**

## 2. §6 rows (android): coverage

| Row | Result |
|---|---|
| A web: headers, token storage, XSS sinks, redirects, clickjacking, third-party scripts, source maps | covered (400, 402, 408; PS-1.07 map) |
| A Android MASVS: storage, network, platform, code (AAB scan), resilience note, `dataExtractionRules` | covered (401, 409, 417, 418, 420; PS-1.08 map) |
| B flow pass: session, feed, post, media, DMs, report and block, profile, search, settings, lifecycle walk, CP basics | covered, with stated limits. Comments and reactions are not exercised (406 blocks posting). Verse create and join are not repeated. Follows are outside SWEEP-SOCIAL (never on Main). Push background delivery is unverified (414) |
| B CP register | covered under the owner's 29 Oct narrowed scope (421, 415) |
| B accessibility: largest text, 48 dp | covered (407; text restored to 1.0) |
| B accessibility: TalkBack pass | stated as "owner-deferred", **without a cited source** (see §4.2) |
| B accessibility: **contrast spot checks** | **MISSING:** no evidence and no stated limit anywhere in the report set (see §4.1) |
| B resilience: offline/poor network (emulator), cold start, memory on long feeds | covered (API 36 tablet offline/throttle, cold launch; a JS heap sample with a stated limit) |
| B large screens (tablet emulator) | covered (Pixel Tablet API 36 landscape, login only, limit stated) |
| B web core flows | public routes covered. Authenticated web is not run under coordinator directive 182; stated as a limit |
| C Play: UGC, Child Safety Standards, deletion in-app and web, Data safety map, target 36, 16 KB for every library, signed AAB + fingerprint, IARC, reviewer plan | covered (`play-readiness.md`, `aab-audit.md`; 405, 410, 419, 420). Console facts at seal (owner registers) |
| D3 (android part) | covered (405) |

## 3. Carried IDs and the ledger

- **Carried IDs.** 58 old IDs are mapped (`evidence/final-checks/legacy-map.json`), each under `supersedes` on its PS row. The two android names, **R-007** and **R-036**, are server-owned. They are now carried in the server register: **PS-OPS-API-058** supersedes R-007, and **PS-MEDIA-API-059** supersedes R-036 (read-only 29 Oct: 8 exceptions, review_until 2027-09-10).

  The cross-check also corrected the server's own carried table (`report.md` §8.1):
  - R-033's "links guarded" positive no longer holds for resource links (PS-SEC-API-056 / 402);
  - R-035's "npm audit 0/0" positive no longer holds (PS-SEC-DEP-025 now supersedes R-035's backend half; 408 the frontend half);
  - R-022 → PS-COMPAT-API-057 plus 409.
- **Ledger: proven.**
  - 335, 336 and 338 are unsent, and absent on reopen (installed, with screenshots).
  - The refused Reader draft was discarded.
  - The generated file is removed and the font is restored to 1.0.
  - Both test reports are closed. Android's closure times match the server receipts exactly (02:21:37.649Z, 02:21:40.448Z; `7e7875fb`).
  - 411 (an empty envelope) is the disclosed, permitted exception.
  - 337 is the iMac's.

## 4. Changes required (delta only)

1. **Contrast spot checks (§6 B accessibility).** Add a bounded spot check of WCAG 2.2 AA SC 1.4.3 (text) and 1.4.11 (non-text) on the core phone screens (feed, DM thread, Settings, a Verse), from installed computed colours or the CSS tokens. Or record an explicit limit with its reason. A finding only if a sample fails.
2. **Cite the TalkBack deferral.** `final-findings.md`, PS-1.09's coverage row and 407 say "owner-deferred" but name no source. Add the owner message or directive id, so the coordinator can carry it into the scorecard as an owner-scoped exclusion rather than a gap.

Nothing else needs to change. All 22 records, severities and dispositions carry as reviewed.

## 5. Server register changes made in this cross-check

| ID | Sev | What |
|---|---|---|
| PS-SEC-API-056 | P2 | Resource link URLs accept any scheme (the server half of 402) |
| PS-COMPAT-API-057 | P2 | No minimum supported client-version policy (the server half of 409; supersedes R-022) |
| PS-OPS-API-058 | P2 | Auth fan-out and a catalog mismatch → global 503 (supersedes R-007; relevant to the seal's legal activation order) |
| PS-MEDIA-API-059 | P3, deferred | 8 operator image exceptions expire 10 Sep 2027 (supersedes R-036) |
| PS-SEC-DEP-025 | — | now also supersedes R-035 (its backend zero-advisory statement only) |

The server register now holds 59 findings.

Evidence added: `evidence/catalog/r036-media-reviews.mjs` with results (BEGIN TRANSACTION READ ONLY; one count and two dates).
