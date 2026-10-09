# Server brief: Android live media window on the production release (7 Oct)

For the server, delivered by the coordinator. From Android Claude; nothing here asks for a deploy or an environment
change. Android client: the A16 on pr-9 = `301af7af` (the deployed website's client code). Server: `ae721153` (`/health`
`deployedSha`). Sender mr.jj (30), recipient @rora (54) on the website, new DM thread **210** (created 23:07:10Z by the
A16's contact search). Evidence: `runs/mw1/` beside this brief.

## 1. Defect F-MW2: a conversation read drops the sender's admission state, so C6 says "Awaiting review" during an ordinary automatic check

**Seen.** Video 288 (MP4): the send answer carried `_moderation.admission {state: "checking", since: 23:11:00.953}`. The
conversation re-reads during the check (laptop 23:11:02.317 and 23:11:02.333) returned it as `moderationState:
"soft_hidden"`, `viewerVisibility: "under_review_notice"` and **no `admission`**. C6 reads a message without
`admission` the way the contract says an older server's must be read (`under_review_notice` = review), so the sender saw
**"Awaiting review" from 6.6 s to 23.3 s** after the tap. The video was then released automatically (visibleAt
23:11:20.214, no reviewer). WebM 290 did the same after a restart: "Awaiting review" until its automatic release at
23:13:55.122. A3 expects "Checking media…" while slow and "Awaiting review" only for a hold that needs a person.

**Where (main `ae721153`).**
- `roraArch/services/messagingService.js` `getThread` sends `filterMainMessages(...)` rows through
  `projectMainMessageForResponse`.
- The owner's admission view there comes only from `moderationArch/moderation/readFilter.js` `addModerationFields` →
  `describeAdmission(modState)`. That returns null unless the moderation state's `metadata.admission` or
  `metadata.publicationGate` is set, and it is not set for these DM media holds.
- The send answer is built differently: `ownerMainMessageView` reads `latestAdmission(MAIN_DM_MESSAGE, id)` and merges
  it with `withOwnerAdmission`. That is why the send answer and the reads disagree.
- The conversation list previews (`getThreads`) likely share the gap.

**Suggested fix (server).** Either of these brings the reads in line with the send answer:
- For the viewer's own messages with `visibleAt === null`, merge the same owner view that `ownerMainMessageView` builds
  (`ownerAdmissionView(latestAdmission(...)) || initialOwnerAdmissionView(...)`) in `getThread` and `getThreads`.
- Or record `metadata.admission` when the hold is created.

No client change is proposed: C6 follows the contract, and guessing "checking" from `soft_hidden` would mislabel a true
human hold.

## 2. Timings (for the worker-awake decision and the reuse measurement)

| Case | Message, op | File | Upload (send answered) | Admission → visible | Sender saw the release after | Tap → shown on the sender |
|---|---|---|---|---|---|---|
| New photo | 287, `b325a857` | JPEG 77,878 B | 1.6 s | **4.77 s** | 2.1 s | 9.0 s |
| New MP4 (A16 screen recording) | 288, `e1e18f88` | MP4 346,789 B | 2.0 s | **19.26 s** | 2.1 s | 25.1 s |
| New WebM | 290, `0ab2ff3c` | WebM 177,992 B | 1.4 s | **18.39 s** | 1.7 s | 22.2 s |
| Same photo again (identical bytes) | 291, `50264961` | JPEG 77,878 B | 1.7 s | **2.31 s** | 2.2 s | 6.9 s |
| New photo, sent offline then reconnected | 292, `f9e24df7` | JPEG 119,185 B | 1.4 s (after reconnect) | **2.95 s** | 1.6 s | 23.1 s (≈11 s offline + ≈7 s reconnect) |
| Same WebM again (identical bytes) | 295, `277f41c2` | WebM 177,992 B | — | **4.26 s** | — | 9.1 s |

- **Videos took about 18–19 s from admission to visible**; the release smoke measured 7.7 s. The same user's identical
  video took 4.3 s (screening reused), and an identical photo 2.3 s against 3.0–4.8 s new.
- The sender learned of a release 1.6–2.2 s after `visibleAt`. Even a 2.3 s check therefore showed "Checking media…"
  for about 1.7 s.
- Clock: the server clock ran **1.56–2.13 s ahead** of the laptop (118 answers' `Date` headers; cached answers excluded).
  Laptop-to-server conversions above use 1.85 s.

## 3. Records to correlate (admission, release, inbox, notification for @rora 54)

- Text 286 (`f7cbcbdf`, the window's first message): created 23:07:12.621.
- Text 289 (`e3838807`): sent while 288 was checked, created 23:11:03.530 and visible at once.
- Texts 293 (`74a8be00`) and 294 (`753dcfa8`): a client A/B for F-MW1 (below), created 23:27:45.589 and 23:27:49.524.
- Op `40440cd3`: a media send held on the phone before it left, so its POST never reached the server. After a restart it
  was removed from this phone: `POST /rora/main/actions/main_message/40440cd3…/cancel` → 200 `{state: "cancelled"}` at
  23:17:34.854 laptop. There is no message under it.
- Each message had exactly one server copy.
- The owner was asked at the start to keep the conversation closed on @rora's website during the window, as the
  coordinator instructed. Their confirmation, and how the website showed these messages, are still to come.

## 4. Client finding for the record (Android's to fix, prepared)

F-MW1: a text sent by a real tap showed two pending rows for about a second in C6. One was the pending row and one was
the journal's copy of the same submission. The server stored one copy (293 by script click: one row; 294 by real tap:
two rows). The fix is prepared locally for the next client batch and is not installed.
