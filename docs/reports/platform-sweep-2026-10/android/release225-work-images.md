# Release2.2.5 W22 work and resource image viewers

PLATFORM-SWEEP r3 / android-fix-continue / android-mw1o1iuq-utdug. Base `972bd13f1c54c308501faa3f762f97fc3a0b9766` (#1954 delivered). Source is the commit containing this report. Exact fetched server fixture `453adcd9c80754abd652c98fa7df13d649964c3b` (#1952), walkthrough-2026-11-04.14. Ten supplied input hashes verified. Group updates #1950–1953 read together once; no server merge. PS-FUNC-WEB-438 remains open/partial; new PS-FUNC-WEB-440 proposed fixed-unverified. PS-3.11 remains in_progress.

## Implemented

- Showcase artwork opens Full directly in all three registered layouts; the existing Full button, modal top layer, focus return, Back, right swipe, pinch/double-tap and zoomed pan remain. Image is100vw at natural aspect, centered. A changed/withdrawn work clears the selection. Main's layout is unchanged.
- Save uses the shared action. Members re-read content-policy. Public Showcase uses a fresh existing public wall projection with limit1, no-cache and a cache-busting read parameter. Exact boolean allowImageSave and public canManageContentPolicy:false are required; absent/failing permission never becomes Main allowance. No fabricated revision, membership or default. Every explicit Save rechecks policy before export.
- PS440: the native transfer allowlist omitted the two existing Showcase image byte routes. Their exact member/public patterns now pass. Confirmed server route implementation streams via streamImageAccess/streamStorageObject and rechecks work access. Exact API origin, credentials/query restrictions, redirect:error, bounded streaming, MIME and byte limits remain. No Resource ID substitution or direct storage URL.
- Hub message images use the shared viewer with the existing preview URL for display and canonical message/attachment byte route for Save. File actions stay on the existing handler. Removed/failed messages unmount the viewer and release previews; closing only Full retains the inline preview.
- Reader runtime, legacy Reader overlay and Showcase material image references open the shared ResourceImageViewer. It owns the existing Resource Core access GET with timeout/abort and accepts only a valid HTTP image projection. Loading/error/Close stay in place. Account, Verse and work/section selection scopes prevent a late response from reopening a departed viewer. PDF/file/text/link handling remains unchanged.

## Evidence and limits

I/C source/fixture:67/67 Node tests. Thirteen exact-base executable callback/URL cases reproduce five failures and eight positive controls; identical assertions now pass. Existing policy, operation recovery, zoom and device streaming tests remain green. Lint0errors/0productwarnings;2 dev-fixture Fast Refresh warnings. Diff check clean.

I/C Chromium:25 scenarios on actual Showcase registered layouts/WorkView, Hub MessageList and ResourceImageViewer/selection hook, with mock Axios and exporter. All pass;0pageerrors,0externalrequests,0livewrites. Covers modal/inert/focus/draft,48px close,100vw natural aspect, public unknown/false/fresh policy race, late close, work withdrawal, Hub tombstone/failure cleanup, resource pending close and scope change, nonimage refusal, right swipe and double-tap/zoomed pan,360 enlarged text/reduced motion,768 and1440. Screenshots inspected. Reader parent callbacks execute separately in Node; full Reader routes, native touch and OS exports are **unverified**.

I build:check_go allowed. Final ordinary build isolation17/17 and operations18/18; freeze9812/9813. The sole inventory object difference adds GET /verses/:x/content-policy and GET /verses/showcase/public/:x/wall through the shared reader import. Both paths remain statically visible. The cumulative content-policy-freeze-request.json asks server to fold exactly these entries. No frozen baseline or guard edited. An intermediate conditional-path refactor escaped inventory resolution and reached the eight legal mismatches; it was corrected before final verification. Final Legal/Vite not reached; no artifact.

I bindings:349/357exact, same8inherited mismatches; no changed bound bytes. Cumulative request has all current unbound hashes. BOUND FILES FINAL:no. activationAllowed=false; counts/GIF release gatesfalse; lockfile and three deployment guards unchanged. No intermediate refresh requested.

## Remaining

W22 overall remains partial: Aesthetic post focus, legacy/native chat and other post image consumers still need the viewer/save pass while preserving carousel/video. Then W24share,W25/26/27,C733,R222-A4,unmounted interactions; reviewed server incorporation, exact freeze and final legal fold/build/client-source. W18call UI last. Server .14 nullable public/owner Verse metrics carry to final adaptation; #1952 logging change needs no client adaptation. Independent review, physical parity on both phones and owner acceptance are absent.

MAIN UI TOUCHED: approved W22 image-reference behavior at the Main-to-Reader overlay seam and shared export transport only. SWEEP-SOCIAL ledger delta:0. No phone, install, social, production, deploy, environment or user email.16pre-existing untracked paths preserved. Own sweep225-work-images browser/Vite5220 closed. Skills-used: Playwright CLI skill for isolated browser verification; no other skill.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-work-images.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-work-images/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/content-policy-freeze-request.json
