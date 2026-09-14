# Message send and guard functions — review record

**Date:** 13–14 September 2026. **Source:** `pg_get_functiondef` of every function that is a trigger on `dm_messages`, `verse_chat_messages`, `main_messages`, `dm_threads`, `verse_activity_events`, `dm_members` or `main_message_participants`, and every public function whose body names those tables or their preview columns — read from the production database, line by line. **Result:** 30 functions. None of them makes a decision from the words of a message. Five return or store a body without inspecting it, one derived a preview from it, and six compare whole rows, which is where encryption needed care.

Columns: **M** membership or ownership, **B** blocking, **L** lifecycle (deletion window, archived Verse, closed thread, cleanup), **V** content validation, **S** size, **I** idempotency, **T** single-transaction atomicity. "Body" says exactly what the function does with message text.

## Send and mutation functions

| Function | M | B | L | V | S | I | T | Body | Change for encryption |
|---|---|---|---|---|---|---|---|---|---|
| `apply_channel_hub_message_send` (RPC) | writer authority via `assert_channel_hub_attachment_write_authority`; reply must be in the same room/channel | through the insert triggers | stage must be `verified` and unexpired | non-empty unless an attachment | ≤2000 characters | advisory lock + receipt; same key with a different fingerprint conflicts | message, receipt, attachment binding and stage commit in one call | stored, never inspected | accepts `p_message_id` (the id the envelope is bound to) and `p_content_enc` (must be a `verse_chat_message` envelope, ≤16 KB); an empty readable text is valid only with an envelope; a replay returns the original message |
| `get_channel_hub_attachment_access_target` | joins committed stage, receipt and message; audience is checked by the caller | — | committed stages only | — | — | — | read | returned | also returns `content_enc`; the model opens it after authorization |
| `mutate_owned_dm_message_v1` | sender must own the message (`FOR UPDATE`) | through the update trigger | delete detaches replies | not-text for media, attachments or `[attachment]` | 1–5000 characters | — | edit/delete and thread preview in one call | **derived the thread preview from the newest body** | accepts `p_content_enc`; derives the preview only from a readable newest body, otherwise clears it and returns `latest` so the application writes a sealed preview; the preview envelope is always reset |
| `mutate_owned_verse_chat_message_v1` | sender ownership (`FOR UPDATE`) | through the update trigger | delete fails the attachment stage, removes receipt and binding | not-text for media or attachments | 1–2000 characters | — | one call | stored, returned | accepts `p_content_enc` |
| `mutate_owned_main_message_v1` | thread + sender ownership (`FOR UPDATE`) | — | delete scrubs reply metadata and thread time | not editable with attachments or shared content | 1–4000 characters | — | one call | stored, returned as the whole row | accepts `p_body_enc`; the whole-row result is opened before it is shaped |
| `upsert_activity_event_rollup` (RPC) | — | through the insert trigger | — | — | — | dedupe key; replaces the payload wholesale | one statement | stored inside `payload`, never inspected | unchanged; the caller seals `messagePreview`, and the envelope-follows trigger drops a stale one |
| `mark_dm_thread_read`, `mark_main_thread_read` | caller checks | — | — | — | — | — | one call | none | unchanged |
| `find_direct_dm_thread_id` | membership lookup | — | — | — | — | — | read | none | unchanged |
| `allocate_main_message_id_v1` (new) | service role only | — | — | — | — | sequence | — | none | new: ids before the insert |

## Row triggers

