# Feed repair batch 1 — task ledger

Base: R7 6da463d5717148160dd05c243ae3f38c6b3d2b39. Worktree: C:/rw/feed1. Branch: android/feed-repair-batch1. Installed: Android pr-18/R7; no successor installed.

Stages are independent: a source change is not a verified build, installation, or owner acceptance. Updated 2026-10-13 for the complete client proposal. Yes means implemented in proposed source, not released. B1-B6 refer to evidence/browser-observations.md. All browser checks are isolated Chromium fixtures; native interaction/accessibility acceptance and iMac exact-source review remain pending across the table. See client-proposal.md and publication.md.

## Review correction overlay — 2026-10-13

IR-FB1-01 (F4.8/F6.4/F6.6), IR-FB1-02 (F4/F5 nested dismissal) and IR-FB1-03 (F3 accessibility boundary) independently PASS in iMac review `195c68f0a1dbecc545cbfe2a23f94eb04e3aa20a` of C `6f92e43e3b5f703d8e726baa83a579eb84454ae2`. Their earlier implementation evidence is in `review-corrections/report.md`.

IR-FB1-04 (F2 Friends Back restoration) is fixed in the successor proposal: committed portal host, verified live-list restoration and cancellation of stale work. The supplied detached diagnostic reproduces 3/3 before repair; supplied settled and bounded cases pass 6/6 afterwards. Zero-layout/live-focus/user-scroll/pending-dismiss and six affected modal checks pass; see `friends-correction/report.md`. Earlier Friends assurance based on entry settling was incomplete and is superseded. Exact-successor iMac recheck, WebKit/native interaction and owner acceptance remain pending.

Final server contract remains `ad5159af8b7157ff8a38319a364ca6b833403191`, including Main Saved removal/error behavior. No API/action changes in this successor. Combined assembly and required operator rollout remain pending. Every Installed/Owner accepted entry below remains No; accepted R7 stays on both phones.

## 1. FEED SEARCH OVERLAY

| ID | Requirement | Implemented | Verified | Installed | Owner accepted |
| --- | --- | --- | --- | --- | --- |
| F1.1 | Preserve recent history showing the last three searches. | Yes (proposal) | B1 isolated; native pending | No | No |
| F1.2 | Search results must scroll internally through the complete result list. | Yes (proposal) | B1 isolated; native pending | No | No |
| F1.3 | Scrolling or touching results must never accidentally trigger dismissal. | Yes (proposal) | B1 isolated; native pending | No | No |
| F1.4 | Upward swipe dismissal must originate from the dedicated bezel/handle, not arbitrary positions in the overlay. | Yes (proposal) | B1 isolated; native pending | No | No |
| F1.5 | Make the visible bezel thin and clean, with a comfortably sensitive invisible touch area that does not steal result interactions. | Yes (proposal) | B1 isolated; native pending | No | No |
| F1.6 | Track the dismissal gesture smoothly; animate the overlay upward to close instead of abruptly unmounting. Cancelled gestures should settle back smoothly. | Yes (proposal) | B1 isolated; native pending | No | No |
| F1.7 | Remove the unwanted blue ring left on the search trigger after searching and closing through touch. Preserve appropriate visible keyboard/accessibility focus; do not globally disable focus outlines. | Yes (proposal) | B1 isolated; native pending | No | No |
| F1.8 | Keep individual history-row left-swipe removal. Replace the revealed word/trash action with a circular subtle-red X button, accessible as “Remove recent search.” | Yes (proposal) | B1 isolated; native pending | No | No |
| F1.9 | Make the top-right close X the same subtle red. | Yes (proposal) | B1 isolated; native pending | No | No |

## 2. FRIENDS OVERLAY

| ID | Requirement | Implemented | Verified | Installed | Owner accepted |
| --- | --- | --- | --- | --- | --- |
| F2.1 | Size the ordinary list viewport to show five complete friend rows at once; additional rows scroll internally. | Yes (proposal) | B2 isolated; native pending | No | No |
| F2.2 | Adapt safely to smaller available height, keyboard and enlarged text rather than clipping controls to force five rows. | Yes (proposal) | B2 isolated; native pending | No | No |
| F2.3 | Use the consistent subtle-red close X. | Yes (proposal) | B2 isolated; native pending | No | No |
| F2.4 | Add a restrained, consistent pressed indicator to friend rows and other actionable controls within this batch. | Yes (proposal) | B2 isolated; native pending | No | No |
| F2.5 | Opening a friend profile and going Back must restore the still-open Friends overlay, preserving list position and context. | Yes (proposal) | B2 isolated; native pending | No | No |
| F2.6 | Friends remains open until explicitly dismissed by downward swipe, outside tap or X. | Yes (proposal) | B2 isolated; native pending | No | No |
| F2.7 | Preserve normal navigation/history semantics; do not create duplicate history entries or reopen after an explicit dismissal. | Yes (proposal) | B2 isolated; native pending | No | No |
| F2.8 | Use a deliberate dismissal surface so list scrolling remains usable. | Yes (proposal) | B2 isolated; native pending | No | No |

