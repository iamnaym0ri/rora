# Phase 4A-R6B-D — Dependency Remediation and Final R6 Closure Addendum

Date: 2026-07-23  
Branch: `main`  
Starting HEAD: `29a940c695ee466640317282e194dcf522d47e15`  
Binding predecessor: `phase-04a-channel-hub-r6b-final-technical-certification-report.md`

## 1. Executive verdict

**R6 GREEN — dependency advisories have been safely remediated, the complete technical certification floor remains green, and the canonical Channel Hub Switchboard is ready for the separately authorized R7 secondary-dock phase. Production activation remains a later explicit operation.**

R6B-P2-01 is closed:

- frontend audit moved from 12 vulnerable groups to 0;
- backend audit moved from 12 vulnerable groups to 0;
- `multer` is on the lowest current patched compatible release and its adversarial parser regression passes;
- Axios, router, body-parser, Vite, build, browser, security, and PostgreSQL compatibility floors pass;
- the complete retained browser floor passes 171/171;
- no critical, high, moderate, low, or informational audit finding remains in either package root.

There is no remaining product P0/P1 or blocking P2. R7 was not begun.

## 2. Scope, baseline, and dirty-tree preservation

This addendum is a narrow closure of the dependency blocker recorded by the predecessor report. It does not reopen Channel Hub architecture, visual behavior, authority, schema, migrations, Supabase ownership, service signatures, or request/response contracts.

The worktree was already materially dirty with accepted R0–R6B lineage. That state was inventoried before editing and preserved. Changes from this closure were restricted to:

- the two package manifests and lockfiles;
- the shared Multer boundary and its existing global error mapping;
- two focused backend compatibility contracts;
- dependency audit evidence and this report.

No unrelated backend function was modified. No existing user or predecessor change was normalized, discarded, or overwritten.

Runtime used for package verification:

- Node `v24.14.1`;
- npm `11.11.0`;
- lockfile version `3` in both roots;
- registry `https://registry.npmjs.org/`.

Machine-readable evidence:

- `phase-04a-channel-hub-r6b-d-evidence/before-audit.json`;
- `phase-04a-channel-hub-r6b-d-evidence/remediation-matrix.json`;
- `phase-04a-channel-hub-r6b-d-evidence/after-audit.json`.

The npm registry audit and package metadata were used as version/advisory authority. Search-result prose was not used as version authority.

## 3. Before-audit matrix and reachability

### Frontend before

`npm audit --json` reported 12 groups: 1 low, 1 moderate, 10 high, 0 critical.

| Group | Resolved before | Direct | Reachability | Advisory IDs |
|---|---:|---:|---|---|
| `axios` | 1.13.6 | yes | production browser singleton and wall/context/send/attachment clients | 28 Axios advisories, fully enumerated with affected ranges in `before-audit.json` |
| `react-router-dom` / `react-router` | 7.13.1 / 7.13.1 | yes / transitive | production BrowserRouter, links, history, deep links, Exit and fallbacks | GHSA-49rj-9fvp-4h2h, GHSA-2j2x-hqr9-3h42, GHSA-8646-j5j9-6r62, GHSA-f22v-gfqf-p8f3, GHSA-8x6r-g9mw-2r78, GHSA-rxv8-25v2-qmq8, GHSA-84g9-w2xq-vcv6, GHSA-wrjc-x8rr-h8h6, GHSA-h8fp-f39c-q6mh, GHSA-337j-9hxr-rhxg |
| `follow-redirects` | 1.15.11 | no, through Axios | production Node adapter path when used | GHSA-r4q5-vmmm-2653 |
| `form-data` | 4.0.5 | no, through Axios | production Node adapter path when used | GHSA-hmw2-7cc7-3qxx |
| `vite` | 6.4.1 | yes, dev | dev server, build and Playwright server | GHSA-4w7w-66w2-5vf9, GHSA-p9ff-h696-f583, GHSA-v6wh-96g9-6wx3, GHSA-fx2h-pf6j-xcff |
| `picomatch` / `postcss` | 4.0.2 / 8.5.3 | no, through Vite | build/dev only | GHSA-3v7f-55p6-f55p, GHSA-c2c7-rcm5-vvqj; GHSA-qx2v-qp2m-jg93, GHSA-6g55-p6wh-862q |
| `@babel/core` | 7.27.1 | no, through React plugin | build only | GHSA-4x5r-pxfx-6jf8 |
| `brace-expansion` / `js-yaml` | 1.1.12 / 4.1.1 | no, through ESLint | lint/config only | GHSA-f886-m6hf-6m8v, GHSA-3jxr-9vmj-r5cp; GHSA-h67p-54hq-rp68, GHSA-52cp-r559-cp3m |
| `ws` | 8.19.0 | no, through Supabase | Node realtime fallback; browser normally uses native WebSocket | GHSA-58qx-3vcg-4xpx, GHSA-96hv-2xvq-fx4p |

