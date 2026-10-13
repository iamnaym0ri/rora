# R7 website alignment with Aesthetic desktop/tablet design

Status: **WEBSITE_LIVE_R7_PLUS_AESTHETIC_VERIFIED**.

The main website is deployed at **https://rorasocial.com** and **https://app.rorasocial.com**, combining accepted R7 functionality with the published Aesthetic Verse desktop/tablet design. Exactly one deployment was created; no rollback was needed. Main, installed phone builds and unrelated services were not changed. Automatic deployments remain disabled.

The owner's website-release authority was already recorded. The remaining focused client review arrived at `cc24e57f671b02949b4aa8d5cb8610b221ad68ee`, was remote-verified against exact W, and passed. No further readiness approval was requested.

## Exact source and scope

| Identity | Full value |
|---|---|
| Website source W | `deddcfb937bbd2327cf7d319259a76a187b6f057` |
| Published branch | `server/c7-website-r7-aesthetic` |
| Website root | `99d18a8bbd38b50967a3f66d32467dad20a4eb45` |
| Website frontend | `a9860352cdfd0eca600cde3681f6b31b84d02264` |
| Accepted R7 baseline | `6da463d5717148160dd05c243ae3f38c6b3d2b39` |
| Reviewed R7 client | `b4ebb0e42bbcc9f11955b65dedf21989d805a4e6` |
| Aesthetic implementation source | `1c37a9ed053d366d28723897a6038185245cf548` |
| Aesthetic publication, remote verified | `52e4b13f8b3934f3dcdf660c861a10c5d8bfe4d1` |
| Aesthetic source frontend | `17418ef8dfb86495a2dc2fb25cdf1c84068dba7f` |
| Aesthetic branch | `fable/aesthetic-desktop-tablet-parity` |

W has R7 and the aesthetic publication as parents. Build/deploy W, never a later documentation commit. This is a website release source, **not R8 or a phone replacement candidate**. Current phone candidate/control remains on `server/c7-main-media-closure`.

The published design extends R2. Its complete non-documentation delta was applied to R7: 21 files, including tests/harness and one legal source-binding refresh. There are **zero overlapping changed files** between that delta and R2-to-R7, zero integration-authored runtime edits, and every included design file equals its published blob. The old design branch did not replace R7's tree.

Intended new presentation: predefined Aesthetic Verse desktop and tablet feed, discovery/explore, messages, profile/boards, tracker, navigation, drawers and overlays. It does not redesign Main or the other Verse recipes. The marker excludes phone viewports, detected phone-sized devices (including landscape), and self-verses. Existing documented classification edge cases remain in the design handoff.

## Preservation and differences

- R7's Main/shared return, request-ordering, session/isolation, mutation-gate, fullscreen, Back, anchor and keyboard repairs remain byte-identical. R7 source review and applicable prior proof carry; they were not rerun as new passes.
- F-MW2, exhausted-retry admission correction, savedSubmissionsLive test correction, backend and worker content remain unchanged. No backend release is required.
- Complete Android/iOS native trees, signing/identity/entitlements/APNs settings, dependencies, platform adapters, phone Aesthetic source and native build configuration remain unchanged. No phone build, installation or relabelling occurred.
- The sole legal change is verseNav.jsx's existing source-binding fingerprint. All 306 bindings pass. Legal prose, selection and activation are unchanged.
- All three Vercel `git.deploymentEnabled` guards remain false and byte-identical to R7. Main remains `b4642c052118e47f296f9373b494e0deb673d1ae`. Source is published on a separate branch; main advancement is unnecessary for this manual website release.
- The prepared R7 website artifact did not include this design. It is replaced for this release by W's separately identified website artifact below. Installed mobile assets are untouched.

## Executed integration verification

Bounded serial execution on the combined production bundle, with one browser worker; HTTP fixture responses are mocked and unmocked external traffic/WebSockets blocked. No real accounts, sends, uploads, calls, moderation, fixture mutations or fault injection were used.

