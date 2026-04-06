TASK: Phase 1 — Database Foundation

This is a schema-only phase. You are writing Supabase 
migration files. You are not touching any backend service, 
model, controller, or frontend file. Only migrations.

Read this entire brief before writing anything.

===================================================
CONTEXT
===================================================

Rora is a modular social platform built on Supabase/Postgres.
You are implementing the database foundation for user-created 
Verse instances.

Before writing any migration, read the existing migrations 
in supabase/migrations/ and match their style exactly:
- Naming convention
- How constraints are written
- How RLS policies are written
- How foreign keys are written
- Whether they use IF NOT EXISTS guards

Also read these files for context on current schema:
- supabase/migrations/20260316000013_verse_sub_accounts_rls.sql
- supabase/migrations/20260316000031_verse_user_settings_rls.sql
- supabase/migrations/20260316000032_verse_boards_rls.sql

The live verses table currently has exactly three columns:
  id          integer, primary key, auto-increment
  verse_id    integer, not null
  payload     jsonb, not null

No owner. No slug. No RLS. That is what you are fixing.

===================================================
MIGRATION 1 — EXTEND THE VERSES TABLE
===================================================

File name: follow the existing naming convention in 
supabase/migrations/ exactly.

Do the following in a single migration file, in this order:

STEP 1: Rename payload column to compiled_payload

  ALTER TABLE public.verses 
  RENAME COLUMN payload TO compiled_payload;

STEP 2: Add new columns

  owner_user_id    bigint
                   FK references the users table
                   (check how other migrations reference 
                   the users/auth table and match that pattern)
                   NOT NULL with a safe default for existing rows:
                   use 0 or a known system user id if one exists,
                   then after data is real this becomes enforced.
                   If you cannot determine the right FK target,
                   add the column as nullable first and note it.

  slug             text
                   After adding, backfill from 
                   compiled_payload->>'id' for all existing rows:
                   UPDATE public.verses 
                   SET slug = compiled_payload->>'id'
                   WHERE slug IS NULL;
                   Then add NOT NULL constraint.
                   Then add UNIQUE constraint.

  template_key     text NOT NULL DEFAULT 'aesthetics'

  visibility       text NOT NULL DEFAULT 'invite_only'

  status           text NOT NULL DEFAULT 'active'

  builder_config   jsonb
                   Nullable. Will be null for existing 
                   predefined verses. That is fine.

  payload_version  integer NOT NULL DEFAULT 1

  governance       jsonb NOT NULL DEFAULT 
                   '{"ads":"never","roraCanIndex":false,
                   "roraCanRecommend":false,
                   "specUpgrades":"owner_approval"}'::jsonb

STEP 3: Add indexes

  CREATE INDEX ON public.verses (owner_user_id);
  CREATE INDEX ON public.verses (template_key);
  CREATE INDEX ON public.verses (status);
  CREATE UNIQUE INDEX ON public.verses (slug);

STEP 4: Add RLS

  Enable RLS on verses if not already enabled:
  ALTER TABLE public.verses ENABLE ROW LEVEL SECURITY;

  Policy 1 — public can read active public verses:
  CREATE POLICY "public_read_active_public_verses"
  ON public.verses FOR SELECT
  USING (status = 'active' AND visibility = 'public');

  Policy 2 — owner can read their own verses:
  CREATE POLICY "owner_read_own_verses"
  ON public.verses FOR SELECT
  USING (owner_user_id = get_app_user_id());

  Policy 3 — members can read verses they belong to:
  CREATE POLICY "member_read_joined_verses"
  ON public.verses FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.verse_memberships vm
      WHERE vm.verse_id = verses.verse_id
      AND vm.user_id = get_app_user_id()
      AND vm.status = 'active'
    )
  );
  NOTE: verse_memberships does not exist yet. 
  This policy will be created in migration 2 once that 
  table exists. Skip this policy in this migration and 
  add a comment marking it as deferred to migration 2.

  Policy 4 — owner can update their own verse:
  CREATE POLICY "owner_update_own_verses"
  ON public.verses FOR UPDATE
  USING (owner_user_id = get_app_user_id())
  WITH CHECK (owner_user_id = get_app_user_id());

  Policy 5 — authenticated users can insert:
  CREATE POLICY "authenticated_insert_verses"
  ON public.verses FOR INSERT
  WITH CHECK (owner_user_id = get_app_user_id());

  No DELETE policy. Verses are archived, never deleted.

===================================================
MIGRATION 2 — CREATE verse_memberships
===================================================

New file. Same naming convention.

CREATE TABLE public.verse_memberships (
  id             bigserial PRIMARY KEY,
  verse_id       bigint NOT NULL
                 REFERENCES public.verses(verse_id)
                 ON DELETE CASCADE,
  user_id        bigint NOT NULL,
  role           text NOT NULL DEFAULT 'member',
  subaccount_id  bigint
                 REFERENCES public.verse_sub_accounts(id)
                 ON DELETE SET NULL,
  status         text NOT NULL DEFAULT 'active',
  joined_at      timestamptz NOT NULL DEFAULT now(),
  created_at     timestamptz NOT NULL DEFAULT now()
);

