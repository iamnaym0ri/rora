# Main posts on profiles — implementation report (helper/main-posts, 2026-10-05)

Coordinator's settled decision: a **Main posts** entry in the profile actions opens a profile-scoped list/detail surface, so an author's Main posts are reachable after publishing. Branch `helper/main-posts`, based on `android/phase8b-device-testing` @ 32b75fb0. Frontend only; the server was read, not changed.

## Status

| Item | Status |
|---|---|
| Durable access to one's own Main posts, with their review state and confirmed Delete | **Fixed** (built; device check pending) |
| Another member's posts: only what the viewer may see, with honest empty/restricted states | **Fixed** (built; device check pending) |
| Phone entry (Profile actions sheet) and desktop/tablet entry (corner menu, own/friend/other) | **Fixed** |
| Like; comment count | **Fixed** |
| Reading and writing comments inside the surface | **Deferred** (see below) |
| Who a post is for (Public/Friends/Only you) | **Audit mismatch**: the API does not send it |
| Canonical detail destination `/profile/<user>?post=<id>` | **Deferred**: recorded; not wired |
| Share, Edit | **Not added**: Share would be a new entry point (recorded below); Main has no edit route |

## What was reused, and why

No existing working equivalent: profiles render only the Verse library (`profile_verse_library_v1`, mainController.js 693/2339), the old profile timeline is dead code (`isPostsMode = false`), and the Feed shows joined-Verse packets only. Built from the app's primitives:

- `MobileBottomSheet` (phone): swipe-down/Back close, modal focus, Reduce Motion. `MainSurfaceModal` portalled to `.main-shell-root` (wider screens), as ProfileVerseLibrary does.
- `MainPostDeleteConfirm` and `contracts/mainPostDelete.js` (a8bda457): confirm first, inline error with Try again, the post leaves only on 200 or 404.
- `ProtectedImage` / `ProtectedVideo` for every picture, video and avatar. The URLs are the server's projected media URLs; no storage URL is built. `normalizeAvatarSource` gives the black default avatar.
- `MentionRichText`, `LoadingState`, `main-empty-state`, `useDismissLayer`, `trackSidewaysSwipe`, `useUserModeration().openReport` (subject `post`, origin `main`, as the Feed files it), `findReportReason`, and `editOutcome.js`'s held-post wording.

## Files

- `rora-frontend/src/main/profile/mainPostsList.js` (new, pure): the query, page merge and dedupe by id, cursor continuation, the row-to-view state, permissions (delete/like/report), copy, error wording, and an own-posts-only memory.
- `rora-frontend/src/main/profile/ProfileMainPosts.jsx` (new): the surface.
- `rora-frontend/src/main/profile/profileMainPosts.css` (new): theme tokens only, with a Reduce Motion guard. main.css is untouched.
- `rora-frontend/src/main/sections/ProfileSection.jsx` (+73 lines, not legal-bound): state, entry points, reset on profile change, render.
- `rora-frontend/src/main/contracts/mainPostsList.test.mjs` (new): 18 tests.

## API usage (all existing, deployed)

- `GET /rora/main/content/list?authorUserId=<profile id>&limit=20[&before=<nextCursor>]`. It runs on every open. The request is never sent without a positive author id: the server reads an unparseable `authorUserId` as *no filter* and lists everyone's posts.
- `GET /rora/main/content/:id` refetches a post a refresh dropped from the list, and serves `initialPostId`.
- `POST /rora/main/content/:id/like`. The UI waits for the server's `{ liked, likeCount }`; there is no optimistic flip.
- `DELETE /rora/main/content/:id`, through MainPostDeleteConfirm.

## How each state renders

