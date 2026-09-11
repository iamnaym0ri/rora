-- Moderation media scan queue.
--
-- Why a new table rather than reusing verse_embedding_jobs: that queue is keyed
-- by post_id NOT NULL and exists to compute embeddings, with the Vision
-- SafeSearch scan riding along as a side effect of that work. A chat message has
-- no post_id and needs no embedding — it needs only the scan. Forcing it through
-- the embedding queue would mean inventing a post id and computing a CLIP vector
-- nothing reads.
--
-- This closes a real hole: verse_chat_messages stores media in media_url, while
-- the moderation normalizer read row.attachments (a column that table does not
-- have), so media_payload was null for every chat message ever written. Images
-- posted in the global room, in aesthetic rooms and in Verse DMs were never
-- examined, while their text was.

create table if not exists moderation_media_jobs (
  id            bigserial primary key,
  subject_type  text        not null,
  subject_id    text        not null,
  media_url     text        not null,
  media_type    text,
  -- Denormalised so a moderator opening the queue can see WHERE it happened
  -- without joining back to a table that may since have been purged.
  verse_type    text,
  channel_key   text,
  user_id       bigint,
  subaccount_id bigint,
  status        text        not null default 'pending',
  attempts      int         not null default 0,
  claimed_by    text,
  claimed_at    timestamptz,
  available_at  timestamptz not null default now(),
  last_error    text,
  result        jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint moderation_media_jobs_status_check
    check (status in ('pending','claimed','done','failed','skipped'))
);

-- One job per (subject, url), full rather than partial.
--
-- A partial index (status in 'pending','claimed') expressed the tighter intent,
-- but ON CONFLICT cannot target a partial index unless the statement repeats its
-- predicate, which the PostgREST upsert has no way to express — every enqueue
-- failed with 42P10. A total index is also the more honest rule: the same image
-- on the same subject has the same verdict, so re-queuing it after a completed
-- scan would buy a second identical answer. Retries are the `attempts` column's
-- job, not a second row's.
create unique index if not exists moderation_media_jobs_subject_url_uidx
  on moderation_media_jobs (subject_type, subject_id, media_url);

create index if not exists moderation_media_jobs_claim_idx
  on moderation_media_jobs (status, available_at)
  where status = 'pending';

-- Service-role only. This queue names content under suspicion and the accounts
-- attached to it; nothing client-side has any reason to read it.
alter table moderation_media_jobs enable row level security;
revoke all on moderation_media_jobs from anon, authenticated;
grant select, insert, update, delete on moderation_media_jobs to service_role;
grant usage, select on sequence moderation_media_jobs_id_seq to service_role;
