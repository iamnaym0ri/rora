# Release 2.2.5 — W-21 message delivery presentation

W-21 is implemented on source and verified with isolated fixtures. Independent review and physical parity are pending. This checkpoint does not certify the full Main app, either phone, live transport, or owner acceptance.

Task: `android-fix-continue`, execution `android-mw1bv02h-boe15`. Exact delta base: `fa8c6235335dc5691c2959b9a1ce4bc441d175d0`, delivered as client-work #1878. The source is the commit containing this report. The five input artifact hashes were verified after fetching the exact remote source; existing tracked files were clean and the 12 pre-existing untracked paths were preserved. No server source was merged. The W-17 analytics catch requested by the coordinator was already delivered in that base and was not repeated.

The criterion is the owner's 3 November 2026 walkthrough W-21, with the standing invisible-scanning rule (#286), reliable-action contracts, and WCAG 2.2 AA checks for the affected controls. PS-3.26 and PS-3.17 remain `in_progress`; the package remains incomplete. W-23 Showcase full mode is next.

## Result and source evidence

Ordinary messages retain their text and attachment previews while uploading, dimmed to 0.45 opacity. An accepted receipt restores normal opacity. Sending indicators, upload percentages, progress bars and the button spinner were removed from the changed message surfaces. The author sees no media scan state. A definite failure with an existing authorized recovery action shows `Not sent · Tap to try again`. An unknown result remains `Delivery not confirmed · Check delivery`; it is never presented as permission to send again.

- `src/main/messages/components/MessageDelivery.jsx` and its CSS provide presentation only. Callers still own receipt checks, replay eligibility and cleanup. The action is guarded against repeated activation and a failed action remains in place. Controls are at least 48 pixels high.
- `MessageComposer.jsx`, `AttachmentPicker.jsx`, `SharedPostCard.jsx` and `src/main/main.css` remove sender progress text and preserve the existing dimmed state. The send arrow stays visible. Attachment selection controls are disabled during an active send.
- `SwitchboardSendPending.jsx` renders the local outgoing message inside the existing conversation scroll owner in all three Hub layout roots. It uses the ordinary message gutter/body layout, safe attachment mappings and the actual receipt flag supplied by `composerPresentationAdapter.js`. No new controller or send endpoint was added. `SwitchboardComposerFrame.jsx` no longer duplicates that outgoing content or its failure box. The empty-history label is suppressed while an outgoing row exists. Existing text-review controls and explicit unknown-result exits remain.
- `MessagesSection.jsx`, `HubComposerRecovery.jsx`, `NativeSubmissionRows.jsx` and `LookIntoNativeConversation.jsx` use in-place delivery controls. Existing terminal Remove, Finish removal and Dismiss actions keep their handlers. Pending rows cannot become reply targets before canonical history. Confirmed Hub receipts replace local identity and media with the authorized attachment descriptors; the history read remains responsible for canonical reconciliation.

## Confirmed bugs fixed while tracing W-21

1. **Look Into channel text bypassed the durable composing controller.** Only media used `composingHubAttachments`. Text now uses the same existing keyed send/status machinery with an empty attachment list. A lost acknowledgement survives restart, checks status, and does not create another send. No server contract changed.
2. **The legacy Look Into route could lose its failure row and offer another send after an uncertain result.** `lookIntoSendGuard.js` durably records uncertainty before its existing unkeyed POST. Dispatch requires successful persistence and the same account/scope. Missing receipt identity, network failure, ambiguous 400 responses, 408/409 and 5xx remain unknown. Explicit first-request refusals can be retried under the existing route. `LookIntoSendRecovery.jsx` retains the saved text in place. Check delivery only reads history; absence never clears the fence. The explicit Discard-to-draft exit warns that the earlier message may still appear, saves before clearing attachments, and refuses to overwrite a different newer text draft. A later send is the user's explicit action. There is no invented operation-status contract for this legacy route.
3. **Local Look Into attachments disappeared because their canonical IDs did not yet exist.** `pendingMessageMedia.js` preserves local blob previews only on pending rows and keeps the normal URL policy for other URLs. File names remain visible without an ID. Canonical media still uses authorized reads.
4. **A removed native message could retain its local image preview.** `NativeSubmissionRows.jsx` now hides that preview on removal. Files without a preview use their filename rather than an `Image` label, so PDFs are not mislabelled.

The uncertainty fence is intentionally conservative: legacy success without a usable receipt stays unresolved until the user chooses an explicit exit. It does not auto-match messages by text or infer delivery from a failed history request. Held text behavior is carried separately from invisible media admission.

