# Messages deep links, forwarding, actions, and groups

Date: 2026-08-26  
Status: implemented and verified

## Scope

This pass audited the complete Main Messages path for internally shared content, exact Verse re-entry, message forwarding, hover actions, and group conversations. It also checked the recipient-side privacy boundary instead of treating a share payload as permission to read the source.

## Findings before the change

- Joined-feed packets already carried an exact `enterVerseUrl`, but the share sheet discarded it. Messages reconstructed `/verse/<template>/feed?focusPostId=...`, which lost self-Verse instance slugs and the Reader/Showcase `work` coordinate.
- The Verse runtime's `SHARE_POST` target only stored a template-level `verseType` and post id. It did not retain `verseId`, slug, recipe key, default surface, or exact re-entry path.
- Showcase Work sharing copied a public link directly and never opened the internal destination picker.
- Internal sharing could only select one friend. Existing group threads were not destinations.
- Internal content shares inserted a message but did not ring the Messages unread signal.
- There was no forward endpoint. Copying attachment URLs client-side would also have made forwarded attachments break if the original message were deleted.
- Message edit/delete controls were inline in the metadata row instead of a hover action menu.
- Group send/read authority was membership-scoped, but the response exposed only one counterpart. As a result, every non-self group message could render with the group/counterpart identity instead of its real sender.
- The group UI required two selected friends, while the backend accepted the creator plus one member. The backend also did not re-prove that supplied group members were available friends or unblocked.
- Opening a DM thread could bypass the block/DM-opening policy that the send-without-thread path enforced.

## Fixed

### Exact shared-content deep links

- Share payloads now retain `enterVerseUrl` plus instance identity: Verse id, slug, template key, recipe key, default surface, and post id.
- The backend derives the canonical internal route from the authoritative active Verse row whenever possible; it does not use a client recipe key as authority.
- Reader and Showcase Works use `?work=<id>`.
- Collection Atlas, Discovery Loop, Aesthetic, and generic post-backed recipes use `?focusPostId=<id>`.
- Messages prefers the stored exact internal path and only reconstructs a route for legacy share envelopes.
- Shared Verse cards continue to open the Verse preview route, as distinct from shared content inside a Verse.
- Instance membership detection now recognizes numeric Verse ids, avoiding a false “join template Verse” action for self-Verse content. The actual Verse runtime remains the final access gate.

### Active recipe content envelopes

- Server-side share projection uses the joined-feed recipe registry and safe recipe metadata projector.
- Reader Work, Showcase Work (including medium/year/Series), Collection Atlas entry, Discovery Loop signal, Aesthetic post, and future generic post-backed recipe data remain renderable.
- Showcase Work sharing now opens the shared destination sheet while preserving the server-produced external link.
- Showcase Resource-owned cover images receive the authenticated work-image route in message cards.
- Archived Reader content and content belonging to inactive/archived Verse instances are rejected by the internal share endpoint.

### Privacy and authorization

- A direct content send is still friend-only.
- A group content send requires membership in the exact target group thread.
- A share never grants Verse access. Every destination member must independently pass the current Verse access check before a Verse/content card is written.
- Account-private Verse posts additionally re-check the same instance-scoped mutual-follow rule for the sender and every recipient. A guessed post id therefore cannot use Messages as a preview leak.
- Forwarding proves source-thread membership and destination group membership (or a current available friendship for direct forwarding).
- Direct thread creation now applies block and DM-opening policy before creating the thread. Existing DM sends re-check blocks.

### Destination picker and forwarding

- The shared modal now lists existing group conversations alongside friends.
- Content can be sent to either a direct friend or a group without changing the existing direct-share contract.
- Added authenticated, validated, rate-limited `POST /rora/main/messages/forward`.
- Text, GIF/external attachments, uploaded attachments, and `shared_content` envelopes can be forwarded.
- Rora-owned Supabase/local attachments are cloned into the forwarding sender's destination scope. Deleting the original message no longer breaks the forwarded copy.
- Partial clone/write failures clean up any newly cloned owned objects.
- Forwarded shared official content retains its verified metadata and exact Verse path rather than being flattened into plain text.
- Content shares and forwards fan out the existing content-free Messages unread signal to all other destination participants.

### Message actions

- Main DM/group messages and Look Into messages now expose an ellipsis at the opposite edge of the row (left for self, right for others).
- The control appears on hover/focus and remains discoverable on touch devices.
- The menu contains the actions applicable to that message: Reply, Forward (Main messages), Edit, and sender-owned Unsend/Delete with inline confirmation.
- Menus close on outside press or Escape.
- Existing server-side ownership rules remain authoritative: only sender-owned text can be edited; attachment/shared-content messages are delete-only.

### Group conversations

- Backend and UI now agree: a group is the creator plus at least two selected friends.
- Group member ids are deduplicated, capped, friend-validated, and block-filtered.
- A failed participant insert cleans up the just-created thread rather than leaving an inaccessible orphan.
- Thread responses add `participantProfiles` without changing the existing participant/counterpart fields.
- Group message rows resolve the actual sender name, handle, and avatar from `senderId`.
- Group sends, reads, unread counts, realtime refresh, and unread fan-out continue to use exact thread membership.

## Partially fixed

None for Rora Main direct/group messaging and internally shared content.

## Deferred

- Forward is intentionally not offered for Verse-native Look Into channel attachments. Those descriptors use Verse-scoped protected attachment access and cannot safely be copied into a Main DM without a separate cross-surface Resource transfer contract. Look Into still receives the requested hover ellipsis and its existing authorized Reply/Edit/Delete operations. Main DM/group text, attachments, GIFs, and official shared content are fully forwardable.
- There is no separate per-viewer “hide this received message only for me” store. The Discord-style destructive action implemented here is sender-owned Unsend/Delete for everyone; adding per-user hiding would be a different persistence and retention contract.

## Audit mismatches

- Focused lint is clean for the changed Messages/share surfaces. `FeedSection.jsx` still has four pre-existing unused share-helper variables outside this change, so it was not included in the clean focused lint set.
- Vite retains the existing large-chunk advisory; the production build succeeds.

## Verification

Passed:

- `node tests/messageInternalSharing.contract.mjs` — 18/18
- `node rora-frontend/src/main/messages/lib/__tests__/sharedContentNavigation.contract.mjs` — 5/5
- `node tests/recipeMessageCrud.pgproof.mjs` — 4/4 live PostgreSQL ownership/RPC proof
- `node tests/messageSignalRealtime.pgproof.mjs` — 8/8 live realtime/recipient isolation checks
- focused ESLint for ShareSheet, Messages, message action/native cards, navigation helper, normalization, and Showcase sharing — 0 warnings/errors
- `npm run check:syntax` in `backend-logic`
- `npm run build` in `rora-frontend` — Vite production build passed; prebuild Command Panel suites passed 18/18 and 9400/9400
- `git diff --check` on the implementation surfaces

No database schema change or production data mutation was required for this pass.