## 3. MAIN INBOX

| ID | Requirement | Implemented | Verified | Installed | Owner accepted |
| --- | --- | --- | --- | --- | --- |
| F3.1 | Fix the upward-dismiss bezel’s touch recognition while keeping it visually thin. Separate its hit area from list/filter interactions. | Yes (proposal) | B3 isolated + inbox tests | No | No |
| F3.2 | Increase the Inbox title’s visual prominence. | Yes (proposal) | B3 isolated + inbox tests | No | No |
| F3.3 | Replace the “Rora Main” tag with an inbox/envelope icon next to the title. | Yes (proposal) | B3 isolated + inbox tests | No | No |
| F3.4 | Give all six filter pills balanced horizontal/vertical padding. | Yes (proposal) | B3 isolated + inbox tests | No | No |
| F3.5 | Add restrained padding to the enclosing filter bar without materially increasing its current overall size. | Yes (proposal) | B3 isolated + inbox tests | No | No |
| F3.6 | Preserve wrapping, readable labels, selected state and large-text access from previous fixes. | Yes (proposal) | B3 isolated + inbox tests | No | No |
| F3.7 | Mark all read: add immediate press feedback, a pending state, then a brief thin green check/success animation only after confirmed success; return seamlessly to normal. | Yes (proposal) | B3 isolated + inbox tests | No | No |
| F3.8 | Refresh: animate a clean icon spin alongside press feedback, tied to the actual refresh operation. | Yes (proposal) | B3 isolated + inbox tests | No | No |
| F3.9 | Delete-mode toggle: after cancelling, remove the red active appearance immediately. Fix sticky touch/hover/focus styling without destroying accessible focus. | Yes (proposal) | B3 isolated + inbox tests | No | No |
| F3.10 | Prevent repeat activations while requests are pending where appropriate. Failures must remain visible and must not display success. | Yes (proposal) | B3 isolated + inbox tests | No | No |

## 4. JOINED FEED — READER WORK PREVIEW

| ID | Requirement | Implemented | Verified | Installed | Owner accepted |
| --- | --- | --- | --- | --- | --- |
| F4.1 | The preview is centered vertically with equal surrounding space and a maximum height of 80% of the available screen. Longer content scrolls internally. | Yes (proposal) | B4 isolated; native pending | No | No |
| F4.2 | Move the Verse title to the top-left of the preview. | Yes (proposal) | B4 isolated; native pending | No | No |
| F4.3 | Add a circular subtle-red X at the top-right. | Yes (proposal) | B4 isolated; native pending | No | No |
| F4.4 | Replace the lower Verse-name area with the work’s applicable action/stat controls: like, comments, share and other existing relevant controls. | Yes (proposal) | B4 isolated; native pending | No | No |
| F4.5 | Keep Enter Verse on the right; do not duplicate an “enter” stat/action. | Yes (proposal) | B4 isolated; native pending | No | No |
| F4.6 | Make the entire non-control area of a Reader work row open the preview. The owner reports inconsistent hit coverage; inspect the actual layout rather than assuming which side is broken. | Yes (proposal) | B4 isolated; native pending | No | No |
| F4.7 | Nested like/comment/share/save controls must execute their own action without also opening the preview. | Yes (proposal) | B4 isolated; native pending | No | No |
| F4.8 | Refine like feedback while preserving actual state, count and rollback behavior. | Yes (proposal) | B4 isolated; native pending | No | No |

## 5. SHARED MAIN COMMENTS SHEET — ALL VERSE RECIPES