Source scans confirmed direct frontend Axios imports, the shared `src/axios.jsx` singleton, and router imports throughout application entry, navigation, auth, profile, settings, legal and Verse paths. The affected production packages were therefore treated as reachable even where an individual advisory described a server-only feature.

### Backend before

`npm audit --json` reported 12 groups: 1 low, 2 moderate, 9 high, 0 critical.

| Group | Resolved before | Direct | Reachability | Advisory IDs |
|---|---:|---:|---|---|
| `multer` | 2.1.1 | yes | authenticated production multipart parsing for Channel Hub and other upload routes | GHSA-72gw-mp4g-v24j, GHSA-3p4h-7m6x-2hcm |
| `axios` | 1.13.6 | yes | production GIF, licensed asset, seed asset, email/middleman and adapter HTTP paths | same 28 Axios advisories as frontend |
| `body-parser` | 2.2.1 | yes and through Express | production `express.json` parsing; direct package is not imported | GHSA-v422-hmwv-36x6 |
| `follow-redirects` / `form-data` | 1.15.11 / 4.0.5 | no, through Axios | production Node HTTP path | GHSA-r4q5-vmmm-2653; GHSA-hmw2-7cc7-3qxx |
| `path-to-regexp` | 8.2.0 | no, Express → router | production route compilation | GHSA-j3q9-mxjg-w52f, GHSA-27v5-c462-wpq7 |
| `qs` | 6.15.0 | no, body-parser/Express/Supertest | production query/body helpers and tests | GHSA-q8mj-m7cp-5q26 |
| `picomatch` / `brace-expansion` | 2.3.1 / 1.1.12 | no, nodemon | development watcher only | GHSA-3v7f-55p6-f55p, GHSA-c2c7-rcm5-vvqj; GHSA-f886-m6hf-6m8v, GHSA-3jxr-9vmj-r5cp |
| `vite` / `postcss` | 8.0.9 / 8.5.10 | no, Vitest | test runner only | GHSA-v6wh-96g9-6wx3, GHSA-fx2h-pf6j-xcff; GHSA-6g55-p6wh-862q |
| `ws` | 8.19.0 | no, Supabase | production Node realtime client | GHSA-58qx-3vcg-4xpx, GHSA-96hv-2xvq-fx4p |

The complete package-group severity, exact affected ranges, package paths and all advisory IDs are retained in the before evidence rather than abbreviated in this report.

## 4. Exact remediation matrix

No framework major, architecture change, override, or forced audit fix was used.

