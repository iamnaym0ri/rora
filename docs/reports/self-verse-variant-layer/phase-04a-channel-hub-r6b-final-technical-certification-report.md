# Phase 4A-R6B — Channel Hub Switchboard Final Technical Certification

Date: 2026-07-23  
Executor: Codex  
Branch: `main`  
Audited HEAD: `29a940c695ee466640317282e194dcf522d47e15`  
Scope: local, disposable, and read-only certification plus bounded R6B fixes  
Production activity: none

## 1. Executive verdict

**R6 YELLOW — the canonical Channel Hub Switchboard implementation is fundamentally sound, its full local technical floor passes, and the R7 seam does not require an architectural rewrite. R6 does not close because network-backed dependency audit evidence found fixable high-severity advisories in both application lockfiles. Production activation remains blocked.**

The product-specific result is strong:

- every inspected Channel Hub owner is singular and lifecycle-bounded;
- the complete retained R3–R6B browser floor passes, **171/171**;
- the complete selected frontend, backend, security, and disposable-PostgreSQL floor passes;
- R4 SQL files match the accepted checksums and ordering;
- no R7 runtime or UI is active;
- no production action occurred;
- two product defects and one lifecycle hardening gap found by R6B were fixed and regression-tested.

The closure exception is supply-chain, not a known Channel Hub behavior failure. On 2026-07-23, `npm audit --json` reports:

- frontend: 12 vulnerable packages — 1 low, 1 moderate, 10 high, 0 critical;
- backend: 12 vulnerable packages — 1 low, 2 moderate, 9 high, 0 critical.

Direct vulnerable packages include frontend `axios`, `react-router-dom`, and `vite`, and backend `axios`, `multer`, and `body-parser`. `multer@2.1.1` is on the authenticated upload parsing path and is affected by a high-severity deeply nested field-name denial-of-service advisory; R6B therefore cannot dismiss the result as dev-only or unreachable. The brief forbids broad dependency upgrades, and dependency remediation would affect repo-wide owners outside the bounded R6B fix list. This is finding **R6B-P2-01**.

R7 does not overlap this defect technically, but the stated successor rule is “only after R6 closes.” The recommended disposition is a separately authorized, narrow dependency-remediation pass followed by the R6B regression commands in this report. Until then, do not call R6 GREEN and do not begin production activation.

Evidence: `SOURCE_VERIFIED`, `CONTRACT_VERIFIED`, `RUNTIME_VERIFIED`, `LIFECYCLE_VERIFIED`, `PERFORMANCE_BOUNDED`, `AUTHORITY_VERIFIED`, `PRIVACY_VERIFIED`, `DB_PROOF_VERIFIED`, `MIGRATION_VERIFIED`, `ACCESSIBILITY_VERIFIED`, `BUILD_VERIFIED`, `PRODUCTION_NOT_RUN`.

## 2. Baseline and dirty-worktree classification

The repository began and ended as a large accepted, mostly uncommitted R0–R6A lineage. R6B did not reset, clean, stash, rebase, stage, commit, or discard any prior path.

Baseline identity:

```text
branch: main
HEAD:   29a940c695ee466640317282e194dcf522d47e15
```

Path-level classification:

| Class | Paths |
|---|---|
| Pre-existing accepted implementation | Tracked backend middleware/server/Verse changes; tracked frontend package, `Verse.jsx`, contract, Stage/chat/nav changes; untracked `backend-logic/verseArch/channelHub/{attachments,context,send}/`; untracked Switchboard contracts/runtime/presentation/harnesses/tests; R0–R6A reports and evidence |
| Pre-existing user-owned documentation | `docs/designSpecs.html`, `docs/instructions.md`, `docs/parking*.md`, blueprint/context/decision documents |
| Migration artifacts, unchanged by R6B | Security closure SQL, R4A reliable-send SQL, R4A2 private-attachment SQL |
| R6B bounded implementation fix | `focusContainment.js`, `SwitchboardContextPane.jsx`, `contextController.js` |
| R6B test/harness work | Two updated contract tests, updated context harness, new `switchboard-r6b.spec.ts` |
| R6B report | This file |
| Generated build/test output | `rora-frontend/dist/`, Playwright transient output; not promoted as source |
| Unrelated changes made by R6B | None |

Because the affected Channel Hub directories were already untracked, Git cannot provide a meaningful prior-lineage diff for them. R6B therefore uses the hunk ownership ledger in section 22 rather than destructively normalizing the tree.

The final `git status --short` retains the same pre-existing tracked/untracked lineage and adds only the R6B browser test within the already-untracked test set plus this report within the already-untracked report lineage.

Evidence: `SOURCE_VERIFIED`.

## 3. Mandatory source ledger and conflict order

### Conflict order used

1. `docs/parking3.md` and explicit owner decisions;
2. `docs/blueprint.md` and `docs/variant-layer/DECISIONS.md`;
3. accepted locked contracts;
4. current verified source, schema, and runtime behavior;
5. phase reports and evidence;
6. historical prose.

### Documentation read

- repository `AGENTS.md`;
- complete R6B brief, `docs/parking3.md`;
- `docs/variant-layer-docs/variantContext.md`;
- `docs/blueprint.md`;
- complete `docs/variant-layer/DECISIONS.md`, D001–D033;
- `docs/instructions.md`;
- `docs/designSpecs.html`, including its embedded canonical Switchboard and secondary-dock content;
- Channel Hub total recon packet and all nine recon evidence appendices;
- security-authority preproduction report;
- production security closure/live-certification report;
- R0 architecture/security report;
- R1A contract/semantic report and R1B deterministic-fixture report;
- R2 aggregate read-model report;
- R3A presentation and R3B live-integration reports;
- R4A reliable-send, R4A2 private-attachment, R4B progress, and final R4B interaction reports;
- R5A authority and R5B context-presentation reports;
- complete R6A report, axe JSON, evidence catalog, source, harnesses, and tests;
- relevant Phase 0–3 Variant Layer/Config Core reports needed to verify inherited owners and migration posture.

