-- Command Panel V2, Phase 5a — the service binding and the Verse outlet.
--
-- A Verse exposes a fixed connection point. A service attaches to it, asks for
-- the class of data it needs, computes, and hands results back. This artifact
-- creates the durable half: the binding, the per-class tap (which is where the
-- CURSOR lives), and the return path.
--
-- It creates exactly three tables and one service-role-only lifecycle function.
-- It does NOT alter, drop, backfill or read from any existing table. In
-- particular it leaves untouched:
--   * verse_recipe_instances.runtime_flags.designStudio  (the design binding)
--   * verse_operational_events / verse_operational_rollups (Phase 3)
--   * self_verse_signal_events / self_verse_target_signal_stats /
--     self_verse_interest_profiles                        (Discovery Loop ranker)
--
-- WHY THE CURSOR IS HERE AND NOT IN THE SERVICE. If the service holds its own
-- position, "since X" is a parameter the service chooses: a compromised or buggy
-- consumer can replay the whole retained history on every pull, or skip a window
-- it will never know it lost, and the Verse can detect neither. With the cursor
-- on this side the Verse can refuse, and — the part that actually matters — it
-- can tell a returning service honestly that it is past the replay window
-- instead of silently resuming from the oldest row it still has.
--
-- WHY THERE IS NO recipe_instance_id ON A BINDING. A service does not know what
-- recipe it is drawing from, and a binding must survive a recipe migration. This
-- is the deliberate difference from Phase 3's rollups, whose primary key
-- includes the recipe instance precisely so two generations never share an
-- aggregate.
--
-- Retention: results carry `retain_until` for bucketed rows and NULL for the
-- bounded `current` coordinate, exactly as Phase 3 established. Bindings and
-- taps are bounded by (verses x registered services x classes) and are deleted
-- with the binding, so they need no retention pass of their own.
--
-- Idempotency: every CREATE is IF NOT EXISTS and every GRANT/COMMENT/ALTER
-- ... ENABLE is repeatable. IF NOT EXISTS cannot repair drift, so a full catalog
-- read-back after execution is mandatory.

begin;

-- ─── 1. The binding ─────────────────────────────────────────────────────────

create table if not exists public.verse_service_bindings (
  verse_id bigint not null,
  service_key text not null,

  -- What is bound is a service VERSION plus the outlet contract version it was
  -- written against. A live service has no frozen artifact to hash, so Design
  -- Studio's contract_hash has no honest analogue; the outlet schema version is
  -- the checkable thing, and a mismatch is refused at bind rather than
  -- discovered on the first pull.
  service_version text not null,
  outlet_schema_version integer not null,

  -- Who may write this row. An owner-mode service is the owner's to attach and
  -- detach; a platform-mode service is the platform's, and the owner may see it
  -- but not remove it.
  attachment_mode text not null,
  state text not null,

  -- The per-class grant. An array rather than a join table because per-class
  -- STATE already has a table (verse_service_taps); this column is only the
  -- grant. It is deliberately not constrained to a fixed list of class names —
  -- an enum here would make registering a new data class a migration, which is
  -- the same defect Phase 2's exit test forbids one layer up.
  granted_classes text[] not null,

  attached_at timestamptz not null default now(),
  attached_by text,
  state_changed_at timestamptz not null default now(),
  state_changed_by text,

  -- Health the hydrant WRITES, because the hydrant is the only thing that can
  -- know it. Everything that changes merely because time passed — lag, "caught
  -- up", "silent since" — is derived at read time and is deliberately not stored.
  last_outcome text,
  last_served_at timestamptz,
  last_result_at timestamptz,
  last_result_outcome text,
  consecutive_failures integer not null default 0,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  primary key (verse_id, service_key),

  constraint verse_service_bindings_service_key_format
    check (service_key ~ '^[a-z][a-z0-9_]{0,63}$'),
  constraint verse_service_bindings_version_format
    check (service_version ~ '^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$'),
  constraint verse_service_bindings_outlet_schema_positive
    check (outlet_schema_version >= 1),
  constraint verse_service_bindings_attachment_mode
    check (attachment_mode in ('owner', 'platform')),
  constraint verse_service_bindings_state
    check (state in ('active', 'paused', 'detached')),
  -- Joining the array and matching the whole string enforces the per-element
  -- token format without naming any class: the element pattern forbids commas,
  -- so a comma can only be the separator this expression introduced.
  constraint verse_service_bindings_granted_classes_shape
    check (
      array_length(granted_classes, 1) between 1 and 16
      and array_to_string(granted_classes, ',') ~ '^[a-z][a-z0-9_]*(,[a-z][a-z0-9_]*)*$'
    ),
  constraint verse_service_bindings_last_outcome
    check (last_outcome is null or last_outcome in ('served', 'empty', 'throttled', 'gap', 'refused')),
  constraint verse_service_bindings_last_result_outcome
    check (last_result_outcome is null or last_result_outcome in ('ok', 'failed')),
  constraint verse_service_bindings_failures_nonnegative
    check (consecutive_failures >= 0),
  constraint verse_service_bindings_actor_length
    check (
      (attached_by is null or length(attached_by) between 1 and 160)
      and (state_changed_by is null or length(state_changed_by) between 1 and 160)
    )
);

