# Platform CRUD coverage implementation — 2026-08-26

> Follow-up: the provable Main-media backfill, mounted shared Aesthetic comment
> renderer, and Overview action audit were completed later the same day. See
> `docs/reports/overview-actions-crud-closure-2026-08-26.md`. The historical
> residual notes below describe the boundary before that follow-up pass.

## Outcome

This pass implemented the highest-risk missing author CRUD first, then closed the principal medium/low recipe gaps. Authored messages, comments, posts/works, resources, boards, Prompt answers, Hearth traces, and Hearth drops now have an owner-scoped removal path. Text-bearing messages, comments, works, Prompt answers, note traces, and Hearth drops have edit paths with an `edited` marker on their primary renderers.

All mutations are fenced by the authenticated user plus the exact Verse/thread/post/work/member-seat identity. Host moderation (`hide`) remains separate from author removal (`delete`/`unsend`).

The earlier Verse Hub carousel and native Verse visual-settings work is documented separately in:

- `docs/reports/verse-hub-carousel-native-design-settings-2026-08-26.md`
- `docs/reports/recipe-message-work-crud-2026-08-26.md`

## Fixed

### Main direct messages and Look Into

- Main DMs now support text edit and author unsend for text, attachments, images, video, GIF references, and shared post/board message payloads.
- Main message projections and realtime subscriptions carry `editedAt`; update/delete events cause the open thread to reconcile.
- Look Into now delegates author edit/delete to the correct transport:
  - Main channel conversation;
  - Reader discussion;
  - Showcase discussion;
  - legacy Verse direct thread.
- New managed uploads record trusted provider/bucket/object-key provenance. Unsend removes only a trusted owned object; it never guesses a storage key from a URL.

Primary implementation files:

- `backend-logic/roraArch/models/messagingModel.js`
- `backend-logic/roraArch/services/messagingService.js`
- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/schemas/mainMessageMutationSchema.js`
- `rora-frontend/src/main/messages/MessagesSection.jsx`
- `rora-frontend/src/main/messages/components/LookIntoNativeConversation.jsx`
- `rora-frontend/src/main/messages/lib/lookIntoCommunication.js`
- `rora-frontend/src/main/messages/lib/realtimeAdapter.js`

### Verse messages and Channel Hub messages

- Direct and room/channel message mutations use the existing recipe-aware lane proof plus exact sender proof.
- Text messages can be edited and show `(edited)`.
- Any author message can be removed, including attachments and externally referenced GIFs.
- New Verse DM/channel uploads persist trusted storage provenance and delete the managed object on successful message deletion.
- Channel Hub stage projection carries exact `isOwn` and `editedAt` state into Switchboard renderers.

### Shared comment CRUD

The shared `rora_comments` ownership mutation is reused across surfaces instead of introducing recipe-specific ownership policy.

Fixed renderers and adapters:

- Main Feed nested comments/replies;
- Main Profile post comments/replies;
- generic Verse/Aesthetic comments on phone and desktop/tablet Post Focus;
- Profile Verse library comments/replies;
- Reader Work discussion;
- Showcase Work discussion;
- Look Into Reader/Showcase discussions.

Text edits are re-moderated and append an `edited` marker. Root deletion removes its replies and reconciles the stored root comment count. UI controls render only when the current actor matches the comment author; the backend independently re-proves ownership.

Primary implementation files:

- `backend-logic/shared/commentMutationModel.js`
- `backend-logic/roraArch/schemas/commentMutationSchema.js`
- `backend-logic/roraArch/services/mainContentService.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/recipes/readerRuntimeService.js`
- `backend-logic/verseArch/recipes/showcaseRuntimeService.js`
- `rora-frontend/src/main/sections/FeedSection.jsx`
- `rora-frontend/src/main/sections/ProfileSection.jsx`
- `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx`
- `rora-frontend/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx`

### Posts, Reader Works, and Showcase Works

- Generic Verse posts now have an exact owner/user/subaccount/type/Verse hard-delete boundary.
- Aesthetic Post Focus exposes a compact permanent-remove confirmation beside the existing Edit action on phone, tablet, and desktop.
- Deletion removes dependent save/feature/job state through the database boundary and cleans trusted post media.
- Reader and Showcase Work edit/delete remain on their typed recipe routes; generic post deletion deliberately rejects these recipes.
- Work updates use their recipe concurrency/version contract. Work deletion releases associated managed media and uses recipe-native confirmation UI.

### Boards and resources

- Board cover replacement, cover clearing, and board deletion now clean the previous trusted cover object.
- Resource deletion now:
  - removes every placement link;
  - deletes managed stored bytes;
  - redacts title, description, URL, storage pointer, filename, checksum, and media metadata;
  - retains only a soft-deleted/redacted audit row;
  - reports `cleanup_retry_required` rather than claiming success if object deletion fails.
- The command confirmation copy and resource contracts were updated to match the new behavior.

### Prompt Engine and Hearth member contributions

- Prompt answers already used one-response-per-member upsert for edit; they now also have exact author deletion and an inline remove confirmation.
- Prompt answer streams display `(edited)`.
- Presence traces now support:
  - edit for a text-bearing trace;
  - removal of any trace by its author;
  - `editedAt` projection and marker.
- Hearth drops now support:
  - edit for note/link label/URL content;
  - author removal;
  - `editedAt` projection and marker.
- Host pin/hide controls remain available independently from member edit/remove controls.

Primary implementation files:

- `backend-logic/verseArch/promptEngine/promptEngineModel.js`
- `backend-logic/verseArch/promptEngine/promptEngineService.js`
- `backend-logic/verseArch/presenceTrace/presenceTraceModel.js`
- `backend-logic/verseArch/presenceTrace/presenceTraceService.js`
- `backend-logic/verseArch/hearthGA/hearthGAModel.js`
- `backend-logic/verseArch/hearthGA/hearthGAService.js`
- `backend-logic/verseArch/hearthCore/hearthCoreRoutes.js`
- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx`
- `rora-frontend/src/blocks/features/usePromptEngine.js`
- `rora-frontend/src/blocks/features/useHearthCore.js`