This closes the R6A reading-list omission for the fused master packet and `designSpecs.html`.

### Production source read

Frontend:

- `rora-frontend/src/Verse.jsx`;
- `channelStageBlock.jsx`, `chatBlock.jsx`, and `verseNav.jsx`;
- all Channel Hub contract, fixture, runtime wall/context/send, Switchboard presentation, CSS, and production integration paths;
- Command registry, Channel Resources, Verse Resources, reporting, profile intent, and Resource intent owners reached from Switchboard;
- frontend request helpers and presentation-selection boundaries;
- Vite, ESLint, Playwright, package manifest, and lockfile configuration.

Backend:

- `server.js`, upload middleware, Channel Hub route/controller/service boundaries;
- all `backend-logic/verseArch/channelHub/{attachments,context,send}/` paths;
- wall-summary, presentation, account, moderation, Resource, private-storage, cleanup-worker, and Config Core owners;
- validation, rate limiting, authentication, service-role storage, logging, CORS, and shutdown paths;
- package manifest and lockfile.

Database/security:

- current schema/RLS/grant/index declarations used by the selected proof fixtures;
- security closure, R4A, and R4A2 SQL;
- all seven applicable embedded-PostgreSQL proofs;
- accepted migration checksums and deployment order.

Evidence: `SOURCE_VERIFIED`.

## 4. Source-to-report audit

| Material claim | Current-source result | Classification |
|---|---|---|
| One exact `switchboard` presentation branch | `Verse.jsx` has one canonical branch and one `SwitchboardRuntime` mount | Verified |
| Modality follows rendered layout | Pane reads its computed CSS `position`; no duplicate JS breakpoint | Verified |
| Focus does not mutate during render | focus entry/recovery occurs in effects; no focus call in render body | Verified; R6A “render-time” wording was imprecise |
| Phone/tablet sheet is modal and desktop dock is non-modal | Runtime role and `aria-modal` change with computed modality | Verified |
| Modal background is non-interactive | R6A trapped keyboard focus but did not make background inert | Product defect found and fixed by R6B |
| One observer owner | One pane-local `ResizeObserver`, observing pane and shell, plus one window resize listener while open | Verified and late-callback-hardened |
| Context is lazy and cached | zero mount requests; one request on first pane open; opaque manual pagination | Verified |
| Fresh reconnect does not refetch | Prior source marked every loaded pane offline, then refreshed every loaded pane | Product defect found and fixed by R6B |
| No serious/critical axe violations | Current `axe-report.json` is exactly `[]`; rerun axe browser test passes | Verified; exact stored violation count is zero at every severity |
| Axe is test-only | exact lock resolution, dev-only package, and no built edge | Verified |
| R7 is inactive | no source or built runtime/dock marker beyond deferred fixture prose | Verified |
| Larger R6A evidence catalog | R6A produced 18 files rather than every requested frame | Audit mismatch, non-product; behavioral coverage retained |
| Production security closure is complete | live report still records Gate K YELLOW for missing purpose-authorized authenticated synthetic production sessions | Inherited prerequisite, not rerun or upgraded by R6B |

No accepted report was edited to conceal a mismatch.

Evidence: `SOURCE_VERIFIED`, `ACCESSIBILITY_VERIFIED`, `INHERITED_GREEN`, `PRODUCTION_NOT_RUN`.

## 5. Complete ownership census

| Concern | Singular owner | Lifecycle/request boundary |
|---|---|---|
| Presentation selection | `Verse.jsx` | one exact Switchboard branch; legacy/default/unknown/kill paths remain outside |
| Switchboard composition | `SwitchboardRuntime` / `SwitchboardShell` | one mounted runtime and shell |
| Wall data | wall hook/controller/transport | one aggregate request owner; stale-only visibility/online refresh |
| Selected Stage | `ChannelStageBlock` → existing `ChatBlock` | canonical messages, polling, presence, and chat authority remain here |
| Composer | reliable composer session/controller | one send attempt in flight; stable retry identity; no reconnect auto-send |
| Attachment staging/access | reliable attachment and access controllers | explicit stage/open only; service-authorized capability; late result suppression |
| Context | one context controller | maximum one request per pane, at most three distinct concern requests |
| Context presentation | one `SwitchboardContextPane` | one surface, concern-switched; modal or docked, never both |
| Profile | existing typed profile owner | People emits intent only; no duplicate profile |
| Resources | existing Resource owner | Material emits scoped intent only; no URL/storage duplication |
| Reference | existing reference/message authority | restricted references stay content-free |
| Command/setup | existing Command provider/registry | one universal Command entry; setup owner-only |
| Configuration | existing Config Core | read/projection/mutation owners unchanged |
| Cleanup | existing background worker plus attachment cleanup service | disabled by default; bounded lease/batch/non-overlap |

`ChatBlock` owns one abortable message request, one polling interval (default 2.5 seconds), and one optional presence heartbeat. These are Stage concerns, not duplicate wall/context transports.

Concern-specific event owners are also intentional:

- runtime online/offline pair for composer connection state;
- wall visibility and online/offline listeners;
- context visibility and online/offline listeners;
- pane resize listener while context is open;
- runtime `popstate`;
- composer Retry-After countdown only while needed;
- wall next-refresh/presence-expiry timeout.

Each has a matching cleanup. Context has no automatic poll timer. Attachment access has no automatic request.

Live regions are concern-specific and conditional: global polite/assertive status, Stage pending, context state, composer delivery, and attachment-open error. Source did not support a false claim of one global live-region owner.

Evidence: `SOURCE_VERIFIED`, `LIFECYCLE_VERIFIED`.

