-- Track A / A2c — feedback tied to a Verse (R2).
--
-- WRITTEN, NOT APPLIED. The operator applies this file; the `TRACK_A_` prefix
-- marks it as an open Track A migration until then (coordination log,
-- /home/iamnaym0ri/projects/docs/coordination/LOG.md).
--
-- ADDITIVE ONLY: three nullable columns and one index on an existing table.
-- No existing column, constraint, trigger or policy is changed, and the status
-- and category vocabularies are untouched.
--
-- WHY. `feedback_submissions` already carries `verse_type` — a free-text
-- template key the client supplies and nobody validates — and
-- `origin_architecture`. Neither can answer "which Verse is this about?", so
-- an owner's request cannot be routed to their community, and per-Verse open
-- request counts cannot exist. `verse_id` closes that.
--
-- WHY A RECIPE SNAPSHOT. A Verse can be migrated to another recipe. Reading
-- today's recipe for a submission written a year ago would silently re-file
-- old history under the new shape, so the recipe key and the recipe instance
-- are stamped AT SUBMISSION and never updated afterwards.
--
-- TRUST. The server stamps all three. `verse_id` is accepted from a client
-- only after that client's access to that Verse is verified through the
-- existing `versePreviewAccess` contract; `recipe_key` and
-- `recipe_instance_id` are never accepted from a client at all.

begin;

alter table public.feedback_submissions
  -- The Verse this feedback is about. Null for the global support path, which
  -- is unchanged. ON DELETE SET NULL: a submission is the reporter's own
  -- content and outlives any Verse it mentions.
  -- `integer`, matching `verses.verse_id` exactly (A2a's table does the same).
  -- A bigint here would still work, through a cross-type foreign key, but
  -- there is no reason to carry one.
  add column if not exists verse_id integer
    references public.verses(verse_id) on delete set null,
  -- The recipe the Verse was running WHEN THIS WAS WRITTEN. Not identity, and
  -- deliberately not a foreign key to a recipe registry: it is a historical
  -- label that must stay readable after a recipe is retired.
  add column if not exists recipe_key text,
  -- The exact recipe instance at submission time (instance-native parity;
  -- nullable, not identity — matching 2026-06-15_verse_ambient_trace.sql).
  add column if not exists recipe_instance_id uuid
    references public.verse_recipe_instances(id) on delete set null;

comment on column public.feedback_submissions.verse_id is
  'Track A A2c: the Verse this feedback is about. Server-verified access at submission; null for global feedback.';
comment on column public.feedback_submissions.recipe_key is
  'Track A A2c: recipe key stamped at submission, so a later recipe migration cannot re-file old feedback.';
comment on column public.feedback_submissions.recipe_instance_id is
  'Track A A2c: the active recipe instance at submission. Nullable; never identity.';

-- The two reads this exists for: an owner's requests for one Verse, newest
-- first, and the per-Verse open-request count. Partial, because the global
-- support path leaves `verse_id` null and those rows are read another way.
create index if not exists feedback_submissions_verse_idx
  on public.feedback_submissions (verse_id, created_at desc)
  where verse_id is not null;

commit;