| Root | Package/path | Before | After | Change |
|---|---|---:|---:|---|
| backend | `multer` | 2.1.1 | 2.2.0 | lowest compatible patched minor |
| backend | `body-parser` | 2.2.1 | 2.3.0 | lowest compatible patched minor |
| backend | `axios` | 1.13.6 | 1.18.0 | lowest release outside all current ranges |
| frontend | `axios` | 1.13.6 | 1.18.0 | matching exact production version |
| frontend | `react-router-dom` / `react-router` | 7.13.1 / 7.13.1 | 7.18.0 / 7.18.0 | matching patched minor pair |
| frontend | `vite` | 6.4.1 | 6.4.3 | patched Vite 6 release |
| both | `follow-redirects` | 1.15.11 | 1.16.0 | Axios child |
| both | `form-data` | 4.0.5 | 4.0.6 | Axios/Supertest child |
| backend | `qs` | 6.15.0 | 6.15.3 | permitted parent range |
| backend | `path-to-regexp` | 8.2.0 | 8.4.2 | permitted router range |
| backend | nodemon `picomatch` | 2.3.1 | 2.3.2 | permitted watcher range |
| both | `brace-expansion` | 1.1.12 | 1.1.16 | permitted tooling range |
| frontend | `@babel/core` | 7.27.1 | 7.29.7 | permitted React-plugin range |
| frontend | `js-yaml` | 4.1.1 | 4.3.0 | permitted ESLint range |
| frontend | Vite `picomatch` / `postcss` | 4.0.2 / 8.5.3 | 4.0.5 / 8.5.22 | permitted Vite ranges |
| backend | Vitest `vite` / `picomatch` / `postcss` | 8.0.9 / 4.0.4 / 8.5.10 | 8.1.5 / 4.0.5 / 8.5.22 | permitted Vitest ranges |
| both | Supabase `ws` | 8.19.0 | 8.21.1 | permitted realtime-client range |

Direct production versions are exact-pinned so a later install cannot silently cross another compatibility boundary. Transitives were resolved through compatible parent ranges. No `overrides` entry exists.

The sequence was controlled:

1. backend Multer/body-parser/Axios;
2. frontend Axios/router;
3. frontend Vite and build/test transitives;
4. remaining compatible transitives;
5. complete audit and certification floor.

`npm audit fix --ignore-scripts` was used only after inspecting its non-forced dry-run plan. It was never invoked with `--force`. Backend nodemon `picomatch` then required one targeted `npm update picomatch --ignore-scripts`.

## 5. Multer advisory-specific closure

The official `2.1.1` → `2.2.0` package source diff was inspected. The patched release adds bounded field-name nesting (`fieldNestingDepth` / `LIMIT_FIELD_NESTING`) and cleanup handling for pending disk files on incomplete uploads.

Rora uses memory storage at this boundary. The compatibility correction deliberately retains every existing file-size, file-count, field-count and MIME allowlist:

- all four upload configurations now explicitly set `fieldNestingDepth: 0`;
- Channel Hub remains one file, 10 MiB, five schema fields;
- the Channel Hub `parts` limit is 7, providing the one event-boundary slot required for a valid five-field plus one-file request;
- `mapUploadError` centralizes the existing public error contract and prevents raw Multer/Busboy codes, boundaries, field names, filenames, or parser messages from leaking;
- the authenticated Channel Hub stage route still runs `requireAuth`, rate limiting, then Multer, validation, runtime context and handler in that order;
- byte-level MIME/magic verification remains after parsing and again after private storage upload;
- reliable finalization, access, cleanup and fail-closed storage ownership are unchanged.

The new parser contract proves:

- authentication before parsing;
- valid five-field/one-file PNG;
- unsupported MIME;
- claimed MIME/magic mismatch;
- 10 MiB + 1 byte rejection;
- second-file rejection;
- excessive fields/parts;
- a 256-level pathological field name rejected generically in under one second;
- malformed boundary rejection with a responsive follow-up probe;
- an aborted multipart stream with a responsive follow-up probe;
- stable public upload error mapping;
- body-parser size/parameter/depth behavior and production parser order.

First focused run disclosure: 9/12 passed. The valid maximum request exposed that Busboy signals the parts limit at the configured boundary, so the prior value 6 rejected the valid five-field plus one-file contract. Two additional failures were incorrect new-test expectations, not production behavior. The owned compatibility correction changed the route limit from 6 to 7 and corrected those assertions. Final result: 12/12, with repeated focused and full-floor passes.