-- "Which Verses is this service attached to" is a real platform-side sweep and
-- the primary key cannot serve it, because service_key is not the leading column.
create index if not exists verse_service_bindings_service_state_idx
  on public.verse_service_bindings (service_key, state);

-- ─── 2. The tap — one per (binding, data class). The cursor lives here. ─────

create table if not exists public.verse_service_taps (
  verse_id bigint not null,
  service_key text not null,
  class_key text not null,

  -- The position, as the (occurred_at, id) pair the producer actually orders by.
  -- BOTH ARE NULLABLE ON PURPOSE: a tap that has never pulled has no position,
  -- and forcing a sentinel would make "never pulled" indistinguishable from
  -- "pulled at the epoch". Phase 3's own record shows what a NOT NULL a
  -- legitimate case cannot satisfy costs — viewer_*_id NOT NULL is what made the
  -- Discovery Loop tables unusable for system-emitted events.
  cursor_at timestamptz,
  cursor_id uuid,

  -- The high-water mark of the last batch actually served. An acknowledgement
  -- must land inside it: past it would be a skip the service chose, behind the
  -- cursor would be a replay the service chose, and both are refused.
  served_through_at timestamptz,
  served_through_id uuid,

  last_served_at timestamptz,
  last_outcome text,

  -- The Verse's receipt for a service that came back too late. Acknowledging a
  -- gap moves the cursor forward, and the fact that a hole exists survives here
  -- where the panel can read it.
  gap_acknowledged_at timestamptz,
  gap_missed_from timestamptz,
  gap_missed_through timestamptz,

  -- Per-binding rate limits. NULL means "use the class default". The service
  -- layer may only TIGHTEN a default and can never loosen it — the same one-way
  -- rule Phase 0 applied to confirmation, where a manifest row may raise it and
  -- can never lower it.
  max_batch integer,
  min_pull_interval_ms integer,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  primary key (verse_id, service_key, class_key),

  constraint verse_service_taps_class_key_format
    check (class_key ~ '^[a-z][a-z0-9_]{0,63}$'),
  constraint verse_service_taps_cursor_pairing
    check (cursor_id is null or cursor_at is not null),
  constraint verse_service_taps_served_pairing
    check (served_through_id is null or served_through_at is not null),
  constraint verse_service_taps_last_outcome
    check (last_outcome is null or last_outcome in ('served', 'empty', 'throttled', 'gap', 'refused')),
  constraint verse_service_taps_max_batch_positive
    check (max_batch is null or max_batch between 1 and 10000),
  constraint verse_service_taps_interval_nonnegative
    check (min_pull_interval_ms is null or min_pull_interval_ms between 0 and 86400000),
  constraint verse_service_taps_gap_shape
    check (
      (gap_missed_from is null and gap_missed_through is null)
      or (gap_missed_from is not null and gap_missed_through is not null
          and gap_missed_through >= gap_missed_from)
    )
);

-- ─── 3. The return path ─────────────────────────────────────────────────────