| ID | Requirement | Implemented | Verified | Installed | Owner accepted |
| --- | --- | --- | --- | --- | --- |
| F5.1 | Title: “{verseName} comments”. | Yes (proposal) | B5 partial + recovery tests | No | No |
| F5.2 | Load the comments for the exact selected work/post and Verse. | Yes (proposal) | B5 three recipes; other generic adapters source/build | No | No |
| F5.3 | Reuse the Verse’s native comment presentation and discussion/thread structure where available. Use the existing standard comment presentation where no special style exists. | Yes (proposal) | B5 three recipes; other generic adapters source/build | No | No |
| F5.4 | Share the outer sheet, dismissal, composer and feedback behavior across recipes; do not flatten distinct content or permission models. | Yes (proposal) | B5 three recipes; other generic adapters source/build | No | No |
| F5.5 | Sheet height is at most 50% of the available viewport, with the comment list scrolling internally. | Yes (proposal) | B5 partial + recovery tests | No | No |
| F5.6 | Keep the composer pinned to the bottom of the sheet and above the software keyboard. Use keyboard-aware available space so neither input nor controls are obscured. | Yes (proposal) | B5 viewport/IME proxy; native pending | No | No |
| F5.7 | No visible Post button. Enter/Send submits non-empty valid input. | Yes (proposal) | B5 partial + recovery tests | No | No |
| F5.8 | Handle IME composition correctly: composition-confirmation Enter must not submit. Preserve a sensible multiline path such as Shift+Enter and an accessible submission action. | Yes (proposal) | B5 viewport/IME proxy; native pending | No | No |
| F5.9 | Render a newly submitted comment immediately in its proper position, visibly muted while pending. Restore normal theme-appropriate text on server acknowledgment. | Yes (proposal) | B5 partial + recovery tests | No | No |
| F5.10 | Reconcile acknowledgment into that same row; no duplicates, transient empty-list/loading flash or discarded draft. | Yes (proposal) | B5 partial + recovery tests | No | No |
| F5.11 | Failure must preserve the text and provide a clear retry/failure state. Use the established retry/idempotency contract; do not invent unbounded automatic retries. | Yes (proposal) | B5 + bounded journal; API rollout pending | No | No |
| F5.12 | Show profile pictures where that Verse supports them and modestly increase their size from the current small Aesthetic presentation. | Yes (proposal) | B5 partial + recovery tests | No | No |
| F5.13 | Outside tap and downward swipe both dismiss the sheet. | Yes (proposal) | B5 partial + recovery tests | No | No |
| F5.14 | Internal list scrolling, horizontal interactions and text selection must not accidentally dismiss it. | Yes (proposal) | B5 partial + recovery tests | No | No |
| F5.15 | Preserve drafts/pending operations correctly across dismissal, navigation and account changes. | Yes (proposal) | B5 partial + recovery tests | No | No |

## 6. SHARED MOTION, PRESS FEEDBACK AND TOASTS

| ID | Requirement | Implemented | Verified | Installed | Owner accepted |
| --- | --- | --- | --- | --- | --- |
| F6.1 | Smooth appearance and dismissal for the new comments sheet, share sheet and equivalent half-height sheets in scope. | Yes (proposal) | B6 partial; native pending | No | No |
| F6.2 | Directional motion follows the actual gesture. Animate completion before removing the surface, handle interrupted/reversed gestures and respect reduced motion. | Yes (proposal) | B6 partial; native pending | No | No |
| F6.3 | Ensure backdrop, focus, scroll locking and touch interception are cleaned up after close. | Yes (proposal) | B6 partial; native pending | No | No |
| F6.4 | Refine save feedback. | Yes (proposal) | B6 partial; native pending | No | No |
| F6.5 | Introduce or adapt one shared Rora toast component: black pill, clean text, smooth entrance/exit from the top, safe-area aware. | Yes (proposal) | B6 partial; native pending | No | No |
| F6.6 | Successful save: “Saved”. | Yes (proposal) | B6 partial; native pending | No | No |
| F6.7 | Successful link copy: “Copied”. | Yes (proposal) | B6 partial; native pending | No | No |
| F6.8 | Successful share/send: appropriate concise text such as “Sent to {name}”. | Yes (proposal) | B6 partial; native pending | No | No |
| F6.9 | Show success only when the action’s actual API/native result supports it. Opening a share chooser or cancelling it is not proof of successful delivery. | Yes (proposal) | B6 partial; native pending | No | No |
| F6.10 | Coalesce repeated notices, avoid covering essential controls and announce feedback accessibly. | Yes (proposal) | B6 partial; native pending | No | No |
| F6.11 | Reuse this system for relevant silent actions rather than creating separate ad hoc toast implementations. | Yes (proposal) | B6 partial; native pending | No | No |

## Additional verification and dependencies

- Search: keyboard, long/empty lists, query ordering, reopen and account isolation.
- Friends: route Back restores context; explicit dismissal never restores; no extra history entry.
- Inbox: no real bulk mutation; isolated delayed/failure/double-activation checks.
- Comments: exact resource, native authority, IME, immediate pending row, acknowledged same row, lost acknowledgment, denial, retry, dismissal/navigation/account boundary.
- Motion: normal/reduced, interrupted/reversed drag, focus/inert/scroll/touch cleanup.
- Server owns native discussion reliability contract and combined assembly; iMac owns independent exact-source review/native adaptation.
- Publish complete client; resolve review; exact combined candidate build/install only at coordinated fresh safe boundary.
- Preserve W deddcfb937bbd2327cf7d319259a76a187b6f057 in future website integration; no website release requested.