| Server marker (`_moderation.viewerVisibility` / placeholder) | Author (own profile) | Others |
|---|---|---|
| `full` | Post: text, media, likes, comment count, **Delete** | Post: like, comment count, **Report** in the post view |
| `under_review_notice` (held/quarantined) | Chip **In review** + "Only you can see it until it's checked."; openable; Delete; no like | never received |
| `own_content` (soft-hidden) | Chip **Hidden** + "Only you can see it."; Delete | never received |
| `removed_notice` | Chip **Removed** + "Rora removed this post. Only you can see this notice. Reason: …"; **no body** (see mismatch 2); Delete | — |
| `stripped` | — | Notice row "Removed · This post was removed." (no author, not openable) |
| access placeholder `restricted` | "Unavailable" + reason ("It's marked for adults." / "Rora has restricted this post."); **Delete** (the list is that author's) | "Unavailable" + "It's marked for adults." / "It goes against Rora's rules." / "It couldn't be checked just now." |
| `sensitive: true` | "Sensitive content · Show post" cover before the body | same |
| unknown marker | treated as Unavailable, never as visible | same |

Empty states: own profile, "You haven't posted on Main yet."; a friend, "No Main posts to show."; anyone else, the same plus "Posts shared with friends only show to their friends." The last line is said whether or not such posts exist.

Entry is not offered to guests (the route needs a session) or on a limited private profile. The server's list does not apply profile privacy, so a private member's *public* posts would otherwise appear through a side door while their profile says "Become friends to view Main content". That is a coordinator call; the client keeps the profile's gate.

Behaviour: one's own list shows from memory at once and refreshes quietly; a failed refresh says so in place with Try again. Anyone else's list always loads fresh, following ProfileSection's ownProfileMemory rule. Older pages load as the end comes into view, and the button there can also be tapped. A post opens inside the surface. Android Back or Escape or a swipe right returns to the list, which keeps its scroll position and focus; the next Back closes the surface. Delete in the post view returns to the list.

## Audit mismatches and server notes (not changed; backend-logic is server-owned)

1. `MainContentRow` has no `visibility`, so the author cannot be shown Public/Friends/Only you. The client already maps `row.visibility` when present (`followers` reads as Friends). The server fix is one line in `toMainContentRow`: `visibility: mainPostVisibility(row.visibility)`, ideally for the author only.
2. `readFilter.redactContent` replaces `caption`/`text_content` but leaves `textContent` (camelCase), so a removed tweet's text still reaches its author. The client does not show it.
3. `readFilter.stripContent` drops `cursor`, and `listContent` takes `nextCursor` from the last row. A page ending in a removed post, as a non-author receives it, therefore answers `hasMore: true, nextCursor: null`. The client continues from the last cursor on the page and stops rather than looping.
4. `annotateItem` falls back to `item.user_id` for ownership, and MainContentRow has `author.userId` instead. This is harmless today because moderation rows carry `owner_user_id`, but it is fragile.

## Recorded, not built

- **Canonical destination.** Every Main-post deep link lands on `/profile/<user>?post=<id>`: ShareLandingPage for `/s/post/<id>`, MessagesSection.deepLinkToMainPost (posts only; tweets get no `?post=`), and the dead ProfileSection.openFriendPost. Inbox Main events send a profile focus intent instead. ProfileSection's `?post=` effect (~line 2984) only searches the legacy timeline, so on a Verse library profile all of these open the profile with nothing focused. The surface already accepts `initialPostId`; wiring `?post=` to `setMainPosts({ open: true, postId })` is a one-effect follow-up. The inbox intent is riskier: Verse-post likes reach the same generic content branch with `route: "post"`.
- **Share.** ShareSheetModal type `post` exists (public link only for public posts; DM share with `navTarget {surface:"profile", profileUserId, postId}`), and its profile entry died with the timeline. It was not re-added.
- **Edit.** No Main edit route exists (no PATCH `/content/:id`); not offered.
- **Comments.** The count is shown. A reusable comment component does not exist: the Feed and SavedContentFocusOverlay embed theirs, with toasts. Adding one means the `useReliableAction('main_comment')` + `useDurableDraft` + `RecoveryActions` pattern in the post view.
- **"Delete posts".** The legacy selection mode is untouched. It is shown only for non-library profiles, so it never shows in practice.

## Verification

- `node --test src/main/contracts/mainPostsList.test.mjs`: 18/18.
- `npm run -s test:account-state`: 168/168 (150 baseline + 18).
- `npm run -s test:mobile`: 155 pass, 1 skipped (baseline).
- ESLint on the changed files: 0 errors. The one warning (ProfileSection.jsx:1231, profileStreamGeometryRef) is in the base file at line 1227.
- `vite build` to a scratch directory: built.
- Legal integrity: `306 ok`; no bound file changed.
- **Not verified:** any render in a browser or on a phone. No visual or device check was made. Visual, Reduce Motion and TalkBack checks are for the lead's device pass.

## Device recipe (lead)

Network calls appear in the server log, or with a Chrome inspect/WebView proxy.

1. **Own post after restart.** Publish a Main tweet, then Done. Force-stop the app and reopen it. Go to own profile → ⋯ (More profile actions) → **Main posts**. Expect `GET /rora/main/content/list?authorUserId=<you>&limit=20` and the tweet at the top with your name and a relative time. Close and reopen: the list shows at once, with no "Loading posts", while the same GET runs.
2. **Held post.** Publish text the gate holds, such that the composer says "Your post is in review". In Main posts it shows the chip **In review** and "Only you can see it until it's checked.", with no heart. On a second account (a friend), that post is absent from your Main posts.
3. **Delete.** Tap **Delete** on a post card, or open the post and tap Delete. The sheet "Delete this post?" appears; "Keep it" closes it. Tap Delete and see "Deleting…"; expect `DELETE /rora/main/content/<id>`. The card leaves only after the 200. Offline, the post stays and the sheet says "It wasn't deleted. Check your connection and try again." with **Try again**.
4. **Friends-only post.** Publish with audience Friends, then mark the two accounts as mutual friends. The friend opens your profile → ⋯ → **Main posts** and sees the post with heart and count, and **Report** in the post view.
5. **Non-friend.** A non-friend account opens the same list. The friends-only post is absent. If no public posts exist, the list reads "No Main posts to show." and "Posts shared with friends only show to their friends."
6. **Empty.** A new account with no Main posts opens own profile → ⋯ → Main posts and sees "You haven't posted on Main yet."
7. **Gestures.** Open a post. Android Back, and a swipe right, each return to the list at the same scroll position. The next Back closes the sheet. Swiping the sheet down closes it from either view.
8. **Desktop/tablet.** The profile corner ⋯ shows **Main posts** (own: next to Edit profile; others: first). It opens a centred modal; Escape in a post returns to the list.