## 6. Modality and focus implementation audit

The visual/semantic modality owner is the pane’s resolved layout:

- `absolute` or `fixed` → `role="dialog"`, `aria-modal="true"`, contained Tab order, inert Switchboard background;
- `relative` or `static` → `role="complementary"`, no `aria-modal`, no focus trap, normal background focus.

R6B added a bounded background-isolation helper. It selects only:

- shell direct children other than `.sbw-body` (the mast);
- body direct children other than the context pane (wall/ribbon/Stage).

It does not touch external Command, account, profile, or Resource portals. It preserves and exactly restores any prior `inert` and `aria-hidden` values on dock, close, or unmount.

Focus behavior now proven:

- initial focus and concern-switch focus go to the always-present Close control;
- forward/reverse Tab wrap at modal boundaries;
- a one-focusable denied state wraps to itself;
- programmatic focus into the inert background is rejected;
- desktop docking removes isolation and allows background focus;
- Escape/Close restore the exact trigger through the existing shell owner;
- channel/presentation teardown cannot strand a trap;
- focus-loss recovery is a post-render effect, not a render mutation.

Evidence: `ACCESSIBILITY_VERIFIED`, `RUNTIME_VERIFIED`.

## 7. Observer and listener lifecycle proof

R6B added a disposal flag before observer disconnect/removal so an already-queued `ResizeObserver` callback cannot publish state after teardown.

Browser stress results:

- 50 modal open/close cycles: 50 observer constructions, 50 disconnects, active 0 at end, maximum active 1;
- 25 dock/modal crossings: no observer reconstruction caused by crossings, active 1, maximum active 1;
- 20 complete fixture-subtree unmount/remount cycles: constructions equal disconnects, active 0, maximum active 1;
- at least 20 deliberately invoked post-disconnect callbacks: zero page errors and zero late-state failure;
- 60 concern switches: exactly one surface and one active observer; active 0 after close.

Controller, listener, interval, timeout, and request cleanup were additionally covered by the retained unit/browser suites. No persistent lifecycle leak was found.

Evidence: `LIFECYCLE_VERIFIED`, `PERFORMANCE_BOUNDED`.

## 8. Axe and accessibility evidence reconciliation

The stored R6A `axe-report.json` contains a top-level empty array:

| Stored axe violation severity | Count |
|---|---:|
| info | 0 |
| minor | 0 |
| moderate | 0 |
| serious | 0 |
| critical | 0 |
| total violation groups | 0 |

This file does not inventory axe “incomplete” results or manual/real-assistive-technology checks. The accurate statement is therefore “zero stored axe violation groups,” not “all accessibility is proven.”

The rerun R6A axe case passed across Floor, Stage, People, Material, Reference, phone modal, denied, and setup states, with no serious/critical violations. Keyboard, focus-visible, roving tabindex, modal wrap, 200% zoom, constrained-height, and 320–1440 responsive cases all passed.

Remaining activation work: real browser/screen-reader smoke in the authenticated production certification matrix.

Evidence: `ACCESSIBILITY_VERIFIED`, `PRODUCTION_NOT_RUN`.

## 9. Request and refresh call-count ledger

| System/event | Verified bound |
|---|---|
| Wall mount | one aggregate wall owner/request |
| Wall backend proof | fixed 11 SQL calls for both 1-channel and 30-channel fixtures; no result-card fan-out |
| Context mount | zero requests |
| First concern open | one request for that pane |
| Fresh repeated open | zero additional requests |
| 60 switches across three concerns | exactly one fresh request each for People, Material, Reference |
| Fresh reconnect | zero additional requests; ready/empty restored from cache |
| Stale reconnect after 31 seconds | one request for each loaded stale pane; never-loaded Reference remains zero |
| Context pagination | explicit action only, opaque cursor, same scope |
| People PostgreSQL proof | fixed 11 calls at 1 and 40 rows |
| Material/Reference PostgreSQL proof | fixed 3 calls each |
| Context concurrency | maximum one active request per pane |
| Reliable send | one action per frozen identity; repeated Enter/click coalesced |
| Offline/reconnect | no automatic resend |
| Attachment capability | request only on deliberate Open; URL not retained |
| 429/503 | no automatic hot loop |

Evidence: `CONTRACT_VERIFIED`, `RUNTIME_VERIFIED`, `DB_PROOF_VERIFIED`, `PERFORMANCE_BOUNDED`.

## 10. Render and performance stress

The test-only context harness now wraps the real presentation subtree in a React `Profiler`. This harness is not a Vite production input.

| Stress | Ceiling | Stable result |
|---|---:|---:|
| 50 modal open/close cycles | ≤400 commits | pass |
| 25 breakpoint crossings | ≤50 commits | pass |
| 20 subtree unmount/remount cycles | ≤160 commits | pass |
| 60 concern switches | ≤360 commits | pass |

These are deliberately generous deterministic storm detectors rather than hardware-time benchmarks. The tests also bind observer count, request count, surface count, focus semantics, and errors, so a low commit count cannot hide a broken outcome.

Dense 30-channel, dense conversation, long name/topic/filename, 320 px, 200% zoom, and constrained-height scenes passed. No unbounded render/request/poller behavior was found.

Evidence: `PERFORMANCE_BOUNDED`.

## 11. Cross-system race matrix

