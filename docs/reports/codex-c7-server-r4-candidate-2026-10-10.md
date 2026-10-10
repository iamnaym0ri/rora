# C7 revision 4 — ready combined candidate and validation disposition

**C7_RELEASE_CANDIDATE_READY, revision 4.** The coordinator accepted exact client41d97a3a, the footer disposition and matching iMac review fbce96de. Required integration validation is satisfied by executed checks and documented applicable evidence. No duplicate server browser run was required. Historical stalled d3 runs remain incomplete.

Both device agents may now build/install **exact R below**, in place, under the existing source, signing, data-preservation and safe-device conditions. Current candidate control explicitly permits this R4 transition; the historical R3 installation hold does not block approved R4. This publication performs no phone action and starts no physical acceptance window or production release.

## Exact handoff

| Field | Value |
| --- | --- |
| Batch | `RORA-C7-20261008` |
| Candidate revision | **4** |
| **Combined build source R** | **`f68cfcbfa0cc1cd392928c4f02184bbca8de5451`** |
| Accepted client C | `41d97a3a574d97d79fa651478e250cd389ee4be3` |
| **Combined frontend tree** | **`6336fb88af7e7dfd6b99d4bfd94aca8ae9a3051f`** |
| Client frontend tree | `a46d44f2daf7c99c948f6645252a048da7a6ea47` |
| **Combined root tree** | **`62fbfeed7dca34eb1b90fd0923f07b6536627c3a`** |
| Matching iMac review | `fbce96de8331ff0f16eb01a2b6d53b880cfb14d7` |
| Publication branch | `server/c7-main-media-closure` |
| Ready receipt | `docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json` |
| Current permission/control | `docs/mobile/product-readiness/c7-2026-10-08/server-candidate-control.json` |

Fetch the branch and read its receipt, then check out **R**, not the later documentation publication tip. These commands must return the three source pins above:

```sh
git rev-parse HEAD
git rev-parse 'HEAD^{tree}'
git rev-parse HEAD:rora-frontend
```

Use a complete exact-R checkout. Client-only frontend reconstruction is sufficient for the scoped frontend review but is not the combined build handoff. Platform APK/IPA hashes are separate from Git source/tree parity and must be verified independently.

R is a merge of server preparation `ce769bbdc4ea35b0fa5a561dc78f61a179aa9d9b` and exact client C. The ready receipt and this report are in a subsequent documentation-only commit. A historical receipt contained inside source R does not replace the current receipt on the publication branch.

## Integration, preservation and actual release scope

The application runtime is exactly C. The sole additional frontend difference is the preserved server correction in `rora-frontend/src/main/contracts/savedSubmissionsLive.test.mjs`; this explains why the combined frontend hash differs from the client hash. That correction and its subject `MessagesSection.jsx` are unchanged from validated R3.

Relative to R3, the runtime delta is:

- `rora-frontend/src/main/main.css`: phone inbox sheet/header/filter wrapping, plus footer/metadata/action wrapping.
- `rora-frontend/src/main/components/MainInboxItem.jsx`: descendant controls keep their own Enter/Space handling; focused rows retain Open/selection behavior.

Three test/fixture files are added: `inbox-large-text.spec.ts`, `inbox-row-large-text.spec.ts` and `fixtures/inboxRowFixture.jsx`. CSS comparison identifies exactly seven changed parsed rules, all confined to the existing phone inbox sheet or its descendants; all other parsed CSS rules are equal to R3. The row key handler intentionally affects all clients, including desktop-width browsers. The CSS remains phone-scoped. Fable's separate desktop/tablet work is excluded.

Backend, worker, Android and iOS native projects, package manifests/lockfile, build scripts/configuration, legal tree, `.github`, landing and waitlist remain unchanged from R3. Existing combined ancestry preserves F-MW2 `fd5c45e621f82acac5ffdfed45b37f28cbd1c1d2`, evidence `e8eccd0c05ce3e03b7c220bf63dc4dc4261840f3`, and exhausted-retry correction `cbac8e1b28b888930687a1b87c811b4bb328695f`.

At final R, all **306 legal source bindings** match; activation remains false. All three repository Vercel Git deployment guards remain false. Existing Railway automatic-deployment-off evidence carries from the accepted preparation; no provider settings were queried again or changed. Complete differences against C, R3, R2, live R1 and the tested preview are recorded in `source-comparison.json`.

Eventual production scope is **main website only**, plus the separately authorized new phone builds. Because the website is still R1, a later release also includes the retained R2 recovery/journal changes and R3 scrolling/Android editor changes. API, dispatcher, worker, landing, waitlist and unrelated services have no applicable runtime difference requiring deployment. Different source labels do not justify redeployment.