## Verification

I/C, isolated source and fixture evidence:

- **213/213 Node tests passed**, no skipped or weakened tests. This includes the new send presentation/uncertainty tests, composing Hub attachments, provider GIF staging, Main/native attachments, persisted failed sends and all Hub send-controller tests. The new controller test follows the real pending → receipt → canonical observation sequence; it also preserves a newer draft. Negative controls cover changed identity, failed persistence, unsafe preview URLs, explicitly ambiguous refusals and restart after an unknown acknowledgement.
- **Focused lint: 0 errors, 3 warnings.** Two unchanged Fast Refresh export warnings belong to the existing Stage Rail/Community Map roots; the third is the dev-only fixture component. Exact output is beside this report.
- **Chromium component fixture: 19 states passed, 0 page errors.** Actual Hub, composer, Look Into, native submission and recovery components were rendered with synthetic state at 390 × 844. Pending text/media opacity was 0.45 and accepted opacity was 1. No sending spinner/progress bar or scan marker was rendered. The Hub outgoing row was inside the message scroll owner; failure controls met the 48-pixel minimum and called the expected retry/check handler. Removed native media had no local preview. The Main row wrapper is fixture markup using the actual delivery component/CSS, not a mounted full Main app. The fixture denies API calls and uses benign generated shapes and a filename placeholder.
- **Final ordinary `npm run build`: exit 0.** Command Panel isolation: 17 clean files; operations: 18/18; freeze: 9813/9813. Vite transformed 3002 modules. Entry asset: `index-CQh-wGzW.js`. The private-data-plane guard checked 94 text assets with 0 forbidden findings. The four unique fixture markers are absent from the ordinary distribution.
- **Build diagnostic retained:** the existing public-document renderer's temporary Vite server emitted dependency-scan cancellation errors while closing (`The server is being restarted or closed. Request is outdated`). The build still emitted public pages and completed successfully, including postbuild. Its middleware-server lifecycle in `scripts/publicDocumentsPlugin.mjs` is unchanged; this is not described as a warning-free build. The raw build log is retained.
- All **357 legal source bindings match**, `activationAllowed=false`, and the lockfile remains SHA-256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`. All three Vercel deployment guards remain false. `git diff --check` passed. No exact-head CI claim is made.

Reproduce the focused Node set from the repository root:

```powershell
node --test rora-frontend/src/main/contracts/sendPresentation225.test.mjs rora-frontend/src/main/contracts/composingHubAttachments.test.mjs rora-frontend/src/main/contracts/providerGifStage.test.mjs rora-frontend/src/main/contracts/mainAttachmentActions.test.mjs rora-frontend/src/main/contracts/nativeAttachmentActions.test.mjs rora-frontend/src/main/contracts/failedSendsPersist.test.mjs rora-frontend/src/blocks/features/channel-hub/runtime/send/__tests__/*.mjs
```

Browser fixture: `rora-frontend/tests/fixtures/sweep225-send.html`; browser script and structured results are in `evidence/release225-send/`. The named browser session and this turn's local server on port 5191 were stopped. An existing listener on 5188 was not touched.

## Preservation and handoff limits

MAIN UI TOUCHED: approved W-21 Main DM and Look Into send presentation, local previews and in-place recovery. No other Main surface changed.

SWEEP-SOCIAL ledger delta: zero. No phone access, APK build, installation, production request, social action, user email, migration or environment change. The last A16 preservation receipt remains historical: account 30, six drafts, exact installed R2.2.4 APK `b86fd448d7a36a8272c341dd452f9c44dc445c740a571c2d2f626aae4dc0ca6f`, session/push preserved, returned Home with lock released. A fresh read is required before any next device action.

Skills used: Playwright (`C:/Users/Joshua/.codex/skills/playwright/SKILL.md`) for the isolated browser checks. No phone skill was needed this turn.

BOUND FILES FINAL: no, for the whole 2.2.5 package. This delta changes no bound source file. The cumulative binding request is current; no intermediate fold is requested. The provider-GIF source gate remains false until reviewed server incorporation. Last merged server is `f6b4e0fb6f0203abf59449f00b6d90758b623fa8`; the newer walkthrough fixture is not deployed evidence.

Unresolved: coordinator review of this delta; physical parity on the complete client-source; W-23 next, then the remaining walkthrough/carried items and final integration. W-18 call UI stays last. Calls are not exercised. Independent, installed and owner-accepted states remain separate. The renderer shutdown diagnostic is carried for the final package/build-log review.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-send.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-send/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