| Race | Required behavior | Result |
|---|---|---|
| Wall request vs account switch | abort/suppress old actor truth | pass |
| Wall request vs presentation/kill fallback | suppress late Switchboard result | pass |
| Selected channel removed during refresh | fall to Floor and recover focus | pass |
| Context request vs Verse/channel/presentation bind | abort/generation-suppress stale scope | pass |
| Context offline then quick reconnect | restore fresh cache without request | fixed/pass |
| Context offline then stale reconnect | refresh loaded stale panes only | fixed/pass |
| Context denial removes focused row | clear protected content and recover modal focus | pass |
| Resize callback after unmount | no post-teardown state publication/error | hardened/pass |
| Send repeat input while submitting | one action | pass |
| Disconnect after dispatch | ambiguous, never false sent/failed | pass |
| Canonical message before/after receipt | settle without duplicate bubble | pass |
| Retry after ambiguous result | same idempotency identity | pass |
| Attachment access vs teardown/scope change | suppress late capability; never retain URL | pass |
| Legacy lane vs reliable runtime | unchanged legacy sender; no reliable endpoint | pass |

Evidence: `RUNTIME_VERIFIED`, `LIFECYCLE_VERIFIED`, `PRIVACY_VERIFIED`.

## 12. Frontend regression results

Stable results:

- all 26 Channel Hub `.mjs` contract files passed;
- context controller: 8/8;
- focus containment: 15/15;
- Command registry: 153/153;
- Channel Resources: 15/15;
- Verse Resources: 34/34;
- reporting: 29/29;
- targeted ESLint: pass;
- production Vite build: pass, 2,164 modules transformed;
- runtime/context/composer/attachment/send bundle-isolation contracts: pass;
- dedicated R6B Playwright: 5/5;
- aggregate R3A + R3B + R4B + R4B evidence + R5B + R6A + R6B: **171/171**, 8.4 minutes.

The build emitted two pre-existing CSS prose parser warnings and the pre-existing chunk-size warning. No new R6B build warning appeared.

### First-run failure disclosure

The first two-worker aggregate run passed 169/171. The two failures were new R6B fresh-cache request-count assertions. Under suite contention those tests took longer than the real 30-second cache freshness window, so the product correctly refreshed stale data. The same cases passed in isolation.

Classification: test/tooling mismatch, not product failure. Fix: the fixture-only harness accepts a frozen `window.__CTX_NOW_MS__` clock for R6B request-count tests. Real time remains the default for all other harness use. Final distribution:

- before fix, aggregate: 169 pass / 2 fail;
- after fix, dedicated R6B: 5/5;
- after fix, full aggregate: 171/171.

Evidence: `CONTRACT_VERIFIED`, `RUNTIME_VERIFIED`, `BUILD_VERIFIED`.

## 13. Backend and security regression results

Selected pure contract floor:

- security authority: 14;
- account manifest: 10;
- account serialization: 24;
- account patch: 11;
- Phase 2: 16;
- Phase 3: 51;
- presentation: 17;
- runtime: 7;
- adapter: 14;
- variant validation: 56;
- wall: 16;
- context: 10;
- reliable-send service: 14;
- reliable-send handler: 5;
- private attachment lifecycle: 12;
- Verse Resources: 125;
- Verse Resources end-to-end: 1;
- private storage: 27;
- Resource moderation: 23;
- Resource cleanup: 12;
- canonical Config provider: 29;
- runtime projection: 12;
- mutation registry: 17;
- moderation service contract: pass.

Eight Vitest route/runtime files passed **180/180**. The privilege contract passed **29/29**. Backend syntax checking passed.

The security proof retains five protected-table groups and 47 direct role-operation denials. Authority handlers, account routes, member moderation, privilege allowlists, runtime controls, reliable send, private attachment, Resource scope, restricted references, and owner-only setup all passed.

Some contract initialization logs show the configured Supabase hostname, but their transports are mocked and no external request was made.

The previous live production report remains an inherited artifact only. It records live catalog/anonymous-denial evidence from 2026-07-21 but Gate K YELLOW because purpose-authorized authenticated synthetic sessions were unavailable. R6B did not repeat or upgrade that production claim.

Evidence: `AUTHORITY_VERIFIED`, `PRIVACY_VERIFIED`, `CONTRACT_VERIFIED`, `PRODUCTION_NOT_RUN`.

## 14. Disposable PostgreSQL proof results

Seven real embedded PostgreSQL 18.4 proofs were rerun sequentially:

| Proof | Stable result |
|---|---|
| Security authority | 5/5 groups; 47 direct operation denials; clean/upgrade; zero row change |
| Wall summary | 22 assertions; fixed 11 calls at 1/30 channels; zero mutation |
| Context Systems | 24 assertions; People 11 at 1/40, Material 3, Reference 3; zero mutation |
| Reliable send | 40 passed, 0 failed |
| Private attachment | 32 passed, 0 failed |
| Presentation CAS | 5 passed, 0 failed |
| Config Core | 134 passed, 0 failed |

Aggregate process result: `DISPOSABLE_PG files=7 failed=0`.

All databases were disposable local clusters. No live database credential or endpoint was used.

Evidence: `DB_PROOF_VERIFIED`, `AUTHORITY_VERIFIED`, `PRIVACY_VERIFIED`.

## 15. R4 migration checksums, order, and readiness

| Migration | SHA-256 | Accepted match |
|---|---|---|
| R4A reliable send | `aff50426418e75736e80f1e5170c0960056b098a081f44f3225ce32fad0f4e76` | exact |
| R4A2 private attachment | `58088531936f13807e47cddde2c5e435858b05585c2ce23123d213cb9c34ed9c` | exact |
| Security closure reference | `e61c17703e7718394efbcded449b0d02e5f1d0f803d14438c7a81e9a6df62271` | current proof reference |

Both R4 files retain transactions, a 5-second lock timeout, a 60-second statement timeout, forced RLS, and no client grants.

Future order is binding:

1. verify checksums;
2. provision the private bucket with deny-public posture;
3. apply R4A;
4. apply R4A2;
5. verify catalog, RLS, grants, indexes, overload removal, and zero unexpected data.

Do not apply R4A after R4A2: R4A would recreate the obsolete nine-argument overload that R4A2 deliberately removes. R4A2 itself is reapply-safe. No migration was edited or applied by R6B.

