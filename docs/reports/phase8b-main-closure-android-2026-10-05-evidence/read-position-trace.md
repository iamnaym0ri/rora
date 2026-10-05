# Read-position trace (helper 3, read-only), checkout afab5962

## Backend: where other participants' read positions leave the server

Main (shapeThreadSummary, backend-logic/roraArch/models/messagingModel.js:108-151):
  participants[] = { userId, lastReadAt, joinedAt, role }  (:134-139) for EVERY seat, incl. closed seats.
  Viewer-own fields beside it: closedAt (:132), viewerRole (:133), unreadCount (:149, own only).
  No dedicated viewer.lastReadAt field exists.
Routes carrying it (messagingService.js; thread passed through projectMainThreadForResponse :73-79, no stripping):
  GET /rora/main/messages/threads            getThreads :492-544  (listThreadsFromDb :153-253, all seats :182-185)
  GET /rora/main/messages/threads/:id         getThread :546-576  full, before AND since modes (getThreadFromDb :313-431; since :364-386)
  enrichThreadsWithUsers :299-350 derives counterpart (:317-346) and participantProfiles (:322-330) FROM participants[].userId
  createThread (dm :625-645, group :683-700): participants = [{userId}] only, no lastReadAt
Not carrying it: POST .../read answers {message} only (:1136-1167; model marker incl. changed stays server-side);
  GET /messages/unread-summary {direct, lookInto, total} (:451-490); group detail members (shapeGroupDetail :1381-1419: userId, role, username, name, pfp, joinedAt);
  Look Into thread (lookIntoService.js:874-883: thread = dm_threads row id/verse_type/is_group/title/updated_at) and summaries (:720-743: unreadCount own);
  realtime: doorbells content-free (realtimeArch/realtimeEmit.js:143-160); the one content frame is shapeThreadMessage (:105-126), message fields only;
  push display/eligibility: seat last_read_at read server-side only (pushArch/pushConversation.js:64-69, :158-168; pushEligibility.js:63-69).

In-Verse DMs (same exposure, separate code path):
  verseModel.js getDmThreadsByIds :779-837: members[] = { id, userId, versetype, profiledata, lastReadAt } (:812-823); other/others are members (:825-834)
  Routes: verseService.js getDmThreads (~8720, GET /verses/dm/threads), getMessages (~8485), createDmThread (~8840), getDmMessages thread (~8915),
          addDmGroupMembers (~9385) via normalizeVerseDmThread :5657-5674 (no stripping);
  overviewService.js:222-230 panel "verse.messaging.summary" returns raw getDmThreadsByIds rows;
  PERSISTED: tryUpdateDmCacheForUser :5840-5858 + refreshDmCachesForSubAccIds :5860+ write summarizeThreadsForCache (:5639-5655, members incl. lastReadAt)
             into every member subaccount's acc_settings.dm_threads, which the client reads back (dmThreadBlock.jsx:65,97-98).

Legal-bound (shared/legal/release.json): messagingService.js, verseService.js, verseModel.js, lookIntoService.js. NOT bound: messagingModel.js.

## Client consumers (rora-frontend/src, android, ios) — no consumer reads another participant's lastReadAt
- MessagesSection.jsx unread marker :1201-1223 from threads[].unreadCount (own, server-computed)          (a) unaffected
- MessagesSection.jsx read credit :1299-1316 reads res.data.changed only                                   (a) unaffected
- MessagesSection.jsx list unread zeroing :987-1006, :1309-1311 (unreadCount)                              (a) unaffected
- useMessagesUnread.js:36 /unread-summary (badge)                                                          (a) unaffected
- MessagesSection.jsx :1730-1736, :1983, :2071-2092, :3544-3630, :3918, :4139 counterpart; :1740, :3590 participantProfiles  (c) need identities, not read positions
- ThreadList.jsx :94, :119-125 counterpart                                                                 (c)
- ProfileSection.jsx :2233-2240 counterpart.id to find a DM                                               (c)
- ShareSheetModal.jsx :57 participants.length (group participantCount)                                   (c) breaks only if seats are removed, not if lastReadAt is
- MessagesSection.jsx :152-168 conversationMemory holds threads (in memory only, never stored)             (c)
- messageNormalize.js: unreadCount only (:355, :380, :402); no participant pass-through                    (c)
- roraRealtimeAdapter.js :108-143: INSERT {new: message}, UPDATE/RESYNC content-free                       (c)
- In-Verse DM UIs (AestheticPhoneMessages.jsx :234, :437, :466, :934; dmThreadBlock.jsx :65, :97, :146, :291, :374): other/others/members ids/profiledata only (c)
- Own channel read markers (verseNav.jsx :874-881, chatroomRailBlock.jsx :42-50, channelListBlock.jsx :50-63): the viewer's own Verse channel reads — different data, unaffected
- Native android/ios: no reference to participants or read positions.
No read-receipt / "Seen" UI exists for Main DMs, groups, Look Into or in-Verse DMs (also stated server-side: messagingModel.js:1004-1006 "no client renders another seat's read mark").
