# Complete revision-3 client source

PLATFORM-SWEEP r3, android-incorporate-server, execution android-mvwa51mk-c7kmn. Base268a7e428c97dca958a811849411cc64bffabbfa (#1534). Input server-source7bff04a5208d3b596a9767588555051c91cccf03 (#1536). Ordinary build source1539c867c4b9e6b8ea57636c7151b7393da9d266. This report's containing commit has the same product/build inputs and is the complete client-source candidate.

**Buildable and ready for delta review.** Review the complete shared-client delta from3eef61b3212a2a24bbebf739abd1d13b20a643ce, including R3C corrections through59b410e4, CS clients, the coordinator's room/Hub fallbacks,719 and both global and Verse-local grooming reports. Accepted facets carry; this is not a new whole-platform audit. Independent client review, physical parity and live verification remain outstanding.

## Incorporation and ordinary build

The start check read context first, found the final request complete but not yet folded locally, preserved the12 inherited untracked entries, fetched the exact remote source and verified all three supplied artifact hashes. The delta from already-incorporated60d18b34 is exactly one release.json binding entry plus two server report files. It was merged once as1539c867;60d18b34 was not remerged. The frontend, Android native, contracts, backend, admin, embed-worker and migration bytes did not change this turn. Backend/admin/shared/embed equal the named server source. No server-owned file was authored here.

The final14-file binding request is fulfilled: current=required for every requested path, and **349/349** source bindings match. The only refreshed entry was AestheticPhonePostFocus.jsx, required SHA-256082cdc32eaad344f2ae85acde268f00338f973291b89eb50f0b7e247cdd76058. BOUND FILES FINAL: yes. No further refresh is requested. activationAllowed=false and all three Vercel deployment guards remain false.

check_go(android-build) returned GO before setup and the ordinary build. npm ci --no-audit --no-fund succeeded on the exact lockfile. Frontend lock SHA-2562105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e; backend lock SHA-256c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5. Neither changed. Backend dependencies/full suites were not installed or rerun; the ordinary frontend prebuild runs its existing Command Panel source checks.

The ordinary npm run build passed without a preview mode or bypass:

- Operations isolation:17 files clean; operations contract18/18; freeze9813/9813.
- Vite production build:2980 modules transformed.
- Postbuild private-data-plane check:92 text assets, zero forbidden findings.
- Artifact inventory:186 files, with a SHA-256 for each. All eight public routes have prerendered headings/sections; privacy contains safety-checks-interim. Checked fixture entry paths/hooks are absent; no source maps are emitted.
- Frontend build-input fingerprint:e432ba263adead183642a05a5464f37d77aa3c0194d5b7dc8311cf3a3912e7ba. The verification script records the complete209-file frontend delta, including tests/fixtures, and hashes28 carried reports. No browser suite was repeated for a binding-only change.

The first npm ci encountered an esbuild file lock. Exact command/path/parent checks identified abandoned prior Hub fixture16792 (parent39444, compiler2040), created for the41609 sweep fixture and no longer listening. Only that owned fixture was stopped; its compiler exited. Retry succeeded. This corrects the earlier fixture-stop receipt: a process had survived despite no listener. Current checks show all three exited. No shared daemon, other checkout or interactive owner session was touched. Setup reported the existing uuid deprecation and blocked esbuild postinstall under npm policy; no allowScripts override was made, and the ordinary build succeeded. The existing large-chunk warning remains.

## Delta and evidence map

Criteria carried: OWASP ASVS5.0.0 L2; MASVSv2.1.0; WCAG2.2 AA where applicable; Apple1.2 and Play UGC/Child Safety pinned28 Oct2026; owner triage/addendum decisions29–31 Oct; published parent-link.5, minor-mode.2, cs1-scan.1, cs6-send.3 and report-reasons.2 contracts. Contract hashes/versions are recorded in verification.json. A fixture contract is not a deployed contract.

| IDs / review items | Included behavior and proposed state | Detailed evidence |
|---|---|---|
| R3C-1 / PS-AGE-API-904; R3C-2 / PS-SAFE-API-014, PS-LEGAL-API-041 | Explicit parent deletion retry requires a fresh exact absent result and reuses the saved UUID/body; committed status settles without POST. DM policy copy reflects the published contract. Corrections fixed-unverified. | r3-contract-corrections.md, source59b410e4;76 Node,77 browser assertions carried. |
| PS-SAFE-API-906 (CS-1) | Typed refusal across Main DM/composer, Reader, Showcase, Aesthetic, legacy Verse/room, Look Into and Command Panel. Preserve drafts/recovery and never blindly resend refused bytes. Client subset fixed-unverified. | r3-cs1-*.md, r3-interim-and-lookinto.md and per-surface evidence; exact freeze correction is now proven by ordinary prebuild. |
| PS-UX-IOS-719 with approved704/407 | Settings lifecycle dialog uses visible viewport, focused-editor reveal and overlay ordering. Shared-client subset fixed-unverified; iPhone touch proof still required. | r3-settings719.md, source4330fa53;95 browser and23 Node assertions carried. Native counterpart is iMac-owned. |
| PS-AGE-API-907 (CS-2), PS-AGE-API-910 (CS-5) | Typed call_not_allowed stops local admission without retry, guarded across account/context/lifetime changes. In-call reporting uses canonical Main/Verse identities. Returning account birthday prompt completes then locks. Client subsets fixed-unverified. | r3-call-admission-and-birthday.md, r3-in-call-reporting.md;156 admission,72 birthday and290 report browser assertions carried. No real call or minor account. |
| PS-SAFE-API-908 / grooming reports | Global Main/Verse report reason and Verse-local restricted child-safety routing, exact receipts, safe failures and retained drafts. Client subset fixed-unverified. | r3-cs-incorporation.md and r3-cs-corrections-verse-report.md;325 global and517 local browser assertions carried. No real safety report. |
| PS-SAFE-API-912 (CS-6) | Main/Verse DM, Hub/Look Into, posts and Command Panel sender presentation; optimistic local content, ordinary accepted content, generic removals/L2 link, terminal failure recovery. Native rooms Remove only; released Hub replacement without canonical receipt remains saved, original manual Remove only. Release-2 client subset fixed-unverified; wider item in_progress. | r3-cs6-*.md, including r3-cs6-room-fallback.md. Latest fallback119 new+324 regression browser assertions and103 Node tests carry. Other surface proofs are individually indexed, not added together as independent coverage. |
| PS-PRIV-API-911 | Transport-only call wording and capability evidence carry; no new call/media processing or privacy promise. Groundwork remains in_progress. | r3-media-baseline.md; A16 encoded-transform feature detection only. No functional call/media proof. |
| PS-LEGAL-API-042 | Applicable interim notice renderer is included and prerendered. Client renderer fixed-unverified as part of this candidate; earlier live web notice receipt is server evidence. | Standalone c37dee83 and r3-interim-and-lookinto.md; no repeat interim release/cherry-pick requested. |

No canonical finding is promoted to verified by this build. Android's23 finding rows are unchanged; cross-role IDs remain in their owners' registers. Earlier F round, store age bridge, SIWA client, country/update screens, TAKE IT DOWN public form, guidelines, headers and dependency fixes carry from the prior candidate. The four inherited persistence-test repairs were completed before that candidate; no new known red suite is carried. This turn's proof is **C/source and ordinary artifact**; **I/fixtures** above are explicitly carried; **P2/D/O** are none.

**MAIN UI TOUCHED:** none newly this turn. Cumulative approved delta: parent-data retry and DM-policy copy; Main file refusal/media sender/removal/recovery states and post previews; call refusal and participant reporting; returning-account birthday gate; global/Look Into/Verse-local grooming report handling;719 Settings dialog; interim public privacy section. No unrelated Main redesign. SWEEP-SOCIAL ledger delta:zero. Both phones untouched. Skills used this turn:none; carried browser proofs used Playwright.

## Remaining gates

Server reviews the exact client delta from3eef61b3, including R3C corrections; iMac performs client parity under its authorized task. The one-line server fold's iMac review runs independently; no verdict is claimed here. If it requests a correction, redo only the binding step. The final combined release still requires reviewed iOS source, owner grant, installs and live verification. This ordinary web output is not a signed APK/AAB, an installed candidate or a store submission artifact.

Preserved limits: no real-call proof; provider/store sign-in and age-signal checks need the authorized setup/devices; recipient-visible timing and PDF timing are not established by sender previews. Native room Remove needs the source in its fresh100-message window; absent/older/filtered stays unknown. Saved released Hub replacements without canonical receipts remain retained. Scan-on-attach, rolling rescan and the two recovery contracts are deferred afterrelease2 by the coordinator. CS-4 waits for the confirmed NCMEC interface. Legal activation, store forms/records, signing/install decisions and owner facts remain separate gates. No deploy, environment change, production write, migration application or owner acceptance occurred.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md at this report's containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-client-source.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs-client-source/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs-client-source/ordinary-build.txt
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