Evidence: `MIGRATION_VERIFIED`, `DB_PROOF_VERIFIED`, `PRODUCTION_NOT_RUN`.

## 16. Attachment bucket and storage readiness

The storage owner is fail-closed and environment-driven:

- required environment variable: `SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET`;
- no hard-coded bucket name and no public/default fallback;
- private service-role client only;
- no `getPublicUrl`;
- path shape: `channel-hub/stages/<uuid>/<32-hex>`;
- `upsert: false`, private/no-store cache posture;
- maximum one file and 10 MiB;
- accepted MIME types: JPEG, PNG, WebP, GIF, PDF, plain text;
- extension plus magic/UTF-8 validation before upload and after download;
- signed capability default 120 seconds, clamped to 30–300 seconds;
- capability returned only for deliberate Open and not retained;
- staged expiry 24 hours;
- cleanup disabled by default;
- cleanup batch at most 100, lease 120 seconds, reauthorization before deletion, bounded retry, non-overlap, structured aggregate logging;
- worker interval five minutes, unref’d, drains on stop.

An exact private production bucket name has not been chosen or provisioned. That is an explicit activation prerequisite, not a source/report contradiction.

Malware scanning, media transcoding, and metadata stripping are not implemented. Current strict type/magic/size/private-capability controls are verified, but an owner must accept or extend that posture before broad production attachment activation.

Evidence: `SOURCE_VERIFIED`, `PRIVACY_VERIFIED`, `PRODUCTION_NOT_RUN`.

## 17. Dependency and supply-chain review

### Axe dependency

- manifest placement: `devDependencies`;
- requested range: `^4.12.1`;
- exact lock resolution: `4.12.1`;
- lock integrity present;
- package metadata: dev-only, MPL-2.0;
- install scripts: none;
- Playwright compatibility: proven by the full 171-test run;
- production bundle edge: none;
- deterministic install: both frontend and backend `npm ci --dry-run --ignore-scripts` pass;
- removal path: remove the R6A axe import/test and package/lock entries; no runtime code depends on it.

### Network-backed audit

Frontend vulnerable package groups:

`@babel/core`, `axios`, `brace-expansion`, `follow-redirects`, `form-data`, `js-yaml`, `picomatch`, `postcss`, `react-router`, `react-router-dom`, `vite`, `ws`.

Backend vulnerable package groups:

`axios`, `body-parser`, `brace-expansion`, `follow-redirects`, `form-data`, `multer`, `path-to-regexp`, `picomatch`, `postcss`, `qs`, `vite`, `ws`.

All report a fix available. Reachability varies: several Vite/build-chain findings are dev/platform-specific, and several React Router advisories target server/RSC behavior not used by this browser SPA. That does not neutralize the active backend `multer` upload parser or shared runtime HTTP dependencies. No dependency was upgraded in R6B because the brief explicitly says not to perform broad dependency upgrades and the repo-wide compatibility surface exceeds the bounded fix authorization.

Disposition: **partially certified / activation-blocking P2**. A narrow remediation task should update direct dependencies and lockfiles, evaluate transitive resolution, rerun both audits, and rerun the exact R6B floor. Do not use `npm audit fix --force` without an explicit compatibility review.

Evidence: `SOURCE_VERIFIED`, `BUILD_VERIFIED`. This section intentionally does not claim supply-chain GREEN.

## 18. Privacy and authority adversarial results

Verified adversarial outcomes:

- private outsider wall nodes omit name, topic, and preview;
- foreign/private/invalid deep links fall to content-free Floor without Stage request;
- loading never flashes unauthorized wall/Stage content;
- 403 clears actor wall truth and does not retry;
- account switch suppresses old-actor results;
- protected tables deny direct clients;
- cross-Instance/private content does not leak in SQL proofs;
- Resource placement remains exact Verse/room/channel scope;
- Material rows expose no URL, storage path, or access internals;
- restricted references are authorless/content-free and have no open action;
- setup remains owner-only;
- profile and Resource actions route to existing typed owners;
- attachment access 403 and 404 are indistinguishable;
- signed attachment capability is ephemeral;
- reliable-send reply scope, membership, posting policy, and idempotency remain server-authoritative;
- legacy/default/predefined/pinned-legacy/unknown/kill lanes never mount the new owners.

Evidence: `AUTHORITY_VERIFIED`, `PRIVACY_VERIFIED`, `DB_PROOF_VERIFIED`.

## 19. Build, bundle, and isolation results

Production build passed with 2,164 modules.

Isolation proofs passed:

- Switchboard runtime: 26 modules / 4 assets;
- Context Systems isolation;
- composer bundle: 27 modules;
- attachment isolation: 16 modules;
- send isolation: 17 modules.

Built artifact searches found:

- no axe dependency;
- no context harness, fixture-only, scene, or deterministic fixture markers;
- no R7 dock UI/runtime marker;
- no duplicate Command/profile/Resource owner;
- no direct protected-flow Supabase browser client;
- no private bucket name, storage path, or retained signed-URL marker.

Evidence: `BUILD_VERIFIED`, `PRIVACY_VERIFIED`.

## 20. Visual evidence reconciliation

Retained evidence inventory:

| Catalog | Files |
|---|---:|
| R3A | 16 |
| R3B | 16 |
| R4B | 32 |
| R5B | 17 |
| R6A | 18 |
| Recon appendices | 9 |

R6A did not produce every frame requested by its brief; this is an audit mismatch, not proof of a visual product defect. R6B did not manufacture replacement screenshots because its source changes are semantic/lifecycle fixes and the exact states are behaviorally covered by the retained 171 browser cases. R6A’s 18 files include Floor, populated Stage, all three concerns, restricted/stale/denied/setup states, phone modal states, focus-visible, constrained height, long content, and zoom.

