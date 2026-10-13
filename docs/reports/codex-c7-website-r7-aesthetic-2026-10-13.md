# R7 website alignment with Aesthetic desktop/tablet design

Status: **INTEGRATION_VALIDATED — FOCUSED_CLIENT_REVIEW_PENDING — NOT_DEPLOYED**.

Website deployment, including the published aesthetic design, is authorized by the owner's latest coordinator cue. No additional deployment/readiness approval is requested. The remaining input is the requested focused client review of the exact integrated source. The source changes tablet navigation, modal dismissal/focus and large-screen presentation, so that review is retained as an explicit release gate. Independent server integration checks below are complete.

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

Design-author proof is carried with its original authorship and limits: protected-phone pixel/DOM comparisons, target-only stylesheet scope, large-screen captures, command-panel/pipeline/settings/account contracts. Changed design files are exact published bytes; backend/prebuild and unrelated R7 checks are not repeated. Server browser execution is separate from that authored proof and from the pending client review.

No WebKit/Safari or physical tablet result is claimed by this server run. Existing design handoff records those gaps, preserved phone-landscape baseline defects, payload routing gaps and broader Verse limitations. This prepares owner walkthroughs; it does not certify full Verse or beta acceptance.

## Website artifact and release plan

Local tested output: `rora-frontend/dist`, 170 files / 132,258,853 bytes.

- Entry: `/assets/index-C0fXoLZv.js`
- Entry SHA-256: `746244dfa96bab82bd065eef732ac5f685ce569ebf5f5bccbde1e95b3d29e053`
- Full manifest SHA-256: `e11a2428cf5c2cc37f8f3c4e7c5bad12d4e7bd67e4dd75d8bae29dd316a5c7bb`
- Full file hashes: `codex-c7-website-r7-aesthetic-2026-10-13-evidence/dist-manifest.json`
- Public API profile: `https://api.rorasocial.com`; site origin `https://rorasocial.com`. Build used an environment allowlist without private credentials or .env files. Browser zoom remains the website policy; no native artifact was created.

Target project: Vercel `rora`, `prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0`, team `team_oBTjV6MZEopkqZ9Bl3BlwVtJ`, root `rora-frontend`. Owner URLs: https://rorasocial.com and https://app.rorasocial.com.

Fresh read at `2026-10-13T01:41:21.937Z` verifies production still R1 and rollback READY:

`dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6`, source `b4642c052118e47f296f9373b494e0deb673d1ae`, immutable URL `https://rora-n8hsbplur-joshua-nyamoris-projects.vercel.app`.

Rollback command using the existing authorized CLI session:

```sh
vercel rollback dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6 --scope joshua-nyamoris-projects --yes
```

Rollback restores the main website only, retaining current backend admission protections and existing migrations. No rollback or deployment has been executed.

Once exact-W client PASS arrives: record its provenance, recheck currency, execute the single guarded deployment in `deploy-website.mjs`, verify actual provider source/deployment and both public aliases, inspect deployed entry/CSS/assets and bundle guards, and run bounded affected/basic journeys against deployed assets with network fixtures blocked. Record provider-built artifact hashes separately from this local build if the platform build differs. A failed or partial release is not LIVE; inspect the one deployment and use the retained rollback if necessary, without speculative redeployments.

API, dispatcher, media worker, landing, waitlist and admin are outside this release. Automatic deployments remain disabled. No configuration expansion, credential rotation, migration, persistent collector or measured device window starts here.

## Review handoff / remaining input

The owner was asked to relay exact W to the client/design lead for focused desktop/tablet navigation, modal/focus and phone-isolation review. This is the client review explicitly requested in the release cue, not another deployment approval. Return a matching PASS or a narrow blocker, including source identity and review evidence. No additional runtime correction is currently proposed by server integration.

R7 device transition and platform receipts remain independent. Existing physical limits and closed Photo312/Video323 correlations remain; neither historical no-replay operation was used. Do not build phones from this website branch.

Evidence directory: `docs/reports/codex-c7-website-r7-aesthetic-2026-10-13-evidence/`.