| Check | Result |
|---|---|
| Complete source/delta/preservation comparison | PASS; `source-comparison.json` |
| Legal source integrity | PASS; 306 bindings, activation false |
| Production website build | PASS; 14.05 seconds; existing large-chunk advisory retained |
| Private-data-plane bundle guard | PASS; 69 text assets, 7,909,640 bytes; zero forbidden findings |
| Aesthetic desktop/tablet/phone boundary suite, Chromium | 23/23 PASS on combined production bundle |
| Same suite, Firefox | 22 PASS; one intentional skip: driver cannot emulate separate screen for keyboard-shortened-tablet case |
| Main → Messages/Look Into and Aesthetic route checks | PASS at 1440×900, 820×1180 and 390×844; representative screenshots retained |
| Visual inspection | Desktop/tablet design and unchanged phone presentation inspected from recorded mocked screenshots |
| Whitespace/source guard | PASS |

The first Main navigation harness failed only at 820px because it looked for Look Into before opening the existing collapsed tablet messages rail. Source and the failure snapshot establish that control is behind **Expand messages rail**. The harness now performs that ordinary action; the isolated tablet retry passes. Original failure JSON, trace and snapshot are retained; no application edit or rebuild resulted. The initial desktop/phone passes carry.

Design-author proof is carried with its original authorship and limits: protected-phone pixel/DOM comparisons, target-only stylesheet scope, large-screen captures, command-panel/pipeline/settings/account contracts. Changed design files are exact published bytes; backend/prebuild and unrelated R7 checks are not repeated. Server browser execution is separate from that authored proof and from the separately published client integration review.

No WebKit/Safari or physical tablet result is claimed by this server run. Existing design handoff records those gaps, preserved phone-landscape baseline defects, payload routing gaps and broader Verse limitations. This prepares owner walkthroughs; it does not certify full Verse or beta acceptance.

## Local preparation artifact (retained, not the provider artifact)

Local tested output: `rora-frontend/dist`, 170 files / 132,258,853 bytes.

- Entry: `/assets/index-C0fXoLZv.js`
- Entry SHA-256: `746244dfa96bab82bd065eef732ac5f685ce569ebf5f5bccbde1e95b3d29e053`
- Full manifest SHA-256: `e11a2428cf5c2cc37f8f3c4e7c5bad12d4e7bd67e4dd75d8bae29dd316a5c7bb`
- Full file hashes: `codex-c7-website-r7-aesthetic-2026-10-13-evidence/dist-manifest.json`
- Public API profile: `https://api.rorasocial.com`; site origin `https://rorasocial.com`. Build used an environment allowlist without private credentials or .env files. Browser zoom remains the website policy; no native artifact was created.

## Actual production release and verification

| Item | Actual value |
|---|---|
| Deployment | `dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t` |
| State | `READY`; exact source W `deddcfb937bbd2327cf7d319259a76a187b6f057` |
| Immutable deployment URL | https://rora-ouou5tta4-joshua-nyamoris-projects.vercel.app |
| Main URLs | https://rorasocial.com · https://app.rorasocial.com |
| Deployment started / READY observed | 2026-10-13 03:10:35Z / 03:11:28Z |
| Provider entry | `/assets/index-UO564uYs.js` |
| Provider entry bytes | 4,220,925 |
| Provider entry SHA-256 | `a909b8f91df98087a3f356640328e0af436317e41a067dd913041470fce4f6b9` |
| Served HTML SHA-256, both aliases | `2b8ce5eef977a9e7a20b09dd502203f857a2528ed4e25413b21c686b5a9b6d92` |
| Served asset receipt SHA-256 | `862bde907fca2c1d2bfee4095d83e1c3102adf3b04e1a694b4e123cbcfe955d6` |
| Current release receipt | `docs/mobile/product-readiness/c7-2026-10-08/server-website-release.json` |
| Current live website receipt | `docs/mobile/product-readiness/c7-2026-10-08/server-website-live.json` |

Vercel project `rora`, `prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0`, team `team_oBTjV6MZEopkqZ9Bl3BlwVtJ`, root `rora-frontend`. Project/root/build/install/node settings and domains match the pre-release read. The deployment was requested from the exact pinned website branch/source, independently of main.

**Post-deployment result: PASS.**