Evidence: `ACCESSIBILITY_VERIFIED`, `RUNTIME_VERIFIED`.

## 21. R7 seam validation

Source and built output contain no active R7 dock. The current layout has a Stage-adjacent grid seam and a wide layout that can coexist with the existing context column without rewriting the certified Stage.

Technically valid R7 constraints:

- preserve the Stage as primary/canonical message owner;
- add only one secondary, Stage-adjacent, wide-desktop dock area;
- reuse the canonical chat transport/store/presence owners;
- read-forward by default; no second composer or send controller;
- no second message poller, presence heartbeat, wall/context controller, unread store, or Resource/profile/Command owner;
- define explicit read/unread advancement before implementation;
- suspend/collapse the dock on tablet/mobile; do not create a hidden active poller;
- coexist with the context pane at wide desktop without altering its computed-modality owner;
- preserve modal inertness, focus restoration, live-region restraint, and roving Stage/wall behavior;
- bind request and render ceilings in deterministic fixtures;
- require fresh R7 recon if unread semantics, dual-channel presence, or narrow-width behavior are not already owner-decided;
- schema/migration changes require a new authority gate and are not implied by the seam.

Open R7 product decisions:

- exact secondary-channel selection and persistence;
- when unread is considered read;
- whether secondary presence is joined or summary-only;
- what happens when Context opens at the minimum wide breakpoint;
- dock suspension/resumption semantics and focus destination;
- whether the dock may ever compose (current certified answer: no).

The seam is `R7_HANDOFF_READY` technically, but R7 should not be authorized until R6B-P2-01 is remediated and R6 can be reissued GREEN.

## 22. Files changed and bounded-fix ownership

### Production fixes

1. `rora-frontend/src/blocks/features/channel-hub/switchboard/focusContainment.js`
   - added bounded modal-background discovery and reversible `inert`/`aria-hidden` isolation;
   - reason: `aria-modal` was not truthful while programmatic/pointer background access remained possible.

2. `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardContextPane.jsx`
   - applies/removes isolation in a layout effect;
   - adds a disposed guard around queued resize reads;
   - reason: modality semantics and post-unmount callback safety.

3. `rora-frontend/src/blocks/features/channel-hub/runtime/context/contextController.js`
   - restores fresh loaded panes to ready/empty on reconnect and refreshes only stale loaded panes;
   - reason: quick reconnect previously caused redundant requests and defeated the freshness contract.

### Tests and harness

4. `switchboard/__tests__/focusContainment.contract.mjs`
   - adds bounded selection and exact restoration tests.

5. `runtime/context/__tests__/contextSystems.contract.mjs`
   - proves quick reconnect zero-request behavior and stale reconnect one-request-per-loaded-pane behavior.

6. `switchboard/__harness__/ContextHarnessApp.jsx`
   - adds fixture-only full-subtree mount control, deterministic optional clock, and React Profiler commit recording.

7. `rora-frontend/tests/visual/switchboard-r6b.spec.ts`
   - adds the five adversarial lifecycle/modality/request/render stress tests.

8. This report.

No backend, SQL, schema, authority, role, product design, Config Core, feature flag, or R7 source was changed by R6B.

## 23. Findings and dispositions

### Fixed

**R6B-P2-02 — modal semantics allowed background interaction**

- Severity: P2, fixed.
- Root cause: keyboard focus was wrapped, but Switchboard background regions were not inert even though `aria-modal=true`.
- Evidence: source audit and pre-fix programmatic focus path.
- Fix: bounded, reversible background isolation.
- Regression: focus unit 15/15; R6B programmatic-focus case; 50-cycle and 25-crossing cleanup cases; aggregate 171/171.
- Owner/phase: Switchboard context presentation / R6B.

**R6B-P2-03 — fresh reconnect refreshed every loaded context pane**

- Severity: P2, fixed.
- Root cause: offline transition marked loaded panes offline; reconnect mapped `refresh()` over all loaded panes without checking freshness.
- Evidence: controller source and new deterministic contract.
- Fix: partition fresh/stale; restore fresh ready/empty locally; refresh stale only.
- Regression: context contract 8/8; 60-switch browser request counts; aggregate 171/171.
- Owner/phase: Context controller / R6B.

**R6B-P3-01 — queued ResizeObserver callback could read after teardown**

- Severity: P3, fixed.
- Root cause: disconnect removes future observation but does not cancel an already-queued callback.
- Fix: set `disposed` before disconnect and ignore late reads.
- Regression: 20 full unmount/remount cycles, deliberately fired disconnected callbacks, zero page errors, active observer count zero.
- Owner/phase: Context presentation lifecycle / R6B.

**R6B-AUDIT-01 — real-time fixture freshness made request-count stress nondeterministic**

- Severity: audit/test mismatch, fixed.
- Root cause: the two-worker suite could exceed the real 30-second cache window; the product correctly refreshed.
- Fix: fixture-only frozen clock for R6B counts.
- Regression: dedicated 5/5 and final aggregate 171/171.
- Owner/phase: test harness / R6B.

### Partially fixed / unresolved

**R6B-P2-01 — fixable dependency advisories block R6 closure**

- Severity: P2, unresolved.
- Root cause: current direct/transitive dependency versions are within published advisory ranges.
- Evidence: network-backed frontend and backend `npm audit --json` on 2026-07-23.
- Disposition: deferred to an explicitly authorized narrow dependency-remediation pass; not hidden and not auto-fixed.
- Regression required: install, syntax, unit/contracts, eight-file Vitest, seven PostgreSQL proofs, 171 Playwright tests, build/isolation, and both audits.
- Owner/phase: repository dependency owners / pre-R6 re-certification.

### Audit mismatches

**R6B-AUDIT-02 — R6A focus-recovery wording**

- Actual behavior: post-render effect, not render mutation.
- Product impact: none.

