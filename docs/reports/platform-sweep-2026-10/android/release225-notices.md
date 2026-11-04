# Release 2.2.5 W-14 AI setup info and W-10 provider summary

Phase 3 client-work. Base `1605c2745cc68a6fb0d465e17fa913c2d19e2778` (#1902); execution `android-mw1f9kks-7t3i9.a1`. Source is the commit containing this report. Criteria: owner walkthrough-225.md dated 2026-11-03, directive #308, PLATFORM-SWEEP r3, and the owner W-14 follow-up attached to the coordinator review of1605c274. Walkthrough SHA-256 `13d5ec72a5536e4f0637e473f5cbfb04143e8d8a26ada0fbdaf2467cfb621086`. Server fixture `walkthrough-2026-11-04.2` at `9ef449034be442c59e41f331b8d4dda379b8ef77`.

## Implemented

The creator has a small muted info icon next to Assemble, with a48x48 target and accessible label "About AI setup". It opens a compact Rora modal containing exactly: "Assemble sends your description and generated setup drafts to OpenAI to plan your Verse. Include only details you want processed for this setup." The Privacy Policy link uses the existing informational route, and Back returns to the notice with the entered form intact. The paragraph remains absent from the unopened form. The notice implementation stays in the same bound VerseGenerateFlow.jsx file, as requested.

The existing MainSurfaceModal supplies focus isolation, scroll ownership and dismissal. The notice is portalled beside the creator so the whole creator becomes inert while the notice is open, including its Escape listener. Scoped styles give the notice a black surface, thin border,48px Close and muted trigger. No shared modal helper changed. Existing creation requests, validation, privacy selection and placeholders remain unchanged. The browser caught a general Main button color overriding the first trigger rule; a scoped selector now preserves the requested muted color, with a computed-color assertion.

UpcomingPolicy.jsx contains precisely the server's requested replacement of its single summary paragraph. It names the verified built-in GIPHY exception for Main DMs, Look Into and Hub messages containing only picker GIFs, and explicitly keeps ordinary checks for every attachment in a mixed Hub message. No other source line in that file changed. This copy must ship with the corresponding server catalog notices and provider behavior in the reviewed combined release. No separate web release or provider activation is requested.

Register: PS-UX-WEB-424/W-14 remains proposed **fixed-unverified** with this follow-up implemented. PS-UX-WEB-423/W-13 carries the coordinator PASS on1605c274; no new pencil changes or tests. Server owns073 and the deferred075 mixed-Hub item; the client implements the exact copy request only. PS-3.11 remains in_progress. This delta has not been independently reviewed, installed, physically observed or owner accepted.

## Inputs and checks (I/C)

- Fetched exact remote base and matched7/7 input artifacts. One grouped inbox read included1900/1901/1903, through1905; prior1902 handoff was delivered. Fetched server9ef449034 and copied its exact provider-gif-copy-request.json bytes (SHA-256 `6a58470c5ebef8722061b6f4feb25f4e8eab475c3ef8719a8bdcbe949c3dbcfd`). No server merge.
- Pinned walkthrough.2 SHA-256 `ddb2bb6ecfb21b1bc663db60000f9c630608e21d05f9cdb1602a2517c777a25c`. Its delta from the prior fixture withdraws comment routes, narrows provider scope and records mixed-Hub deferral. No request or receipt shape changed. There is no mounted provider-GIF comment picker; none was added. HUB_PROVIDER_GIF_RELEASE.enabled remains false on the old combined R.
- Eight isolated Chromium scenarios mount actual VerseGenerateFlow, MainSurfaceModal, InfoRouteHost, PrivacyPolicy and UpcomingPolicy. Synthetic account900001; mock reads, mutations refused, external network blocked. Zero page errors, external requests and mutations. No Assemble, upload, acceptance or social action submitted.
- Five geometry cases:390x844,360x844 with200% root text/reduced motion,768x844,1440x900 and844x390. Trigger48x48,14px gap beside Assemble, muted rgba(232,238,250,.64), transparent background. Card fits each viewport without horizontal overflow; Close48x48. Phone card350x287.375; large-text card320x649.828. These are browser measurements, not physical devices.
- Tab and reverse Tab stay in the modal. Escape, native dismissal-stack fixture, X and outside click dismiss only the notice, preserve name/description/private selection, and restore focus to its trigger. The actual Privacy Policy route/Back returns to the notice and link focus; two Escapes close one layer each. Creator unmount releases child, inert and Back-stack holds. The actual upcoming reader renders the exact provider exception and mixed-media caveat. Direct Back-stack fixture calls are not hardware Back proof.
- Existing legal Node suites:6/6 pass,0 skips/failures. Focused ESLint:0 errors/0 warnings. No assertions weakened. One initial browser assertion used a role locator while the preserved creator was correctly inert; it now reads that underlying DOM state. The final eight-case run is clean. Scripts and structured results are in evidence/release225-notices/.
- Screenshots ai-notice-phone.png and ai-info-trigger-phone.png were visually inspected. The latter shows the muted info icon and no always-visible paragraph.
- Ordinary npm run build: relay android-build granted; CP isolation17 files, operations18/18 and freeze9813/9813 pass. The intact legal guard exits1 before module transformation on the three exact hashes below. No new ordinary artifact, release fixture-absence proof, APK/AAB, exact-head CI or physical proof is claimed.

## Binding and release limits

354/357 source bindings match. Cumulative legal-binding-request.json carries:

| File | Required SHA-256 |
| --- | --- |
| FeedSection.jsx (inherited) | a41e52ffbc37518c2b0adca33702475fc2721970ddf40a19ed952317ec12617b |
| VerseGenerateFlow.jsx (updated) | 6f53bc029e88283213b908480103f48635908412b4d1614b3c9f660c085990ba |
| UpcomingPolicy.jsx (new) | 1a1849daaf668c11f42e021415ef54a5d137f0dc56562c74893cea47e4d7e469 |

**BOUND FILES FINAL: no.** No intermediate fold requested. Server folds the final cumulative request before the final buildable client-source. Keep activationAllowed=false. Dependency lock SHA-256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e` is unchanged; all three Vercel deployment guards remain false. Shared legal bindings/catalog, backend and native projects were not edited. Final assembly must include server provider-gifs-privacy and provider-gifs-terms notices. Provider gate remains off until reviewed combined incorporation.

Own browser sweep225-notices closed; own Vite on port5196 stopped. No shared session changed. Sixteen pre-existing untracked paths preserved; the three new Playwright snapshots were moved into this task's output directory. Only named task paths are staged.

## Preservation and next work

MAIN UI TOUCHED: approved W-14 Create Verse info control and its notice only. W-10 changes the existing upcoming legal summary, not Main controls. SWEEP-SOCIAL ledger delta0; no phone access, live product reads/writes, upload, install, environment change or user email. No reversal owed. A16 preservation remains historical; take a fresh read before any device step.

Skills used: [Playwright](C:/Users/Joshua/.codex/skills/playwright/SKILL.md) for isolated Chromium verification. No phone or design skill used. This report establishes implementation and fixture results, not store acceptance.

Next: coordinator review of this delta, then W-07 recipe entry loading states and remaining walkthrough. Server continues prerequisites and retains the cumulative binding request for the final fold. iMac retains ONE physical parity on the final fix client-source, including info/Privacy Policy/Back. W-18 call UI remains last, after every fix and final client-source.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-notices.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-notices/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
