-- Track A / A2c — the founding marker (R1).
--
-- WRITTEN, NOT APPLIED. The operator applies this file; the `TRACK_A_` prefix
-- marks it as an open Track A migration until then (coordination log,
-- /home/iamnaym0ri/projects/docs/coordination/LOG.md).
--
-- ADDITIVE ONLY: one nullable column and one partial index on `verses`. No
-- existing column, constraint, trigger or policy is changed.
--
-- WHAT IT IS. The date a Verse was recognised as one of Rora's founding
-- communities. Null means "not founding", which is every Verse today.
--
-- WHAT IT IS NOT. It is not a capability, a role, a tier or an entitlement,
-- and nothing reads it to decide what anyone may do. It is not part of recipe
-- shape, configuration, role enums or resource slots. It is not the user
-- backer badge (`roraArch/contracts/backerBadge.js`): that is a paid
-- entitlement belonging to a USER; this is a fact about a VERSE. The two never
-- read each other.
--
-- WHO SETS IT. The operator only, through the operator-gated route in
-- `verseArch/founding/foundingRoutes.js`, reusing A2a's existing allowlist
-- (`RORA_OUTREACH_OPERATOR_USER_IDS`). No owner, member or API token can set
-- or clear it.
--
-- TRIGGER NOTE. `verses_builder_config_freeze` is an unqualified BEFORE UPDATE
-- trigger, so it fires on a `founding_at` write and passes: it raises only
-- when `builder_config` itself changes. The other two triggers on this table
-- are column-scoped to `status`/`owner_user_id` and `visibility`, so they do
-- not fire at all.

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.verses
  add column if not exists founding_at timestamptz;

comment on column public.verses.founding_at is
  'Track A A2c: when this Verse was recognised as a founding community. Operator-set, display only — grants no capability, role or API access. Null for every ordinary Verse.';

-- The only query this column serves: list the founding fleet, newest first.
-- Partial, because all but a handful of rows are null.
create index if not exists verses_founding_at_idx
  on public.verses (founding_at desc)
  where founding_at is not null;

commit;