| Trigger function | Tables | What it enforces | Body | Change for encryption |
|---|---|---|---|---|
| `guard_account_content_write` | all three message tables | refuses writes by an account in its deletion window (serialized with the deletion request by `FOR KEY SHARE`); exempts content-free reply detachment | compared as part of the whole row | **exempts representation-only updates** (seal, retire, restore of the same content). Without it the backfill fails for every account in its 30-day window |
| `guard_blocked_contact_v1` | `dm_messages`, `verse_chat_messages` (insert/update), `verse_activity_events`, `inbox_events` (insert) | refuses DM writes in a two-person thread with a block and replies to a blocked author; drops activity and inbox events between blocked accounts | none | **exempts representation-only updates**. Without it no message in a blocked thread could ever be sealed, and plaintext retirement could never finish |
| `media_authority_change_v2` | message tables and others | bumps the media cache generation on any authority-relevant row change | compared as part of the whole row | **returns early for representation-only updates**. Without it every sealed row would invalidate every cached media URL |
| `finalize_media_upload_reference_v1` | message tables | publishes staged uploads a row references; refuses expired or foreign stages | none (reads media columns) | returns early for representation-only updates |
| `media_reference_guard_v1`, `media_reference_write_v1` (+ `media_reference_row_v1`, `guard_media_reference_values_v1`, `sync_media_reference_v1`) | message tables | media fences and reference index from `attachments`, `media_url`, storage columns and `meta.attachments` — never from text | none | unchanged (a body change produces no media difference) |
| `guard_media_thread_removal_v1` | `main_messages` insert | refuses a message into a thread whose media cleanup is pending | none | unchanged |
| `queue_closed_thread_media_v1` | `main_message_participants` | queues media removal when every seat is closed | none | unchanged |
| `tg_set_updated_at` | `verse_activity_events` | timestamps | none | unchanged |
| `protected_envelope_follows_plaintext_v1` (new) | message tables, `dm_threads` | drops an envelope when a writer changes readable text without supplying a new envelope, and a preview envelope when its sender or time changes | compares readable text only | new: keeps older writers (a rolling deploy, a code rollback, the account purge) from leaving a stale envelope |
| `activity_preview_envelope_follows_v1` (new) | `verse_activity_events` | the same for `payload.messagePreview` | compares the preview only | new |

## Other functions that name the tables

| Function | Purpose | Body | Change |
|---|---|---|---|
| `purge_account_database_v2` | account purge: detaches replies, clears the deleted person's thread previews, deletes their messages and activity | sets `last_message_text` to NULL | none needed: clearing the preview sender drops the preview envelope through the new trigger |
| `rora_delete_user_dependents` | hard-delete trigger: detaches replies, clears `last_sender_subaccount_id` | none | none needed: the sender change drops the preview envelope |
| `lifecycle_hidden_existing_subjects`, `lifecycle_hidden_subjects`, `lifecycle_hidden_subjects_before_copyright_v1` | hides subjects of hidden accounts, archived Verses and copyright restrictions | none (ids and owners) | unchanged |
| `allowed_contact_content_v1`, `contact_content_actor_v1` | block authority for content lists; follows `meta.forwardedFrom` | none (reads `meta`, not text) | unchanged |
| `authorize_owned_media_v2`, `_v3`, `_v4` | media audience authorization | none | unchanged |
| `begin_media_storage_removal_v1` | removal claims, holds and fences | none | unchanged |

## What "representation-only" admits, exactly

`protected_representation_only_v1(table, old, new)` is true for an UPDATE of `dm_messages`, `verse_chat_messages`, `main_messages` or `dm_threads` only when every other column is unchanged and one of three things happened: an envelope appeared beside an unchanged readable value (sealing); a readable value was emptied while the same envelope stayed (retirement); an empty readable value was filled while the same envelope stayed (restore). An envelope replaced by a different envelope, any other column changing, or readable text changed to other text is a content write and passes through every guard. The conversations proof shows the guards still refuse an insert and an edit in a blocked thread and an edit during a deletion window, while sealing, retiring and restoring there succeed without touching the media cache generation.

## Search and exports

No database function or backend route searches message bodies (no `ilike`, full-text index or `tsvector` over `content`/`body`), and no export function reads them. Moderation reads open bodies through `revealForModeration`, which writes an audit line naming the subject and the reason, never the text. The Main thread list opens one message per thread, not the 3,000 rows it scans for unread counts.
