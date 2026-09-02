\set ON_ERROR_STOP on

begin;

do $proof$
declare
  v_owner_id bigint;
  v_recipient_id bigint;
  v_populated_id integer;
  v_empty_id integer;
  v_before_members integer;
  v_after_members integer;
  v_offer jsonb;
  v_offer_id bigint;
  v_reject_offer jsonb;
  v_reject_id bigint;
  v_value bigint;
  v_status text;
begin
  select v.owner_user_id, v.verse_id
    into v_owner_id, v_populated_id
    from public.verses v
   where v.owner_user_id is not null
     and v.status <> 'discarded'
     and exists (
       select 1 from public.verse_memberships populated_member
        where populated_member.verse_id = v.verse_id
          and populated_member.user_id <> v.owner_user_id
          and lower(coalesce(populated_member.status, '')) = 'active'
     )
     and exists (
       select 1
         from public.verses empty_verse
        where empty_verse.owner_user_id = v.owner_user_id
          and empty_verse.verse_id <> v.verse_id
          and empty_verse.status <> 'discarded'
          and not exists (
            select 1 from public.verse_memberships empty_member
             where empty_member.verse_id = empty_verse.verse_id
               and empty_member.user_id <> empty_verse.owner_user_id
               and lower(coalesce(empty_member.status, '')) = 'active'
          )
     )
   order by v.verse_id
   limit 1;

  if v_populated_id is null then
    raise exception 'proof needs one populated owned Verse';
  end if;

  select v.verse_id
    into v_empty_id
    from public.verses v
   where v.owner_user_id = v_owner_id
     and v.status <> 'discarded'
     and v.verse_id <> v_populated_id
     and not exists (
       select 1 from public.verse_memberships vm
        where vm.verse_id = v.verse_id
          and vm.user_id <> v_owner_id
          and lower(coalesce(vm.status, '')) = 'active'
     )
   order by v.verse_id
   limit 1;

  if v_empty_id is null then
    raise exception 'proof needs one empty Verse owned by the populated Verse owner';
  end if;

  -- Pick a real account that is not already a member of the populated Verse,
  -- then make it a friend inside this rollback-only proof. This specifically
  -- proves the new non-member recipient path instead of accidentally reusing
  -- the old active-member constraint.
  select candidate.id
    into v_recipient_id
    from public.rora candidate
   where candidate.id <> v_owner_id
     and not exists (
       select 1 from public.verse_memberships recipient_member
        where recipient_member.verse_id = v_populated_id
          and recipient_member.user_id = candidate.id
          and lower(coalesce(recipient_member.status, '')) = 'active'
     )
   order by candidate.id
   limit 1;
  if v_recipient_id is null then
    raise exception 'proof needs one non-member recipient account';
  end if;

  insert into public.friends (user_id, friend_id)
  values (v_owner_id, v_recipient_id), (v_recipient_id, v_owner_id)
  on conflict do nothing;

  select count(*) into v_before_members
    from public.verse_memberships
   where verse_id = v_populated_id
     and lower(coalesce(status, '')) = 'active';

  v_offer := public.request_verse_ownership_transfer_v1(
    v_owner_id,
    v_recipient_id,
    array[v_populated_id, v_empty_id]
  );
  v_offer_id := (v_offer->>'transferRequestId')::bigint;

  select owner_user_id into v_value from public.verses where verse_id = v_populated_id;
  if v_value <> v_owner_id then
    raise exception 'ownership changed before recipient acceptance';
  end if;
  select count(*) into v_value
    from public.inbox_events
   where user_id = v_recipient_id
     and event_type = 'verse_ownership_transfer_requested'
     and status = 'actionable'
     and (action_payload->>'transferRequestId')::bigint = v_offer_id;
  if v_value <> 1 then
    raise exception 'multi-Verse request did not produce exactly one actionable inbox event';
  end if;

  perform public.accept_verse_ownership_transfer_v1(v_offer_id, v_recipient_id);

  select count(*) into v_value
    from public.verses
   where verse_id = any(array[v_populated_id, v_empty_id])
     and owner_user_id = v_recipient_id;
  if v_value <> 2 then
    raise exception 'accepted batch did not move every Verse to the recipient My Verses authority';
  end if;
  select count(*) into v_value
    from public.verse_memberships
   where verse_id = any(array[v_populated_id, v_empty_id])
     and user_id = v_recipient_id
     and role = 'owner'
     and status = 'active';
  if v_value <> 2 then
    raise exception 'recipient did not receive active owner membership for every Verse';
  end if;
  select count(*) into v_after_members
    from public.verse_memberships
   where verse_id = v_populated_id
     and lower(coalesce(status, '')) = 'active';
  if v_after_members <> v_before_members + 1 then
    raise exception 'non-member recipient was not added without disturbing existing populated Verse members';
  end if;
  select status into v_status
    from public.verse_ownership_transfer_requests where id = v_offer_id;
  if v_status <> 'accepted' then
    raise exception 'accepted request was not finalized';
  end if;
  select count(*) into v_value
    from public.inbox_events
   where user_id = v_owner_id
     and idempotency_key = 'verse_ownership_transfer_accepted_' || v_offer_id::text;
  if v_value <> 1 then
    raise exception 'original owner did not receive the accepted inbox outcome';
  end if;

  -- Offer one transferred Verse back, reject it, and prove rejection is a
  -- decision-only state change with no owner mutation.
  v_reject_offer := public.request_verse_ownership_transfer_v1(
    v_recipient_id,
    v_owner_id,
    array[v_populated_id]
  );
  v_reject_id := (v_reject_offer->>'transferRequestId')::bigint;
  perform public.reject_verse_ownership_transfer_v1(v_reject_id, v_owner_id);

  select owner_user_id into v_value from public.verses where verse_id = v_populated_id;
  if v_value <> v_recipient_id then
    raise exception 'rejection changed Verse ownership';
  end if;
  select status into v_status
    from public.verse_ownership_transfer_requests where id = v_reject_id;
  if v_status <> 'rejected' then
    raise exception 'rejected request was not finalized';
  end if;
  select count(*) into v_value
    from public.inbox_events
   where user_id = v_recipient_id
     and idempotency_key = 'verse_ownership_transfer_rejected_' || v_reject_id::text;
  if v_value <> 1 then
    raise exception 'original owner did not receive the rejected inbox outcome';
  end if;

  raise notice 'PASS ownership transfer offer/accept/reject: owner %, recipient %, Verses % + %',
    v_owner_id, v_recipient_id, v_populated_id, v_empty_id;
end;
$proof$;

rollback;
