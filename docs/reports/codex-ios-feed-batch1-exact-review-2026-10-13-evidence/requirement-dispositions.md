# Independent disposition of all61 requirements

Exact client C6587ccc7. All rows: installed **No**, owner acceptance **No**, native completion **pending**. Android implementation/browser/build claims remain carried evidence in its exact ledger. “Source” does not claim execution or full conformance. Three changes requested are detailed in the parent report.

| ID | Product requirement | Independent disposition |
| --- | --- | --- |
| F1.1 | Preserve recent history showing the last three searches. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F1.2 | Search results must scroll internally through the complete result list. | WebKit 12 returned results; internal overflow. |
| F1.3 | Scrolling or touching results must never accidentally trigger dismissal. | WebKit nested synthetic touch stays open; trusted finger scroll pending. |
| F1.4 | Upward swipe dismissal must originate from the dedicated bezel/handle, not arbitrary positions in the overlay. | Shared handle-only source + WebKit pointer close. |
| F1.5 | Make the visible bezel thin and clean, with a comfortably sensitive invisible touch area that does not steal result interactions. | WebKit handle104x36; visible grip3px source. |
| F1.6 | Track the dismissal gesture smoothly; animate the overlay upward to close instead of abruptly unmounting. Cancelled gestures should settle back smoothly. | WebKit pointer cancel settles; release closes; native motion pending. |
| F1.7 | Remove the unwanted blue ring left on the search trigger after searching and closing through touch. Preserve appropriate visible keyboard/accessibility focus; do not globally disable focus outlines. | Keyboard restoration passes; touch modality source; native ring pending. |
| F1.8 | Keep individual history-row left-swipe removal. Replace the revealed word/trash action with a circular subtle-red X button, accessible as “Remove recent search.” | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F1.9 | Make the top-right close X the same subtle red. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F2.1 | Size the ordinary list viewport to show five complete friend rows at once; additional rows scroll internally. | WebKit five complete rows equal535px; internal scroll. |
| F2.2 | Adapt safely to smaller available height, keyboard and enlarged text rather than clipping controls to force five rows. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F2.3 | Use the consistent subtle-red close X. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F2.4 | Add a restrained, consistent pressed indicator to friend rows and other actionable controls within this batch. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F2.5 | Opening a friend profile and going Back must restore the still-open Friends overlay, preserving list position and context. | WebKit router Back restores open list and scroll120; trusted iOS Back pending. |
| F2.6 | Friends remains open until explicitly dismissed by downward swipe, outside tap or X. | Explicit X verified; downward/outside share common primitive; device pending. |
| F2.7 | Preserve normal navigation/history semantics; do not create duplicate history entries or reopen after an explicit dismissal. | WebKit Back + explicit close/reload suppression pass. |
| F2.8 | Use a deliberate dismissal surface so list scrolling remains usable. | Handle-only primitive source + focused gesture model. |
| F3.1 | Fix the upward-dismiss bezel’s touch recognition while keeping it visually thin. Separate its hit area from list/filter interactions. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F3.2 | Increase the Inbox title’s visual prominence. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F3.3 | Replace the “Rora Main” tag with an inbox/envelope icon next to the title. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F3.4 | Give all six filter pills balanced horizontal/vertical padding. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F3.5 | Add restrained padding to the enclosing filter bar without materially increasing its current overall size. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F3.6 | Preserve wrapping, readable labels, selected state and large-text access from previous fixes. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F3.7 | Mark all read: add immediate press feedback, a pending state, then a brief thin green check/success animation only after confirmed success; return seamlessly to normal. | Source + independent snapshot/action boundary tests; animation author evidence. |
| F3.8 | Refresh: animate a clean icon spin alongside press feedback, tied to the actual refresh operation. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F3.9 | Delete-mode toggle: after cancelling, remove the red active appearance immediately. Fix sticky touch/hover/focus styling without destroying accessible focus. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F3.10 | Prevent repeat activations while requests are pending where appropriate. Failures must remain visible and must not display success. | Independent inbox request-boundary tests; component success state source. |
| F4.1 | The preview is centered vertically with equal surrounding space and a maximum height of 80% of the available screen. Longer content scrolls internally. | WebKit centered y84.4/height675.19 at844; internal-scroll CSS reviewed. |
| F4.2 | Move the Verse title to the top-left of the preview. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F4.3 | Add a circular subtle-red X at the top-right. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F4.4 | Replace the lower Verse-name area with the work’s applicable action/stat controls: like, comments, share and other existing relevant controls. | Action present/tested; IR-FB1-02 Escape closes underlying preview. |
| F4.5 | Keep Enter Verse on the right; do not duplicate an “enter” stat/action. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F4.6 | Make the entire non-control area of a Reader work row open the preview. The owner reports inconsistent hit coverage; inspect the actual layout rather than assuming which side is broken. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F4.7 | Nested like/comment/share/save controls must execute their own action without also opening the preview. | Comments/like/save/share exercise nested buttons independently; source excludes controls. |
| F4.8 | Refine like feedback while preserving actual state, count and rollback behavior. | IR-FB1-01 cross-action reconciliation race; changes requested. |
| F5.1 | Title: “{verseName} comments”. | Shared source + native recipe sheet renders. |
| F5.2 | Load the comments for the exact selected work/post and Verse. | Independent exact recipe endpoint/work recovery checks. |
| F5.3 | Reuse the Verse’s native comment presentation and discussion/thread structure where available. Use the existing standard comment presentation where no special style exists. | Native Reader/Showcase renderers exercised; generic shared rows exercised. |
| F5.4 | Share the outer sheet, dismissal, composer and feedback behavior across recipes; do not flatten distinct content or permission models. | Typed resource/capability source + native/generic browser checks; native API rollout pending. |
| F5.5 | Sheet height is at most 50% of the available viewport, with the comment list scrolling internally. | WebKit195px at390 visible height; scrollable body. |
| F5.6 | Keep the composer pinned to the bottom of the sheet and above the software keyboard. Use keyboard-aware available space so neither input nor controls are obscured. | CSS viewport proxy at offsetTop60; composer bottom442 within450. Device keyboard pending. |
| F5.7 | No visible Post button. Enter/Send submits non-empty valid input. | WebKit ordinary Enter sends once; accessible Send present; software Return pending. |
| F5.8 | Handle IME composition correctly: composition-confirmation Enter must not submit. Preserve a sensible multiline path such as Shift+Enter and an accessible submission action. | WebKit synthetic composition/229 suppresses POST; Shift+Enter preserved. |
| F5.9 | Render a newly submitted comment immediately in its proper position, visibly muted while pending. Restore normal theme-appropriate text on server acknowledgment. | WebKit muted pending row and acknowledgment pass. |
| F5.10 | Reconcile acknowledgment into that same row; no duplicates, transient empty-list/loading flash or discarded draft. | WebKit held GET, same outer row, dedup/newer draft pass. |
| F5.11 | Failure must preserve the text and provide a clear retry/failure state. Use the established retry/idempotency contract; do not invent unbounded automatic retries. | Independent paired-ID lost-response recovery and journal bounds pass; live backend rollout pending. |
| F5.12 | Show profile pictures where that Verse supports them and modestly increase their size from the current small Aesthetic presentation. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F5.13 | Outside tap and downward swipe both dismiss the sheet. | Shared downward/outside source; nested Escape IR-FB1-02 remains. |
| F5.14 | Internal list scrolling, horizontal interactions and text selection must not accidentally dismiss it. | Handle-only primitive; Search nested-scroll and gesture model pass; trusted gestures pending. |
| F5.15 | Preserve drafts/pending operations correctly across dismissal, navigation and account changes. | Independent draft preservation/recovery-boundary checks; real-device state preservation pending. |
| F6.1 | Smooth appearance and dismissal for the new comments sheet, share sheet and equivalent half-height sheets in scope. | WebKit shared exit/cleanup plus source; native perceived motion pending. |
| F6.2 | Directional motion follows the actual gesture. Animate completion before removing the surface, handle interrupted/reversed gestures and respect reduced motion. | Pointer cancellation + focused distance/reversal/reduced-motion tests; native gestures pending. |
| F6.3 | Ensure backdrop, focus, scroll locking and touch interception are cleaned up after close. | IR-FB1-02 nested Escape and IR-FB1-03 Inbox isolation fail; standalone comments cleanup passes. |
| F6.4 | Refine save feedback. | IR-FB1-01 acknowledged save overwritten by old GET. |
| F6.5 | Introduce or adapt one shared Rora toast component: black pill, clean text, smooth entrance/exit from the top, safe-area aware. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F6.6 | Successful save: “Saved”. | Saved shown on acknowledgment but IR-FB1-01 then falsifies state. |
| F6.7 | Successful link copy: “Copied”. | Independent WebKit stub rejects/holds without success, resolves to Copied; native OS pending. |
| F6.8 | Successful share/send: appropriate concise text such as “Sent to {name}”. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
| F6.9 | Show success only when the action’s actual API/native result supports it. Opening a share chooser or cancelling it is not proof of successful delivery. | Awaited clipboard and native cancellation source; real native chooser remains pending. |
| F6.10 | Coalesce repeated notices, avoid covering essential controls and announce feedback accessibly. | WebKit repeated copy coalesces one status pill; real safe-area/VoiceOver pending. |
| F6.11 | Reuse this system for relevant silent actions rather than creating separate ad hoc toast implementations. | Changed source reviewed; Android isolated evidence carried; no independent complete UI/native certification. |
