# Release 2.2.19c: three UI fixes, the saved-post share, and a working Enter in DMs (laptop, 15 Nov 2026)

**Owner, 15 Nov 2026:**
- "This doesnt even classify as a whole pass, so i want u to implement the changes then give me a small message to have the imac do the same".
- "if this work needs a server brief then so be it but i dont want a new 2.2.20 work".

**Base:** `origin/main` `d42bdb78` (= `release/2.2.19b` + its freeze record and receipt). **Branch:** `laptop/2219c-client`.

## What changed

| # | Owner's item | Status | What changed |
|---|---|---|---|
| 1 | DMs: "the Username/Displayname and the message content are too close … a good gap thats nott too big nor small" | Fixed | On phones the words sat 2px under the name row. The row now keeps 4px below it, so the words sit 6px under the name and a shared card 4px further down. A grouped follow-up message, which shows no name row, is unchanged. `main.css` (phone thread rules). |
| 2 | Verse preview: the stats container's "darkness styling … replace it with blur styling of the same strength as the rest of the preview page … the .1 white border 1px and sliglightly increase the padding" | Fixed | The hero's stats pill drops its `rgba(0,0,0,.72)` fill for the phone preview's one glass strength: the page's own rule puts every glass surface there on `blur(11px)`, and the pill joins that rule. It has a 1px `rgba(255,255,255,.1)` edge, and its padding goes from `0 12px` to `2px 14px`. Phone preview only; the desktop has its own rule. `main.css`. |
| 3 | Discord: "the green dot and connected word are misagligned on the y axis, center them both" | Fixed | **Two causes, measured on the A16 on a friend's Discord card.** (a) The activity card gives every span a 4px top margin (`.main-profile-activity-card span`), which pushed the dot 2px below the word's centre: the pill's own spans now take none. (b) The word's line box carried the font's ascender and descender room: the word is its own element trimmed to its capitals (`text-box: trim-both cap alphabetic`, with a fallback), as the Aesthetic banner tag in 2.2.19, with 3px of padding so the pill keeps its 20.8px. The pill, the dot and the capitals now share one centre (414.48px each). `ConnectorActivityCard.jsx`, `main.css`. |
| 4 | "why i cant share saved posts in the saved section of someone elses porfile … check both internal (the failing one) and external shares" | Fixed (server half); external for the server to confirm | §1. |
| 5 | DM post cards: "make the enter button actually work, it should deep link to the verse in question … should be the same for other verses" | Done | §2. |

## 1. Sharing a post from someone else's Saved