**R6B-AUDIT-03 — R6A evidence catalog smaller than requested**

- Actual evidence: 18 R6A files plus retained R3–R5 catalogs and complete browser behavior.
- Product impact: none found; activation still requires real authenticated/AT smoke.

**R6B-AUDIT-04 — production security remains Gate K YELLOW**

- Actual state: prior live anonymous/catalog evidence exists, but authenticated synthetic production matrix was not authorized/completed.
- Product impact: production activation prerequisite; R6B made no production claim.

### Deferred product decisions

- R7 selection/unread/presence/suspension behaviors listed in section 21.
- Exact production bucket name and provisioning.
- Acceptance or enhancement of attachment malware/transcode/metadata posture.

No P0 or P1 finding remains.

## 24. Residual risks

1. Dependency advisories are the R6 closure blocker.
2. No authenticated production owner/member/mod/private-lane/browser matrix was run.
3. No real assistive-technology production session was run.
4. The private attachment bucket is not provisioned.
5. Attachment content controls do not include malware scanning, metadata stripping, or transcoding.
6. Profiler ceilings are deterministic storm bounds, not user-device latency measurements.
7. The large uncommitted lineage must be converted into a clean, reviewable release commit without losing path ownership.

## 25. Inherited versus rerun evidence

Rerun in R6B:

- current source and ownership audit;
- current branch/HEAD/status and migration hashes;
- frontend contracts and adjacent Command/Resource/reporting contracts;
- context/focus regression contracts;
- backend contract, Vitest, privilege, and syntax floors;
- all seven embedded-PostgreSQL proofs;
- targeted ESLint;
- Vite build and bundle/source isolation;
- axe browser case and entire R3–R6B Playwright floor;
- deterministic install dry runs;
- network-backed dependency audits.

Inherited, not rerun:

- production deployment health;
- 2026-07-21 live catalog/anonymous-denial observations;
- any authenticated production UI/security session;
- operator approval, production bucket state, and release configuration.

Inherited evidence is not relabeled as current production proof.

## 26. Exact verification command ledger

All commands below are reruns unless marked otherwise.

| Working directory | Exact command | Stable result | Classification |
|---|---|---|---|
| repo root | `git branch --show-current && git rev-parse HEAD && git status --short` | `main`; exact HEAD; dirty lineage recorded | source/baseline |
| repo root | `sha256sum backend-logic/scripts/sql/2026-07-22_variant_layer_phase4a_r4a_reliable_channel_hub_send.sql backend-logic/scripts/sql/2026-07-22_variant_layer_phase4a_r4a2_private_attachment_lifecycle.sql` | both accepted hashes exact | migration |
| frontend | `for f in $(rg --files src/blocks/features/channel-hub -g '*.mjs' \| sort); do node "$f" \|\| exit 1; done` | all 26 files pass | contract |
| frontend | `node src/commands/__tests__/commandRegistry.contract.mjs` | 153/153 | adjacent contract |
| frontend | `node src/commands/__tests__/channelResources.contract.mjs` | 15/15 | adjacent contract |
| frontend | `node src/commands/__tests__/verseResources.contract.mjs` | 34/34 | adjacent contract |
| frontend | `node src/commands/__tests__/verseResourceReporting.contract.mjs` | 29/29 | adjacent contract |
| frontend | `npx eslint src/blocks/features/channel-hub/switchboard/focusContainment.js src/blocks/features/channel-hub/switchboard/SwitchboardContextPane.jsx src/blocks/features/channel-hub/runtime/context/contextController.js src/blocks/features/channel-hub/switchboard/__harness__/ContextHarnessApp.jsx` | pass | lint |
| frontend | `npm run build` | pass; 2,164 modules | build |
| frontend | `node src/blocks/features/channel-hub/runtime/__tests__/switchboardRuntimeIsolation.contract.mjs && node src/blocks/features/channel-hub/runtime/context/__tests__/contextIsolation.contract.mjs && node src/blocks/features/channel-hub/runtime/send/__tests__/composerBundleIsolation.contract.mjs && node src/blocks/features/channel-hub/runtime/send/__tests__/reliableAttachmentIsolation.contract.mjs && node src/blocks/features/channel-hub/runtime/send/__tests__/reliableSendIsolation.contract.mjs` | all pass | bundle isolation |
| frontend | `npx playwright test tests/visual/switchboard-r6b.spec.ts` | 5/5, 1.2 minutes | runtime/lifecycle/performance |
| frontend | `npx playwright test tests/visual/switchboard-r3a.spec.ts tests/visual/switchboard-r3b.spec.ts tests/visual/switchboard-r4b.spec.ts tests/visual/switchboard-r4b-evidence.spec.ts tests/visual/switchboard-r5b.spec.ts tests/visual/switchboard-r6a.spec.ts tests/visual/switchboard-r6b.spec.ts` | 171/171, 8.4 minutes | full browser/axe |
| backend | selected 24-file `node <contract>.mjs` sequential sweep covering security/account/moderation/phase2/phase3/presentation/runtime/adapter/variant/wall/context/send/attachment/Resource/Config | all pass; individual counts in section 13 | contract/security |
| backend | `npx vitest run tests/channelHubAuthorityHandlers.test.mjs tests/channelHubAccountRoutes.test.mjs tests/channelHubMemberModeration.test.mjs tests/privilegeRouteContracts.test.mjs tests/privilegePortalRouteAllowlist.test.mjs tests/systemSettingsRealtime.test.mjs tests/runtimeControlsRealtime.test.mjs tests/privilegeStress.test.mjs` | 180/180 | routes/runtime/security |
| backend | `npm run test:privilege` | 29/29 | security |
| backend | `npm run check:syntax` | pass | syntax |
| backend | `node tests/channelHubSecurityAuthorityPgProof.mjs` | 5/5 groups; 47 denials | disposable PG |
| backend | `node tests/channelHubWallSummaryPgProof.mjs` | 22 assertions | disposable PG |
| backend | `node tests/channelHubContextPgProof.mjs` | 24 assertions | disposable PG |
| backend | `node tests/channelHubReliableSendPgProof.mjs` | 40/0 | disposable PG |
| backend | `node tests/channelHubPrivateAttachmentPgProof.mjs` | 32/0 | disposable PG |
| backend | `node tests/channelHubPresentationCasPgProof.mjs` | 5/0 | disposable PG |
| backend | `node tests/variantLayerConfigCorePgProof.mjs` | 134/0 | disposable PG |
| frontend | `npm ci --dry-run --ignore-scripts` | pass | deterministic install |
| backend | `npm ci --dry-run --ignore-scripts` | pass | deterministic install |
| frontend | `npm audit --json` | exits 1; 12 groups: 1 low/1 moderate/10 high | network-backed supply chain |
| backend | `npm audit --json` | exits 1; 12 groups: 1 low/2 moderate/9 high | network-backed supply chain |

