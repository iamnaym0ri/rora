# iOS requirement dispositions — Feed Batch 1

Specification: Android publication f15aa009ca79e97e8ede5d769c2ad2fbdd78c744. All 61 requirements tracked; baseline investigation is not repair acceptance.

| ID | Requirement | Independent review status | Installed / owner accepted |
|---|---|---|---|
| F1.1 | Preserve recent history showing the last three searches. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F1.2 | Search results must scroll internally through the complete result list. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F1.3 | Scrolling or touching results must never accidentally trigger dismissal. | R7 negative reproduced: nested results upward drag closes sheet | No successor / pending |
| F1.4 | Upward swipe dismissal must originate from the dedicated bezel/handle, not arbitrary positions in the overlay. | R7 native-listener root cause verified; Android handle-only design matches | No successor / pending |
| F1.5 | Make the visible bezel thin and clean, with a comfortably sensitive invisible touch area that does not steal result interactions. | Search current hit area 42x22; physical sensitivity pending | No successor / pending |
| F1.6 | Track the dismissal gesture smoothly; animate the overlay upward to close instead of abruptly unmounting. Cancelled gestures should settle back smoothly. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F1.7 | Remove the unwanted blue ring left on the search trigger after searching and closing through touch. Preserve appropriate visible keyboard/accessibility focus; do not globally disable focus outlines. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F1.8 | Keep individual history-row left-swipe removal. Replace the revealed word/trash action with a circular subtle-red X button, accessible as “Remove recent search.” | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F1.9 | Make the top-right close X the same subtle red. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F2.1 | Size the ordinary list viewport to show five complete friend rows at once; additional rows scroll internally. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F2.2 | Adapt safely to smaller available height, keyboard and enlarged text rather than clipping controls to force five rows. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F2.3 | Use the consistent subtle-red close X. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F2.4 | Add a restrained, consistent pressed indicator to friend rows and other actionable controls within this batch. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F2.5 | Opening a friend profile and going Back must restore the still-open Friends overlay, preserving list position and context. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F2.6 | Friends remains open until explicitly dismissed by downward swipe, outside tap or X. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F2.7 | Preserve normal navigation/history semantics; do not create duplicate history entries or reopen after an explicit dismissal. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F2.8 | Use a deliberate dismissal surface so list scrolling remains usable. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F3.1 | Fix the upward-dismiss bezel’s touch recognition while keeping it visually thin. Separate its hit area from list/filter interactions. | R7 inbox handle measured 42x4; touchcancel settles without closing | No successor / pending |
| F3.2 | Increase the Inbox title’s visual prominence. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F3.3 | Replace the “Rora Main” tag with an inbox/envelope icon next to the title. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F3.4 | Give all six filter pills balanced horizontal/vertical padding. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F3.5 | Add restrained padding to the enclosing filter bar without materially increasing its current overall size. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F3.6 | Preserve wrapping, readable labels, selected state and large-text access from previous fixes. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F3.7 | Mark all read: add immediate press feedback, a pending state, then a brief thin green check/success animation only after confirmed success; return seamlessly to normal. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F3.8 | Refresh: animate a clean icon spin alongside press feedback, tied to the actual refresh operation. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F3.9 | Delete-mode toggle: after cancelling, remove the red active appearance immediately. Fix sticky touch/hover/focus styling without destroying accessible focus. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F3.10 | Prevent repeat activations while requests are pending where appropriate. Failures must remain visible and must not display success. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F4.1 | The preview is centered vertically with equal surrounding space and a maximum height of 80% of the available screen. Longer content scrolls internally. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F4.2 | Move the Verse title to the top-left of the preview. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F4.3 | Add a circular subtle-red X at the top-right. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F4.4 | Replace the lower Verse-name area with the work’s applicable action/stat controls: like, comments, share and other existing relevant controls. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F4.5 | Keep Enter Verse on the right; do not duplicate an “enter” stat/action. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F4.6 | Make the entire non-control area of a Reader work row open the preview. The owner reports inconsistent hit coverage; inspect the actual layout rather than assuming which side is broken. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F4.7 | Nested like/comment/share/save controls must execute their own action without also opening the preview. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F4.8 | Refine like feedback while preserving actual state, count and rollback behavior. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F5.1 | Title: “{verseName} comments”. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F5.2 | Load the comments for the exact selected work/post and Verse. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F5.3 | Reuse the Verse’s native comment presentation and discussion/thread structure where available. Use the existing standard comment presentation where no special style exists. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F5.4 | Share the outer sheet, dismissal, composer and feedback behavior across recipes; do not flatten distinct content or permission models. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F5.5 | Sheet height is at most 50% of the available viewport, with the comment list scrolling internally. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F5.6 | Keep the composer pinned to the bottom of the sheet and above the software keyboard. Use keyboard-aware available space so neither input nor controls are obscured. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F5.7 | No visible Post button. Enter/Send submits non-empty valid input. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F5.8 | Handle IME composition correctly: composition-confirmation Enter must not submit. Preserve a sensible multiline path such as Shift+Enter and an accessible submission action. | R7 composing Enter generated one mocked POST | No successor / pending |
| F5.9 | Render a newly submitted comment immediately in its proper position, visibly muted while pending. Restore normal theme-appropriate text on server acknowledgment. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F5.10 | Reconcile acknowledgment into that same row; no duplicates, transient empty-list/loading flash or discarded draft. | R7 late GET erased accepted row after acknowledgment | No successor / pending |
| F5.11 | Failure must preserve the text and provide a clear retry/failure state. Use the established retry/idempotency contract; do not invent unbounded automatic retries. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F5.12 | Show profile pictures where that Verse supports them and modestly increase their size from the current small Aesthetic presentation. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F5.13 | Outside tap and downward swipe both dismiss the sheet. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F5.14 | Internal list scrolling, horizontal interactions and text selection must not accidentally dismiss it. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F5.15 | Preserve drafts/pending operations correctly across dismissal, navigation and account changes. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F6.1 | Smooth appearance and dismissal for the new comments sheet, share sheet and equivalent half-height sheets in scope. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F6.2 | Directional motion follows the actual gesture. Animate completion before removing the surface, handle interrupted/reversed gestures and respect reduced motion. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F6.3 | Ensure backdrop, focus, scroll locking and touch interception are cleaned up after close. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F6.4 | Refine save feedback. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F6.5 | Introduce or adapt one shared Rora toast component: black pill, clean text, smooth entrance/exit from the top, safe-area aware. | Installed branch uses AppNoticeHost, distinct from website Toaster | No successor / pending |
| F6.6 | Successful save: “Saved”. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F6.7 | Successful link copy: “Copied”. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F6.8 | Successful share/send: appropriate concise text such as “Sent to {name}”. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F6.9 | Show success only when the action’s actual API/native result supports it. Opening a share chooser or cancelling it is not proof of successful delivery. | Local iOS Share plugin resolves completion, rejects cancellation; not recipient-delivery proof | No successor / pending |
| F6.10 | Coalesce repeated notices, avoid covering essential controls and announce feedback accessibly. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
| F6.11 | Reuse this system for relevant silent actions rather than creating separate ad hoc toast implementations. | Await exact shared implementation; platform checks scoped in report | No successor / pending |