create table if not exists public.verse_service_results (
  verse_id bigint not null,
  service_key text not null,
  result_key text not null,

  -- Exactly Phase 3's four metric_kind values, so the panel's existing
  -- three-state renderer needs no new vocabulary for a service result.
  result_kind text not null,
  bucket_kind text not null,
  bucket_start timestamptz not null,

  -- Phase 0's three-state rule, enforced as a shape rather than a convention:
  -- a value is legal ONLY in `ok`. Phase 3 proved the equivalent CHECK rejects
  -- the other case with 23514 in production.
  value_state text not null default 'ok',
  reason text,
  value_numeric bigint,
  value_state_token text,

  computed_at timestamptz not null,
  covers_from timestamptz,
  covers_to timestamptz,
  retain_until timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  primary key (verse_id, service_key, result_key, bucket_kind, bucket_start),

  constraint verse_service_results_service_key_format
    check (service_key ~ '^[a-z][a-z0-9_]{0,63}$'),
  constraint verse_service_results_result_key_format
    check (result_key ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'),
  constraint verse_service_results_kind
    check (result_kind in ('gauge', 'counter', 'timestamp', 'state')),
  constraint verse_service_results_bucket_kind
    check (bucket_kind in ('current', 'hour', 'day')),
  constraint verse_service_results_value_state
    check (value_state in ('ok', 'unavailable', 'not_applicable')),
  constraint verse_service_results_state_shape
    check (
      (value_state = 'ok' and reason is null)
      or (value_state <> 'ok' and reason is not null
          and value_numeric is null and value_state_token is null)
    ),
  constraint verse_service_results_value_coherence
    check (
      value_state <> 'ok'
      or (result_kind = 'state' and value_state_token is not null and value_numeric is null)
      or (result_kind <> 'state' and value_numeric is not null and value_state_token is null)
    ),
  constraint verse_service_results_state_token_format
    check (value_state_token is null or value_state_token ~ '^[a-z][a-z0-9_]{0,63}$'),
  constraint verse_service_results_reason_length
    check (reason is null or length(reason) between 1 and 120),
  constraint verse_service_results_covers_order
    check (covers_from is null or covers_to is null or covers_to >= covers_from),
  constraint verse_service_results_retention_shape
    check (
      (bucket_kind = 'current' and retain_until is null)
      or (bucket_kind <> 'current' and retain_until is not null)
    )
);

create index if not exists verse_service_results_retention_idx
  on public.verse_service_results (retain_until)
  where retain_until is not null;

-- ─── 4. Access ──────────────────────────────────────────────────────────────
--
-- Direct-pg table creation does NOT inherit the Supabase dashboard's API
-- grants; Phase 3's structurally perfect migration was functionally unusable
-- until it added these, and only a real-client smoke read caught it. RLS is
-- enabled with no policy, so a browser client cannot reach these tables at all;
-- the only reader is the backend service role behind an actor-authorized route.

alter table public.verse_service_bindings enable row level security;
alter table public.verse_service_taps enable row level security;
alter table public.verse_service_results enable row level security;

grant select, insert, update, delete on table public.verse_service_bindings to service_role;
grant select, insert, update, delete on table public.verse_service_taps to service_role;
grant select, insert, update, delete on table public.verse_service_results to service_role;

comment on table public.verse_service_bindings is
  'Command Panel V2 Phase 5a: the durable record that a service is attached to a Verse outlet.';
comment on table public.verse_service_taps is
  'Command Panel V2 Phase 5a: per (binding, data class) cursor, gap receipt and rate state. The cursor lives on the Verse side deliberately.';
comment on table public.verse_service_results is
  'Command Panel V2 Phase 5a: values computed by an attached service, in the three-state envelope the panel already renders.';
comment on column public.verse_service_taps.cursor_at is
  'NULL means the tap has never pulled. Not a sentinel: never-pulled and pulled-at-the-epoch are different facts.';
comment on column public.verse_service_bindings.granted_classes is
  'The per-class grant. Deliberately not an enum: a new data class must be a registration, never a migration.';

-- ─── 5. The lifecycle authority ─────────────────────────────────────────────
--
-- One atomic compare-and-set plus its audit row, in one transaction, exactly as
-- `apply_design_studio_binding_lifecycle` does. That precedent is the strongest
-- integration in the repository and this is the half of it that generalizes.
--
-- It deliberately does NOT re-implement the transition table. Design Studio's
-- function re-validates in plpgsql everything its Node service already checked,
-- and pays for it with two copies of one rule that can drift. Here the
-- transition table is pure, executable and tested in `serviceOutletContract.js`,
-- and the caller passes the state it has already decided. What the database owns
-- is what only the database can guarantee: that the Verse is a real, active,
-- non-predefined Verse; that the row has not changed underneath the caller
-- (p_expected_state); and that the audit is written in the same transaction as
-- the change, so an unaudited transition is impossible rather than unlikely.

create or replace function public.apply_verse_service_binding_lifecycle(
  p_verse_id bigint,
  p_service_key text,
  p_action text,
  p_expected_state text,
  p_next_state text,
  p_service_version text,
  p_outlet_schema_version integer,
  p_attachment_mode text,
  p_granted_classes text[],
  p_actor text,
  p_actor_user_id bigint,
  p_reason text
)
-- OUT parameter names deliberately avoid colliding with the column names used
-- inside the body. `verse_id`/`service_key`/`state` as OUT names make every
-- unqualified reference — including an ON CONFLICT inference target, which
-- cannot be table-qualified — ambiguous at runtime. Design Studio's function
-- avoided the same trap by naming its outputs `lifecycle_state` rather than
-- `state`; this is that precaution, applied.
returns table (
  binding_verse_id bigint,
  binding_service_key text,
  binding_state text,
  replayed boolean
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_is_predefined boolean;
  v_owner_user_id bigint;
  v_verse_status text;
  v_current public.verse_service_bindings%rowtype;
  v_exists boolean;
  v_now timestamptz := clock_timestamp();
  v_before jsonb;
  v_after jsonb;
  v_action_type text;
begin
  if p_verse_id is null or p_verse_id <= 0
     or p_service_key is null or p_service_key !~ '^[a-z][a-z0-9_]{0,63}$'
     or p_action is null or p_action not in ('attach', 'pause', 'resume', 'detach')
     or p_next_state is null or p_next_state not in ('active', 'paused', 'detached')
     or p_actor is null or char_length(btrim(p_actor)) not between 1 and 160 then
    raise exception using errcode = 'VSB01', message = 'invalid service binding request';
  end if;

  select v.is_predefined, v.owner_user_id, v.status
    into v_is_predefined, v_owner_user_id, v_verse_status
    from public.verses v
   where v.verse_id = p_verse_id;
  if not found then
    raise exception using errcode = 'VSB02', message = 'binding target not found';
  end if;
  if v_is_predefined is true or v_owner_user_id is null or v_verse_status <> 'active' then
    raise exception using errcode = 'VSB02', message = 'binding target is ineligible';
  end if;

  select * into v_current
    from public.verse_service_bindings b
   where b.verse_id = p_verse_id
     and b.service_key = p_service_key
   for update;
  v_exists := found;

  -- Compare-and-set. p_expected_state IS NULL means "expect no row"; a value
  -- means "expect exactly this state". Anything else is a concurrent change and
  -- is reported rather than overwritten.
  if p_expected_state is null then
    if v_exists then
      raise exception using errcode = 'VSB03', message = 'service binding already exists';
    end if;
  else
    if not v_exists then
      raise exception using errcode = 'VSB02', message = 'service binding not found';
    end if;
    if v_current.state <> p_expected_state then
      raise exception using errcode = 'VSB03', message = 'service binding state changed';
    end if;
  end if;

  if p_action = 'attach' then
    if p_service_version is null or p_outlet_schema_version is null
       or p_attachment_mode is null or p_attachment_mode not in ('owner', 'platform')
       or p_granted_classes is null or array_length(p_granted_classes, 1) is null then
      raise exception using errcode = 'VSB01', message = 'attach requires a version, mode and at least one granted class';
    end if;
  end if;

  -- A repeated attach that would change nothing is a replay, not an error, and
  -- it writes nothing. Design Studio's bind/seal/suspend take the same view.
  if p_action = 'attach'
     and v_exists
     and v_current.state = 'active'
     and v_current.service_version = p_service_version
     and v_current.outlet_schema_version = p_outlet_schema_version
     and v_current.attachment_mode = p_attachment_mode
     and v_current.granted_classes = p_granted_classes then
    return query select v_current.verse_id, v_current.service_key, v_current.state, true;
    return;
  end if;

  v_before := case when v_exists then jsonb_build_object(
      'state', v_current.state,
      'serviceVersion', v_current.service_version,
      'attachmentMode', v_current.attachment_mode,
      'grantedClasses', to_jsonb(v_current.granted_classes)
    ) else jsonb_build_object('state', 'absent') end;

  if p_action = 'attach' then
    insert into public.verse_service_bindings as b (
      verse_id, service_key, service_version, outlet_schema_version,
      attachment_mode, state, granted_classes,
      attached_at, attached_by, state_changed_at, state_changed_by, updated_at
    ) values (
      p_verse_id, p_service_key, p_service_version, p_outlet_schema_version,
      p_attachment_mode, p_next_state, p_granted_classes,
      v_now, btrim(p_actor), v_now, btrim(p_actor), v_now
    )
    on conflict (verse_id, service_key) do update
       set service_version = excluded.service_version,
           outlet_schema_version = excluded.outlet_schema_version,
           attachment_mode = excluded.attachment_mode,
           state = excluded.state,
           granted_classes = excluded.granted_classes,
           attached_at = v_now,
           attached_by = btrim(p_actor),
           state_changed_at = v_now,
           state_changed_by = btrim(p_actor),
           updated_at = v_now;
    v_action_type := 'owner.service_binding.attached';
  else
    update public.verse_service_bindings b
       set state = p_next_state,
           state_changed_at = v_now,
           state_changed_by = btrim(p_actor),
           updated_at = v_now
     where b.verse_id = p_verse_id
       and b.service_key = p_service_key;
    v_action_type := case p_action
      when 'pause' then 'owner.service_binding.paused'
      when 'resume' then 'owner.service_binding.resumed'
      else 'owner.service_binding.detached'
    end;
  end if;

  -- Detaching clears the position. A binding that comes back after an arbitrary
  -- absence must start fresh rather than resume across an unbounded gap; the
  -- RESULTS are kept, because they are the Verse's data and destroying them
  -- would make detach quietly destructive.
  if p_action = 'detach' then
    delete from public.verse_service_taps t
     where t.verse_id = p_verse_id
       and t.service_key = p_service_key;
  end if;

  select jsonb_build_object(
      'state', b.state,
      'serviceVersion', b.service_version,
      'attachmentMode', b.attachment_mode,
      'grantedClasses', to_jsonb(b.granted_classes)
    ) into v_after
    from public.verse_service_bindings b
   where b.verse_id = p_verse_id
     and b.service_key = p_service_key;

  insert into public.verse_owner_audit_events (
    verse_id, actor_user_id, actor_subaccount_id, action_type,
    target_type, target_id, summary, before_state, after_state, impact, metadata, trace_id
  ) values (
    p_verse_id,
    case when p_actor_user_id is not null and p_actor_user_id > 0 then p_actor_user_id else null end,
    null,
    v_action_type,
    'verse_service_binding',
    p_service_key,
    'Verse service binding lifecycle transition',
    v_before,
    v_after,
    jsonb_build_object('resultsPreserved', true, 'cursorsCleared', p_action = 'detach'),
    jsonb_strip_nulls(jsonb_build_object(
      'schemaVersion', 1,
      'actor', btrim(p_actor),
      'reason', case when p_reason is null then null else btrim(p_reason) end
    )),
    null
  );

  return query
    select b.verse_id, b.service_key, b.state, false
      from public.verse_service_bindings b
     where b.verse_id = p_verse_id
       and b.service_key = p_service_key;
end;
$function$;

revoke all on function public.apply_verse_service_binding_lifecycle(
  bigint, text, text, text, text, text, integer, text, text[], text, bigint, text
) from public;
revoke all on function public.apply_verse_service_binding_lifecycle(
  bigint, text, text, text, text, text, integer, text, text[], text, bigint, text
) from anon;
revoke all on function public.apply_verse_service_binding_lifecycle(
  bigint, text, text, text, text, text, integer, text, text[], text, bigint, text
) from authenticated;
grant execute on function public.apply_verse_service_binding_lifecycle(
  bigint, text, text, text, text, text, integer, text, text[], text, bigint, text
) to service_role;

comment on function public.apply_verse_service_binding_lifecycle(
  bigint, text, text, text, text, text, integer, text, text[], text, bigint, text
) is 'Service-role-only atomic Verse service binding lifecycle authority. Compare-and-set plus audit in one transaction.';

commit;