UNIQUE constraint on (verse_id, user_id).

Indexes:
  CREATE INDEX ON public.verse_memberships (verse_id);
  CREATE INDEX ON public.verse_memberships (user_id);
  CREATE INDEX ON public.verse_memberships (user_id, status);

Enable RLS:
  ALTER TABLE public.verse_memberships 
  ENABLE ROW LEVEL SECURITY;

Policies:

  Policy 1 — members can read memberships for 
  verses they belong to:
  CREATE POLICY "member_read_verse_memberships"
  ON public.verse_memberships FOR SELECT
  USING (
    user_id = get_app_user_id()
    OR
    EXISTS (
      SELECT 1 FROM public.verse_memberships vm2
      WHERE vm2.verse_id = verse_memberships.verse_id
      AND vm2.user_id = get_app_user_id()
      AND vm2.status = 'active'
    )
  );

  Policy 2 — authenticated users can insert 
  their own membership rows:
  CREATE POLICY "owner_insert_own_membership"
  ON public.verse_memberships FOR INSERT
  WITH CHECK (user_id = get_app_user_id());

  Policy 3 — verse owner can update role on 
  memberships in their verse:
  CREATE POLICY "verse_owner_update_memberships"
  ON public.verse_memberships FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.verses v
      WHERE v.verse_id = verse_memberships.verse_id
      AND v.owner_user_id = get_app_user_id()
    )
  );

After this migration, go back and add the deferred 
policy 3 from migration 1 (member_read_joined_verses 
on the verses table). Do this at the end of this 
migration file.

===================================================
MIGRATION 3 — CREATE verse_invites
===================================================

New file. Same naming convention.

CREATE TABLE public.verse_invites (
  id           bigserial PRIMARY KEY,
  verse_id     bigint NOT NULL
               REFERENCES public.verses(verse_id)
               ON DELETE CASCADE,
  created_by   bigint NOT NULL,
  token        text NOT NULL UNIQUE,
  expires_at   timestamptz NOT NULL,
  max_uses     integer,
  use_count    integer NOT NULL DEFAULT 0,
  revoked_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

Indexes:
  CREATE UNIQUE INDEX ON public.verse_invites (token);
  CREATE INDEX ON public.verse_invites (verse_id);
  CREATE INDEX ON public.verse_invites (created_by);

Enable RLS:
  ALTER TABLE public.verse_invites 
  ENABLE ROW LEVEL SECURITY;

Policies:

  Policy 1 — verse owner can do everything 
  with their verse's invites:
  CREATE POLICY "verse_owner_manage_invites"
  ON public.verse_invites FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.verses v
      WHERE v.verse_id = verse_invites.verse_id
      AND v.owner_user_id = get_app_user_id()
    )
  );

  Policy 2 — any authenticated user can read 
  a single invite row by token 
  (for the accept-invite preview screen):
  CREATE POLICY "authenticated_read_invite_by_token"
  ON public.verse_invites FOR SELECT
  USING (true);
  NOTE: token is a secret. The select-by-token 
  pattern means only someone who has the token 
  can find the row in practice. This policy is 
  intentionally broad because the token itself 
  is the access control.

===================================================
VERIFICATION STEPS
===================================================

After writing all three migration files, verify:

1. All three files follow the naming convention of 
   existing migrations exactly.

2. Migration 1 backfills slug from compiled_payload->>'id' 
   before adding the NOT NULL and UNIQUE constraints.
   The order matters — backfill first, constrain second.

3. Migration 2 correctly references verse_sub_accounts(id) 
   for the subaccount_id foreign key. Confirm that table 
   exists by checking existing migrations.

4. The deferred policy (member_read_joined_verses on verses) 
   is added at the END of migration 2, after 
   verse_memberships exists.

5. No backend service, model, controller, or frontend 
   file has been touched. Only migration files.

6. Run: node --check on any JS files you may have 
   accidentally touched (there should be none).

7. Do a dry-run of each migration inside a transaction 
   and confirm it rolls back cleanly before reporting done.

===================================================
IMPORTANT RULES
===================================================

- Match existing migration style exactly.
  If existing migrations use DO $$ ... $$ blocks, use them.
  If they use plain ALTER TABLE, use that.
  Do not introduce a style that does not already exist 
  in the migrations directory.

- Do not create any new JS, TS, or config files.

- Do not modify any existing migration files.

- If get_app_user_id() does not exist as a function in 
  the DB (check existing RLS policies to confirm it is 
  used), note this clearly and use auth.uid()::bigint 
  as the fallback, matching whatever pattern the 
  existing RLS policies use.

- If the FK target for owner_user_id is unclear, 
  add the column as nullable and leave a clear comment 
  in the migration explaining what needs to be confirmed 
  before making it NOT NULL.