## Validation coverage and the genuinely outstanding checks

The coverage audit identified two remaining execution groups: seven CSS-sensitive existing contracts, and the production web build plus private-data-plane bundle guard. Both completed. The rest is satisfied by exact-source evidence or scoped equivalence; no source-validation check remains outstanding.

| Coverage | Disposition and basis |
| --- | --- |
| New row layout and nested/row keyboard behavior | Android exact-C evidence: **8 unique scoped cases**, including 4 layout cases/12 row variants, 2 phone/desktop keyboard-ownership cases and 2 inherited populated-list/gesture cases. All62 published evidence files verified. |
| Shared filter/header repair | Carry d3's12 Chromium cases and scoped WebKit review only within unchanged filter coverage. Filter spec, overlay and swipe handler are unchanged. Exact-C Android/iMac adjacent checks cover taller-row list interaction. No claim that all12 were rerun on41d97a3a. |
| Final-source WebKit review | **10 focused cases**: 4 row matrix, 2 phone/desktop key ownership, 2 actor-control key cases, 2 adjacent interactions; old-handler negative control failed as expected. Exact C/frontend verified; owner accepted the PASS. |
| R3 shared scrolling, native Android keyboard and recovery | Carry29 browser cases within unchanged scope. Messages/platform/test subjects are byte-identical; changed CSS is confined to inbox sheet rules. No physical proof is inferred. |
| Unchanged focused contracts | Carry11 of the18 R3 cases: older-history6, saved-submission3, legal2. Tests and subjects match. |
| CSS-sensitive contracts | **7/7 executed PASS** on this combined preview: `node --test src/main/contracts/c6MessagesPolish.test.mjs`. |
| Changed JSX lint/syntax | Exact-C `MainInboxItem.jsx` ESLint PASS retained from completed server preparation; file unchanged. |
| Production web build | **PASS**, stock production Vite build, 2,715 transformed modules; existing large-chunk advisory retained. |
| Private-data-plane bundle guard | **PASS**,69 text assets,7,751,970bytes, zero forbidden findings. Local validation artifact only. |
| Unchanged prebuild command-panel checks | Carry R3 isolation/contracts/freeze evidence; backend, commands/blocks/API subjects, tests, config and dependency inputs match. Direct Vite execution avoided repeating this unrelated suite. |

Machine-readable mapping is `docs/reports/codex-c7-server-r4-validation-2026-10-10-evidence/coverage.json`. It identifies evidence, applicable subjects and limits for each group. The preview tested here was root `3ec3727184ef97ae4edf162fe8374149684347f4`, frontend `6336fb88af7e7dfd6b99d4bfd94aca8ae9a3051f`. **Every non-documentation byte of final R equals that preview**, so results carry to R without rerunning the checks. Final legal bindings were independently checked against Git bytes at R.

### One bounded host assessment and limited execution

One10-second read-only sample pair found2.96GiB available memory,59.19% CPU idle,8.07% CPU I/O wait and9.93% full I/O pressure over the interval. This met the recorded conservative thresholds for one serial build; it did not establish that the host was free of resource pressure.

Execution used two CPU cores, `GOMAXPROCS=2`, `UV_THREADPOOL_SIZE=2`, a3072MiB Node heap cap and one check process at a time. Contracts had a60-second deadline; build360seconds; bundle guard60seconds. Contracts took0.27seconds, build241.35seconds and guard1.94seconds. All exited0 within their deadlines. Only an allowlisted ordinary process environment was inherited; no application `.env` or production credentials were loaded.

Commands, output, timestamps, limits and generated artifact hashes are retained. No browser was restarted, no service was altered and no validation-only offload branch was needed. Earlier local d3 browser runs stay **INCOMPLETE** with their original logs/traces; this build success neither relabels them nor uses them as full browser proof.

### iMac review fidelity and evidence limits

The exact review publication is `fbce96de8331ff0f16eb01a2b6d53b880cfb14d7`, Update020. Server verified24 published manifest files plus source identities and carried-path hashes. **70 local raw-artifact entries are absent from Git and were not independently rehashed here.** The published logs/specs/source proof support the scoped review; these limits remain explicit.

The review uses measured root-rem enlargement because this desktop WebKit does not support the supplied text-size-adjust model. It uses real Option-Tab full-control navigation because plain Tab skips native buttons in that environment; the minimal probe and excluded initial attempts are preserved. There was no direct nested-control focus or tabindex patch. The negative control removed only the new key guard and reproduced parent Open instead of the intended action.

This is not an entirely passing unmodified suite, actual Android fontScale or iPhone Dynamic Type/WKWebView certification. CDP touch drag remains excluded. Callbacks are mocked; no real invitation, read-credit or dismissal effect is certified or authorized. Earlier d3 and ceddff review coverage carries only where source and scope match.

