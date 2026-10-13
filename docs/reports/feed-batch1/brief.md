COORDINATOR — FEED REPAIR BATCH 1
ROLE: PRIMARY SHARED CLIENT IMPLEMENTATION + ANDROID DEVICE DELIVERY

The owner authorizes implementation of this complete batch, related root-cause corrections, focused independent verification and eventual installation of the reviewed combined candidate. Work autonomously; ask the owner only for a material product ambiguity or a genuinely necessary physical prerequisite.

The owner will judge the finished experience after installation. Do not run an owner-assisted micro-action checklist.

BASELINE AND COORDINATION

Start from accepted R7:
R: 6da463d5717148160dd05c243ae3f38c6b3d2b39
C: b4ebb0e42bbcc9f11955b65dedf21989d805a4e6
Android installed: pr-18/account30.

Website source W:
deddcfb937bbd2327cf7d319259a76a187b6f057
contains R7 plus published Aesthetic desktop/tablet design. Preserve this work for future integration. This batch targets phones; website deployment is not requested.

You own shared client implementation. iMac owns independent iOS review and any necessary native adaptation. Server owns backend contracts, related server corrections and combined assembly. Avoid competing edits; publish precise dependencies through the owner/coordinator.

Create a task ledger covering every requirement below. Distinguish implemented, verified, installed and owner-accepted. Investigate and resolve related defects discovered during implementation without stopping the whole batch for routine bugs.

1. FEED SEARCH OVERLAY

Keep the navigation title and the currently smooth search-opening experience.

- Preserve recent history showing the last three searches.
- Search results must scroll internally through the complete result list.
- Scrolling or touching results must never accidentally trigger dismissal.
- Upward swipe dismissal must originate from the dedicated bezel/handle, not arbitrary positions in the overlay.
- Make the visible bezel thin and clean, with a comfortably sensitive invisible touch area that does not steal result interactions.
- Track the dismissal gesture smoothly; animate the overlay upward to close instead of abruptly unmounting. Cancelled gestures should settle back smoothly.
- Remove the unwanted blue ring left on the search trigger after searching and closing through touch. Preserve appropriate visible keyboard/accessibility focus; do not globally disable focus outlines.
- Keep individual history-row left-swipe removal. Replace the revealed word/trash action with a circular subtle-red X button, accessible as “Remove recent search.”
- Make the top-right close X the same subtle red.

Check keyboard-open scrolling, long/no-result lists, rapid query changes, close/reopen and stale responses. Ensure history remains scoped to the correct account.

2. FRIENDS OVERLAY

- Size the ordinary list viewport to show five complete friend rows at once; additional rows scroll internally.
- Adapt safely to smaller available height, keyboard and enlarged text rather than clipping controls to force five rows.
- Use the consistent subtle-red close X.
- Add a restrained, consistent pressed indicator to friend rows and other actionable controls within this batch.
- Opening a friend profile and going Back must restore the still-open Friends overlay, preserving list position and context.
- Friends remains open until explicitly dismissed by downward swipe, outside tap or X.
- Preserve normal navigation/history semantics; do not create duplicate history entries or reopen after an explicit dismissal.
- Use a deliberate dismissal surface so list scrolling remains usable.

3. MAIN INBOX

- Fix the upward-dismiss bezel’s touch recognition while keeping it visually thin. Separate its hit area from list/filter interactions.
- Increase the Inbox title’s visual prominence.
- Replace the “Rora Main” tag with an inbox/envelope icon next to the title.
- Give all six filter pills balanced horizontal/vertical padding.
- Add restrained padding to the enclosing filter bar without materially increasing its current overall size.
- Preserve wrapping, readable labels, selected state and large-text access from previous fixes.
- Mark all read: add immediate press feedback, a pending state, then a brief thin green check/success animation only after confirmed success; return seamlessly to normal.
- Refresh: animate a clean icon spin alongside press feedback, tied to the actual refresh operation.
- Delete-mode toggle: after cancelling, remove the red active appearance immediately. Fix sticky touch/hover/focus styling without destroying accessible focus.
- Prevent repeat activations while requests are pending where appropriate. Failures must remain visible and must not display success.

4. JOINED FEED — READER WORK PREVIEW