**Found on the A16** (read-only: a friend's profile › Saved › a post › Share, closed without sending):
- The sheet asks for post **3529** (`GET /rora/main/feed/posts/3529/packet` → 200, `access: member`), and its friend list loads (200). The app's id and type are right.
- The sheet's own record still holds the owner's three earlier attempts on this post: each **failed, 404, no error code**, `contentType: verse_post` (the axios code `ERR_BAD_REQUEST`). Every row reads "This share was not sent. Access or delivery was refused."

**Cause (server):** `shareContent` (`feedInteractionService.js`) checks, for a post with a `verse_id`:
1. the sender can read the post (`accessiblePostReference`, the same rule that put it in that Saved list);
2. then `getAccessibleVerseForShare(verse_id, sender)`. That is the profile library's rule for a person's *own* Verses, and it returns null for every **predefined** Verse (`is_predefined === true`).

So any post that carries the Aesthetic Verse's `verse_id` answers 404 "Content not found". It shows up "on someone else's profile" because that's where such posts are met. A post shared successfully from the same phone the same evening (the owner's own @rora post) most likely carries no `verse_id`, so that check never ran. The server is to confirm this read-only.

**Fix** (server file, written here for the server to review and deploy):
- A predefined Verse needs no further rule; the sender's right to read the post was decided in step 1.
- A self-made Verse still goes through `getAccessibleVerseForShare`.
- **Tests:** `backend-logic/tests/release2219cPredefinedVerseShare.test.mjs`, 4 cases on `feedBatch3Share`'s harness. The predefined case **fails without the fix**. The share suites pass 68/68 (`feedBatch3Share`, `mainBatch5ShareSend`, `mainBatch5ShareSendBoundary`, `mainBatch5R3ShareIdentity`, and the new file) with CI's fixture environment.

**Outside Rora (external):**
- **Not tested on the phone:** Copy link creates a share link and writes the phone's clipboard.
- **The path:** `shareArch/shareService.js` resolves a `verse-post` from the post itself (`isVersePostShareable`: public, not archived) and its anonymous read (`accessiblePostReference(id, null)`). The public web preview also requires `requirePublicPreviewVerse` (`loadVerseCard(verseId, null)`: public, active, released).
- **For the server, read-only on live data:** does `resolveShareTarget('verse-post', 3529)` succeed, with and without `publicPreview`? If the predefined Verse is refused there too, the same reasoning applies.

## 2. Enter in a DM's shared post
**Before:** the card renders the joined-feed post inside an `inert` wrapper, so its stats and Enter were static, and any tap opened the post.

**Now:**
- **The card stays static.** Its stats and its ⋮ still do nothing in a DM, and a tap elsewhere still opens the post.
- **A tap inside its Enter enters:**
  - The card's tap point is checked against the Enter button's box.
  - Both kinds of Enter carry `data-post-enter`: the media tile's and the recipe cards' (`RecipeActions`: Reader, Showcase, Collection Atlas, Discovery Loop). So it's the same for every Verse.
  - A visually hidden Enter serves keyboards and screen readers.
- **A member** lands on the post: the packet's `enterVerseUrl`, else the message's canonical one, and only ever a safe in-app `/verse/` path.
  - **The server's own shape has no surface** (`/verse/aesthetics?focusPostId=4930`). The first build's pattern required one, which the A16 caught.
  - **The Verse's way out returns to the conversation itself:** its thread and reading place, through the Messages screen's `rememberConversationReturn`, as the post dialog's Enter already does. The bare address came back to the list, which the A16 also caught.
- **A reader who may join** (`access: joinable`, a validated `previewPath`) goes to the Verse's preview with the post in that page's own navigation state (`pendingPostEntry`):
  - Join, or Enter, there lands on the post. It does so only for that Verse (its slug must match), then Back returns to the conversation.
  - Leaving the preview drops the state, and that is the cancel.
  - The conversation is remembered for Back only when the post is entered, so leaving leaves nothing behind.
- **Anything else** (invite-only, no Verse path) opens the post, which explains itself.
- **Files:**
  - `SharedFeedPost.jsx`;
  - `messages/lib/sharedPostEnter.js` (new, pure);
  - `VersePreviewPage.jsx` (`enterVerse`);
  - `JoinedVerseMediaTile.jsx`, `RecipePacketCards.jsx` (the `data-post-enter` marks only).
- **Tests:** `src/platform/sharedPostEnter2219c.test.mjs`, 10. It covers the pure rules (including the server's real path shape) and the real callbacks through `cpSourceHarness`:
  - the card's `enter`: member with the conversation return, joinable, without a return, and none;
  - the tap test;
  - the preview's `enterVerse` (the kept post, another Verse, none).

## Checks
- **Frontend:**
  - `npm run test:mobile`: 740 tests, 736 pass, 0 fail, 4 skipped;
  - `tests/contracts/sweep225Tracker.test.mjs` 43/43;
  - the iMac's 2.2.19 unit tests 32/32;
  - ESLint clean on every changed file.
- **Backend:** above. None of the changed files is legally bound.
- **A16:** see below.

## Rules kept
- Nothing was sent, liked, saved, followed or joined. The friend's Saved post and its share sheet were opened and closed.
- The in-page request observer recorded shapes, ids and status codes only, and went with the next app restart.

## A16 receipt (test builds, 15 Nov 2026)
- **Builds:** from the branch as 2.2.19 (2219), with the release profile and `-SkipFreezeCheck` (a branch differs from the freeze record by design).
  - Four in-place installs; the first-install date (2026-10-01 13:54:26) was kept each time.
  - Testing found three things, all fixed on the branch: the Verse path shape, the conversation return and the pill margin.
  - **Final:** tree `c758b564`, bundle `index-BSwSfwnY.js`, APK SHA-256 `56AC9AF48FD68616F4AB4295E7473E6FE7568E4A240090C09B1C515D34C21075`.
- **Checks** (test account, live 2.2.19b API, read-only):
  - **1. DM gap:** the name row's `margin-bottom` is 4px, and the measured gap from the name row to the message text is **6px** (was 2px).
  - **2. Preview pill:** the phone preview's stats pill computes to fill `rgba(0,0,0,0)`, `backdrop-filter: blur(11px)`, border `1px rgba(255,255,255,.1)` (drawn at the screen's 2 device pixels) and padding `2px 14px`. The hero image shows through it.
  - **3. Discord pill** (a friend's connected Discord card): the pill, the dot and the word centre at **414.48px** each, the pill is 20.77px high and both spans have 0 margin. `text-box` is supported and applied.
  - **5. Enter:**
    - A tap on Enter on a member's shared Aesthetic post in a DM lands on `/verse/aesthetics/feed/item?postId=4930`.
    - Back goes to the Verse's feed: the owner's rule, Back never leaves a Verse.
    - **Exit Aesthetic verse returns to that DM thread**, not the list.
    - A tap elsewhere on the card still opens the post overlay; it closed with no stray `[inert]`. The two remaining `[inert]` are the DM cards' own static content.
  - **4. Share:** the server half deploys with the release. The A16's record of the owner's three refused attempts is in §1.
- **Left as found:** on the friend's DM thread, with no sheets open. Lock released.
- **Nothing was sent, liked, saved, followed or joined.** One read-only user search ("appleAcc") opened the friend's profile. The conversation-details sheet was opened and closed without touching its actions.