The selected 24-file backend sweep consisted of:

`channelHubSecurityAuthorityContract.mjs`, `channelHubAccountManifest.mjs`, `channelHubAccountSerialization.mjs`, `channelHubAccountPatchSchema.mjs`, `channelHubModerationServiceContracts.mjs`, `channelHubPhase2Contracts.mjs`, `channelHubPhase3Contracts.mjs`, `channelHubPresentationSelectionContract.mjs`, `channelHubRuntimeContract.mjs`, `channelHubSwitchboardAdapterSchemasContract.mjs`, `channelHubVariantValidation.mjs`, `channelHubWallSummaryContracts.mjs`, `channelHubContextContracts.mjs`, `channelHubReliableSendService.contract.mjs`, `channelHubReliableSendHandler.contract.mjs`, `channelHubPrivateAttachmentLifecycle.contract.mjs`, `verseResourcesContract.mjs`, `verseResourcesEndToEndContract.mjs`, `verseResourcePrivateStorageContract.mjs`, `verseResourceModerationContract.mjs`, `verseChannelResourceCleanup.contract.mjs`, `variantLayerCanonicalProviderContract.mjs`, `variantLayerRuntimeProjectionContract.mjs`, and `variantLayerMutationCommandRegistryContract.mjs`.

## 27. Production-readiness sequence — not executed

After R6B-P2-01 is remediated and R6 returns GREEN:

1. obtain final owner/director approval;
2. construct and review a clean release commit from the dirty lineage;
3. verify dependency audits and full R6 regression floor;
4. verify exact migration checksums;
5. perform production read-only schema/aggregate preflight;
6. provision the exact private bucket with deny-public posture;
7. apply R4A;
8. apply R4A2;
9. verify catalog/RLS/grants/indexes/overload removal/zero unexpected data;
10. deploy backend while Switchboard remains unselected;
11. verify backend health and identity;
12. certify isolated synthetic reliable-send and attachment behavior with cleanup disabled;
13. deploy frontend;
14. enable Switchboard only on an isolated certification Verse;
15. run authenticated owner/member/mod/private-lane/browser and real-AT matrix;
16. certify context, wall, composer, attachment, profile, Resource, reference, and Command boundaries;
17. monitor;
18. deliberately enable cleanup only after its proof;
19. broaden activation;
20. publish the final deployment report.

The security closure/live report’s authenticated Gate K prerequisite must be satisfied during this sequence. None of these commands or state changes occurred in R6B.

## 28. Rollback and removal posture

No database or production rollback exists because R6B performed no database or production action.

Bounded source rollback:

- removing `isolateModalBackground` and its layout effect is isolated, but reopens R6B-P2-02 and makes modal semantics incomplete;
- removing the observer disposal guard is isolated, but reopens the late-callback lifecycle gap;
- reverting the reconnect partition is isolated, but reopens redundant fresh reconnect requests;
- harness clock/mount/Profiler seams and `switchboard-r6b.spec.ts` can be removed without production-bundle effect, but remove the corresponding regression proof.

The fixes preserve current request/response contracts, service signatures, schema, roles, authority, and Supabase architecture.

## 29. R6 recommendation and exact R7 handoff

Recommendation:

1. authorize a narrow dependency-remediation task;
2. prioritize backend `multer` and shared `axios`, then direct frontend router/Vite and transitive advisories;
3. rerun section 26 in full;
4. if audits/reachability are acceptably resolved and the floor remains green, reissue this verdict as R6 GREEN;
5. only then authorize the R7 brief using section 21’s constraints.

Exact R7 inputs are:

- singular Stage/context/composer/wall/presence/Resource/profile/Command owners;
- Stage-adjacent wide-only seam;
- no second composer, store, poller, heartbeat, transport, or command owner;
- explicit unread/read and secondary-presence decision before implementation;
- tablet/mobile suspension with zero hidden active polling;
- preserved context modality/inertness/focus restoration;
- one secondary surface and bounded request/render ceilings;
- deterministic dense/private/offline/reconnect/denied fixtures;
- no schema/migration assumption without a new authority review;
- mandatory retained 171-case R3–R6B browser floor plus frontend/backend/PG/build/isolation floors.

Evidence: `R7_HANDOFF_READY` for technical inputs only; authorization remains withheld while R6 is YELLOW.

## 30. No-production and final stop statement

R6B made no commit, push, deployment, migration application, bucket/configuration change, feature-flag change, authenticated production UI session, production read, or production mutation. It did not begin R7.

**Final stop: R6 YELLOW. The canonical Channel Hub Switchboard is technically sound under the complete local certification floor, but R6 closure and production activation are blocked by R6B-P2-01 until a separately authorized dependency-remediation pass succeeds and the regression floor is rerun.**