- The preview is centered vertically with equal surrounding space and a maximum height of 80% of the available screen. Longer content scrolls internally.
- Move the Verse title to the top-left of the preview.
- Add a circular subtle-red X at the top-right.
- Replace the lower Verse-name area with the work’s applicable action/stat controls: like, comments, share and other existing relevant controls.
- Keep Enter Verse on the right; do not duplicate an “enter” stat/action.
- Make the entire non-control area of a Reader work row open the preview. The owner reports inconsistent hit coverage; inspect the actual layout rather than assuming which side is broken.
- Nested like/comment/share/save controls must execute their own action without also opening the preview.
- Refine like feedback while preserving actual state, count and rollback behavior.

5. SHARED MAIN COMMENTS SHEET — ALL VERSE RECIPES

Replace forced Verse navigation from Main’s comment action with an in-context comments sheet. Apply this consistently to all Verse recipes surfaced in Main, including existing Aesthetic behavior.

- Title: “{verseName} comments”.
- Load the comments for the exact selected work/post and Verse.
- Reuse the Verse’s native comment presentation and discussion/thread structure where available. Use the existing standard comment presentation where no special style exists.
- Share the outer sheet, dismissal, composer and feedback behavior across recipes; do not flatten distinct content or permission models.
- Sheet height is at most 50% of the available viewport, with the comment list scrolling internally.
- Keep the composer pinned to the bottom of the sheet and above the software keyboard. Use keyboard-aware available space so neither input nor controls are obscured.
- No visible Post button. Enter/Send submits non-empty valid input.
- Handle IME composition correctly: composition-confirmation Enter must not submit. Preserve a sensible multiline path such as Shift+Enter and an accessible submission action.
- Render a newly submitted comment immediately in its proper position, visibly muted while pending. Restore normal theme-appropriate text on server acknowledgment.
- Reconcile acknowledgment into that same row; no duplicates, transient empty-list/loading flash or discarded draft.
- Failure must preserve the text and provide a clear retry/failure state. Use the established retry/idempotency contract; do not invent unbounded automatic retries.
- Show profile pictures where that Verse supports them and modestly increase their size from the current small Aesthetic presentation.
- Outside tap and downward swipe both dismiss the sheet.
- Internal list scrolling, horizontal interactions and text selection must not accidentally dismiss it.
- Preserve drafts/pending operations correctly across dismissal, navigation and account changes.

6. SHARED MOTION, PRESS FEEDBACK AND TOASTS

Apply a consistent restrained interaction style across the touched Feed controls.

- Smooth appearance and dismissal for the new comments sheet, share sheet and equivalent half-height sheets in scope.
- Directional motion follows the actual gesture. Animate completion before removing the surface, handle interrupted/reversed gestures and respect reduced motion.
- Ensure backdrop, focus, scroll locking and touch interception are cleaned up after close.
- Refine save feedback.
- Introduce or adapt one shared Rora toast component: black pill, clean text, smooth entrance/exit from the top, safe-area aware.
- Successful save: “Saved”.
- Successful link copy: “Copied”.
- Successful share/send: appropriate concise text such as “Sent to {name}”.
- Show success only when the action’s actual API/native result supports it. Opening a share chooser or cancelling it is not proof of successful delivery.
- Coalesce repeated notices, avoid covering essential controls and announce feedback accessibly.
- Reuse this system for relevant silent actions rather than creating separate ad hoc toast implementations.

ENGINEERING EXPECTATIONS

Trace shared consumers and fix underlying gesture, state, request-ordering or navigation problems. Preserve permissions, account isolation, counts and backend authority. Check real action semantics rather than only screenshots.

Coordinate comment-resource mappings and mutation contracts with server early. Publish component/behavior decisions for iMac so platform adaptation remains consistent.

Use focused negative controls and regression checks where meaningful. USB debugging and bounded diagnostics are authorized. Prefer isolated fixtures for state-changing verification; do not bulk-mark/delete the owner's real inbox or create real social activity merely to demonstrate an animation.

DELIVERY

Publish the complete client and focused evidence for iMac’s exact-source review. Resolve findings, then provide the final reviewed source to server.

After server publishes the combined candidate, build and install exact R under this batch’s authority at a safe stopping point. Preserve signing/account30/session/all legitimate drafts and pending work. No uninstall or data clear.

Perform your own concise installation/preflight and affected interaction checks, clean up diagnostics, and report:
- Exact installed version/source.
- Checklist disposition for every requirement.
- Any remaining concrete limitations.
- A short natural owner recheck summary.

No further routine readiness approval is needed.