## Supersession, current devices and authorized transition

R4 supersedes published candidate R3 `1c07b7f12717f69f819e28ba425090dc850ded8e`. Its exact prior receipt is preserved in `history/server-candidate-revision-3.json`, SHA-256 `ae1e2cb8cd40f030a92de7699e531ffee6ced7d82d2a12e5afe2dc80dc4b7c3b`. The R3 hold/control and coordinator summary are archived separately. R2 candidate and both device histories remain unchanged.

Actual reported devices remain:

- **Android pr-13/R3**, account30, installed `2026-10-10T20:02:55.1234754Z` before receiving the hold; verified publication `a7cc73ac9340fd74831be67430cfdded5fc95da2`. Preflight, signing, session and two-draft preservation proof carry as installation history.
- **iPhone R2**, account28, R `1605270d40847ee95a9d9c869b7c0fa3496cd683`. Existing signing/container/session/draft evidence remains historical R2 proof.

No rollback or repeat R3 installation is cued. Ready R4 permits the already-authorized in-place transition for **both phones**, independently at safe boundaries. Each agent must verify the ready R/C/revision/root/combined frontend, build a complete exact-R checkout, verify its own platform signing/artifact, preserve account/session/journal/drafts and app data, and publish fresh installation/preflight evidence. No uninstall or data clearing. A historical hold inside source R must not override the current ready-R4 control on the publication branch.

Both fresh receipts must match batch/revision4/R/C/combined frontend. Old R2/R3 receipts cannot certify R4, and one matching receipt does not satisfy the two-device gate. The server has not built or installed phone artifacts or started a device window. Physical acceptance, real state-changing fixture actions and production release remain separately coordinated.

Affected physical scope includes normal/enlarged inbox filter/header/list access, representative activity/conversation/invitation footer text/actions, native accessibility and available hardware-keyboard ownership, vertical/section/dismiss gestures, inherited shared scrolling/reading-position behavior and the three bundled-Android inline-edit renderers. The Android-only keyboard handler alone does not require repeating iPhone keyboard acceptance. Actual accept/decline/read/dismiss actions require an owner-authorized disposable fixture/window.

Photo312 and video323/event1928 remain closed without replay. Retain prior operation/cardinality/cancellation, A1/iPhone A7, isolated A4 and R1 smoke evidence. Banner/sound/vibration remain separately uncertified. TalkBack isolation, export destination/file opening, camera/picker paths, A9 fixtures/authority and other unrun cases retain their recorded limits; candidate preparation does not close them.

## Production and rollback stay fixed

Main and production remain R1 `b4642c052118e47f296f9373b494e0deb673d1ae`; `server-live.json` remains unchanged. No source push to main, deployment, migration, configuration change, collector, independent send or production fault injection occurred.

| Target | Retained deployment/source |
| --- | --- |
| API | `68126557-d466-4e12-8f82-690704dead69`, R1 |
| Push dispatcher | `4298cb76-8597-4866-b04a-c53ff9ffded6`, R1 |
| Media worker | `c5a9faa0-9c95-45aa-b745-e8fbeb3be624`, source `ae7211531cbbd0205b60b13a9c6245eec07c8f5f` |
| Website rollback | `dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6`, READY R1 in the retained readback |

API/dispatcher tree `36f6708168a0db4d30efe244b509b4270cf6865b` and worker tree `4c0ffe3e0aa2b494c8eb8a3d03e5e51b321a9770` still match R4's corresponding runtime trees. Provider records carry from accepted preparation; this turn did not repeat the closed Vercel diagnosis or deployment query. Later authorized release still requires fresh currency/guard/rollback checks and an interval outside device measurements. Existing media admission protection and migrations must survive any rollback. The unrelated audience-daily operational exception remains separate.

## Records for the coordinator

- Ready receipt: `docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json`.
- Effective permission/control: `docs/mobile/product-readiness/c7-2026-10-08/server-candidate-control.json`.
- Device handoff/state: `coordinator-device-handoff.json` and `server-device-state.json` in that directory.
- Candidate evidence: `docs/reports/codex-c7-server-r4-candidate-2026-10-10-evidence/`.
- Coverage, execution and review evidence: `docs/reports/codex-c7-server-r4-validation-2026-10-10-evidence/`.
- Historical incomplete runs and source/install reconciliation: `docs/reports/codex-c7-server-r4-preparation-2026-10-10-evidence/`, preserved unchanged.

Relay the ready receipt and exact source through the owner. No further source-review or readiness-only approval is required; both new installation receipts, corrected physical acceptance and the eventual website release remain distinct gates.
