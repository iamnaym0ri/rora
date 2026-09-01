-- Migrate legacy aesthetic room keys to the routed format.
--
-- `deriveChatRouting` emits `aesthetics-<seed_key>-global`. Earlier rooms were
-- written with the bare aesthetic name (`softgirl`, `y2k`), so when the format
-- changed the existing conversations became unreachable: a member routed to
-- `aesthetics-softgirl-global` sees an empty room while eight messages sit under
-- `softgirl` with nothing pointing at them.
--
-- Only keys that match a LIVE canonical seed are migrated. `main` matches no
-- aesthetic and is left alone rather than guessed at — an unmatched key is
-- evidence of something this migration does not understand, and rewriting it
-- would destroy the only clue.
update verse_chat_messages m
set channel_key = 'aesthetics-' || m.channel_key || '-global'
where m.verse_type = 'aesthetics'
  and m.channel_key not like 'aesthetics-%'
  and exists (
    select 1 from verse_aesthetics_seed s
    where s.seed_key = m.channel_key
      and s.kind = 'canonical'
      and s.verse_type = 'aesthetics'
      and s.is_active = true
  );