## 6. Axios compatibility closure

Both roots now resolve `axios@1.18.0`, `follow-redirects@1.16.0`, and `form-data@4.0.6`.

A real local HTTP-server contract passed 5/5 and proves the Node adapter still preserves:

- authorization, CSRF and cookie headers;
- same-origin redirect behavior;
- Axios 429 error shape and readable `Retry-After`;
- AbortSignal cancellation as `ERR_CANCELED`;
- `maxContentLength` enforcement.

Existing frontend transport and browser coverage then proved browser credentials/auth, typed errors, Retry-After, cancellation, wall/context/reliable-send/attachment flows, and no redirect or session regression. Backend adapter consumers, reliable-send handlers and attachment lifecycle contracts also passed. No request/response contract changed.

## 7. Router compatibility closure

`react-router-dom` and `react-router` remain a matching pair at 7.18.0. No new API was adopted and no route source was rewritten.

The focused production-routing browser slice passed 31/31, covering BrowserRouter navigation, Self-Verse entry/resume/deep links, Back/Forward and popstate, global Exit, legacy/default/unknown/global-kill fallbacks, account switching, owner actions and the existing profile/Resource/reference/Command owners. The complete 171-case aggregate independently passed afterward.

## 8. Vite and build-chain closure

The application remains on Vite 6 (`6.4.3`). Vitest's permitted child moved from Vite 8.0.9 to 8.1.5; this is not an application build-tool migration.

Verification proved:

- Vite production build passes with 2,166 modules transformed;
- Playwright starts and serves every retained harness;
- the axe case executes within the aggregate;
- CSS/container-query and responsive behavior remains green;
- runtime, context, composer, attachment and send isolation contracts pass;
- axe, fixtures, harness-only code and test tooling do not enter production `dist`.

The build emitted the two pre-existing CSS prose minifier warnings and the pre-existing chunk-size warning. No new dependency-remediation warning appeared.

## 9. Package and lockfile discipline

Both lockfiles remain version 3 and use the npmjs registry. Manifest/lockfile diff against the recorded HEAD is:

- backend manifest: 3 insertions / 3 deletions;
- backend lockfile: 249 insertions / 188 deletions;
- frontend manifest: 4 insertions / 3 deletions, including the already-present R6A axe dependency in the dirty lineage;
- frontend lockfile: 263 insertions / 202 deletions.

Package-set review:

- backend: 327 → 331 packages, adding Axios proxy helpers and body-parser content-type placements; no package removed;
- frontend remediation itself: net +2 packages. The HEAD comparison additionally contains the inherited R6A `@axe-core/playwright` and `axe-core` additions. Babel/browser-list normalization replaced three old helper placements while Axios added its proxy helpers;
- no unrelated root dependency changed;
- no lifecycle-script flag was added or removed;
- all installs used `--ignore-scripts`;
- no peer warning or deprecation was emitted;
- no registry substitution or suspicious integrity source appeared;
- affected/new dependency licenses are permissive MIT/ISC/Apache-2.0; no new copyleft license was introduced by remediation. The existing R6A dev-only axe MPL-2.0 package is inherited;
- package engines remain compatible with Node 24.14.1. Router requires Node 20+, body-parser Node 18+, and the selected Vite/Vitest graphs remain supported.

Determinism:

| Root | `npm ci --dry-run --ignore-scripts` | Disposable clean `npm ci --ignore-scripts` |
|---|---|---|
| frontend | pass | 218 packages installed, 219 audited, 0 vulnerabilities |
| backend | pass | 294 packages installed, 295 audited, 0 vulnerabilities |

Disposable directories were validated as task-prefixed `/tmp` paths before removal. No user-owned source was deleted.

## 10. Focused compatibility results