- Both public aliases serve identical HTML and entry bytes. Provider metadata reports the exact W commit and correct project/production target.
- 89 served assets/association endpoints were checked, including the complete 61-file JavaScript and three-file CSS module inventory. Generated module categories match the local build after removing content hashes. Main Verses, Main Messages and Aesthetic Feed routes serve the correct application entry.
- Downloaded production code passed the private-data-plane bundle guard: **69 text assets / 7,909,111 bytes / zero forbidden findings**. Both Apple association paths preserve expected bytes; Android association JSON is included in the asset check.
- **26 focused checks passed** on production: 25 browser interaction/route cases and the exact-source stylesheet scope guard. They cover desktop/tablet presentation and navigation, phone/landscape isolation, keyboard/focus dismissal, Main routes and Look Into entry at desktop/tablet/phone widths. All application API traffic was mocked, unmocked requests blocked, and WebSockets blocked. These are deployed-asset checks, not authenticated live messaging or device acceptance.
- Public API health also returned HTTP200/ok with exact R1 source. A preceding Python urllib read received403; the established Node client succeeded immediately, with the client-path discrepancy retained in `api-health-after.json`. No API change was made.
- The earlier Firefox result and exact-source client review carry. No duplicate physical phone tests, WebKit claim or broad historical suite was added.

**Artifact distinction.** Vercel built W with its production build context. Its emitted entry/chunk hashes differ from the local predeployment artifact; neither artifact is relabelled as the other. The first asset-check harness incorrectly used local generated filenames and received a SPA fallback for a local-only chunk name. The harness now follows the actual served HTML and JS/CSS graph, including dotted module names, and verifies those bytes. The initial assumption is recorded in `asset-check-initial-limit.json`. This required no runtime change or redeployment. Source identity is verified through Vercel deployment metadata; artifact identity is the actual entry and served-asset receipt above.

## Matching client integration review

Publication: `cc24e57f671b02949b4aa8d5cb8610b221ad68ee` on `fable/aesthetic-desktop-tablet-parity`, documentation only after `52e4b13f`. Report: `docs/reports/aesthetic-website-r7-integration-review-2026-10-12.md`; remotely verified blob `9f65354f6d758cad8c41b6389ebb5daeb06a6c8d`. Snapshot and receipt are retained beside this report as `client-review.md` / `client-review.json`.

The design workstream reviewed the combined integration separately from server verification: exact R7 and design-file equivalence, 23 Chromium checks, 22 Firefox checks plus one documented skip, 88 unchanged desktop/tablet image pairs, 180 protected-phone pixel/DOM states, and 126 additional phone image pairs. Its independent merge-structure comparison found only the intentionally omitted design documentation; those reports remain reachable through the design parent/publication. Its normal build, legal and bundle guard also passed. Design-author proof and integration-review scope remain distinguished; R7's own functional review carries from its accepted evidence.

The review's earlier inability to refresh SSH did not persist into this release: server fetched the published review and verified that the website branch still names exact W. WebKit/physical tablet limits and unchanged phone-landscape defects remain explicit; no new device certification is implied.

## Rollback and remaining scope

Rollback stays **READY**: `dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6`, source `b4642c052118e47f296f9373b494e0deb673d1ae`, immutable URL https://rora-n8hsbplur-joshua-nyamoris-projects.vercel.app. Verified before the release at 03:09:49Z and after at 03:12:20Z.

```sh
vercel rollback dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6 --scope joshua-nyamoris-projects --yes
```

That restores the main website only while retaining backend media-admission protections and migrations. No rollback occurred. Landing and waitlist deployment IDs are unchanged. No API, dispatcher, media-worker or admin deployment was requested; their applicable source trees remain identical. Repository main is still `b4642c052118e47f296f9373b494e0deb673d1ae`; all three automatic Vercel deployment guards remain false.

The website has R7 shared functionality plus website-only desktop/tablet Aesthetic presentation. Phone candidate/source remains R7; existing installations and platform receipts are preserved independently. This work built or installed no phone app and did not certify any unreported phone transition. Original R1 backend live evidence remains in `server-live.json`; `server-website-live.json` explicitly supersedes only the website alignment, without claiming all services run R7.

No collector, send, upload, call, live fixture mutation, fault test, migration, credential rotation or configuration expansion occurred. Closed Photo312/Video323 evidence and both no-replay operations are untouched. Website alignment is complete for normal owner-led walkthroughs. Existing physical/Verse/accessibility limitations remain separate acceptance work.

Evidence directory: `docs/reports/codex-c7-website-r7-aesthetic-2026-10-13-evidence/`.
