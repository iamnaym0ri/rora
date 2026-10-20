-- Rollback of MAIN-B5 round 3, D12. Roll the API back FIRST (the round-3 API
-- calls this function; the round-2 API does not). Drops only the new function;
-- no data is touched. Memberships it created stay (they are real members).
DROP FUNCTION IF EXISTS public.accept_verse_join_request_v1(bigint, text, bigint, jsonb);