| Area | Result |
|---|---:|
| multipart/parser security contract | 12/12 |
| Axios Node-adapter contract | 5/5 |
| reliable attachment lifecycle | 12/12 |
| reliable-send handler | 5/5 |
| reliable-send service | 14/14 |
| focused router/navigation browser slice | 31/31 |
| dedicated R6B browser stress | 5/5 |
| backend syntax | pass |

Rate limiting, browser-readable Retry-After, CORS, upload staging/finalization/access, MIME/magic/size checks, cleanup, wall/context transports, reliable-send transport and attachment access/upload remained covered by the retained focused contracts and browser floor.

## 11. Complete frontend R6B regression

All results below are current R6B-D reruns after the final dependency graph:

- all 26 Channel Hub `.mjs` contract files: pass;
- Command registry: 153/153;
- Channel Resources: 15/15;
- Verse Resources: 34/34;
- Verse Resource reporting: 29/29;
- targeted ESLint: pass;
- production Vite build: pass, 2,166 modules;
- runtime isolation: 26 modules / 4 assets;
- context isolation: pass;
- composer isolation: 27 modules;
- attachment isolation: 16 modules;
- reliable-send isolation: 17 modules;
- dedicated R6B Playwright: 5/5 in 1.2 minutes;
- aggregate R3A, R3B, R4B, R4B evidence, R5B, R6A and R6B Playwright: **171/171 in 8.6 minutes**.

The aggregate includes the axe/accessibility case, responsive/container-query cases, deterministic harnesses, browser web-server startup, navigation, auth/privacy, composer, attachment, context, lifecycle and stress behavior.

## 12. Complete backend and security regression

The retained 24-file selected contract/security sweep plus the two new advisory contracts passed.

Retained individual results:

- security authority 14;
- account manifest 10;
- account serialization 24;
- account patch 11;
- moderation service pass;
- Phase 2 16;
- Phase 3 51;
- presentation 17;
- runtime 7;
- adapter 14;
- variant validation 56;
- wall 16;
- context 10;
- reliable-send service 14;
- reliable-send handler 5;
- private attachment lifecycle 12;
- Verse Resources 125;
- Verse Resources end-to-end 1;
- private storage 27;
- Resource moderation 23;
- Resource cleanup 12;
- canonical Config provider 29;
- runtime projection 12;
- mutation registry 17.

Additional current results:

- multipart/parser security 12;
- Axios compatibility 5;
- eight-file Vitest route/runtime/security floor: **180/180**;
- privilege contract: **29/29**;
- syntax: pass.

Some mocked contracts initialize configuration that names the Supabase host; their transports are mocked and no external request was made.

## 13. Disposable PostgreSQL proofs

All seven proofs were rerun sequentially after dependency remediation against disposable local PostgreSQL 18.4 clusters:

| Proof | Current result |
|---|---:|
| security authority | 5/5 groups; 47 denials; clean/upgrade; zero row change |
| wall summary | 22 assertions; fixed 11 calls at 1/30 channels |
| Context Systems | 24 assertions; People 11 at 1/40, Material 3, Reference 3 |
| reliable send | 40 passed, 0 failed |
| private attachment | 32 passed, 0 failed |
| presentation CAS | 5 passed, 0 failed |
| Config Core | 134 passed, 0 failed |

Aggregate: `DISPOSABLE_PG files=7 failed=0`.

The two R4 SQL hashes remain unchanged:

- reliable send: `aff50426418e75736e80f1e5170c0960056b098a081f44f3225ce32fad0f4e76`;
- private attachment: `58088531936f13807e47cddde2c5e435858b05585c2ce23123d213cb9c34ed9c`.

No live database credential or endpoint was used.

## 14. Final audit and exact tree proof

Current network-backed results:

| Root | Info | Low | Moderate | High | Critical | Total | Exit |
|---|---:|---:|---:|---:|---:|---:|---:|
| frontend | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| backend | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

`npm ls ... --all` confirms every remediated path at the versions in section 4. There is no remaining advisory ledger because both final vulnerability objects are empty. Audit exit zero is supported by compatibility testing; it is not used as a substitute for it.