### Reversible relationship operations

Likes/reactions, saves/bookmarks, follows, membership joins/leaves, and similar relationship rows already use toggle/remove/revoke operations. These were audited as reversible operations rather than content records requiring a second delete implementation.

## Production database changes

Per the repository instruction for small/medium Supabase changes, these were applied directly to production using `backend-logic/.env`; no new migration file was created.

- `main_messages.edited_at`
- sealed service-role-only `mutate_owned_main_message_v1(...)`
- `rora_comments.edited_at`
- sealed service-role-only `mutate_owned_rora_comment_v1(...)`
- `profile_verse_comments.edited_at`
- sealed service-role-only `mutate_owned_profile_verse_comment_v1(...)`
- sealed service-role-only `delete_owned_verse_post_v1(...)`
- `dm_messages.media_storage_provider`
- `dm_messages.media_storage_bucket`
- `dm_messages.media_storage_object_key`
- `verse_chat_messages.media_storage_provider`
- `verse_chat_messages.media_storage_bucket`
- `verse_chat_messages.media_storage_object_key`
- `verse_presence_traces.edited_at`
- `verse_hearth_drops.edited_at`

RPC execution remains unavailable to `anon` and `authenticated`; the backend service role is the only direct RPC caller. Service code still performs request validation, access proof, and ownership proof before invoking a mutation.

## Live transactional proofs

All proof rows were created inside transactions and rolled back.

- Main message proof:
  - cross-user edit/delete denied;
  - own edit stamped;
  - own delete succeeded;
  - reply reference scrubbed.
- Shared comment proof:
  - cross-user mutation denied;
  - edit stamped;
  - root and reply cascade removed;
  - count reconciled.
- Generic Verse post proof:
  - cross-user delete denied;
  - exact owner delete succeeded;
  - source row removed.
- Prompt/Hearth proof:
  - trace cross-edit/delete denied and own edit/delete succeeded;
  - drop cross-edit/delete denied and own edit/delete succeeded;
  - Prompt answer cross-delete denied and own delete succeeded.

## Verification

Passed:

- backend syntax checks for every changed Main/Verse CRUD model, service, controller, route, schema, and policy file;
- `npm --prefix backend-logic run check:syntax`;
- Recipe content CRUD contract: `7/7`;
- Recipe message PostgreSQL proof: `4/4`;
- Verse Resources contract: `130/130`;
- Command Panel Phase 4 contract: `18/18`;
- Reader discussion projection (Vitest): `9/9`;
- Showcase discussion adapter: `14/14`;
- Showcase discussion authority PostgreSQL proof: `18/18`;
- frontend production build: `2429` modules transformed successfully;
- frontend prebuild Command Panel operations: `18/18`;
- Command Panel freeze: `9400/9400`;
- `git diff --check`.

Focused ESLint did not fully pass because `FeedSection.jsx` already contains four unrelated unused share-flow variables (`shareTargetsError`, `sharingFriendId`, `loadShareTargets`, `sharePacketToFriend`). It also reports two existing hook-dependency warnings in `grunge/postFocusBlock.jsx`. The production build passes; these unrelated lint items were not modified as part of CRUD.

## Partially fixed

### Legacy media without trusted storage provenance

New uploads are fully cleanable. A legacy message/post whose row contains only a public URL is removed from every user-visible surface, but its old object is not guessed and deleted. Guessing a key from an arbitrary URL could delete another user's object. A future storage inventory/backfill can attach trusted provider/bucket/key provenance to eligible legacy rows.

### Externally hosted GIFs and links

Unsend/delete removes the Rora message, post, or drop reference. Rora cannot delete bytes hosted by a third-party GIF/CDN provider and does not claim that it did.

### Legacy duplicate comment renderers

The canonical Main Feed/Profile and Aesthetic phone/desktop/tablet focus renderers now expose CRUD. Backend ownership CRUD applies to all callers. Any retired or still-mounted recipe-era duplicate that renders a comment independently but does not route through these canonical components may remain read/reply-only until it is retired or moved to the shared comment control.

## Deferred

### Lifecycle/configuration records

Verse, room, channel, host Prompt, cadence, and similar configuration objects keep their existing archive/close/revoke lifecycle rather than hard deletion. Permanent deletion here can cascade through memberships, responses, pins, schedules, moderation history, and audit history; changing that is a separate lifecycle/product decision. Member-authored Prompt responses are deletable in this pass.

### Legacy storage backfill

No automated provenance backfill was attempted. It needs an inventory procedure that proves object ownership before writing cleanup keys.

## Audit mismatches corrected

- The previous resource contract explicitly asserted that delete retained stored bytes and placement links. That contradicted the requested platform deletion semantics and was changed to byte/link deletion plus redacted audit tombstone.
- Host `hide` was previously the only control visible for Hearth drops/traces. Author removal is now distinct; moderation hiding remains available to hosts.
- Prompt answers were described as CRUD in comments but exposed only create/read/update/reaction. Author delete is now implemented.
- Generic Verse post update existed without a matching exact-owner delete UI. The backend delete boundary and principal Aesthetic renderers now match.
