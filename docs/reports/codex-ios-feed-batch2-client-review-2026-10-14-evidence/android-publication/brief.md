# Feed Batch 2 — owner brief and ownership

Implement the owner's Feed refinements through reviewed delivery. Start from installed combined R9: R `fda3262a7a64dbc00c31d2a95097dd8f0ef8313e`, C `87a255e536564adf9e940507ee41c2d2921d4b18`.

Android owns shared React/CSS/client implementation for BOTH phones. iMac owns independent iOS review/native adaptation; server owns backend investigation and combined assembly. Keep one concise requirement ledger. Preserve all Batch 1 fixes and existing backend compatibility.

## Additional Android tap fix

Remove the generic light-blue square shown when tapping clickable elements on Android, preserving each control's own press feedback. Bundle with Batch 2; do not replace the installed app during the owner's walkthrough. Implemented source `0b2ce40f4e3a5d43bb69c4c7c8aa47c20c0fb013`; focused evidence in `tap-highlight/`.

## 1. Search grip

Match the Inbox grip's visible thickness and effective touch sensitivity/hit area. Reuse its working dimensions/gesture behavior where appropriate. Search still dismisses upward only from its dedicated grip; scrolling results must never dismiss it. Preserve smooth close, keyboard handling and cleanup.

## 2. Friends sizing and scrolling

For five or fewer friends, the list fits its content and is completely static: no internal scroll, bounce or accidental 10px overflow. More than five friends shows five complete rows at ordinary supported text/viewport sizes, with remaining rows internally scrollable. Account for padding/borders and fractional geometry rather than merely hiding a scrollbar.

Preserve profile → Back restoration for genuinely scrollable lists. For unusually short available height or enlarged accessibility text, retain access to every row rather than clipping content; document that necessary adaptive exception.

## 3. Comments title and typography

Render the Verse name using that Verse's actual configured/native font through existing style/configuration sources. Do not infer the font from the name or copy arbitrary styles.

- Reader title: “{verseName} discussion board”.
- Aesthetic title: “{verseName} comments”.
- Other recipes keep their appropriate existing terminology unless already defined otherwise.
- Apply the Verse font to the name; keep the functional suffix legible and visually coordinated.

Center the empty-state message horizontally and vertically within the available comments body, excluding the header and composer. Reader terminology should consistently say discussion rather than comments where appropriate.

## 4. Keyboard geometry and expandable comments sheet

Opening starts in the existing half-screen sheet. Remove the unintended gap between the composer and the keyboard. Anchor the composer directly above the actual keyboard, retaining only intentional internal padding; avoid double-counting safe-area or keyboard insets.

While typing, provide room for at least two ordinary short comment rows where the device permits. First reclaim the wasted gap, then increase sheet height as needed. This explicitly supersedes Batch 1's strict half-of-keyboard-available-height cap. Variable-height comments cannot guarantee a fixed row count: preserve readable text, accessible controls and scrolling rather than truncating comments.

Add grip-only upward expansion to a full available-height view, aiming to show four or more ordinary short comments when space permits. “Full” respects safe areas and keyboard bounds.

Use coherent detents: upward from half expands; downward from full returns to half; downward from half dismisses. Outside-tap dismissal remains available wherever the backdrop is exposed; preserve existing close/Back controls. Content scrolling must not change detents or dismiss the sheet. Preserve scroll position, drafts and pending comments across expansion, keyboard transitions and collapse. Animate smoothly, including interrupted/reversed gestures and reduced motion.

## 5. Missing profile pictures and comment hierarchy

Investigate missing avatars across every applicable recipe, not just Aesthetic. Trace actual native persona/profile projection, adapter mapping, URL/media authorization and rendering. Coordinate with server; do not assume the cause is backend.

Use the identity/avatar appropriate to that Verse, preserving persona/privacy boundaries. Do not substitute an account avatar if the Verse uses a different persona. Make avatars visibly larger and usernames more prominent than comment body text through size/weight/contrast, while keeping the body comfortably readable. A legitimate missing avatar gets a clean fallback. An existing avatar failing to resolve is a defect to fix, not conceal with a fallback.

## 6. Optimistic comment delivery

Replace the visible “Sending…”, spinner and “Check outcome” workflow with the familiar DM-style experience:

- On submission, insert one immediate muted/grey pending comment in the correct thread.
- On canonical acknowledgment, reconcile that same row and restore its normal white/default foreground.
- No loading flash, duplicate row or list reset.
- On failure or unresolved delivery after bounded recovery, retain the grey row and show compact red inline feedback with “Tap to retry sending” and a separate “Cancel” action.
- Keep status accessible without noisy visible technical wording.

The simplified presentation MUST retain the durable operation contract: same operation ID, account/resource and exact original payload; status lookup first for uncertainty; bounded recovery; canonical-ID deduplication; no new-ID, generic or unkeyed resend.

Retry must check whether it already committed before resending. Access loss or expired/unrecoverable operations must show an honest non-retryable disposition rather than pretending retry is safe. Cancel stops further local attempts and preserves necessary reconciliation evidence; it must not claim to undo a request that may already have committed or delete a real comment.

Preserve Enter/Send, IME composition protection, draft durability and native reply ancestry. The owner is changing presentation, not weakening delivery guarantees.

## 7. Reader work preview

Use the Verse's native font for its title. Center the X precisely inside its circular close button. At normal phone dimensions, put like/discussion/save/share and Enter Verse on ONE bottom row. Reduce visual icon/button sizes and excess spacing while preserving usable touch targets. Keep a clear gap between the action group and Enter Verse. Maintain the existing centered preview/internal scrolling. Adapt safely for extreme text enlargement without clipping controls.

## Execution and delivery

Implement the whole batch, investigate connected defects discovered along the way, and run focused checks against the actual risks. Use USB debugging for bounded independent observations when the phone is available; do not ask the owner to execute a test script. Resolve straightforward implementation decisions independently. Ask only for an indispensable physical prerequisite or genuinely unresolved product choice.

Publish one complete client source with exact identities, requirement dispositions and concise evidence. Send iMac the source and any contract dependencies early. After matching review and server combined handoff, build/install exact combined R at a safe stopping point, preserve all freshly inspected legitimate data, perform brief affected checks, clean up and report ready for owner recheck.

No broad historical suite restart, competing shared-file edits or replacement during active owner use. Do not generate live comments/social mutations merely for testing; use isolated fixtures unless a specific live action is authorized. Preserve website/Aesthetic, deployed backend protections and existing protected evidence.