## 15. Files changed by R6B-D

Production/dependency:

1. `backend-logic/package.json`
2. `backend-logic/package-lock.json`
3. `backend-logic/middlewares/multer.js`
4. `backend-logic/server.js`
5. `rora-frontend/package.json`
6. `rora-frontend/package-lock.json`

Focused tests:

7. `backend-logic/tests/multipartParserSecurity.contract.mjs`
8. `backend-logic/tests/axiosCompatibility.contract.mjs`

Evidence/report:

9. `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r6b-d-evidence/before-audit.json`
10. `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r6b-d-evidence/remediation-matrix.json`
11. `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r6b-d-evidence/after-audit.json`
12. this addendum.

The working-tree diff for `multer.js` also displays pre-existing uncommitted R4A2 uploader code relative to HEAD. R6B-D owns only the explicit nesting limits, the one-slot parts compatibility correction and the stable error-mapping extraction described above.

## 16. Findings and disposition

### Fixed

**R6B-P2-01 — dependency advisories blocked R6 closure**

- Status: fixed.
- Evidence: 12 → 0 groups in each package root; exact final trees; deterministic clean installs; complete regression floor.
- Severity after remediation: none.

**R6B-D-P3-01 — valid maximum multipart request hit the parts event boundary**

- Status: fixed during compatibility testing.
- Effect before correction: the intended valid five-field plus one-file Channel Hub request returned 400 under Multer 2.2.
- Fix: parts 6 → 7 while retaining fields 5 and files 1.
- Evidence: parser 12/12 and attachment/reliable-send/full backend floors.

### Partially fixed

None.

### Deferred, not blockers for local R6 technical closure

- production security Gate K authenticated synthetic-session certification;
- private attachment bucket provisioning;
- R4 migration application;
- deployment and feature-flag activation;
- real production assistive-technology/session matrix;
- R7 product decisions and implementation.

These remain explicit production or successor-phase gates. They were never in the authorized R6B-D mutation boundary.

### Audit mismatches retained from the predecessor

- R6B-AUDIT-02: predecessor wording around focus recovery described a post-render effect imprecisely; no product defect.
- R6B-AUDIT-03: the R6A visual evidence catalog remains smaller than the original requested catalog; retained browser behavior is complete.
- R6B-AUDIT-04: the prior live-production report remains Gate K YELLOW because authenticated synthetic production sessions were not authorized/completed.

No inherited evidence is relabeled as a current production proof.

## 17. Residual dependency risk and rollback posture

Current known audit risk is zero under the 2026-07-23 npm advisory corpus. Future registry advisories can change that result, so both audits should remain release gates.

Operational residuals are unchanged:

- the worktree remains a large uncommitted R0–R6B lineage requiring an intentional review/commit process;
- production activation still requires the predecessor report's ordered security, migration, bucket, deployment and authenticated certification sequence;
- attachment malware scanning, metadata stripping and transcoding remain product-hardening decisions outside this closure.

Rollback is source-only because no external state changed. Reverting the dependency pins/lockfile graph reopens R6B-P2-01. Reverting Multer nesting/error/parts compatibility reopens the advisory or valid-upload regression. The two new contracts can be removed independently only at the cost of their regression proof.

## 18. No-production statement and R7 recommendation

R6B-D made no commit, push, deployment, migration application, bucket provisioning, feature-flag change, authenticated production session, production read, or production mutation. It did not begin R7.

R7 may now be separately authorized at the technical phase boundary, preserving the predecessor report's singular Stage/context/composer/wall/presence/Resource/profile/Command owners and all stated secondary-dock constraints. Production activation remains separately gated and is not authorized by this local R6 GREEN verdict.

**Final verdict: R6 GREEN — dependency advisories have been safely remediated, the complete technical certification floor remains green, and the canonical Channel Hub Switchboard is ready for the separately authorized R7 secondary-dock phase. Production activation remains a later explicit operation.**
